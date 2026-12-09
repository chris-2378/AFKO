-- Phones with the AFKO app can follow "all of Fako": they get every approved alert.
-- Such a subscription has no quarter (quarter_id is null). One per browser.
alter table public.push_subscriptions alter column quarter_id drop not null;
create unique index if not exists push_subscriptions_all_fako on public.push_subscriptions (endpoint) where quarter_id is null;
