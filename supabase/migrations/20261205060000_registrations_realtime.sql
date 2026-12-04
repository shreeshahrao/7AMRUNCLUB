-- Broadcast registration changes, so a runner's open Registration page switches from
-- "Payment under review" to "Confirmed" the moment an admin verifies them. Realtime
-- applies RLS per viewer: runners only ever receive their own rows. Safe to re-run.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'registrations'
  ) then
    alter publication supabase_realtime add table public.registrations;
  end if;
end
$$;
