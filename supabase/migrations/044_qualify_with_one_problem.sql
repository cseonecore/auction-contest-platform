-- ============================================================
-- Migration 044: Qualify with at least one problem statement
-- ============================================================
-- Contest rule change (after Round 3):
--   * A team qualifies by winning AT LEAST 1 problem statement.
--   * Teams with 1 problem statement are NOT disqualified. They stay
--     eligible to continue and are evaluated on the single solution
--     they won (maximum 100 evaluation points).
--   * Teams may only submit a solution for a problem statement they
--     actually won (enforced by the submission API).
--   * Only teams that won no problem statement at all are eliminated.
--
-- The 2-question cap and the Round 3 exclusion for teams that already
-- own 2 questions are unchanged.
--
-- Safe to re-run. Redefines:
--   public.finalize_round_3_eliminations()  (029 definition)
--   public.get_bidding_results()            (031 definition)
--   public.get_live_auction_state()         (038 definition)
-- ============================================================


-- ─────────────────────────────────────────────────────────────
-- 1. finalize_round_3_eliminations — at least 1 qualifies
-- ─────────────────────────────────────────────────────────────
create or replace function public.finalize_round_3_eliminations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team record;
  v_won_count integer;
  v_eliminated_count integer := 0;
  v_qualified_count integer := 0;
  v_details jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required to finalize contest eliminations';
  end if;

  for v_team in
    select t.id, t.name
    from public.teams t
    order by t.name
  loop
    select count(*) into v_won_count
    from public.slots s
    where s.winner_team_id = v_team.id and s.status = 'sold';

    if v_won_count >= 1 then
      v_qualified_count := v_qualified_count + 1;
      v_details := v_details || jsonb_build_object(
        'team_id', v_team.id,
        'team_name', v_team.name,
        'won_count', v_won_count,
        'status', 'qualified'
      );
    else
      -- Check if already eliminated
      if not public.team_is_eliminated(v_team.id) then
        perform public.eliminate_team(
          v_team.id,
          'Eliminated after Round 3: no problem statement acquired (at least 1 required)',
          'no_selection'
        );
        v_eliminated_count := v_eliminated_count + 1;
      end if;

      v_details := v_details || jsonb_build_object(
        'team_id', v_team.id,
        'team_name', v_team.name,
        'won_count', v_won_count,
        'status', 'eliminated'
      );
    end if;
  end loop;

  -- Emit auction event
  perform public.emit_auction_event(
    'qualification_finalized',
    null,
    null,
    jsonb_build_object(
      'qualified_count', v_qualified_count,
      'eliminated_count', v_eliminated_count,
      'details', v_details
    )
  );

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(), 'qualification_finalized', 'contest', null,
    jsonb_build_object(
      'qualified_count', v_qualified_count,
      'eliminated_count', v_eliminated_count
    )
  );

  return jsonb_build_object(
    'success',          true,
    'qualified_count',  v_qualified_count,
    'eliminated_count', v_eliminated_count,
    'teams',            v_details,
    'server_time',      clock_timestamp()
  );
end;
$$;

revoke all on function public.finalize_round_3_eliminations() from public;
grant execute on function public.finalize_round_3_eliminations() to authenticated, service_role;


