-- Simulation sandbox: Ndemi (or the built-in generator) makes test data for one
-- organisation, AFKO's fusion engine scores it in memory, and the run is kept here
-- so later runs can be different. Nothing here reaches the public site.

-- what kind of organisation it is, so simulated data fits it
alter table public.organisations add column if not exists kind text not null default 'other'
  check (kind in ('ministry', 'research', 'university', 'hospital', 'school', 'ngo', 'council', 'other'));
alter table public.organisations add column if not exists about text;

create table if not exists public.simulation_runs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_label text,
  generator text not null check (generator in ('ndemi', 'built_in')),
  plan jsonb not null,            -- the scenario Ndemi chose
  summary jsonb not null,         -- counts of simulated data per source
  result jsonb not null,          -- the engine's outcome, score and breakdown
  created_at timestamptz not null default now()
);
create index if not exists simulation_runs_org on public.simulation_runs (organisation_id, created_at desc);

-- only the server (service role) reads or writes it
alter table public.simulation_runs enable row level security;
revoke all on public.simulation_runs from anon, authenticated;
