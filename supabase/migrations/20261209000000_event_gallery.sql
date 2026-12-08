-- More images for a run, shown after the cover as a carousel on Home and Registration
-- (e.g. the rules slides of an event poster). Storage paths in the public-media bucket,
-- in the order the admin set. An empty array shows the cover on its own.
alter table public.events
  add column if not exists gallery_paths text[] not null default '{}'
  check (cardinality(gallery_paths) <= 10);
