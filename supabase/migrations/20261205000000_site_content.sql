-- Site photos and previous events, managed from Admin → Media instead of code.
-- One row per photo per place, so the same picture can sit in two places and be
-- captioned, ordered or removed in each on its own. Seeded with what the site shows
-- today (bundled /images/… files); uploads live in the public-media bucket.

create table if not exists public.site_photos (
  id uuid primary key default gen_random_uuid(),
  slot text not null check (slot in ('hero', 'home_carousel', 'gallery_carousel', 'gallery', 'login')),
  src text not null check (src ~ '^(/images/|https://)'),
  storage_path text, -- set for uploads, so deleting the row can delete the file too
  caption text not null default '' check (char_length(caption) <= 80),
  alt text not null default '' check (char_length(alt) <= 200),
  position text check (position ~ '^[a-z0-9% ]{1,30}$'), -- CSS object-position
  fit text not null default 'cover' check (fit in ('cover', 'contain')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists site_photos_slot_sort on public.site_photos (slot, sort);

alter table public.site_photos enable row level security;

drop policy if exists "site_photos: anyone reads" on public.site_photos;
create policy "site_photos: anyone reads" on public.site_photos for select using (true);

drop policy if exists "site_photos: admin writes" on public.site_photos;
create policy "site_photos: admin writes" on public.site_photos
  for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.previous_events (
  id uuid primary key default gen_random_uuid(),
  batch int not null check (batch > 0),
  title text not null check (char_length(title) between 1 and 80),
  event_date date not null,
  distances int[] not null default '{5,3}'
    check (distances <@ '{5,3}' and cardinality(distances) > 0),
  runners int not null default 0 check (runners >= 0),
  cover_src text not null check (cover_src ~ '^(/images/|https://)'),
  cover_storage_path text,
  created_at timestamptz not null default now()
);

alter table public.previous_events enable row level security;

drop policy if exists "previous_events: anyone reads" on public.previous_events;
create policy "previous_events: anyone reads" on public.previous_events for select using (true);

drop policy if exists "previous_events: admin writes" on public.previous_events;
create policy "previous_events: admin writes" on public.previous_events
  for all using (public.is_admin()) with check (public.is_admin());

-- Seed with today's site, only when the tables are still empty (safe to re-run).
insert into public.site_photos (slot, src, caption, alt, position, fit, sort)
select * from (values
    ('hero', '/images/hero-ice-cream-crew.jpg', '', 'Three club members laughing over ice cream after a run', 'center 70%', 'cover', 10),
    ('hero', '/images/hero-beach-group.jpg', '', 'A big 7AM Run Club group on the sand under casuarina trees, around the club flag', 'center 75%', 'cover', 20),
    ('home_carousel', '/images/club-crew-group.jpg', 'Run Rally Connect', 'The 7AM Run Club group at Run Rally Connect on the pickleball court, holding the club flag', null, 'cover', 10),
    ('home_carousel', '/images/carousel-park-meetup.jpg', 'Ice Cream Run', 'A big 7AM Run Club group at the Ice Cream Run, holding the club flag', 'center 60%', 'cover', 20),
    ('home_carousel', '/images/carousel-sunny-group.jpg', 'The Lake Run', 'The 7AM Run Club group at The Lake Run, pointing at the club flag', null, 'cover', 30),
    ('gallery_carousel', '/images/gallery-kudla-run.jpg', 'Kudla Run · World Heart Day', 'The 7AM Run Club team in race bibs on stage at Kudla Run, holding the club flag', 'center 80%', 'cover', 10),
    ('gallery_carousel', '/images/carousel-park-meetup.jpg', 'Ice Cream Run', 'A big 7AM Run Club group at the Ice Cream Run, holding the club flag', 'center 62%', 'cover', 20),
    ('gallery_carousel', '/images/carousel-sunny-group.jpg', 'The Lake Run', 'The 7AM Run Club group at The Lake Run, pointing at the club flag', 'center 65%', 'cover', 30),
    ('gallery_carousel', '/images/club-crew-group.jpg', 'Run Rally Connect', 'The 7AM Run Club group at Run Rally Connect on the pickleball court, holding the club flag', 'center 55%', 'cover', 40),
    ('gallery', '/images/court-flatlay-pickleball.jpg', 'Pickleball morning', 'A club member lying on the court with two pickleball paddles and balls, seen from above', 'center top', 'cover', 10),
    ('gallery', '/images/gallery-memento-haleyangadi.jpg', 'Memento · Haleyangadi Seawalk Run 2026', 'Club members pointing at the memento presented to 7AM Run Club at the Haleyangadi Seawalk Run', 'center 68%', 'cover', 20),
    ('gallery', '/images/hero-ice-cream-crew.jpg', 'Ice cream after the run', 'Three club members laughing over ice cream cones', null, 'cover', 30),
    ('gallery', '/images/gallery-park-run.jpg', 'Park run', 'Runners in full stride along a tree-lined park path', null, 'cover', 40),
    ('gallery', '/images/gallery-pre-run-huddle.jpg', 'Pre-run huddle', 'Club members gathering on the lakeside path before the run', null, 'cover', 50),
    ('gallery', '/images/gallery-climbing-frame.jpg', 'Park playground fun', 'Runners posing on a green climbing frame in the park', 'center 40%', 'cover', 60),
    ('gallery', '/images/gallery-crew-with-flag.jpg', 'Park Run', 'Eight runners holding the 7AM Run Club flag', 'center 72%', 'cover', 70),
    ('gallery', '/images/gallery-beach-run.jpg', 'Beach run', 'Two runners jogging barefoot along the shoreline', 'center 40%', 'cover', 80),
    ('gallery', '/images/gallery-warm-up-stretch.jpg', 'Warm-up stretch', 'A row of runners stretching on the paving under the trees before the run', null, 'cover', 90),
    ('gallery', '/images/gallery-post-run-catch-up.jpg', 'Post-run catch-up', 'Two runners resting on a low wall after the run', 'center 82%', 'cover', 100),
    ('gallery', '/images/gallery-morning-stretch.jpg', 'Morning stretch', 'Runners stretching with arms raised on a tree-lined street', 'center 55%', 'cover', 110),
    ('gallery', '/images/gallery-run-day.jpg', 'Hunt Run Winner', 'Club members with the Hunt Run winner holding a prize cheque', 'center 45%', 'cover', 120),
    ('gallery', '/images/gallery-coffee-at-katte.jpg', 'Coffee at Katte', 'Runners taking a group selfie outside Katte café', null, 'cover', 130),
    ('gallery', '/images/gallery-beach-warm-up.jpg', 'Beach warm-up', 'Runners warming up with a ball on the sand among the trees', null, 'cover', 140),
    ('gallery', '/images/gallery-beach-gathering.jpg', 'Beach gathering', 'Club members gathering on the beach path', null, 'cover', 150),
    ('gallery', '/images/gallery-seaside-stretch.jpg', 'Seaside stretch', 'A row of runners stretching by the sea', null, 'cover', 160),
    ('gallery', '/images/gallery-post-run-uno.jpg', 'Post-run UNO', 'Club members playing UNO around a wooden table after the run', null, 'cover', 170),
    ('gallery', '/images/gallery-beach-crew.jpg', 'Beach crew', 'Six club members pointing at the camera among the trees by the beach', null, 'cover', 180),
    ('gallery', '/images/gallery-seaside-squad.jpg', 'Seaside squad', 'Four club members pointing at the camera on the sand', null, 'cover', 190),
    ('gallery', '/images/gallery-casuarina-grove.jpg', 'Casuarina grove', 'Four club members posing on the sand under tall casuarina trees', 'center 84%', 'cover', 200),
    ('gallery', '/images/gallery-first-run.jpg', 'Our first run', 'The first 7AM Run Club group outside Coverse café, holding the club flag', 'center 70%', 'cover', 210),
    ('login', '/images/auth-seawalk-jump.jpg', 'Seawalk Run', '', 'center 55%', 'cover', 10),
    ('login', '/images/auth-promenade-stretch.jpg', 'Morning stretch', '', 'center 80%', 'cover', 20),
    ('login', '/images/auth-track-stretch.jpg', 'Stadium stretch', '', 'center 60%', 'cover', 30)
) v(slot, src, caption, alt, position, fit, sort)
where not exists (select 1 from public.site_photos);

insert into public.previous_events (batch, title, event_date, distances, runners, cover_src)
select v.batch, v.title, v.event_date::date, v.distances, v.runners, v.cover_src from (values
    (3, 'Run Rally Connect', '2026-11-29', '{5,3}'::int[], 60, '/images/event-2026-11-29.jpg'),
    (2, 'Ice Cream Run', '2026-10-19', '{5}'::int[], 50, '/images/carousel-park-meetup.jpg'),
    (1, 'First Run', '2026-07-12', '{3}'::int[], 12, '/images/gallery-first-run.jpg')
) v(batch, title, event_date, distances, runners, cover_src)
where not exists (select 1 from public.previous_events);
