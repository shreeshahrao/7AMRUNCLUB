-- Admin → Analytics "Where visitors are": the approximate city / state / country of each
-- visit. The visitor's browser asks the free GeoJS service for its own location once per
-- visit; only these three names are stored (no IP address, no coordinates). Visits from
-- before this have no location. Safe to re-run.

alter table public.page_views
  add column if not exists city text check (city is null or char_length(city) <= 80),
  add column if not exists region text check (region is null or char_length(region) <= 80),
  add column if not exists country text check (country is null or char_length(country) <= 80);

-- Same summary as before, plus "locations" and how many visitors have one.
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
    ),
    'locations', (
      select coalesce(jsonb_agg(l order by l.visitors desc), '[]'::jsonb) from (
        select city, region, country, count(distinct visitor_id) as visitors
        from v where country is not null
        group by city, region, country order by count(distinct visitor_id) desc limit 12
      ) l
    ),
    'located_visitors', (select count(distinct visitor_id) from v where country is not null)
  ) into result;
  return result;
end
$$;

revoke execute on function public.analytics_summary(int) from public, anon;
grant execute on function public.analytics_summary(int) to authenticated;
