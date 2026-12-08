-- the server writes push subscriptions with the service role (0009 revoked public access only)
grant select, insert, update, delete on public.push_subscriptions to service_role;
