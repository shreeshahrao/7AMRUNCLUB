-- Visitor analytics for Admin → Analytics. One row per page view; no names, emails or IP
-- addresses — just an anonymous random browser id, the page, device type and the site the
-- visitor came from. The website can only ADD rows; only admins can read them (through
-- analytics_summary). Admins' own visits and localhost testing are never sent. Safe to re-run.

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  visitor_id uuid not null,
  path text not null check (char_length(path) between 1 and 200),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 200),
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  created_at timestamptz not null default now()
);
create index if not exists page_views_created_at on public.page_views (created_at);

alter table public.page_views enable row level security;

-- Anyone (signed in or not) may record a view, but only "now" (no back-dating).
drop policy if exists "page_views: anyone records" on public.page_views;
create policy "page_views: anyone records" on public.page_views
  for insert to anon, authenticated
  with check (created_at > now() - interval '1 minute' and created_at < now() + interval '1 minute');

-- Only admins can read the raw rows.
drop policy if exists "page_views: admin reads" on public.page_views;
create policy "page_views: admin reads" on public.page_views
  for select using (public.is_admin());

-- Everything Admin → Analytics shows, in one call. Days are counted in India time.
create or replace function public.analytics_summary(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  tz constant text := 'Asia/Kolkata';
  since timestamptz;
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can see analytics' using errcode = '42501';
  end if;
  p_days := least(greatest(coalesce(p_days, 30), 1), 365);
  since := (date_trunc('day', now() at time zone tz) - make_interval(days => p_days - 1)) at time zone tz;

  with v as (
    select * from public.page_views where created_at >= since
  ),
  days as (
    select d::date as day
    from generate_series((since at time zone tz)::date, (now() at time zone tz)::date, interval '1 day') d
  )
  select jsonb_build_object(
    'days', p_days,
    'views', (select count(*) from v),
    'visitors', (select count(distinct visitor_id) from v),
    'today_views', (select count(*) from v where (created_at at time zone tz)::date = (now() at time zone tz)::date),
    'today_visitors', (select count(distinct visitor_id) from v where (created_at at time zone tz)::date = (now() at time zone tz)::date),
    'all_time_visitors', (select count(distinct visitor_id) from public.page_views),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'views', coalesce(x.views, 0), 'visitors', coalesce(x.visitors, 0)) order by d.day), '[]'::jsonb)
      from days d
      left join (
        select (created_at at time zone tz)::date as day, count(*) as views, count(distinct visitor_id) as visitors
        from v group by 1
      ) x on x.day = d.day
    ),
    'pages', (
      select coalesce(jsonb_agg(p order by p.views desc), '[]'::jsonb) from (
        select path, count(*) as views, count(distinct visitor_id) as visitors
        from v group by path order by count(*) desc limit 10
      ) p
    ),
    'devices', (
      select coalesce(jsonb_agg(dv order by dv.visitors desc), '[]'::jsonb) from (
        select device, count(distinct visitor_id) as visitors from v group by device
      ) dv
    ),
    'sources', (
      select coalesce(jsonb_agg(s order by s.visitors desc), '[]'::jsonb) from (
        select coalesce(referrer_host, 'Direct') as source, count(distinct visitor_id) as visitors
        from v group by 1 order by count(distinct visitor_id) desc limit 8
      ) s
    )
  ) into result;
  return result;
end
$$;

revoke execute on function public.analytics_summary(int) from public, anon;
grant execute on function public.analytics_summary(int) to authenticated;
