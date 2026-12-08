-- Staff alerts: AFKO (or an analyst / admin of an organisation that sees combined data)
-- notifies named portal members, e.g. a MINAT responder, about a situation or a drone
-- survey task. Delivered as a phone notification to each device the member turned on,
-- with an SMS to their backup number when no device can be reached.
-- Only the server (service role) reads or writes these tables.

create table if not exists public.staff_devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  label text,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index if not exists staff_devices_profile on public.staff_devices (profile_id);

create table if not exists public.staff_contacts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  phone_enc text not null,      -- AES-GCM with SMS_PHONE_KEY, like SMS subscribers
  phone_masked text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_notifications (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references public.profiles (id) on delete set null,
  sender_label text not null,
  recipient_id uuid references public.profiles (id) on delete set null,
  recipient_label text not null,
  recipient_org uuid references public.organisations (id) on delete set null,
  kind text not null check (kind in ('situation', 'drone', 'alert', 'test')),
  title text not null,
  body text not null,
  event_id uuid references public.events (id) on delete set null,
  push_status text not null check (push_status in ('sent', 'failed', 'no_device')),
  push_devices int not null default 0,
  sms_status text not null check (sms_status in ('sent', 'failed', 'not_sent', 'skipped', 'no_phone')),
  created_at timestamptz not null default now(),
  opened_at timestamptz
);
create index if not exists staff_notifications_recipient on public.staff_notifications (recipient_id, created_at desc);
create index if not exists staff_notifications_created on public.staff_notifications (created_at desc);

alter table public.staff_devices enable row level security;
alter table public.staff_contacts enable row level security;
alter table public.staff_notifications enable row level security;
revoke all on public.staff_devices, public.staff_contacts, public.staff_notifications from anon, authenticated;
grant select, insert, update, delete on public.staff_devices, public.staff_contacts, public.staff_notifications to service_role;
