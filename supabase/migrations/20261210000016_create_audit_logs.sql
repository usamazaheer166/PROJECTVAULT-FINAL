-- =============================================================================
-- 016  audit_logs  (append-only; immutable via trigger)
-- =============================================================================
create table public.audit_logs (
  id          uuid        primary key default gen_random_uuid(),
  -- NULL when the action came from a trusted server process (service role / SQL editor).
  actor_id    uuid        references public.profiles (id) on delete restrict,
  action      text        not null,
  entity_type text        not null,
  entity_id   uuid,
  old_values  jsonb,
  new_values  jsonb,
  created_at  timestamptz not null default now(),

  constraint audit_logs_action_check check (length(action) between 1 and 100),
  constraint audit_logs_entity_type_check check (length(entity_type) between 1 and 100)
);

comment on table public.audit_logs is
  'Security-relevant change history. Only selected, non-secret columns are snapshotted. Immutable: UPDATE/DELETE/TRUNCATE are rejected by trigger.';
