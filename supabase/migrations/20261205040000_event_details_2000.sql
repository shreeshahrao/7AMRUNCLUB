-- Run details is now the full announcement shown on the Registration page; allow 2000
-- characters (was 1000). The original check was declared inline, so it has the
-- default name events_details_check.
alter table public.events drop constraint if exists events_details_check;
alter table public.events
  add constraint events_details_check check (char_length(details) <= 2000);

notify pgrst, 'reload schema';
