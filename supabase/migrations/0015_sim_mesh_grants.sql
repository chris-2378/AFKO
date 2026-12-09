-- the server reads and writes simulation runs and mesh data with the service role
grant select, insert, update, delete on public.simulation_runs, public.mesh_nodes, public.mesh_packets to service_role;
