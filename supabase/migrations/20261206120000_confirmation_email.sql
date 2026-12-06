-- Confirmation email: when an admin marks a registration verified, the runner gets an email from
-- 7amrunclubmangalore@gmail.com. The database calls the send-confirmation Edge Function (through
-- pg_net, so the admin's Verify click never waits on email); the function sends it over Gmail SMTP
-- and stamps confirmation_sent_at, which also stops a second mail if the row is verified again.
-- Safe to re-run.

create extension if not exists pg_net;

alter table public.registrations
  add column if not exists confirmation_sent_at timestamptz;

-- Shared secret between this trigger and the Edge Function, so nobody else can call it.
-- Kept in Vault; created once, never shown on the website.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'confirm_hook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'confirm_hook_secret');
  end if;
end
$$;

-- The Edge Function reads the secret through this (service role only) to check the caller.
create or replace function public.confirm_hook_secret()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'confirm_hook_secret'
$$;
revoke all on function public.confirm_hook_secret() from public, anon, authenticated;
grant execute on function public.confirm_hook_secret() to service_role;

-- Fires once per registration that becomes verified and hasn't been mailed yet.
create or replace function public.notify_registration_verified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := 'https://lpghersrafhirlwsxwof.supabase.co/functions/v1/send-confirmation',
    body := jsonb_build_object('registration_id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hook-secret', public.confirm_hook_secret()
    ),
    timeout_milliseconds := 15000
  );
  return new;
end
$$;

drop trigger if exists registrations_notify_verified on public.registrations;
create trigger registrations_notify_verified
  after update of status on public.registrations
  for each row
  when (new.status = 'verified' and old.status is distinct from 'verified' and new.confirmation_sent_at is null)
  execute function public.notify_registration_verified();
