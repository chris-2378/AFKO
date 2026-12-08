-- Removing a member must not erase or block history: links to the person
-- become null, and the audit log keeps a readable label of who acted.
alter table public.audit_log add column if not exists actor_label text;
update public.audit_log a set actor_label = p.full_name from public.profiles p where a.actor_id = p.id and a.actor_label is null;

alter table public.audit_log drop constraint if exists audit_log_actor_id_fkey,
  add constraint audit_log_actor_id_fkey foreign key (actor_id) references public.profiles (id) on delete set null;
alter table public.alerts drop constraint if exists alerts_decided_by_fkey,
  add constraint alerts_decided_by_fkey foreign key (decided_by) references public.profiles (id) on delete set null;
alter table public.verdicts drop constraint if exists verdicts_author_id_fkey,
  add constraint verdicts_author_id_fkey foreign key (author_id) references public.profiles (id) on delete set null;
alter table public.posts drop constraint if exists posts_author_id_fkey,
  add constraint posts_author_id_fkey foreign key (author_id) references public.profiles (id) on delete set null;
alter table public.sensors drop constraint if exists sensors_custodian_id_fkey,
  add constraint sensors_custodian_id_fkey foreign key (custodian_id) references public.profiles (id) on delete set null;

-- an alert keeps the name of whoever decided it
alter table public.alerts add column if not exists decided_by_label text;
update public.alerts a set decided_by_label = p.full_name from public.profiles p where a.decided_by = p.id and a.decided_by_label is null;
