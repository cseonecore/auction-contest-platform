-- ═══════════════════════════════════════════════════════════════════
-- 044 · Manual problem statement assignment & unassignment for admins
-- ═══════════════════════════════════════════════════════════════════
-- Allows admins to manually assign an available (pending/skipped/unsold)
-- problem slot to a team from the Bidding Results console, deducting the
-- chosen bid amount (defaulting to the slot's min_bid/starting_bid) from
-- the team's wallet, and to unassign a sold slot if needed (refunding
-- the deducted amount).
--
-- Also updates get_bidding_results() so total_spent nets out refunds
-- linked to a slot_id (from manual unassignment).
-- ═══════════════════════════════════════════════════════════════════

create or replace function public.manual_assign_slot(
  p_team_id    uuid,
  p_slot_id    uuid,
  p_bid_amount integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot   public.slots%rowtype;
  v_team   record;
  v_bid    integer;
  v_topic  text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required to manually assign problem statements';
  end if;

  if p_team_id is null or p_slot_id is null then
    raise exception 'Team ID and Slot ID are required';
  end if;

  select id, name into v_team
  from public.teams
  where id = p_team_id;

  if not found then
    raise exception 'Team not found';
  end if;

  select * into v_slot
  from public.slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Problem slot not found';
  end if;

  if v_slot.status not in ('pending', 'skipped', 'unsold') then
    raise exception 'Problem statement is not available for assignment (current status: %)', v_slot.status;
  end if;

  select title into v_topic
  from public.topics
  where id = v_slot.topic_id;

  v_bid := coalesce(p_bid_amount, v_slot.min_bid, 0);

  if v_bid < 0 then
    raise exception 'Bid amount cannot be negative';
  end if;

  if v_bid > 0 then
    perform public.apply_wallet_transaction(
      p_team_id,
      'win_deduction',
      -v_bid,
      p_slot_id,
      null,
      auth.uid(),
      'Manual admin problem assignment',
      jsonb_build_object(
        'round', v_slot.round,
        'topic_id', v_slot.topic_id,
        'topic_title', v_topic,
        'manual', true
      )
    );
  end if;

  update public.slots
  set status = 'sold',
      winner_team_id = p_team_id,
      leader_team_id = p_team_id,
      current_bid = v_bid,
      sold_at = now()
  where id = p_slot_id;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'manual_assign_slot',
    'slot',
    p_slot_id,
    jsonb_build_object(
      'team_id', p_team_id,
      'team_name', v_team.name,
      'topic_id', v_slot.topic_id,
      'topic_title', v_topic,
      'round', v_slot.round,
      'bid_amount', v_bid
    )
  );

  return jsonb_build_object(
    'success', true,
    'slot_id', p_slot_id,
    'team_id', p_team_id,
    'bid_amount', v_bid,
    'topic_title', v_topic,
    'server_time', clock_timestamp()
  );
end;
$$;

revoke all on function public.manual_assign_slot(uuid, uuid, integer) from public;
grant execute on function public.manual_assign_slot(uuid, uuid, integer) to authenticated, service_role;

comment on function public.manual_assign_slot(uuid, uuid, integer) is
  'Admin-only: manually assigns an available problem slot to a team and deducts the specified points (defaulting to min_bid).';


create or replace function public.manual_unassign_slot(
  p_slot_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot    public.slots%rowtype;
  v_refund  integer;
  v_team_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required to unassign problem statements';
  end if;

  if p_slot_id is null then
    raise exception 'Slot ID is required';
  end if;

  select * into v_slot
  from public.slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Problem slot not found';
  end if;

  if v_slot.status <> 'sold' or v_slot.winner_team_id is null then
    raise exception 'This problem statement is not currently assigned to any team';
  end if;

  if exists (select 1 from public.submissions s where s.slot_id = p_slot_id) then
    raise exception 'Cannot unassign a problem statement that already has a team submission';
  end if;

  v_team_id := v_slot.winner_team_id;
  v_refund := greatest(coalesce(v_slot.current_bid, 0), 0);

  if v_refund > 0 then
    perform public.apply_wallet_transaction(
      v_team_id,
      'refund',
      v_refund,
      p_slot_id,
      null,
      auth.uid(),
      'Manual admin problem unassignment refund',
      jsonb_build_object(
        'round', v_slot.round,
        'topic_id', v_slot.topic_id,
        'manual', true
      )
    );
  end if;

  update public.slots
  set status = 'pending',
      winner_team_id = null,
      leader_team_id = null,
      current_bid = 0,
      sold_at = null
  where id = p_slot_id;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'manual_unassign_slot',
    'slot',
    p_slot_id,
    jsonb_build_object(
      'team_id', v_team_id,
      'topic_id', v_slot.topic_id,
      'round', v_slot.round,
      'refunded_amount', v_refund
    )
  );

  return jsonb_build_object(
    'success', true,
    'slot_id', p_slot_id,
    'team_id', v_team_id,
    'refunded_amount', v_refund,
    'server_time', clock_timestamp()
  );
end;
$$;

revoke all on function public.manual_unassign_slot(uuid) from public;
grant execute on function public.manual_unassign_slot(uuid) to authenticated, service_role;

comment on function public.manual_unassign_slot(uuid) is
  'Admin-only: unassigns a sold problem slot back to pending and refunds its winning bid.';


-- Update get_bidding_results() so slot-linked refunds net out win_deductions in total_spent.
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
        'qualified',      (agg.won_count >= 2),
        'elimination_reason', (
          select reason from public.team_eliminations
          where team_id = t.id and restored_at is null
          order by eliminated_at desc limit 1
        ),
        'total_spent',    greatest(0, coalesce((
          select sum(
            case
              when wt.tx_type = 'win_deduction' then -wt.amount
              when wt.tx_type = 'refund' and wt.slot_id is not null then -wt.amount
              else 0
            end
          )
          from public.wallet_transactions wt
          where wt.team_id = t.id
            and wt.tx_type in ('win_deduction', 'refund')
        ), 0)),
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
        'dev_addon_seconds',        t.dev_addon_seconds,
        'admin_addon_dev_seconds',  v_admin_addon,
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

notify pgrst, 'reload schema';
