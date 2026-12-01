-- Migration 041: Add persisted `round` to topics (questions), update
-- create_auction_topic to accept an explicit round, remove seeded
-- placeholder questions, and enforce strict per-round question limits
-- (Round 1: 10, Round 2: 10, Round 3: 30; total 50).

-- ─────────────────────────────────────────────────────────────
-- 1. Persisted round on topics (questions)
-- ─────────────────────────────────────────────────────────────
alter table public.topics
  add column if not exists round integer;

-- Backfill round from existing level-based convention for any rows that
-- predate this column (easy -> 1, hard -> 2).
update public.topics
set round = case when level = 'easy' then 1 else 2 end
where round is null;

alter table public.topics
  alter column round set not null,
  alter column round set default 1;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'topics_round_check'
  ) then
    alter table public.topics
      add constraint topics_round_check check (round in (1, 2, 3));
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 2. Remove ALL existing questions (topics + slots) for a clean slate.
--    Teams, registrations, wallets, settings, and audit history
--    are untouched. Only topics and their auction slots are cleared
--    so you can upload your final question set from scratch.
-- ─────────────────────────────────────────────────────────────
delete from public.slots;
delete from public.topics;

-- ─────────────────────────────────────────────────────────────
-- 3. Inventory enforcement: max questions per round.
--    Round 1: 10, Round 2: 10, Round 3: 30 (total 50).
--    Trigger fires before any insert on public.topics and rejects
--    inserts that would exceed the round's limit.
-- ─────────────────────────────────────────────────────────────
create or replace function public.enforce_topic_round_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round integer := new.round;
  v_max   integer;
  v_count integer;
begin
  case v_round
    when 1 then v_max := 10;
    when 2 then v_max := 10;
    when 3 then v_max := 30;
    else
      raise exception 'Invalid round %', v_round;
  end case;

  -- Allow idempotent re-inserts of an already-existing topic (e.g. when
  -- re-running seed migrations) without tripping the per-round cap.
  if exists (select 1 from public.topics t where t.id = new.id) then
    return new;
  end if;

  select count(*) into v_count
  from public.topics t
  where t.round = v_round;

  if v_count >= v_max then
    raise exception
      'Round % already has %/% questions. Cannot add more questions to this round.',
      v_round, v_count, v_max;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_topic_round_limits on public.topics;
create trigger trg_topic_round_limits
  before insert on public.topics
  for each row execute function public.enforce_topic_round_limits();

-- ─────────────────────────────────────────────────────────────
-- 4. Update create_auction_topic to persist an explicit round.
--    The trigger above enforces per-round limits on new topic inserts.
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_auction_topic(
  p_title        text,
  p_description  text,
  p_level        text,
  p_starting_bid integer default null,
  p_criterion    jsonb default null,
  p_slots_count  integer default 1,
  p_round        integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_topic_id uuid;
  v_round    integer;
  v_slot_id  uuid;
  v_min_bid  integer;
  v_qnum     integer;
  v_has_sold boolean;
  v_has_active boolean;
begin
  if not public.is_admin() then
    raise exception 'Admin access required to create auction topics';
  end if;

  if p_title is null or trim(p_title) = '' then
    raise exception 'Topic title is required';
  end if;

  if p_level not in ('easy', 'hard') then
    raise exception 'Topic level must be either easy or hard';
  end if;

  v_min_bid := coalesce(
    p_starting_bid,
    greatest(public.get_setting_int('min_bid', 10), 1)
  );

  if v_min_bid <= 0 then
    raise exception 'Starting bid must be a positive integer';
  end if;

  if p_round is null then
    v_round := case when p_level = 'easy' then 1 else 2 end;
  else
    if p_round not in (1, 2, 3) then
      raise exception 'Round must be 1, 2, or 3';
    end if;
    v_round := p_round;
  end if;

  select t.id into v_topic_id
  from public.topics t
  where lower(t.title) = lower(trim(p_title))
  limit 1;

  if v_topic_id is not null then
    select exists (
      select 1 from public.slots s
      where s.topic_id = v_topic_id and s.status = 'sold'
    ) into v_has_sold;

    select exists (
      select 1 from public.slots s
      where s.topic_id = v_topic_id and s.status in ('pending', 'open')
    ) into v_has_active;

    if v_has_sold then
      raise exception
        'Problem statement "%" has already been sold and cannot be auctioned again.',
        trim(p_title);
    end if;

    if v_has_active then
      raise exception
        'A topic with title "%" already exists in the auction queue.',
        trim(p_title);
    end if;
  else
    begin
      insert into public.topics (level, title, description, criterion, round)
      values (p_level, trim(p_title), nullif(trim(p_description), ''), p_criterion, v_round)
      returning id into v_topic_id;
    exception
      when unique_violation then
        raise exception 'A topic with title "%" already exists', trim(p_title);
    end;
  end if;

  -- keep topic.round in sync
  update public.topics set round = v_round where id = v_topic_id;

  select coalesce(max(s.question_number), 0) + 1
  into   v_qnum
  from   public.slots s
  where s.round = v_round;

  begin
    insert into public.slots (topic_id, round, status, current_bid, min_bid, question_number)
    values (v_topic_id, v_round, 'pending', 0, v_min_bid, v_qnum)
    returning id into v_slot_id;
  exception
    when check_violation or unique_violation then
      raise exception
        'Only one auction item may exist per problem statement.';
  end;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(), 'topic_created', 'topic', v_topic_id,
    jsonb_build_object(
      'title',        trim(p_title),
      'level',        p_level,
      'round',        v_round,
      'starting_bid', v_min_bid,
      'question_number', v_qnum,
      'slots_count',  1
    )
  );

  return jsonb_build_object(
    'success',      true,
    'topic_id',     v_topic_id,
    'title',        trim(p_title),
    'level',        p_level,
    'round',        v_round,
    'starting_bid', v_min_bid,
    'question_number', v_qnum,
    'slots',        jsonb_build_array(
                      jsonb_build_object('slot_id', v_slot_id, 'round', v_round)
                    ),
    'server_time',  clock_timestamp()
  );
end;
$$;

revoke all on function public.create_auction_topic(text, text, text, integer, jsonb, integer, integer) from public;
grant execute on function public.create_auction_topic(text, text, text, integer, jsonb, integer, integer) to authenticated;