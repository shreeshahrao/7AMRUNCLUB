-- Broadcast changes to runs, so open Home / Registration pages update the moment an
-- admin closes registrations (or edits the run). Readers still only receive rows RLS
-- lets them see (published runs). Safe to re-run.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events'
  ) then
    alter publication supabase_realtime add table public.events;
  end if;
end
$$;
