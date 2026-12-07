-- Deleting a runner now logs them out everywhere first, then deletes the account (same checks as
-- 20261207120000). Removing their sessions kills every sign-in on every device, so nothing can
-- refresh it; the website also notices the account is gone and signs the open tab out
-- (src/lib/session.ts). Safe to re-run.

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

  -- 1. Log out: end every session on every device (their refresh tokens go with them).
  delete from auth.sessions where user_id = p_user;
  -- 2. Delete: the account, cascading to profile, registrations and invites.
  delete from auth.users where id = p_user;
end
$$;

revoke all on function public.admin_delete_runner(uuid) from public, anon;
grant execute on function public.admin_delete_runner(uuid) to authenticated;
