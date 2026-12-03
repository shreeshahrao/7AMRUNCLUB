-- Edit profile: date of birth, home location and emergency contact (all optional).
-- age stays the source the rest of the app reads; the app recomputes it from dob
-- whenever a runner saves one.
alter table public.profiles
  add column if not exists dob date check (dob >= '1930-01-01'),
  add column if not exists location text check (char_length(location) <= 60),
  add column if not exists emergency_contact text check (emergency_contact ~ '^[0-9]{10}$');

-- Profile photos are small: cap uploads at 1 MB (was 5 MB).
update storage.buckets set file_size_limit = 1048576 where id = 'avatars';