-- ─────────────────────────────────────────────────────────────
-- 2. get_bidding_results — qualified means won_count >= 1
-- ─────────────────────────────────────────────────────────────
create or replace function public.get_bidding_results()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_base        integer;
  v_admin_addon integer;
  v_teams       jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required to read bidding results';
  end if;

  v_base := greatest(public.get_setting_int('solving_timer_seconds', 4500), 0);
  v_admin_addon := greatest(public.get_setting_int('admin_dev_addon_seconds', 0), 0);

  select coalesce(jsonb_agg(team_obj order by team_name), '[]'::jsonb)
  into v_teams
  from (
    select
      t.name as team_name,
      jsonb_build_object(
        'team_id',        t.id,
        'team_name',      t.name,
        'dq_at',          t.dq_at,
        'captain_name',   cap.name,
        'captain_usn',    upper(split_part(coalesce(cap.email, ''), '@', 1)),
        'members',        coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'name',       m.name,
              'usn',        upper(split_part(coalesce(m.email, ''), '@', 1)),
              'is_captain', m.id = t.captain_id
            ) order by m.created_at
          )
          from public.members m
          where m.team_id = t.id
        ), '[]'::jsonb),
        'member_count',   (select count(*) from public.members m where m.team_id = t.id),
        'registered_at',  t.created_at,
        'balance',        coalesce(w.balance, 0),
        'eliminated',     public.team_is_eliminated(t.id),
        'qualified',      (agg.won_count >= 1),
        'elimination_reason', (
          select reason from public.team_eliminations
          where team_id = t.id and restored_at is null
          order by eliminated_at desc limit 1
        ),
        'total_spent',    coalesce((
          select sum(-wt.amount)
          from public.wallet_transactions wt
          where wt.team_id = t.id and wt.tx_type = 'win_deduction'
        ), 0),
        'problems',       coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'slot_id',         s.id,
              'question_number', s.question_number,
              'round',           s.round,
              'difficulty',      tp.level,
              'topic_title',     tp.title,
              'winning_bid',     s.current_bid,
              'status',          s.status,
              'sold_at',         s.sold_at,
              'base_dev_seconds',  v_base,
              'bonus_dev_seconds', coalesce((
                select sum(b.bonus_seconds)
                from public.bonus_transactions b
                where b.slot_id = s.id and b.team_id = t.id
              ), 0),
              'total_dev_seconds', v_base
                + coalesce(t.dev_addon_seconds, v_admin_addon)
                + coalesce((
                    select sum(b.bonus_seconds)
                    from public.bonus_transactions b
                    where b.slot_id = s.id and b.team_id = t.id
                  ), 0)
            ) order by s.round, s.question_number nulls last, s.id
          )
          from public.slots s
          join public.topics tp on tp.id = s.topic_id
          where s.winner_team_id = t.id and s.status = 'sold'
        ), '[]'::jsonb),
        'won_count',                agg.won_count,
        -- NULL means this team inherits the global admin add-on.
        'dev_addon_seconds',        t.dev_addon_seconds,
        'admin_addon_dev_seconds',  v_admin_addon,
        -- Effective add-on only (bonus time is reported separately below).
        'total_addon_dev_seconds',  coalesce(t.dev_addon_seconds, v_admin_addon),
        'total_base_dev_seconds',   v_base,
        'total_bonus_dev_seconds',  agg.bonus_dev_seconds,
        'total_dev_seconds',        v_base
          + coalesce(t.dev_addon_seconds, v_admin_addon)
          + agg.bonus_dev_seconds
      ) as team_obj
    from public.teams t
    left join public.wallets w on w.team_id = t.id
    left join lateral (
      select m.*
      from public.members m
      where m.team_id = t.id
      order by (m.id = t.captain_id) desc, m.created_at asc
      limit 1
    ) cap on true
    left join lateral (
      select
        count(*) as won_count,
        coalesce(sum((
          select coalesce(sum(b.bonus_seconds), 0)
          from public.bonus_transactions b
          where b.slot_id = s.id and b.team_id = t.id
        )), 0) as bonus_dev_seconds
      from public.slots s
      where s.winner_team_id = t.id and s.status = 'sold'
    ) agg on true
  ) q;

  return jsonb_build_object(
    'teams',                    coalesce(v_teams, '[]'::jsonb),
    'base_dev_seconds',          v_base,
    'admin_dev_addon_seconds',   v_admin_addon,
    'server_time',               clock_timestamp()
  );
end;
$$;

revoke all on function public.get_bidding_results() from public;
grant execute on function public.get_bidding_results() to authenticated, service_role;


-- ─────────────────────────────────────────────────────────────
-- 3. get_live_auction_state — qualified means won_count >= 1
-- ─────────────────────────────────────────────────────────────
create or replace function public.get_live_auction_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session   public.auction_sessions%rowtype;
  v_slot      public.slots%rowtype;
  v_topic     public.topics%rowtype;
  v_leader    text;
  v_winner    text;
  v_teams     jsonb;
  v_bids      jsonb;
  v_settings  jsonb;
  v_events    jsonb;
  v_elims     jsonb;
  v_prog      jsonb;
  v_has_slot  boolean := false;
  v_min_bid   integer := 10;
  v_min_raise integer := 5;
