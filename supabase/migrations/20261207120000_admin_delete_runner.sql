-- Admin → Runners "Delete": removes a runner's account completely. Deleting the auth user
-- cascades (existing foreign keys) to their profile, every registration and their invites; the
-- website removes their avatar and payment screenshots from storage. If they sign in with Google
-- again they start as a brand-new runner. Admin accounts (and your own) can't be deleted here.
-- Safe to re-run.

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
  delete from auth.users where id = p_user;
  if not found then
    raise exception 'Runner not found';
  end if;
end
$$;

revoke all on function public.admin_delete_runner(uuid) from public, anon;
grant execute on function public.admin_delete_runner(uuid) to authenticated;
