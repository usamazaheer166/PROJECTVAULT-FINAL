-- =============================================================================
-- 007  projects  (+ proposal_revisions)
-- =============================================================================
-- Design decision: a proposal IS the project row in its early lifecycle
-- (draft -> submitted -> approved). No duplicate "proposal" vs "project" records.
-- Proposal history is preserved by:
--   * proposal_revisions  : immutable content snapshot taken at every submission
--   * proposal_reviews    : every review decision (migration 008)

create sequence public.project_code_seq;

create table public.projects (
  id                       uuid        primary key default gen_random_uuid(),
  project_title            text        not null,
  project_code             text        not null default ('PV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.project_code_seq')::text, 4, '0')),
  abstract                 text,
  description              text,
  category                 text,
  department_id            uuid        not null references public.departments (id)       on delete restrict,
  academic_session_id      uuid        not null references public.academic_sessions (id) on delete restrict,
  team_id                  uuid        not null,
  created_by               uuid        not null references public.profiles (id)          on delete restrict,
  -- Denormalised cache of the ACTIVE supervisor assignment; maintained by trigger,
  -- never writable by clients (source of truth: supervisor_assignments).
  assigned_supervisor_id   uuid        references public.profiles (id) on delete restrict,
  project_status           text        not null default 'draft',
  proposal_status          text        not null default 'draft',
  proposal_revision        integer     not null default 0,
  priority                 text        not null default 'medium',
  start_date               date,
  expected_completion_date date,
  actual_completion_date   date,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),

  constraint projects_project_code_key unique (project_code),
  constraint projects_title_check      check (length(btrim(project_title)) between 5 and 300),
  constraint projects_abstract_check   check (abstract is null or length(abstract) <= 5000),
  constraint projects_description_check check (description is null or length(description) <= 50000),
  constraint projects_category_check   check (category is null or length(category) <= 100),
  constraint projects_project_status_check check (project_status in
    ('draft', 'pending_review', 'approved', 'rejected', 'in_progress', 'under_review', 'completed', 'cancelled')),
  constraint projects_proposal_status_check check (proposal_status in
    ('draft', 'submitted', 'under_review', 'approved', 'rejected', 'revision_requested')),
  constraint projects_priority_check   check (priority in ('low', 'medium', 'high')),
  constraint projects_revision_check   check (proposal_revision >= 0),
  constraint projects_expected_dates_check check (expected_completion_date is null or start_date is null or expected_completion_date >= start_date),
  constraint projects_actual_dates_check   check (actual_completion_date is null or start_date is null or actual_completion_date >= start_date),
  -- completion date exists exactly when the project is completed (trigger fills it in).
  constraint projects_completion_consistency check ((project_status = 'completed') = (actual_completion_date is not null)),

  -- The team must exist AND belong to the same department/session as the project.
  constraint projects_team_dept_session_fkey
    foreign key (team_id, department_id, academic_session_id)
    references public.teams (id, department_id, academic_session_id) on delete restrict
);

-- A team may have only one "live" project (rejected/cancelled ones don't count, so it can re-propose).
create unique index projects_one_live_project_per_team_idx
  on public.projects (team_id)
  where project_status not in ('rejected', 'cancelled');

comment on table  public.projects is 'Project lifecycle record (proposal -> approved project -> completion).';
comment on column public.projects.proposal_status is 'Reviewer-driven; project_status for the proposal phase is derived from it by trigger.';
comment on column public.projects.proposal_revision is 'Incremented by trigger each time the proposal is (re)submitted.';
comment on column public.projects.assigned_supervisor_id is 'Cache of the active supervisor_assignments row. Read-only for clients.';

-- Immutable per-submission snapshot of proposal content.
create table public.proposal_revisions (
  id               uuid        primary key default gen_random_uuid(),
  project_id       uuid        not null references public.projects (id) on delete restrict,
  revision_number  integer     not null,
  project_title    text        not null,
  abstract         text,
  description      text,
  category         text,
  submitted_by     uuid        not null references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),

  constraint proposal_revisions_project_revision_key unique (project_id, revision_number),
  constraint proposal_revisions_number_check check (revision_number >= 1)
);

comment on table public.proposal_revisions is 'Immutable snapshots of a proposal at each submission. Written only by trigger.';
