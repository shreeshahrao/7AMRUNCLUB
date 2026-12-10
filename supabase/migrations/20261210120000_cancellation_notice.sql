-- "Your registration was cancelled" email. Only for a runner whose payment an admin accepted (so they
-- were sent the "You're confirmed" email) and whose registration is then REJECTED or DELETED / reset,
-- for a run that isn't over yet (over = 30 minutes after its start, as on the site). Moving a
-- confirmed runner back to pending sends nothing. The email is a short reply in the same thread as
-- the confirmation (its Message-ID is now kept on the registration).
--
-- A deleted registration is gone by the time the email goes out, so the trigger copies what the
-- email needs into registration_notices; send-confirmation sends those from the same one-at-a-time
-- queue as confirmations (5 seconds apart, 10-minute back-off, up to 5 tries). Safe to re-run.

-- The confirmation's Message-ID and subject, so the cancellation can reply in the same thread.
alter table public.registrations
  add column if not exists confirmation_message_id text,
  add column if not exists confirmation_subject text;

create table if not exists public.registration_notices (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'cancelled' check (kind in ('cancelled')),
  registration_id uuid not null, -- no FK: the registration may already be deleted
  user_id uuid not null,
  full_name text not null,
  event_title text not null,
  event_date date not null,
  start_time time,
  reply_to_message_id text,
  reply_to_subject text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0,
  next_try_at timestamptz
);
-- Only the email function (service role) touches it: RLS on, no policies.
alter table public.registration_notices enable row level security;

-- Queue a cancellation email for this registration if it qualifies.
create or replace function public.queue_cancellation_notice(r public.registrations)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.events;
begin
  if r.confirmation_sent_at is null then
    return; -- never confirmed by email: nothing to take back
  end if;
  select * into e from public.events where id = r.event_id;
  if e.id is null
     or ((e.event_date + coalesce(e.start_time, time '07:00')) at time zone 'Asia/Kolkata') + interval '30 minutes' <= now() then
    return; -- run is over (or gone): cleanup, not a cancellation
  end if;
  insert into public.registration_notices
    (registration_id, user_id, full_name, event_title, event_date, start_time, reply_to_message_id, reply_to_subject)
  values
    (r.id, r.user_id, r.full_name, e.title, e.event_date, e.start_time, r.confirmation_message_id, r.confirmation_subject);
end
$$;
revoke all on function public.queue_cancellation_notice(public.registrations) from public, anon, authenticated;

-- Rejected after being confirmed.
create or replace function public.registration_rejected_notice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.queue_cancellation_notice(new);
  return null;
end
$$;
drop trigger if exists registrations_rejected_notice on public.registrations;
create trigger registrations_rejected_notice
  after update of status on public.registrations
  for each row
  when (new.status = 'rejected' and old.status is distinct from 'rejected')
  execute function public.registration_rejected_notice();

-- Deleted / reset after being confirmed (an already-rejected one was told when it was rejected).
-- Deleting a whole run or a runner's account is silent: those go through admin_delete_run_registrations
-- and admin_delete_runner (below), which set app.silent_delete for their transaction.
create or replace function public.registration_deleted_notice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status <> 'rejected' and coalesce(current_setting('app.silent_delete', true), '') <> 'on' then
    perform public.queue_cancellation_notice(old);
  end if;
  return null;
end
$$;
drop trigger if exists registrations_deleted_notice on public.registrations;
create trigger registrations_deleted_notice
  after delete on public.registrations
  for each row execute function public.registration_deleted_notice();

-- Delete run (Admin → Event → Delete run): its registrations go silently, in one transaction.
create or replace function public.admin_delete_run_registrations(p_event uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can delete runs';
  end if;
  perform set_config('app.silent_delete', 'on', true);
  delete from public.registrations where event_id = p_event;
end
$$;
revoke all on function public.admin_delete_run_registrations(uuid) from public, anon;
grant execute on function public.admin_delete_run_registrations(uuid) to authenticated;

-- Delete runner (Admin → Runners → Delete): same as 20261207130000, plus silent registrations.
create or replace function public.admin_delete_runner(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can delete runners';
  end if;
  if p_user = auth.uid() then
    raise exception 'You can''t delete your own account';
  end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'admin') then
    raise exception 'Admin accounts can''t be deleted here';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Runner not found';
  end if;
  perform set_config('app.silent_delete', 'on', true);
  -- 1. Log out: end every session on every device (their refresh tokens go with them).
  delete from auth.sessions where user_id = p_user;
  -- 2. Delete: the account, cascading to profile, registrations and invites.
  delete from auth.users where id = p_user;
end
$$;
revoke all on function public.admin_delete_runner(uuid) from public, anon;
grant execute on function public.admin_delete_runner(uuid) to authenticated;

-- Due notices, oldest first (same back-off rules as confirmations).
create or replace function public.notice_due()
returns setof public.registration_notices
language sql
stable
security definer
set search_path = public
as $$
  select * from public.registration_notices
  where sent_at is null and attempts < 5 and (next_try_at is null or next_try_at <= now())
$$;
revoke all on function public.notice_due() from public, anon, authenticated;

-- The 5-second gap now counts notices too.
create or replace function public.confirmation_too_soon()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.registrations where confirmation_sent_at > now() - interval '4.5 seconds')
      or exists (select 1 from public.registration_notices where sent_at > now() - interval '4.5 seconds')
$$;
revoke all on function public.confirmation_too_soon() from public, anon, authenticated;

-- Called by send-confirmation when no confirmation is waiting: claims the next notice.
create or replace function public.claim_next_notice()
returns setof public.registration_notices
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
  select d.id into next_id from public.notice_due() d order by d.created_at limit 1;
  if next_id is null then
    return;
  end if;
  return query
    update public.registration_notices n
    set sent_at = now(), attempts = n.attempts + 1
    where n.id = next_id
    returning n.*;
end
$$;
revoke all on function public.claim_next_notice() from public, anon, authenticated;
grant execute on function public.claim_next_notice() to service_role;

-- The every-5-seconds cron wakes the function for notices as well as confirmations.
create or replace function public.kick_confirmation_queue()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (exists (select 1 from public.confirmation_due()) or exists (select 1 from public.notice_due()))
     and not public.confirmation_too_soon() then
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

notify pgrst, 'reload schema';
