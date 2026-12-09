-- Fix for 20261209160000: its attended_by → profiles foreign key gave registrations a second
-- link to profiles, so the admin list's registrations?select=*,profiles(*) failed with PGRST201
-- ("more than one relationship") and Admin → Registrations showed "Couldn't load registrations".
-- attended_by stays as a plain uuid (which admin scanned the runner in); only the link goes.
-- Safe to re-run.

alter table public.registrations drop constraint if exists registrations_attended_by_fkey;

notify pgrst, 'reload schema';
