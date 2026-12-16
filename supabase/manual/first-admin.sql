-- Run ONCE in the Supabase SQL Editor after you have signed up in the app.
-- Replace the email. Then log out and back in so the new role is in your session.
-- Admin status lives in app_metadata, which users cannot edit themselves.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'YOUR_EMAIL_HERE';

update accounts.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
