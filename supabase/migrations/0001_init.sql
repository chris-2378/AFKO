-- AFKO schema (SRS 5.1, 5.2, 6.3) and live locations (map guide).
-- Row-level security is on for every table (NFR-SEC-01).
-- Public reads that need grouping (reported cases) go through the Next.js
-- server, which applies the public projection; anon can read only
-- organisations, published verdicts and posts directly.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------
-- Organisations and members
-- ------------------------------------------------------------------
create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text not null,
  logo_url text,
  verified boolean not null default false,
  -- FR-SA-03: what this organisation may see and do
  can_view_combined boolean not null default false,
  can_approve_alerts boolean not null default false,
  can_publish_news boolean not null default false,
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete set null,
  full_name text not null default '',
  -- FR-ORG-02 (plus responder / field_team for live locations)
  roles text[] not null default '{}'
    check (roles <@ array['org_admin','analyst','approver','comms_officer','custodian','responder','field_team']::text[]),
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Helpers used by policies (security definer so they can read profiles under RLS)
create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select organisation_id from public.profiles where id = auth.uid()
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and r = any (roles))
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.org_can(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case perm
      when 'view_combined' then o.can_view_combined
      when 'approve_alerts' then o.can_approve_alerts
      when 'publish_news' then o.can_publish_news
      else false end
    from public.organisations o
    join public.profiles p on p.organisation_id = o.id
    where p.id = auth.uid() and not o.suspended
  ), false)
$$;

-- ------------------------------------------------------------------
-- Configuration (FR-SA-05, NFR-SCA-02): quarters and system settings
-- ------------------------------------------------------------------
create table public.quarters (
  id text primary key,
  name text not null,
  town text not null,
  lat double precision not null,
  lon double precision not null,
  radius_m integer not null
);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------
-- Sensors (stations and seismoscopes)
-- ------------------------------------------------------------------
create table public.sensors (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('station','seismoscope')),
  code text not null unique,
  name text not null,
  lat double precision not null,
  lon double precision not null,
  elevation_m double precision,
  organisation_id uuid references public.organisations (id),
  custodian_id uuid references public.profiles (id),
  status text not null default 'online' check (status in ('online','degraded','offline','maintenance')),
  last_data_at timestamptz,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------
-- Events (current state) and their history
-- ------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  area text,
  lat double precision,
  lon double precision,
  semi_major_km double precision,
  semi_minor_km double precision,
  bearing_deg double precision,
  precision text check (precision in ('preliminary','lower')),
  fit_error_s double precision,
  magnitude double precision,            -- indicative only (FR-FUS-05)
  max_mmi double precision,
  status text not null,                  -- SRS 5.5 wording
  public_status text not null default 'Under review'
    check (public_status in ('Confirmed','Under review','Not confirmed','Hidden')),
  confidence double precision not null default 0 check (confidence between 0 and 1),
  breakdown jsonb not null default '{}'::jsonb,   -- S, K, P and details
  offline_sensors jsonb not null default '[]'::jsonb,
  proposed_level text check (proposed_level in ('green','yellow','red')),
  approved_level text check (approved_level in ('green','yellow','red')),
  t_start timestamptz not null,
  t_end timestamptz not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index events_time_idx on public.events (t_start desc);

create table public.event_versions (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  version integer not null,
  snapshot jsonb not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (event_id, version)
);

-- ------------------------------------------------------------------
-- Evidence: one common record for every source (SRS 5.1). Append-only.
-- ------------------------------------------------------------------
create table public.evidence (
  id uuid primary key,                   -- created on the device or adapter
  source text not null check (source in ('station','seismoscope','report','phone_shake','fire')),
  source_ref text,                       -- station/instrument code, report id or SMS session
  sensor_id uuid references public.sensors (id),
  lat double precision,
  lon double precision,
  location_uncertainty_m double precision,
  quarter_id text references public.quarters (id),
  elevation_m double precision,
  t_earliest timestamptz not null,
  t_latest timestamptz not null,
  clock_source text not null check (clock_source in ('gps','network','device','manual')),
  intensity_mmi double precision check (intensity_mmi between 1 and 12),
  measurement jsonb not null default '{}'::jsonb,
  trust double precision not null default 1,
  quality text not null default 'ok' check (quality in ('ok','low','rejected')),
  quality_reason text,
  reporter_hash text,                    -- salted hash of device ID or phone (never raw)
  channel text check (channel in ('web','sms','ussd','relay','portal','api','simulator')),
  corrects_id uuid references public.evidence (id),
  received_at timestamptz not null default now(),
  event_id uuid references public.events (id) on delete set null,
  check (t_latest >= t_earliest)
);
create index evidence_time_idx on public.evidence (t_earliest, t_latest);
create index evidence_event_idx on public.evidence (event_id);
create index evidence_reporter_idx on public.evidence (reporter_hash, received_at desc);

