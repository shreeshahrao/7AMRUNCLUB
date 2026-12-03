-- Invite links: let one named person register for a run even when registrations are
-- closed or the run is full. Each link works once; the admin sees who used it.

create table if not exists public.registration_invites (
  id uuid primary key default gen_random_uuid(), -- the secret in the link
  event_id uuid not null references public.events (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60), -- who it's for
  created_at timestamptz not null default now(),
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);

alter table public.registration_invites enable row level security;

drop policy if exists "invites: admin all" on public.registration_invites;
create policy "invites: admin all" on public.registration_invites
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.registrations
  add column if not exists invite_id uuid references public.registration_invites (id) on delete set null;

-- Runners can check a link they were given without being able to list invites.
create or replace function public.invite_status(p_invite uuid)
returns table (event_id uuid, valid boolean)
language sql
stable
security definer
set search_path = public
as $$
  select i.event_id, i.used_at is null
  from public.registration_invites i
  where i.id = p_invite
$$;

grant execute on function public.invite_status(uuid) to authenticated;

-- Alongside "registrations: runner creates own": an unused invite for this run lets a
-- runner register even while it's closed or full (it must still be published and upcoming).
drop policy if exists "registrations: runner creates own with invite" on public.registrations;
create policy "registrations: runner creates own with invite" on public.registrations
  for insert with check (
    user_id = auth.uid()
    and status = 'pending'
    and invite_id is not null
    and exists (
      select 1
      from public.invite_status(invite_id) s
      join public.events e on e.id = s.event_id
      where s.valid
        and s.event_id = registrations.event_id
        and e.status = 'published'
        and e.event_date >= current_date
    )
  );

-- Spend the invite in the same insert, so a link can't be used twice even at once.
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
    where id = new.invite_id and event_id = new.event_id and used_at is null;
    if not found then
      raise exception 'invite already used' using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists registrations_consume_invite on public.registrations;
create trigger registrations_consume_invite
  before insert on public.registrations
  for each row execute function public.consume_invite();
