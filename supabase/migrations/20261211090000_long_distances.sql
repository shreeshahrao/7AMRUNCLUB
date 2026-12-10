-- Long-run days: a run can now offer 10 KM and 15 KM as well as 5 KM and 3 KM (any mix, at least one,
-- or only a warm-up). Widens the three checks that allowed only 5 and 3: runs, registrations, and
-- the Previous events list. Warm-up registrations keep their 1–10 km rule. Safe to re-run.

alter table public.events drop constraint if exists events_distances_check;
alter table public.events add constraint events_distances_check
  check (distances <@ '{3,5,10,15}'::integer[] and (cardinality(distances) > 0 or warmup_km is not null));

alter table public.registrations drop constraint if exists registrations_distance_km_check;
alter table public.registrations add constraint registrations_distance_km_check
  check ((not warmup and distance_km in (3, 5, 10, 15)) or (warmup and distance_km between 1 and 10));

alter table public.previous_events drop constraint if exists previous_events_distances_check;
alter table public.previous_events add constraint previous_events_distances_check
  check (distances <@ '{3,5,10,15}'::integer[] and cardinality(distances) > 0);

notify pgrst, 'reload schema';
