-- Google profile photo as the default avatar. An uploaded photo (avatar_path) still
-- wins; this is shown when there isn't one. Stored on the profile so admins can see
-- it in the registrations list (they can't read another user's auth metadata).
alter table public.profiles
  add column if not exists google_photo_url text check (google_photo_url ~ '^https://');

-- Existing Google accounts, at 256px like the app asks for (Google defaults to 96px).
-- The app keeps it in sync on each sign-in after this.
update public.profiles p
set google_photo_url = regexp_replace(
  coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture'),
  '=s[0-9]+-c$', '=s256-c')
from auth.users u
where u.id = p.id
  and coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture') like 'https://%';
