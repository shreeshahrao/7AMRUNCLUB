-- "Have you run with 7 AM RUN CLUB before?" asked on the Registration form, so admins
-- can filter first-timers. Null = registered before the question existed.
alter table public.registrations
  add column if not exists ran_before boolean;

notify pgrst, 'reload schema';