begin
  -- ── 0. Settle any expired item first ────────────────────────
  perform public.settle_expired_slots();

  -- ── 0b. Tick the automatic slot progression ─────────────────
  -- Backend-authoritative 5-second advance: this keeps the
  -- progression moving for every reader (admin, participants,
  -- projector) even though no frontend timer is trusted as the
  -- source of truth. Never allowed to break the state read.
  begin
    perform public.auto_advance_auction_if_scheduled();
  exception when others then
    begin
      insert into public.audit_log (action, entity_type, details)
      values (
        'auto_advance_failed', 'auction',
        jsonb_build_object('via', 'get_live_auction_state', 'error', sqlerrm, 'server_time', clock_timestamp())
      );
    exception when others then
      null;
    end;
  end;

  v_min_bid   := greatest(public.get_setting_int('min_bid', 10), 1);
  v_min_raise := greatest(public.get_setting_int('min_raise', 5), 1);

  -- Progression snapshot: a pending transition wins, then the most
  -- recently touched round sequence.
  select jsonb_build_object(
           'active',                  p.auto_active,
           'round',                   p.round,
           'transition_pending',      p.transition_pending,
           'scheduled_transition_at', p.scheduled_transition_at,
           'round_complete',          p.round_complete,
           'message',                 p.message
         )
  into   v_prog
  from   public.auction_slot_progressions p
  order  by (case when p.transition_pending then 0
                  when p.auto_active then 1
                  else 2 end),
           p.updated_at desc
  limit  1;

  v_prog := coalesce(v_prog, jsonb_build_object(
    'active', false,
    'round', null,
    'transition_pending', false,
    'scheduled_transition_at', null,
    'round_complete', false,
    'message', null
  ));

  select * into v_session from public.get_active_session() limit 1;

  -- Find the active open slot
  select s.* into v_slot
  from public.slots s
  where s.status = 'open'
  order by s.round, s.question_number nulls last, s.id
  limit 1;
  v_has_slot := found;

  if not v_has_slot and v_session.active_slot_id is not null then
    select s.* into v_slot from public.slots s where s.id = v_session.active_slot_id;
    v_has_slot := found;
  end if;

  if v_has_slot and v_slot.topic_id is not null then
    select t.* into v_topic from public.topics t where t.id = v_slot.topic_id;
  end if;

  if v_has_slot and v_slot.leader_team_id is not null then
    select t.name into v_leader from public.teams t where t.id = v_slot.leader_team_id;
  end if;

  if v_has_slot and v_slot.winner_team_id is not null then
    select t.name into v_winner from public.teams t where t.id = v_slot.winner_team_id;
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id',         b.id,
             'slot_id',    b.slot_id,
             'team_id',    b.team_id,
             'team_name',  coalesce(t.name, 'Unknown team'),
             'amount',     b.amount,
             'server_time', b.server_time
           ) order by b.server_time desc
         ), '[]'::jsonb)
  into v_bids
  from public.bids b
  left join public.teams t on t.id = b.team_id
  where v_has_slot and b.slot_id = v_slot.id;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id',              t.id,
             'name',            t.name,
             'character_index', t.character_index,
             'balance',         coalesce(w.balance, 0),
             'eliminated',      public.team_is_eliminated(t.id),
             'current_bid',     coalesce(lb.amount, 0),
             'won_count',       coalesce(wq.cnt, 0),
             'qualified',       (coalesce(wq.cnt, 0) >= 1),
             'needs_questions', (coalesce(wq.cnt, 0) < 2)
           ) order by t.name
         ), '[]'::jsonb)
  into v_teams
  from public.teams t
  left join public.wallets w on w.team_id = t.id
  left join lateral (
    select count(*) as cnt
    from public.slots s
    where s.winner_team_id = t.id and s.status = 'sold'
  ) wq on true
  left join lateral (
    select max(b.amount) as amount
    from public.bids b
    where b.team_id = t.id and v_has_slot and b.slot_id = v_slot.id
  ) lb on true;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  into v_settings
  from public.settings
  where key in ('min_bid','min_raise','opening_window_seconds','timer_extension_seconds',
                'bonus_time_seconds','solving_timer_seconds','starting_wallet_balance',
                'bonus_points_rate');

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id',               e.id,
             'event_type',       e.event_type,
             'slot_id',          e.slot_id,
             'team_id',          e.team_id,
             'payload',          e.payload,
             'timer_ends_at',    e.timer_ends_at,
             'timer_status',     e.timer_status,
             'server_timestamp', e.server_timestamp
           ) order by e.server_timestamp desc
         ), '[]'::jsonb)
  into v_events
  from (
    select * from public.auction_events
    order by server_timestamp desc
    limit 40
  ) e;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'team_id',       el.team_id,
             'team_name',     t.name,
             'rule',          el.rule,
             'reason',        el.reason,
             'eliminated_at', el.eliminated_at
           ) order by el.eliminated_at desc
         ), '[]'::jsonb)
  into v_elims
  from public.team_eliminations el
  join public.teams t on t.id = el.team_id
  where el.restored_at is null;

  return jsonb_build_object(
    'server_time', clock_timestamp(),
    'total_items',  (select count(*) from public.slots),
    'items_sold',   (select count(*) from public.slots where status = 'sold'),
    'items_unsold', (select count(*) from public.slots where status in ('skipped', 'pending') and not exists (select 1 from public.slots k where k.topic_id = public.slots.topic_id and k.status = 'sold')),
    'items_open',   (select count(*) from public.slots where status = 'open'),
    'session', case when v_session.id is null then null else jsonb_build_object(
      'id',         v_session.id,
      'status',     v_session.status,
      'round',      v_session.round,
      'is_paused',  v_session.is_paused,
      'timer_status', v_session.timer_status,
      'timer_ends_at', v_session.timer_ends_at,
      'paused_remaining_seconds', v_session.paused_remaining_seconds,
      'total_bonus_seconds', v_session.total_bonus_seconds,
      'total_manual_extension_seconds', v_session.total_manual_extension_seconds,
      'active_slot_id', v_session.active_slot_id
    ) end,
    'active_slot', case when v_slot.id is null then null else jsonb_build_object(
      'id',           v_slot.id,
      'status',       v_slot.status,
      'round',        v_slot.round,
      'current_bid',  v_slot.current_bid,
      'min_bid',      v_slot.min_bid,
      'min_next_bid', case when v_slot.leader_team_id is null
                            then greatest(coalesce(v_slot.min_bid, 0), v_min_bid)
                            else v_slot.current_bid + v_min_raise end,
      'leader_team_id', v_slot.leader_team_id,
      'leader_team_name', v_leader,
      'winner_team_id', v_slot.winner_team_id,
      'winner_team_name', v_winner,
      'end_time',     v_slot.end_time,
      'timer_status', v_slot.timer_status,
      'paused_remaining_seconds', v_slot.paused_remaining_seconds,
      'question_number', v_slot.question_number,
      'topic', case when v_topic.id is null then null else jsonb_build_object(
        'id',          v_topic.id,
        'level',       v_topic.level,
        'title',       v_topic.title,
        'description', v_topic.description,
        'criterion',   v_topic.criterion
      ) end
    ) end,
    'bids',            coalesce(v_bids, '[]'::jsonb),
    'teams',           coalesce(v_teams, '[]'::jsonb),
    'settings',        coalesce(v_settings, '{}'::jsonb),
    'events',          coalesce(v_events, '[]'::jsonb),
    'eliminations',    coalesce(v_elims, '[]'::jsonb),
    'auto_progression', v_prog
  );
