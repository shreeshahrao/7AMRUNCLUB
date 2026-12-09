-- A run could be overbooked when several runners submitted at the same moment near its
-- limit: "registrations: runner creates own" checks event_full() and then inserts, and two
-- inserts that check at once both see a free spot (neither sees the other's row yet).
--
-- This trigger makes sign-ups for the same run take turns: it holds a lock for that run
-- until the insert commits, then counts again, so the count always includes every runner
-- who got in before. A second runner waiting on the lock is refused once the run is full.
-- The refusal uses the same error as the policy (42501), so the site shows "Sold out" as before.
--
-- Invites are left alone: an unused personal invite lets its runner in even when full.
-- Safe to re-run.

create or replace function public.enforce_run_capacity()
returns trigger
language plpgsql
volatile -- each statement below takes a fresh snapshot, so it sees rows committed while waiting
security definer
set search_path = public
as $$
declare
  cap int;
begin
  if new.invite_id is not null or new.status = 'rejected' then
    return new;
  end if;

  -- One sign-up at a time per run; released when this transaction ends.
  perform pg_advisory_xact_lock(hashtextextended('run-capacity:' || new.event_id::text, 0));

  select e.max_runners into cap from public.events e where e.id = new.event_id;
  if cap is not null and (
    select count(*) from public.registrations r
    where r.event_id = new.event_id and r.status <> 'rejected'
  ) >= cap then
    raise exception 'run is full' using errcode = '42501';
  end if;
  return new;
end
$$;

drop trigger if exists registrations_enforce_capacity on public.registrations;
create trigger registrations_enforce_capacity
  before insert on public.registrations
  for each row execute function public.enforce_run_capacity();
