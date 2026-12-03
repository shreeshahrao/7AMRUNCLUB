-- Gender on the profile: asked in "Complete your profile" for new sign-ups and
-- editable in Edit profile. Null = not given yet (accounts made before this).
alter table public.profiles
  add column if not exists gender text check (gender in ('male', 'female', 'other'));

notify pgrst, 'reload schema';
