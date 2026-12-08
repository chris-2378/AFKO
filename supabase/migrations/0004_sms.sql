-- SMS alerts and two-way SMS (FR-ALR-04, FR-SMS-01..03, -05..07).
-- Phone numbers: a salted hash for lookup, plus the number encrypted with a
-- server-only key so alerts can be sent. Neither is ever readable by members.

alter table public.sms_subscribers
  add column if not exists phone_enc text,
  add column if not exists phone_masked text,
  add column if not exists kind text not null default 'subscriber',
  add column if not exists label text;
alter table public.sms_subscribers drop constraint if exists sms_subscribers_kind_check,
  add constraint sms_subscribers_kind_check check (kind in ('subscriber','relay'));

alter table public.alert_deliveries
  add column if not exists subscriber_id uuid references public.sms_subscribers (id) on delete set null,
  add column if not exists recipient_masked text,
  add column if not exists recipient_label text,
  add column if not exists kind text,                      -- 'alert' or 'ended'
  add column if not exists provider text,                  -- 'africastalking' or 'none'
  add column if not exists provider_message_id text,
  add column if not exists error text,
  add column if not exists created_at timestamptz not null default now();
alter table public.alert_deliveries drop constraint if exists alert_deliveries_status_check,
  add constraint alert_deliveries_status_check check (status in ('queued','sent','delivered','failed','confirmed','not_sent'));
create index if not exists alert_deliveries_msg on public.alert_deliveries (provider_message_id);
create index if not exists alert_deliveries_alert on public.alert_deliveries (alert_id);

-- every SMS in and out, with the number masked; the server only (no policies)
create table if not exists public.sms_messages (
  id bigint generated always as identity primary key,
  direction text not null check (direction in ('in','out')),
  phone_hash text,
  phone_masked text,
  text text not null,
  intent text,                 -- report, join, stop, status, confirm, rumour, help, unknown
  lang text,
  details jsonb not null default '{}'::jsonb,
  provider_id text,
  created_at timestamptz not null default now()
);
create index if not exists sms_messages_created on public.sms_messages (created_at desc);
alter table public.sms_messages enable row level security;
revoke all on public.sms_messages from anon, authenticated;
grant all on public.sms_messages to service_role;

-- verdict labels the public can compare side by side (FR-PUB-04)
alter table public.verdicts drop constraint if exists verdicts_verdict_check,
  add constraint verdicts_verdict_check check (verdict in ('Confirmed','Under review','Not confirmed','False alarm'));
alter table public.verdicts add column if not exists updated_at timestamptz not null default now();

-- rumour queue: which submissions a rumour check answered, and when
alter table public.rumour_submissions add column if not exists answered_at timestamptz;
alter table public.rumour_submissions add column if not exists reporter_hash text;