end;
$$;

revoke all on function public.get_live_auction_state() from public;
grant execute on function public.get_live_auction_state() to authenticated, anon, service_role;


-- ─────────────────────────────────────────────────────────────
-- 4. Data repair — reinstate teams eliminated under the old rule
-- ─────────────────────────────────────────────────────────────
-- If Round 3 was already finalized with the previous "2 required"
-- rule, teams holding exactly 1 problem statement may already have
-- an active elimination row. Those teams now qualify, so restore them.
-- Only 'no_selection' eliminations (the qualification rule) are
-- touched; manual/other eliminations are left intact.
do $$
declare
  v_restored integer := 0;
begin
  with reinstated as (
    update public.team_eliminations e
       set restored_at  = clock_timestamp(),
           restored_by  = null,
           restore_note = 'Migration 044: at least 1 problem statement now qualifies'
     where e.restored_at is null
       and e.rule = 'no_selection'
       and exists (
         select 1
         from public.slots s
         where s.winner_team_id = e.team_id
           and s.status = 'sold'
       )
     returning e.team_id
  )
  select count(*) into v_restored from reinstated;

  if v_restored > 0 then
    insert into public.audit_log (actor_id, actor_team_id, action, entity_type, entity_id, details)
    values (
      null, null, 'qualification_rule_migrated', 'contest', null,
      jsonb_build_object(
        'restored_teams', v_restored,
        'note', 'Teams holding >= 1 won problem statement were reinstated after the qualification rule change'
      )
    );
  end if;
end;
$$;


notify pgrst, 'reload schema';