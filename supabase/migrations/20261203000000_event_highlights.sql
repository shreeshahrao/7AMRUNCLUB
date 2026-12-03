-- Up to three optional highlights per run, shown on Home's Upcoming Event card,
-- e.g. [{"title": "Sharp 7:00 AM", "detail": "Warm-up starts 6:45 AM"}].
-- An empty array hides the highlights strip.
alter table public.events
  add column if not exists highlights jsonb not null default '[]'::jsonb
  check (jsonb_typeof(highlights) = 'array' and jsonb_array_length(highlights) <= 3);
