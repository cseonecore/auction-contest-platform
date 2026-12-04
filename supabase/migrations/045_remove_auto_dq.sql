-- ═══════════════════════════════════════════════════════════════════
-- 045 · Remove automatic disqualification & deadline lockout
-- ═══════════════════════════════════════════════════════════════════
-- Teams are no longer automatically disqualified if they do not submit
-- before the deadline / final 20 minutes of development time.
-- Submissions are instead closed manually by the admin via the
-- "Disable Submission" control (submissions_enabled).
-- ═══════════════════════════════════════════════════════════════════

-- Clear any previously auto-applied DQ timestamps.
update public.teams
set dq_at = null
where dq_at is not null;

-- Make apply_dq_statuses() a no-op so no team is ever auto-disqualified.
create or replace function public.apply_dq_statuses()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  return 0;
end;
$$;

revoke all on function public.apply_dq_statuses() from public;
grant execute on function public.apply_dq_statuses() to authenticated, service_role;

comment on function public.apply_dq_statuses() is
  'No-op: automatic disqualification on missed submission deadline has been removed.';

-- Update get_team_dev_status() so it does not auto-apply DQ, never marks
-- dq_pending, and keeps submission_window_open true once the final 20-minute
-- mark is reached (until the admin manually disables submissions).
create or replace function public.get_team_dev_status(p_team_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_started_ms      bigint;
  v_paused_at_ms    bigint;
  v_paused_total_ms bigint;
  v_paused          boolean;
  v_total           integer;
  v_remaining       integer;
  v_deadline        timestamptz;
  v_opens_at        timestamptz;
  v_status          text;
  v_has_sub         boolean;
  v_window_open     boolean;
  v_dq_at           timestamptz;
  v_server_time     timestamptz;
  v_now_ms          bigint;
  v_active_pause_ms bigint;
  v_deadline_ms     bigint;
begin
  v_total := public.get_team_dev_duration_seconds(p_team_id);
  v_started_ms := public.get_setting_bigint('dev_timer_started_at', 0);
  v_paused_at_ms := public.get_setting_bigint('dev_timer_paused_at', 0);
  v_paused_total_ms := greatest(public.get_setting_bigint('dev_timer_paused_total_ms', 0), 0);
  v_paused := v_paused_at_ms > 0;
  v_server_time := clock_timestamp();
  v_now_ms := floor(extract(epoch from v_server_time) * 1000)::bigint;

  if v_started_ms <= 0 then
    v_status := 'not_started';
    v_remaining := 0;
    v_deadline := null;
  else
    v_active_pause_ms := case when v_paused then greatest(0::bigint, v_now_ms - v_paused_at_ms) else 0::bigint end;
    v_deadline_ms := v_started_ms + (v_total::bigint * 1000) + v_paused_total_ms + v_active_pause_ms;
    v_deadline := to_timestamp(v_deadline_ms / 1000.0);
    v_remaining := greatest(0, floor((v_deadline_ms - v_now_ms) / 1000.0))::integer;
    if v_remaining = 0 then
      v_status := 'finished';
    elsif v_paused then
      v_status := 'paused';
    else
      v_status := 'running';
    end if;
  end if;

  v_opens_at := case when v_deadline is not null then v_deadline - interval '20 minutes' else null end;

  select exists(select 1 from public.submissions s where s.team_id = p_team_id) into v_has_sub;
  select t.dq_at into v_dq_at from public.teams t where t.id = p_team_id;

  -- Once the final 20-minute window opens, keep submission_window_open = true
  -- even after v_deadline passes; the admin manually disables submissions.
  v_window_open := v_deadline is not null
    and not v_paused
    and v_dq_at is null
    and v_opens_at is not null
    and v_server_time >= v_opens_at;

  return jsonb_build_object(
    'team_id', p_team_id,
    'dev_timer_started_at_ms', nullif(v_started_ms, 0),
    'dev_timer_paused_at_ms', nullif(v_paused_at_ms, 0),
    'dev_addon_seconds', (
      select coalesce(t.dev_addon_seconds, public.get_setting_int('admin_dev_addon_seconds', 0))
      from public.teams t
      where t.id = p_team_id
    ),
    'dev_timer_total_seconds', v_total,
    'dev_timer_remaining_seconds', v_remaining,
    'dev_timer_status', v_status,
    'dev_deadline', v_deadline,
    'submission_opens_at', v_opens_at,
    'dq_at', v_dq_at,
    'dq_pending', false,
    'has_submission', v_has_sub,
    'submission_window_open', v_window_open,
    'server_time', v_server_time
  );
end;
$$;

revoke all on function public.get_team_dev_status(uuid) from public;
grant execute on function public.get_team_dev_status(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
