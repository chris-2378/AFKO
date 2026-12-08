-- FR-ALR-04: approved alerts pushed to phones that asked for them (Web Push),
-- even when the AFKO page is closed. One row per browser and quarter.
-- No personal data: the endpoint is a random address issued by the browser's push service.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  quarter_id text not null references public.quarters (id),
  lang text not null default 'en' check (lang in ('en', 'fr')),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  failures int not null default 0,
  unique (endpoint, quarter_id)
);
create index if not exists push_subscriptions_quarter on public.push_subscriptions (quarter_id);

-- only the server (service role) reads or writes it
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- push deliveries are recorded next to SMS and relay ones
alter table public.alert_deliveries drop constraint if exists alert_deliveries_channel_check;
alter table public.alert_deliveries add constraint alert_deliveries_channel_check check (channel in ('app', 'sms', 'relay', 'push'));
