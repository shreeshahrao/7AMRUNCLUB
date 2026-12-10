-- Profile → Past events says "You missed out" only for a run where attendance was actually taken
-- (an admin scanned check-in QRs). Runners can't read other runners' rows, so this tells them,
-- for the runs they pass in, which ones had at least one check-in: run ids only, no names or counts.
-- Safe to re-run.

create or replace function public.attendance_taken(p_events uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct r.event_id
  from public.registrations r
  where r.event_id = any (p_events) and r.attended_at is not null
$$;

revoke all on function public.attendance_taken(uuid[]) from public, anon;
grant execute on function public.attendance_taken(uuid[]) to authenticated;

notify pgrst, 'reload schema';
