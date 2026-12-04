-- Admin email list: an email on this list becomes an admin the moment it first signs in
-- (with Google), and is made admin now if it already has an account. Two admins:
-- shreeshatech08@gmail.com and 7amrunclubmangalore@gmail.com. Safe to re-run.
--
-- To add another admin later:  insert into public.admin_emails (email) values ('someone@gmail.com');
-- (then, if they have already signed in, run the update block at the bottom again).

create table if not exists public.admin_emails (
  email text primary key check (email = lower(email))
);
-- No policies: nobody can read or change this list from the website, only from the SQL editor.
alter table public.admin_emails enable row level security;

insert into public.admin_emails (email) values
  ('shreeshatech08@gmail.com'),
  ('7amrunclubmangalore@gmail.com')
on conflict (email) do nothing;

-- New accounts: admin if their email is on the list, otherwise runner (as before).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, age, phone, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'age')::int, 18),
    coalesce(new.raw_user_meta_data ->> 'phone', '0000000000'),
    lower(new.email),
    case when exists (select 1 from public.admin_emails a where a.email = lower(new.email))
         then 'admin' else 'runner' end
  );
  return new;
end
$$;

-- Accounts on the list that already exist: make them admin now. The role guard blocks
-- role changes from the SQL editor, so it is paused only inside this transaction.
begin;
alter table public.profiles disable trigger profiles_protect_role;
update public.profiles p
set role = 'admin'
where p.role <> 'admin'
  and exists (select 1 from public.admin_emails a where a.email = lower(p.email));
alter table public.profiles enable trigger profiles_protect_role;
commit;

-- Check: the list, and the accounts that exist so far.
select a.email, coalesce(p.role, 'not signed in yet') as role
from public.admin_emails a
left join public.profiles p on lower(p.email) = a.email
order by a.email;
