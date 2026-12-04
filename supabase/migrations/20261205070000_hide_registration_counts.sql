-- Only admins may know how many runners registered. Until now event_counts() handed the
-- count to anyone (the site used it for "N spots left"). Visitors now get just a yes/no
-- "is this run full?", and event_counts is no longer callable from the site.
-- Admin pages read registrations directly (RLS lets admins see all), so they're unaffected.
-- Safe to re-run.

-- 1. Yes/no for visitors: true once a capped run has no spots left.
create or replace function public.event_full(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select e.max_runners is not null
        and (select count(*) from public.registrations r
             where r.event_id = e.id and r.status <> 'rejected') >= e.max_runners
     from public.events e where e.id = p_event),
    false)
$$;

grant execute on function public.event_full(uuid) to anon, authenticated;

-- 2. The "open and not full" registration rule now asks event_full instead of event_counts.
drop policy if exists "registrations: runner creates own" on public.registrations;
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
        and not public.event_full(e.id)
    )
  );

-- 3. Nobody outside the database can call event_counts any more.
revoke execute on function public.event_counts(uuid) from public, anon, authenticated;
