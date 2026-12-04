-- Admin → Media "Home hero (phones)": separate (portrait) hero photos shown on phones only.
-- Adds 'hero_mobile' to the places a site photo may belong to. Safe to re-run.
alter table public.site_photos drop constraint if exists site_photos_slot_check;
alter table public.site_photos add constraint site_photos_slot_check
  check (slot in ('hero', 'hero_mobile', 'home_carousel', 'gallery_carousel', 'gallery', 'login'));
