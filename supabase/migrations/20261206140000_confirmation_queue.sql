-- Confirmation emails go out one at a time, at least 5 seconds apart, instead of all at once.
-- Verifying a registration now only queues it (verified + confirmation_sent_at is null). Every
-- 5 seconds pg_cron checks the queue and, if someone is waiting and nothing was sent in the last
-- 5 seconds, calls send-confirmation, which claims and emails exactly one runner (oldest first).
-- A failed send waits 10 minutes before the next try and stops after 5 tries. Replaces the
-- send-on-verify trigger from 20261206120000. Safe to re-run.

create extension if not exists pg_cron;

alter table public.registrations
  add column if not exists confirmation_attempts int not null default 0,
  add column if not exists confirmation_next_try_at timestamptz;

-- The queue replaces the instant trigger.
drop trigger if exists registrations_notify_verified on public.registrations;
drop function if exists public.notify_registration_verified();

-- Who is waiting for their email: verified, not yet sent, under 5 tries, not backing off.
create or replace function public.confirmation_due()
returns setof public.registrations
language sql
stable
security definer
set search_path = public
as $$
  select * from public.registrations
  where status = 'verified'
    and confirmation_sent_at is null
    and confirmation_attempts < 5
    and (confirmation_next_try_at is null or confirmation_next_try_at <= now())
$$;
revoke all on function public.confirmation_due() from public, anon, authenticated;

-- True when the last email went out under 5 seconds ago (the gap between emails).
create or replace function public.confirmation_too_soon()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.registrations where confirmation_sent_at > now() - interval '4.5 seconds'
  )
$$;
revoke all on function public.confirmation_too_soon() from public, anon, authenticated;

-- Called by send-confirmation: claims the next runner, or returns nothing. The advisory lock makes
-- overlapping calls take turns, so two can never claim at once and break the 5-second gap.
create or replace function public.claim_next_confirmation()
returns table (id uuid, user_id uuid, full_name text, distance_km int, event_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  next_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('confirmation_queue'));
  if public.confirmation_too_soon() then
    return;
  end if;
  select d.id into next_id
  from public.confirmation_due() d
  order by coalesce(d.reviewed_at, d.created_at), d.created_at
  limit 1;
  if next_id is null then
    return;
  end if;
  return query
    update public.registrations r
    set confirmation_sent_at = now(), confirmation_attempts = r.confirmation_attempts + 1
    where r.id = next_id
    returning r.id, r.user_id, r.full_name, r.distance_km, r.event_id;
end
$$;
revoke all on function public.claim_next_confirmation() from public, anon, authenticated;
grant execute on function public.claim_next_confirmation() to service_role;

-- Run by pg_cron every 5 seconds: wakes send-confirmation only when someone is waiting, so the
-- Edge Function isn't called at all while the queue is empty.
create or replace function public.kick_confirmation_queue()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.confirmation_due()) and not public.confirmation_too_soon() then
    perform net.http_post(
      url := 'https://lpghersrafhirlwsxwof.supabase.co/functions/v1/send-confirmation',
      body := '{}'::jsonb,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-hook-secret', public.confirm_hook_secret()
      ),
      timeout_milliseconds := 15000
    );
  end if;
end
$$;
revoke all on function public.kick_confirmation_queue() from public, anon, authenticated;

-- Re-running replaces the job instead of adding a second one.
select cron.unschedule(jobid) from cron.job where jobname = 'confirmation-queue';
select cron.schedule('confirmation-queue', '5 seconds', $$select public.kick_confirmation_queue()$$);
