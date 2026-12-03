-- Fix column "setting" does not exist in advance_auction() and
-- complete_next_auction_transition() (introduced in 015_auction_engine.sql).
-- public.settings has columns (key text primary key, value jsonb not null).

create or replace function public.advance_auction()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session      public.auction_sessions%rowtype;
  v_open         public.slots%rowtype;
  v_next         public.slots%rowtype;
  v_advancing    boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Admin access required to advance the auction';
  end if;

  -- Concurrency guard: prevent duplicate advances from double-click,
  -- multiple admin devices, realtime reconnect, or page refresh.
  select coalesce(nullif(s.value #>> '{}', '')::boolean, false)
  into v_advancing
  from public.settings s
  where s.key = 'auction_advancing';

  if coalesce(v_advancing, false) then
    raise exception 'An auction advance is already in progress. Please wait for it to complete.';
  end if;

  -- Mark the advance as in progress.
  insert into public.settings (key, value)
  values ('auction_advancing', 'true'::jsonb)
  on conflict (key) do update set value = 'true'::jsonb;

  select * into v_session from public.get_active_session() limit 1;
  if not found then
    insert into public.settings (key, value)
    values ('auction_advancing', 'false'::jsonb)
    on conflict (key) do update set value = 'false'::jsonb;
    raise exception 'No active auction session. Start the auction first.';
  end if;

  -- Close the running item, if any.
  select * into v_open
  from public.slots s
  where s.status = 'open'
  order by s.round, s.question_number nulls last, s.id
  limit 1
  for update;

  if found then
    perform public.close_slot(v_open.id);
  end if;

  -- Set the time when the next slot may be opened (3-second delay).
  insert into public.settings (key, value)
  values ('next_auction_open_at', to_jsonb((clock_timestamp() + make_interval(secs => 3))::text))
  on conflict (key) do update
    set value = to_jsonb((clock_timestamp() + make_interval(secs => 3))::text);

  -- Pick the next pending item.
  select * into v_next
  from public.slots s
  where s.status = 'pending'
    and s.round = v_session.round
    and not exists (
      select 1 from public.slots k
      where k.topic_id = s.topic_id and k.status = 'sold'
    )
  order by s.round, s.question_number nulls last, s.id
  limit 1
  for update;

  if not found then
    -- No more slots for this round; mark session completed.
    update public.auction_sessions
    set status = 'completed', ended_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = v_session.id;

    -- Clear the advance guard and transition timestamp.
    insert into public.settings (key, value)
    values ('auction_advancing', 'false'::jsonb)
    on conflict (key) do update set value = 'false'::jsonb;

    insert into public.settings (key, value)
    values ('next_auction_open_at', 'null'::jsonb)
    on conflict (key) do update set value = 'null'::jsonb;

    return jsonb_build_object(
      'success',        true,
      'session_id',     v_session.id,
      'session_status', 'completed',
      'message',        'No further auction items remain for this round.'
    );
  end if;

  -- Do NOT open the next slot immediately. Instead, record the transition
  -- timestamp and return success. The caller should check
  -- complete_next_auction_transition after the delay.
  perform public.select_auction_question(v_next.id);

  return jsonb_build_object(
    'success',        true,
    'session_id',     v_session.id,
    'next_slot_id',   v_next.id,
    'session_status', 'advancing',
    'message',        'Advance initiated. Next slot will open automatically after a 3-second delay.'
  );
end;
$$;

create or replace function public.complete_next_auction_transition()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now               timestamptz;
  v_open_at           timestamptz;
  v_should_transition boolean;
  v_session           public.auction_sessions%rowtype;
  v_next              public.slots%rowtype;
begin
  -- Check whether the delay has elapsed.
  select nullif(s.value #>> '{}', '')::timestamptz
  into v_open_at
  from public.settings s
  where s.key = 'next_auction_open_at';

  v_now := clock_timestamp();
  v_should_transition := v_open_at is not null and v_open_at <= v_now;

  if not v_should_transition then
    return jsonb_build_object(
      'success',        true,
      'session_status', 'advancing',
      'message',        'Delay still active — next slot will open shortly.'
    );
  end if;

  -- Fetch the active session.
  select * into v_session from public.get_active_session() limit 1;
  if not found then
    insert into public.settings (key, value)
    values ('next_auction_open_at', 'null'::jsonb)
    on conflict (key) do update set value = 'null'::jsonb;

    insert into public.settings (key, value)
    values ('auction_advancing', 'false'::jsonb)
    on conflict (key) do update set value = 'false'::jsonb;

    return jsonb_build_object(
      'success', true,
      'message', 'No active auction session.'
    );
  end if;

  -- Find the next pending slot in the current round.
  select * into v_next
  from public.slots s
  where s.status = 'pending'
    and s.round = v_session.round
    and not exists (
      select 1 from public.slots k
      where k.topic_id = s.topic_id and k.status = 'sold'
    )
  order by s.round, s.question_number nulls last, s.id
  limit 1
  for update;

  if not found then
    update public.auction_sessions
    set status = 'completed', ended_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = v_session.id;

    insert into public.settings (key, value)
    values ('next_auction_open_at', 'null'::jsonb)
    on conflict (key) do update set value = 'null'::jsonb;

    insert into public.settings (key, value)
    values ('auction_advancing', 'false'::jsonb)
    on conflict (key) do update set value = 'false'::jsonb;

    return jsonb_build_object(
      'success',        true,
      'session_id',     v_session.id,
      'session_status', 'completed',
      'message',        'No further auction items remain for this round.'
    );
  end if;

  -- Open the next slot for bidding.
  perform public.open_bidding(v_next.id);

  -- Clear the transition state.
  insert into public.settings (key, value)
  values ('next_auction_open_at', 'null'::jsonb)
  on conflict (key) do update set value = 'null'::jsonb;

  insert into public.settings (key, value)
  values ('auction_advancing', 'false'::jsonb)
  on conflict (key) do update set value = 'false'::jsonb;

  return jsonb_build_object(
    'success',        true,
    'session_id',     v_session.id,
    'next_slot_id',   v_next.id,
    'session_status', 'bidding_open',
    'message',        'Next auction slot opened automatically after delay.'
  );
end;
$$;

revoke all on function public.advance_auction() from public;
grant execute on function public.advance_auction() to authenticated;

revoke all on function public.complete_next_auction_transition() from public;
grant execute on function public.complete_next_auction_transition() to authenticated;
