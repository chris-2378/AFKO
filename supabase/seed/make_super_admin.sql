-- Make an existing Auth user the AFKO super admin.
-- 1. Replace the email below (one place).
-- 2. Run in Supabase → SQL Editor. Safe to run twice.
-- The user must already exist in Authentication → Users (invite them first, or
-- they sign in once with Google while sign-ups are allowed). This never creates
-- an Auth user and never opens public sign-up.
do $$
declare
  target_email text := 'admin@example.com';   -- ← change this
  uid uuid;
  ops uuid;
begin
  select id into uid from auth.users where lower(email) = lower(target_email);
  if uid is null then
    raise exception 'No Auth user with email %. Create or invite the user first.', target_email;
  end if;

  -- the platform organisation the super admin belongs to
  select id into ops from public.organisations where short_name = 'AFKO' limit 1;

  insert into public.profiles (id, organisation_id, full_name, roles, is_super_admin)
  values (uid, ops, split_part(target_email, '@', 1), array['org_admin'], true)
  on conflict (id) do update
    set is_super_admin = true,
        organisation_id = coalesce(public.profiles.organisation_id, excluded.organisation_id);

  -- email confirmed, so password sign-in is not refused as unconfirmed
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = uid;

  insert into public.audit_log (actor_id, actor_label, action, target_type, target_id, details)
  values (null, 'SQL editor', 'super_admin.granted', 'profile', uid::text, jsonb_build_object('email', target_email));

  raise notice 'Super admin: % (%)', target_email, uid;
end $$;