-- append-only: no updates to the observation itself, only to linkage/quality
create or replace function public.evidence_append_only() returns trigger
language plpgsql as $$
begin
  if (new.source, new.source_ref, new.lat, new.lon, new.t_earliest, new.t_latest, new.intensity_mmi, new.measurement)
     is distinct from
     (old.source, old.source_ref, old.lat, old.lon, old.t_earliest, old.t_latest, old.intensity_mmi, old.measurement) then
    raise exception 'evidence is append-only: create a correcting record instead';
  end if;
  return new;
end $$;
create trigger evidence_append_only before update on public.evidence
for each row execute function public.evidence_append_only();

-- ------------------------------------------------------------------
-- Verdicts, posts, rumours
-- ------------------------------------------------------------------
create table public.verdicts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  organisation_id uuid not null references public.organisations (id),
  author_id uuid references public.profiles (id),
  verdict text not null,
  summary text not null default '',
  published_at timestamptz not null default now(),
  unique (event_id, organisation_id)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id),
  author_id uuid references public.profiles (id),
  category text not null check (category in ('Update','Advisory','Event','Rumour check')),
  title text not null,
  body text not null default '',
  rumour text,
  verdict_label text check (verdict_label in ('True','False','Misleading','Under review')),
  lang text not null default 'en' check (lang in ('en','fr')),
  published_at timestamptz not null default now()
);

create table public.rumour_submissions (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 3 and 500),
  quarter_id text references public.quarters (id),
  source text not null default 'web' check (source in ('web','sms')),
  status text not null default 'new' check (status in ('new','checking','answered','dismissed')),
  post_id uuid references public.posts (id),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------
-- Alerts, SMS subscribers, audit log
-- ------------------------------------------------------------------
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events (id),
  level text not null check (level in ('green','yellow','red')),
  status text not null default 'proposed' check (status in ('proposed','approved','held','superseded')),
  message text not null,
  areas text[] not null default '{}',
  hold_reason text,
  decided_by uuid references public.profiles (id),
  decided_by_org uuid references public.organisations (id),
  proposed_at timestamptz not null default now(),
  decided_at timestamptz,
  check (status <> 'held' or coalesce(hold_reason, '') <> '')   -- FR-ALR-02
);

create table public.alert_deliveries (
  id bigint generated always as identity primary key,
  alert_id uuid not null references public.alerts (id) on delete cascade,
  channel text not null check (channel in ('app','sms','relay')),
  recipient_hash text,
  status text not null default 'queued' check (status in ('queued','sent','failed','confirmed')),
  sent_at timestamptz,
  confirmed_at timestamptz
);

