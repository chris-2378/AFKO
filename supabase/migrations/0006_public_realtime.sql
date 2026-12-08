-- Safe, metadata-only Supabase Realtime updates for the public map.
-- Raw evidence, exact locations and reporter identifiers are never exposed.

create table if not exists public.public_map_updates (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  changed_at timestamptz not null default now()
);

alter table public.public_map_updates enable row level security;

drop policy if exists "public reads public map updates" on public.public_map_updates;
create policy "public reads public map updates"
  on public.public_map_updates
  for select
  to anon, authenticated
  using (true);

grant select on public.public_map_updates to anon, authenticated;

create or replace function public.notify_public_map_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.public_map_updates (kind)
  values (tg_table_name);
  return null;
end;
$$;

drop trigger if exists evidence_public_map_update on public.evidence;
create trigger evidence_public_map_update
  after insert or update or delete on public.evidence
  for each row execute function public.notify_public_map_update();

drop trigger if exists events_public_map_update on public.events;
create trigger events_public_map_update
  after insert or update or delete on public.events
  for each row execute function public.notify_public_map_update();

drop trigger if exists alerts_public_map_update on public.alerts;
create trigger alerts_public_map_update
  after insert or update or delete on public.alerts
  for each row execute function public.notify_public_map_update();

do $$
begin
  alter publication supabase_realtime add table public.public_map_updates;
exception
  when duplicate_object then null;
end;
$$;
