-- Drones and mesh (software side). A drone flies over places the ground devices do not
-- cover, records readings and sends them as signed packets. Ground devices (stations,
-- seismoscopes, community relay boxes) pass packets from one to the next (a mesh) until
-- one with internet (a gateway) uploads them to /api/mesh. The drone hardware is not here.

create table if not exists public.mesh_nodes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  role text not null check (role in ('gateway', 'relay')),  -- gateway: has internet and uploads
  lat double precision not null,
  lon double precision not null,
  range_km double precision not null default 6,             -- radio reach to the next device
  sensor_id uuid references public.sensors (id) on delete set null,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.mesh_packets (
  id uuid primary key,                       -- the drone's packet id: duplicates over other routes are dropped
  drone text not null,
  seq int not null,
  kind text not null check (kind in ('ground_motion', 'gas', 'thermal', 'observation', 'status')),
  observed_at timestamptz not null,
  lat double precision,
  lon double precision,
  alt_m double precision,
  data jsonb not null default '{}',
  hops jsonb not null default '[]',          -- [{ node, t, rssi }] in order: drone → … → gateway
  gateway text,
  routes_seen int not null default 1,        -- the same packet arriving over more than one route
  simulated boolean not null default false,
  evidence_id uuid,
  received_at timestamptz not null default now()
);
create index if not exists mesh_packets_received on public.mesh_packets (received_at desc);

alter table public.mesh_nodes enable row level security;
alter table public.mesh_packets enable row level security;
revoke all on public.mesh_nodes from anon, authenticated;
revoke all on public.mesh_packets from anon, authenticated;
