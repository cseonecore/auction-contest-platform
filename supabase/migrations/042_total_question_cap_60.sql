-- Migration 042: Raise the auction problem-statement inventory cap from 50
-- (Round 1: 10, Round 2: 10, Round 3: 30) to a single total of 60.
--
-- The per-round caps are removed: the only limit is now the total number of
-- problem statements, so any split across rounds is allowed as long as the
-- auction does not exceed 60 topics.

create or replace function public.enforce_topic_round_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max   integer := 60;
  v_count integer;
begin
  if new.round is null or new.round not in (1, 2, 3) then
    raise exception 'Invalid round %', new.round;
  end if;

  -- Allow idempotent re-inserts of an already-existing topic (e.g. when
  -- re-running seed migrations) without tripping the total cap.
  if exists (select 1 from public.topics t where t.id = new.id) then
    return new;
  end if;

  select count(*) into v_count
  from public.topics t;

  if v_count >= v_max then
    raise exception
      'Auction already has %/% problem statements. Cannot add more.',
      v_count, v_max;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_topic_round_limits on public.topics;
create trigger trg_topic_round_limits
  before insert on public.topics
  for each row execute function public.enforce_topic_round_limits();