create table public.sms_subscribers (
  id uuid primary key default gen_random_uuid(),
  phone_hash text not null,               -- salted hash only (NFR-SEC-03)
  quarter_id text not null references public.quarters (id),
  lang text not null default 'en' check (lang in ('en','fr')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (phone_hash, quarter_id)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id),
  organisation_id uuid references public.organisations (id),
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------
-- Live locations (map guide): authorised tracking only, auto-expiring
-- ------------------------------------------------------------------
create table public.live_locations (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('responder','field_team','drone_mission')),
  subject_id uuid not null,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  heading_deg double precision,
  speed_mps double precision,
  recorded_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index live_locations_subject_idx on public.live_locations (subject_type, subject_id);
create index live_locations_recorded_at_idx on public.live_locations (recorded_at desc);

-- ------------------------------------------------------------------
-- Row-level security
-- ------------------------------------------------------------------
alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.quarters enable row level security;
alter table public.settings enable row level security;
alter table public.sensors enable row level security;
alter table public.events enable row level security;
alter table public.event_versions enable row level security;
alter table public.evidence enable row level security;
alter table public.verdicts enable row level security;
alter table public.posts enable row level security;
alter table public.rumour_submissions enable row level security;
alter table public.alerts enable row level security;
alter table public.alert_deliveries enable row level security;
alter table public.sms_subscribers enable row level security;
alter table public.audit_log enable row level security;
alter table public.live_locations enable row level security;

-- Public (anon + signed in): organisations, quarters, verdicts, posts
create policy "public reads active organisations" on public.organisations for select using (not suspended);
create policy "public reads quarters" on public.quarters for select using (true);
create policy "public reads verdicts" on public.verdicts for select using (true);
create policy "public reads posts" on public.posts for select using (true);

-- Super admin manages organisations, settings, audit log (FR-SA-*)
create policy "super admin manages organisations" on public.organisations for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy "super admin manages quarters" on public.quarters for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy "members read settings" on public.settings for select to authenticated using (true);
create policy "super admin manages settings" on public.settings for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy "super admin reads audit log" on public.audit_log for select using (public.is_super_admin());

-- Profiles: see yourself and your organisation; org admin manages own org only (FR-ORG-11)
create policy "read own org profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or organisation_id = public.my_org() or public.is_super_admin());
create policy "org admin manages own org members" on public.profiles for update to authenticated
  using ((public.has_role('org_admin') and organisation_id = public.my_org()) or public.is_super_admin())
  with check ((public.has_role('org_admin') and organisation_id = public.my_org() and not is_super_admin) or public.is_super_admin());
create policy "super admin creates profiles" on public.profiles for insert to authenticated with check (public.is_super_admin());
create policy "super admin deletes profiles" on public.profiles for delete to authenticated
  using (public.is_super_admin() or (public.has_role('org_admin') and organisation_id = public.my_org()));

-- Combined data: organisations allowed to view it (FR-SA-03)
create policy "view sensors" on public.sensors for select to authenticated
  using (public.org_can('view_combined') or organisation_id = public.my_org());
create policy "org manages own sensors" on public.sensors for all to authenticated
  using (organisation_id = public.my_org() and public.has_role('org_admin'))
  with check (organisation_id = public.my_org() and public.has_role('org_admin'));
create policy "view events" on public.events for select to authenticated using (public.org_can('view_combined'));
create policy "view event versions" on public.event_versions for select to authenticated using (public.org_can('view_combined'));
create policy "view evidence" on public.evidence for select to authenticated using (public.org_can('view_combined'));
-- FR-ING-04: custodians enter readings for instruments at their site
create policy "custodian adds seismoscope readings" on public.evidence for insert to authenticated
  with check (
    source = 'seismoscope' and public.has_role('custodian')
    and exists (select 1 from public.sensors s where s.id = sensor_id and s.custodian_id = auth.uid())
  );

-- Verdicts and posts: only under your own organisation (FR-ORG-07, FR-ORG-08)
create policy "analyst publishes own org verdict" on public.verdicts for insert to authenticated
  with check (organisation_id = public.my_org() and public.has_role('analyst') and author_id = auth.uid());
create policy "analyst edits own org verdict" on public.verdicts for update to authenticated
  using (organisation_id = public.my_org() and public.has_role('analyst'))
  with check (organisation_id = public.my_org());
create policy "comms officer publishes own org posts" on public.posts for insert to authenticated
  with check (organisation_id = public.my_org() and public.has_role('comms_officer') and public.org_can('publish_news') and author_id = auth.uid());
create policy "comms officer edits own org posts" on public.posts for update to authenticated
  using (organisation_id = public.my_org() and public.has_role('comms_officer'))
  with check (organisation_id = public.my_org());

-- Rumours: members read the queue (FR-ORG-09); public submits through the server API
create policy "members read rumours" on public.rumour_submissions for select to authenticated using (public.my_org() is not null);
create policy "comms officer updates rumours" on public.rumour_submissions for update to authenticated using (public.has_role('comms_officer'));

-- Alerts: members read; approvers of permitted orgs decide (FR-ALR-02)
create policy "members read alerts" on public.alerts for select to authenticated using (public.my_org() is not null);
create policy "approver decides alerts" on public.alerts for update to authenticated
  using (public.has_role('approver') and public.org_can('approve_alerts'))
  with check (public.has_role('approver') and public.org_can('approve_alerts') and decided_by = auth.uid() and decided_by_org = public.my_org());
create policy "members read deliveries" on public.alert_deliveries for select to authenticated using (public.my_org() is not null);
-- sms_subscribers: no policies → only the server (secret key) can touch it

-- Live locations (map guide)
create policy "authorised users insert own live location" on public.live_locations for insert to authenticated
  with check (auth.uid() = subject_id and (public.has_role('responder') or public.has_role('field_team')));
create policy "authorised users view live locations" on public.live_locations for select to authenticated
  using (public.has_role('analyst') or public.has_role('responder') or public.has_role('org_admin'));

-- ------------------------------------------------------------------
-- Seed configuration
-- ------------------------------------------------------------------
insert into public.quarters (id, name, town, lat, lon, radius_m) values
  ('buea-town','Buea Town','Buea',4.1633,9.2384,800),
  ('great-soppo','Great Soppo','Buea',4.1535,9.2563,700),
  ('bokwango','Bokwango','Buea',4.1343,9.2212,800),
  ('bonduma','Bonduma','Buea',4.1631,9.266,600),
  ('molyko','Molyko','Buea',4.1591,9.2805,800),
  ('mile-16','Bolifamba (Mile 16)','Buea',4.148,9.3025,800),
  ('muea','Muea','Buea',4.1704,9.3071,900),
  ('mutengene','Mutengene','Tiko',4.0901,9.317,1200),
  ('tiko','Tiko','Tiko',4.0756,9.365,1500),
  ('ekona','Ekona','Muyuka',4.2306,9.3309,1200),
  ('limbe-down-beach','Down Beach','Limbe',4.0,9.2114,900),
  ('bota','Bota','Limbe',4.0124,9.1879,900),
  ('idenau','Idenau','Idenau',4.2086,8.9888,1500);

-- FR-SA-05 defaults (SRS 4.2, 5.3)
insert into public.settings (key, value) values
  ('fusion', '{"wave_speed_km_s": 6, "grid_spacing_m": 500, "zone_radius_km": 15,
               "late_window_h": {"station": 1, "report": 24, "seismoscope": 72},
               "confidence_bands": {"high": 0.75, "medium": 0.45},
               "report_window_min": [5, 15], "per_device_limit_min": 10}'),
  ('map_area', '{"min_lat": 3.9, "max_lat": 4.4, "min_lon": 8.9, "max_lon": 9.5}');
