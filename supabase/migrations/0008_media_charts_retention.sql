-- FR-PUB-03 / FR-ORG-10: each organisation chooses which charts appear on its public findings card.
alter table public.organisations
  add column if not exists public_charts text[] not null default array['reports_24h', 'intensity_by_area']::text[];
alter table public.organisations drop constraint if exists organisations_public_charts_check;
alter table public.organisations add constraint organisations_public_charts_check
  check (public_charts <@ array['reports_24h', 'reports_7d', 'intensity_by_area', 'events_week', 'intensity_by_elevation']::text[]);

-- FR-ING-07 / FR-OFF-04: photos and voice notes sent after a report's text.
-- Files live in the private "report-media" bucket; only the server reads them,
-- and members see them through short-lived signed links (NFR-SEC-02, -04).
create table if not exists public.report_media (
  id uuid primary key,                              -- created on the phone, so a resend adds nothing twice
  evidence_id uuid not null references public.evidence (id) on delete cascade,
  kind text not null check (kind in ('photo', 'voice')),
  path text not null,
  mime text not null,
  bytes integer not null check (bytes > 0 and bytes <= 400000),
  duration_s numeric check (duration_s is null or duration_s <= 61),
  created_at timestamptz not null default now()
);
create index if not exists report_media_evidence on public.report_media (evidence_id);
alter table public.report_media enable row level security;
drop policy if exists "combined-data members read report media" on public.report_media;
create policy "combined-data members read report media" on public.report_media for select to authenticated
  using (public.org_can('view_combined'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-media', 'report-media', false, 400000, array['image/jpeg', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
on conflict (id) do nothing;

-- NFR-SEC-05: phone and device hashes older than 90 days are deleted; the reports stay.
create or replace function public.purge_old_hashes() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cutoff timestamptz := now() - interval '90 days';
  n_evidence integer;
  n_sms integer;
  n_rumours integer;
begin
  update public.evidence set reporter_hash = null where reporter_hash is not null and received_at < cutoff;
  get diagnostics n_evidence = row_count;
  update public.sms_messages set phone_hash = null where phone_hash is not null and created_at < cutoff;
  get diagnostics n_sms = row_count;
  update public.rumour_submissions set reporter_hash = null where reporter_hash is not null and created_at < cutoff;
  get diagnostics n_rumours = row_count;
  return jsonb_build_object('evidence', n_evidence, 'sms_messages', n_sms, 'rumour_submissions', n_rumours, 'cutoff', cutoff);
end $$;
revoke all on function public.purge_old_hashes() from public, anon, authenticated;
