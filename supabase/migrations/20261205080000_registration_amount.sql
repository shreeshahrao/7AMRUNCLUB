-- How much each runner paid: the run's fee at the moment they registered, kept on the
-- registration so changing a run's fee later doesn't rewrite what earlier runners paid.
-- Set by the database on insert (runners can't choose it). Safe to re-run.

alter table public.registrations add column if not exists amount_inr integer;

create or replace function public.set_registration_amount()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.amount_inr := (select e.fee_inr from public.events e where e.id = new.event_id);
  return new;
end
$$;

drop trigger if exists registrations_set_amount on public.registrations;
create trigger registrations_set_amount
  before insert on public.registrations
  for each row execute function public.set_registration_amount();

-- Existing registrations: fill in their run's current fee.
update public.registrations r
set amount_inr = e.fee_inr
from public.events e
where e.id = r.event_id and r.amount_inr is null;
