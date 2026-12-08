-- SRS 2.2: communications officers publish verdicts too (FR-ORG-07 names the analyst).
drop policy if exists "analyst publishes own org verdict" on public.verdicts;
drop policy if exists "analyst edits own org verdict" on public.verdicts;
create policy "analyst or comms publishes own org verdict" on public.verdicts for insert to authenticated
  with check (organisation_id = public.my_org() and (public.has_role('analyst') or public.has_role('comms_officer'))
              and public.org_can('view_combined') and author_id = auth.uid());
create policy "analyst or comms edits own org verdict" on public.verdicts for update to authenticated
  using (organisation_id = public.my_org() and (public.has_role('analyst') or public.has_role('comms_officer')))
  with check (organisation_id = public.my_org() and author_id = auth.uid());

-- a rumour check may be removed by its own organisation (correcting a mistake)
drop policy if exists "comms officer deletes own org posts" on public.posts;
create policy "comms officer deletes own org posts" on public.posts for delete to authenticated
  using (organisation_id = public.my_org() and public.has_role('comms_officer'));
