-- Attendance by QR code. Each registration gets a secret check-in code; on a paid run, once an
-- admin verifies the payment, the runner's race pass and confirmation email show it as a QR
-- code (free runs have none). At the run an admin scans it (Admin → Registrations → Scan attendance), which
-- stamps attended_at. Admins can also mark someone present by hand from the list.
--
-- Runners can read their own code (existing "read own or admin" policy) but can't change
-- anything on a registration, so nobody can mark themselves present. Safe to re-run.

alter table public.registrations
  -- volatile default: every existing row gets its own code too
  add column if not exists checkin_token uuid not null default gen_random_uuid(),
  add column if not exists attended_at timestamptz,
  -- which admin scanned them in; deliberately NOT a foreign key to profiles: a second link from
  -- registrations to profiles breaks every profiles(*) embed (PGRST201). See 20261209170000.
  add column if not exists attended_by uuid;

create unique index if not exists registrations_checkin_token_key on public.registrations (checkin_token);

notify pgrst, 'reload schema';
