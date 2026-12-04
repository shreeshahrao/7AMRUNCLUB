-- Broadcast Admin → Media edits (site photos and previous events), so open pages show a
-- new, replaced, reordered or deleted photo straight away. Both tables are public to
-- read already. Safe to re-run.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'site_photos'
  ) then
    alter publication supabase_realtime add table public.site_photos;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'previous_events'
  ) then
    alter publication supabase_realtime add table public.previous_events;
  end if;
end
$$;
