-- Run ONCE in Supabase → SQL Editor after setup_all_in_one.sql.
-- Replace with the real administrator company email(s). Add more lines for more admins.
insert into public.allowed_emails (email, role, full_name, team) values
  ('your.name@kyros-semi.com', 'admin', 'Your Name', 'Admin')
on conflict (email) do update set role = 'admin', active = true;
