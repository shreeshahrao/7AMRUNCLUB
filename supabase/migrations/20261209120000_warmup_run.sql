-- Warm-up run: a third choice next to 5 KM and 3 KM. The admin turns it on per run and sets
-- its length (whole km, 1-10); a runner picks one of 5 KM, 3 KM or the warm-up.
--
-- A warm-up registration keeps its km in distance_km (so totals, the race pass and the
-- confirmation email read it as before) and is told apart by registrations.warmup. distance_km
-- stays an integer: claim_next_confirmation (migration 20261206140000) returns it as int.
-- Safe to re-run.

-- 1. The run: how long its warm-up is, or null for none.
alter table public.events
  add column if not exists warmup_km integer
  check (warmup_km is null or warmup_km between 1 and 10);

-- A run may now offer only the warm-up, so it needs 5 KM / 3 KM or a warm-up, not always a distance.
alter table public.events drop constraint if exists events_distances_check;
alter table public.events add constraint events_distances_check
  check (distances <@ '{5,3}'::integer[] and (cardinality(distances) > 0 or warmup_km is not null));

-- 2. The registration: whether this runner chose the warm-up.
alter table public.registrations
  add column if not exists warmup boolean not null default false;

alter table public.registrations drop constraint if exists registrations_distance_km_check;
alter table public.registrations add constraint registrations_distance_km_check
  check ((not warmup and distance_km in (3, 5)) or (warmup and distance_km between 1 and 10));

notify pgrst, 'reload schema';
