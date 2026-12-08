-- Table privileges for the Data API roles. RLS still decides which rows.
grant usage on schema public to anon, authenticated, service_role;

-- public: read-only, and only the public tables
grant select on public.organisations, public.quarters, public.verdicts, public.posts to anon;

-- signed-in organisation members: row access decided by the policies in 0001
grant select, insert, update, delete on
  public.organisations, public.profiles, public.quarters, public.settings, public.sensors,
  public.events, public.event_versions, public.evidence, public.verdicts, public.posts,
  public.rumour_submissions, public.alerts, public.alert_deliveries, public.audit_log,
  public.live_locations
to authenticated;

-- the Next.js server (secret key)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.my_org(), public.has_role(text), public.is_super_admin(), public.org_can(text) to anon, authenticated, service_role;

-- migration bookkeeping is never exposed
revoke all on public._migrations from anon, authenticated;
