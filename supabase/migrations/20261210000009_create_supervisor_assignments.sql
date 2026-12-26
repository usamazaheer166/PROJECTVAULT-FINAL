-- =============================================================================
-- 009  supervisor_assignments  (source of truth for supervision, with history)
-- =============================================================================
create table public.supervisor_assignments (
  id                 uuid        primary key default gen_random_uuid(),
  project_id         uuid        not null references public.projects (id) on delete restrict,
  supervisor_id      uuid        not null references public.profiles (id) on delete restrict,
  assigned_by        uuid        not null references public.profiles (id) on delete restrict,
  assignment_status  text        not null default 'active',
  assigned_at        timestamptz not null default now(),
  ended_at           timestamptz,
  created_at         timestamptz not null default now(),

  constraint supervisor_assignments_status_check
    check (assignment_status in ('active', 'completed', 'reassigned', 'revoked')),
  -- ended_at is set exactly when the assignment is no longer active.
  constraint supervisor_assignments_ended_check
    check ((assignment_status = 'active') = (ended_at is null)),
  constraint supervisor_assignments_dates_check
    check (ended_at is null or ended_at >= assigned_at)
);

-- Only ONE active supervisor per project (history rows are unconstrained).
create unique index supervisor_assignments_one_active_per_project_idx
  on public.supervisor_assignments (project_id)
  where assignment_status = 'active';

comment on table public.supervisor_assignments is
  'Assignment history. The active row drives access control; projects.assigned_supervisor_id mirrors it.';
