-- 7AM Run Club: initial schema.
-- Runners see only their own data; admins publish events, verify payments and manage photos.

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 60),
  age int not null check (age between 10 and 90),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  email text not null unique,
  avatar_path text,
  role text not null default 'runner' check (role in ('runner', 'admin')),
  created_at timestamptz not null default now()
);

-- security definer so policies can check the role without recursing through RLS.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

alter table public.profiles enable row level security;

create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

create policy "profiles: create own as runner" on public.profiles
  for insert with check (id = auth.uid() and role = 'runner');

create policy "profiles: update own or admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin());

-- A runner may edit their details but never their own role.
create or replace function public.protect_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_role();

-- Create the runner's profile from the sign-up metadata. Runs as definer, so the
-- role is always "runner" no matter what the browser sends.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, age, phone, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'age')::int, 18),
    coalesce(new.raw_user_meta_data ->> 'phone', '0000000000'),
    lower(new.email),
    'runner'
  );
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Events

create table public.events (
  id uuid primary key default gen_random_uuid(),
  batch_no int generated always as identity unique,
  title text not null check (char_length(title) <= 80),
  details text not null default '' check (char_length(details) <= 1000),
  event_date date not null,
  start_time time not null default '07:00',
  meeting_point text not null,
  map_url text,
  distances int[] not null default '{5,3}' check (distances <@ '{5,3}' and cardinality(distances) > 0),
  fee_inr int not null check (fee_inr >= 0),
  upi_id text,
  cover_path text,
  qr_path text,
  max_runners int check (max_runners is null or max_runners > 0),
  registration_open boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;

create policy "events: read published or admin" on public.events
  for select using (status = 'published' or public.is_admin());

create policy "events: admin writes" on public.events
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Registrations (one per runner per event)

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  emergency_contact text not null check (emergency_contact ~ '^[0-9]{10}$' and emergency_contact <> phone),
  distance_km int not null check (distance_km in (3, 5)),
  payment_path text,
  waiver_accepted_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  reject_reason text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

alter table public.registrations enable row level security;

-- Public counts for the Home page ("42 registered · 18 spots left") without exposing names.
create or replace function public.event_counts(p_event uuid)
returns table (registered bigint, verified bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*) filter (where status <> 'rejected'),
    count(*) filter (where status = 'verified')
  from public.registrations
  where event_id = p_event
$$;

grant execute on function public.event_counts(uuid) to anon, authenticated;

create policy "registrations: read own or admin" on public.registrations
  for select using (user_id = auth.uid() or public.is_admin());

-- Runners can only register themselves, as pending, while the event is open and not full.
create policy "registrations: runner creates own" on public.registrations
  for insert with check (
    user_id = auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.events e
      where e.id = event_id
        and e.status = 'published'
        and e.registration_open
        and e.event_date >= current_date
        -- event_counts is security definer, so it counts every runner, not just this one.
        and (e.max_runners is null or (select c.registered from public.event_counts(e.id) c) < e.max_runners)
    )
  );

create policy "registrations: admin updates" on public.registrations
  for update using (public.is_admin()) with check (public.is_admin());

create policy "registrations: admin deletes" on public.registrations
  for delete using (public.is_admin());


-- ---------------------------------------------------------------------------
-- Photos (Home carousel, Gallery carousel, Gallery)

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  path text not null,
  event_id uuid references public.events (id) on delete set null,
  caption text not null default '',
  width int,
  height int,
  on_home boolean not null default false,
  in_gallery_carousel boolean not null default false,
  in_gallery boolean not null default true,
  home_order int not null default 0,
  gallery_carousel_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.photos enable row level security;

create policy "photos: anyone reads" on public.photos for select using (true);

create policy "photos: admin writes" on public.photos
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage buckets

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-media', 'public-media', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- public-media: anyone views, admins upload/replace/delete (covers, QR codes, site photos).
create policy "public-media: admin inserts" on storage.objects
  for insert to authenticated with check (bucket_id = 'public-media' and public.is_admin());
create policy "public-media: admin updates" on storage.objects
  for update to authenticated using (bucket_id = 'public-media' and public.is_admin());
create policy "public-media: admin deletes" on storage.objects
  for delete to authenticated using (bucket_id = 'public-media' and public.is_admin());

-- payment-proofs/{uid}/file and avatars/{uid}/file: owner uploads; owner and admins read.
create policy "private: owner uploads" on storage.objects
  for insert to authenticated with check (
    bucket_id in ('payment-proofs', 'avatars')
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "private: owner or admin reads" on storage.objects
  for select to authenticated using (
    bucket_id in ('payment-proofs', 'avatars')
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
create policy "avatars: owner replaces" on storage.objects
  for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "private: admin deletes" on storage.objects
  for delete to authenticated using (bucket_id in ('payment-proofs', 'avatars') and public.is_admin());
