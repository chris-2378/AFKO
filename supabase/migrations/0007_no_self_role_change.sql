-- Nobody changes their own roles or organisation through the API. An org admin
-- managed every profile in their organisation, including their own row, so
-- they could grant themselves any role. Their own row is now off limits; the
-- super admin (who can already change anything) is unchanged, so roles can
-- still be repaired.
drop policy if exists "org admin manages own org members" on public.profiles;
create policy "org admin manages own org members" on public.profiles for update to authenticated
  using ((public.has_role('org_admin') and organisation_id = public.my_org() and id <> auth.uid()) or public.is_super_admin())
  with check ((public.has_role('org_admin') and organisation_id = public.my_org() and id <> auth.uid() and not is_super_admin) or public.is_super_admin());
