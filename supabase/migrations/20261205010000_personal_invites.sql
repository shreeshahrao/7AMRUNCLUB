-- Personal invites: each invite is for one runner's account. It shows up on their
-- Registration page and only their account can use it. There are no shareable links:
-- an invite without a runner (user_id null) is never valid.

alter table public.registration_invites
  add column if not exists user_id uuid references public.profiles (id) on delete cascade;

-- The invited runner can see their own invites (admins already see all).
drop policy if exists "invites: invitee reads own" on public.registration_invites;
create policy "invites: invitee reads own" on public.registration_invites
  for select using (user_id = auth.uid());

-- Valid only for the runner it was made for.
create or replace function public.invite_status(p_invite uuid)
returns table (event_id uuid, valid boolean)
language sql
stable
security definer
set search_path = public
as $$
  select i.event_id,
         i.used_at is null and i.user_id is not null and i.user_id = auth.uid()
  from public.registration_invites i
  where i.id = p_invite
$$;

-- Spend the invite in the same insert, and only for its own runner.
create or replace function public.consume_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.invite_id is not null then
    update public.registration_invites
    set used_by = new.user_id, used_at = now()
    where id = new.invite_id
      and event_id = new.event_id
      and used_at is null
      and user_id = new.user_id;
    if not found then
      raise exception 'invite already used' using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;

notify pgrst, 'reload schema';
