-- ============================================================================
-- ProjectVault - Combined Migrations (001 to 038) + Starter Seed Data
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- and click RUN once on a fresh Supabase project.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000001_create_extensions_and_schemas.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 001  Foundation: private schema + shared trigger helpers
-- ProjectVault database foundation (Cloud 2)
-- =============================================================================
-- The `private` schema holds helper/trigger functions. It is NOT exposed through
-- the Supabase Data API (PostgREST only exposes `public`), so nothing in it can
-- be called as an RPC by API clients.
--
-- No extra extensions are required: gen_random_uuid() is built into PostgreSQL 13+.

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated, service_role;

comment on schema private is
  'ProjectVault internal helpers (RLS helper functions, trigger functions). Not exposed via the Data API.';

-- Generic updated_at maintenance (attached to tables in migration 019).
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function private.set_updated_at() is
  'BEFORE UPDATE trigger function: stamps updated_at with now().';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000002_create_departments.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 002  departments
-- =============================================================================
create table public.departments (
  id               uuid        primary key default gen_random_uuid(),
  department_name  text        not null,
  department_code  text        not null,
  description      text,
  status           text        not null default 'active',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint departments_code_key         unique (department_code),
  constraint departments_name_not_blank   check (length(btrim(department_name)) between 2 and 200),
  constraint departments_code_format      check (department_code ~ '^[A-Z0-9]{2,10}$'),
  constraint departments_status_check     check (status in ('active', 'inactive'))
);

-- Case/whitespace-insensitive duplicate-name protection ("Computer Science" vs " computer science ").
create unique index departments_name_unique_idx
  on public.departments (lower(btrim(department_name)));

comment on table  public.departments is 'University departments. Referenced by profiles, teams and projects.';
comment on column public.departments.department_code is 'Short unique upper-case code, e.g. CS, SE, EE.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000003_create_academic_sessions.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 003  academic_sessions
-- =============================================================================
create table public.academic_sessions (
  id            uuid        primary key default gen_random_uuid(),
  session_name  text        not null,
  start_date    date        not null,
  end_date      date        not null,
  status        text        not null default 'upcoming',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint academic_sessions_name_key    unique (session_name),
  constraint academic_sessions_name_check  check (length(btrim(session_name)) between 2 and 100),
  constraint academic_sessions_dates_check check (end_date > start_date),
  constraint academic_sessions_status_check
    check (status in ('upcoming', 'current', 'completed', 'archived'))
);

-- At most ONE session may be 'current' at any time.
create unique index academic_sessions_single_current_idx
  on public.academic_sessions ((true))
  where status = 'current';

comment on table public.academic_sessions is
  'Academic years/sessions. status: upcoming -> current -> completed -> archived. Only one row may be current.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000004_create_profiles.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 004  profiles  (application-level identity; 1:1 with auth.users)
-- =============================================================================
-- Supabase Auth owns credentials. This table holds NO passwords or tokens.
create table public.profiles (
  id                   uuid        primary key references auth.users (id) on delete cascade,
  full_name            text        not null default '',
  email                text        not null,
  role                 text        not null default 'user',
  department_id        uuid        references public.departments (id) on delete restrict,
  registration_number  text,
  phone                text,
  avatar_url           text,
  account_status       text        not null default 'active',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  -- Canonical roles: admin (administrator), worker (supervisor), user (student).
  constraint profiles_role_check           check (role in ('admin', 'worker', 'user')),
  constraint profiles_account_status_check check (account_status in ('active', 'pending', 'suspended', 'deactivated')),
  constraint profiles_email_format_check   check (position('@' in email) > 1 and length(email) <= 320),
  constraint profiles_full_name_length     check (length(full_name) <= 200),
  constraint profiles_phone_length         check (phone is null or length(phone) <= 32),
  constraint profiles_avatar_url_length    check (avatar_url is null or length(avatar_url) <= 2048),
  constraint profiles_registration_not_blank
    check (registration_number is null or length(btrim(registration_number)) > 0)
);

-- Email uniqueness is case-insensitive.
create unique index profiles_email_unique_idx on public.profiles (lower(email));

-- A registration number identifies one person (NULLs allowed, e.g. for staff).
create unique index profiles_registration_number_unique_idx
  on public.profiles (registration_number)
  where registration_number is not null;

comment on table  public.profiles is 'One row per Supabase Auth user. Role and status are changed only by admins (RPC) or trusted server code.';
comment on column public.profiles.role is 'admin | worker | user. NEVER taken from client input or auth metadata.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000005_create_teams.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 005  teams
-- =============================================================================
create sequence public.team_code_seq;

create table public.teams (
  id                   uuid        primary key default gen_random_uuid(),
  team_name            text        not null,
  team_code            text        not null default ('TM-' || lpad(nextval('public.team_code_seq')::text, 5, '0')),
  department_id        uuid        not null references public.departments (id)       on delete restrict,
  academic_session_id  uuid        not null references public.academic_sessions (id) on delete restrict,
  created_by           uuid        not null references public.profiles (id)          on delete restrict,
  status               text        not null default 'forming',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint teams_team_code_key        unique (team_code),
  constraint teams_team_code_format     check (team_code ~ '^[A-Z0-9-]{3,24}$'),
  constraint teams_name_check           check (length(btrim(team_name)) between 2 and 120),
  constraint teams_status_check         check (status in ('forming', 'active', 'locked', 'disbanded')),
  -- Targets for composite foreign keys (keep child rows consistent with the team).
  constraint teams_id_session_key       unique (id, academic_session_id),
  constraint teams_id_dept_session_key  unique (id, department_id, academic_session_id)
);

create unique index teams_name_per_session_unique_idx
  on public.teams (academic_session_id, lower(btrim(team_name)));

alter sequence public.team_code_seq owned by public.teams.team_code;

comment on table public.teams is 'Student project teams, scoped to one department and one academic session.';
comment on column public.teams.status is 'forming -> active -> locked (frozen) | disbanded.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000006_create_team_members.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 006  team_members  (junction: teams <-> student profiles, with history)
-- =============================================================================
create table public.team_members (
  id                   uuid        primary key default gen_random_uuid(),
  team_id              uuid        not null references public.teams (id) on delete restrict,
  student_id           uuid        not null references public.profiles (id) on delete restrict,
  -- Copied from the team by trigger; lets us enforce "one active team per session" with a plain index.
  academic_session_id  uuid        not null references public.academic_sessions (id) on delete restrict,
  member_role          text        not null default 'member',
  status               text        not null default 'active',
  joined_at            timestamptz not null default now(),
  left_at              timestamptz,

  constraint team_members_team_student_key unique (team_id, student_id),
  constraint team_members_role_check       check (member_role in ('leader', 'member')),
  constraint team_members_status_check     check (status in ('active', 'left', 'removed')),
  -- left_at is set exactly when the membership is no longer active.
  constraint team_members_left_at_check    check ((status = 'active') = (left_at is null)),
  -- A leader must be an active member (demote first, then leave).
  constraint team_members_leader_active    check (member_role <> 'leader' or status = 'active'),
  -- Session must match the team's session.
  constraint team_members_team_session_fkey
    foreign key (team_id, academic_session_id) references public.teams (id, academic_session_id) on delete restrict
);

-- Exactly one ACTIVE leader per team.
create unique index team_members_one_active_leader_idx
  on public.team_members (team_id)
  where member_role = 'leader' and status = 'active';

-- A student can be in only ONE active team per academic session.
create unique index team_members_one_active_team_per_session_idx
  on public.team_members (student_id, academic_session_id)
  where status = 'active';

comment on table public.team_members is
  'Team membership with history (active/left/removed). Rows are never deleted by clients; re-joining re-activates the row.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000007_create_projects.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000008_create_proposal_reviews.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 008  proposal_reviews  (append-only decision history)
-- =============================================================================
create table public.proposal_reviews (
  id               uuid        primary key default gen_random_uuid(),
  project_id       uuid        not null references public.projects (id) on delete restrict,
  revision_number  integer     not null,
  reviewer_id      uuid        not null references public.profiles (id) on delete restrict,
  review_status    text        not null,
  comments         text,
  reviewed_at      timestamptz not null default now(),
  created_at       timestamptz not null default now(),

  constraint proposal_reviews_status_check
    check (review_status in ('under_review', 'approved', 'rejected', 'revision_requested')),
  -- Rejections and revision requests must explain why.
  constraint proposal_reviews_reason_required
    check (review_status in ('under_review', 'approved') or length(btrim(coalesce(comments, ''))) > 0),
  constraint proposal_reviews_comments_length check (comments is null or length(comments) <= 10000),
  constraint proposal_reviews_revision_fkey
    foreign key (project_id, revision_number)
    references public.proposal_revisions (project_id, revision_number) on delete restrict
);

comment on table public.proposal_reviews is
  'Every proposal review decision, tied to the exact proposal revision reviewed. Append-only.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000009_create_supervisor_assignments.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000010_create_milestones.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 010  milestones
-- =============================================================================
create table public.milestones (
  id                    uuid          primary key default gen_random_uuid(),
  project_id            uuid          not null references public.projects (id) on delete restrict,
  milestone_title       text          not null,
  description           text,
  milestone_number      integer       not null,
  start_date            date,
  due_date              date          not null,
  completion_date       date,
  milestone_status      text          not null default 'pending',
  completion_percentage numeric(5, 2) not null default 0,
  created_by            uuid          not null references public.profiles (id) on delete restrict,
  created_at            timestamptz   not null default now(),
  updated_at            timestamptz   not null default now(),

  constraint milestones_project_number_key unique (project_id, milestone_number),
  -- Target for composite FKs (submissions/feedback/evaluations must reference a milestone of the SAME project).
  constraint milestones_id_project_key     unique (id, project_id),
  constraint milestones_number_check       check (milestone_number > 0),
  constraint milestones_title_check        check (length(btrim(milestone_title)) between 2 and 200),
  constraint milestones_description_check  check (description is null or length(description) <= 10000),
  constraint milestones_dates_check        check (start_date is null or due_date >= start_date),
  constraint milestones_completion_date_check check (completion_date is null or start_date is null or completion_date >= start_date),
  constraint milestones_status_check check (milestone_status in
    ('pending', 'in_progress', 'submitted', 'under_review', 'approved', 'revision_requested', 'overdue', 'completed')),
  constraint milestones_percentage_check   check (completion_percentage between 0 and 100),
  constraint milestones_completed_is_100   check (milestone_status <> 'completed' or completion_percentage = 100)
);

comment on table public.milestones is 'Project development stages with deadlines. Status transitions are enforced by trigger.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000011_create_submissions.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 011  submissions  (append-only history; every attempt is a new row)
-- =============================================================================
create table public.submissions (
  id                uuid        primary key default gen_random_uuid(),
  project_id        uuid        not null references public.projects (id) on delete restrict,
  milestone_id      uuid,
  submitted_by      uuid        not null references public.profiles (id) on delete restrict,
  submission_type   text        not null,
  title             text        not null,
  description       text,
  submission_status text        not null default 'submitted',
  -- 1,2,3... per (project, milestone, type); assigned by trigger so earlier attempts are never overwritten.
  revision_number   integer     not null default 1,
  submitted_at      timestamptz not null default now(),
  reviewed_by       uuid        references public.profiles (id) on delete restrict,
  reviewed_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint submissions_id_project_key unique (id, project_id),
  constraint submissions_type_check     check (submission_type in ('milestone', 'final_project', 'proposal', 'other')),
  constraint submissions_status_check   check (submission_status in
    ('submitted', 'under_review', 'approved', 'rejected', 'revision_requested')),
  constraint submissions_title_check    check (length(btrim(title)) between 2 and 200),
  constraint submissions_description_check check (description is null or length(description) <= 10000),
  constraint submissions_revision_check check (revision_number >= 1),
  -- milestone submissions reference a milestone; other types never do.
  constraint submissions_milestone_required check ((submission_type = 'milestone') = (milestone_id is not null)),
  constraint submissions_review_pair_check check ((reviewed_by is null) = (reviewed_at is null)),
  -- The milestone must belong to the same project.
  constraint submissions_milestone_project_fkey
    foreign key (milestone_id, project_id) references public.milestones (id, project_id) on delete restrict
);

create unique index submissions_revision_unique_idx
  on public.submissions (project_id, coalesce(milestone_id, '00000000-0000-0000-0000-000000000000'::uuid), submission_type, revision_number);

comment on table public.submissions is 'All proposal/milestone/final submissions. Append-only: re-submitting creates a new revision row.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000012_create_documents.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 012  documents  (metadata for objects stored in Supabase Storage)
-- =============================================================================
-- Path convention (enforced by CHECK):
--   project-documents  : <project_id>/general/<file_name>
--   project-submissions: <project_id>/<submission_id>/<file_name>
create table public.documents (
  id                uuid        primary key default gen_random_uuid(),
  project_id        uuid        not null references public.projects (id) on delete restrict,
  submission_id     uuid,
  uploaded_by       uuid        not null references public.profiles (id) on delete restrict,
  file_name         text        not null,
  file_path         text        not null,
  bucket_name       text        not null,
  file_type         text        not null,
  mime_type         text        not null,
  file_size         bigint      not null,
  document_category text        not null default 'other',
  created_at        timestamptz not null default now(),

  constraint documents_bucket_path_key unique (bucket_name, file_path),
  constraint documents_bucket_check    check (bucket_name in ('project-documents', 'project-submissions')),
  -- submission attachments live in project-submissions, everything else in project-documents
  constraint documents_bucket_matches_submission check ((bucket_name = 'project-submissions') = (submission_id is not null)),
  constraint documents_file_name_check check (length(file_name) between 1 and 255 and position('/' in file_name) = 0),
  constraint documents_file_type_check check (file_type ~ '^[a-z0-9]{1,10}$'),
  constraint documents_extension_matches check (right(lower(file_name), length(file_type) + 1) = '.' || file_type),
  constraint documents_size_check      check (file_size > 0 and file_size <= 104857600),
  constraint documents_mime_check      check (mime_type in (
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'image/png', 'image/jpeg',
    'application/zip', 'application/x-zip-compressed')),
  constraint documents_category_check  check (document_category in
    ('proposal', 'milestone_report', 'final_report', 'source_code', 'presentation', 'supporting', 'other')),
  -- file_path = <project_id>/<general | submission_id>/<file_name>
  constraint documents_path_convention check (
    array_length(string_to_array(file_path, '/'), 1) = 3
    and (string_to_array(file_path, '/'))[1] = project_id::text
    and (string_to_array(file_path, '/'))[2] = coalesce(submission_id::text, 'general')
    and (string_to_array(file_path, '/'))[3] = file_name),
  -- Submission (if any) must belong to the same project.
  constraint documents_submission_project_fkey
    foreign key (submission_id, project_id) references public.submissions (id, project_id) on delete restrict
);

comment on table public.documents is 'Metadata only. Binary files live in Supabase Storage; file_path is the storage object name.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000013_create_feedback.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 013  feedback  (append-only; corrections reference the row they supersede)
-- =============================================================================
create table public.feedback (
  id             uuid        primary key default gen_random_uuid(),
  project_id     uuid        not null references public.projects (id) on delete restrict,
  milestone_id   uuid,
  submission_id  uuid,
  supervisor_id  uuid        not null references public.profiles (id) on delete restrict,
  -- NULL = addressed to the whole team; otherwise to one team member.
  student_id     uuid        references public.profiles (id) on delete restrict,
  feedback_text  text        not null,
  feedback_type  text        not null default 'general',
  supersedes_id  uuid        references public.feedback (id) on delete restrict,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint feedback_text_check check (length(btrim(feedback_text)) between 1 and 10000),
  constraint feedback_type_check check (feedback_type in
    ('general', 'milestone', 'submission', 'revision_request', 'approval', 'final')),
  constraint feedback_milestone_required  check (feedback_type <> 'milestone'  or milestone_id  is not null),
  constraint feedback_submission_required check (feedback_type <> 'submission' or submission_id is not null),
  constraint feedback_not_self_superseding check (supersedes_id is distinct from id),
  constraint feedback_milestone_project_fkey
    foreign key (milestone_id, project_id) references public.milestones (id, project_id) on delete restrict,
  constraint feedback_submission_project_fkey
    foreign key (submission_id, project_id) references public.submissions (id, project_id) on delete restrict
);

comment on table public.feedback is 'Supervisor feedback. Clients can only INSERT; to correct feedback, insert a new row with supersedes_id set.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000014_create_evaluations.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 014  evaluations  (revisioned; one current evaluation per evaluator per target)
-- =============================================================================
create table public.evaluations (
  id                    uuid          primary key default gen_random_uuid(),
  project_id            uuid          not null references public.projects (id) on delete restrict,
  milestone_id          uuid,
  evaluator_id          uuid          not null references public.profiles (id) on delete restrict,
  evaluation_type       text          not null,
  marks_obtained        numeric(6, 2) not null,
  total_marks           numeric(6, 2) not null,
  comments              text,
  evaluation_date       date          not null default current_date,
  revision_number       integer       not null default 1,
  is_current            boolean       not null default true,
  supersedes_id         uuid          references public.evaluations (id) on delete restrict,
  -- Marks stay hidden from students until released by the evaluator/admin.
  released_to_students  boolean       not null default false,
  created_at            timestamptz   not null default now(),
  updated_at            timestamptz   not null default now(),

  constraint evaluations_type_check     check (evaluation_type in ('milestone', 'final')),
  constraint evaluations_milestone_required check ((evaluation_type = 'milestone') = (milestone_id is not null)),
  constraint evaluations_marks_nonneg   check (marks_obtained >= 0),
  constraint evaluations_total_positive check (total_marks > 0),
  constraint evaluations_marks_within_total check (marks_obtained <= total_marks),
  constraint evaluations_comments_check check (comments is null or length(comments) <= 10000),
  constraint evaluations_revision_check check (revision_number >= 1),
  constraint evaluations_milestone_project_fkey
    foreign key (milestone_id, project_id) references public.milestones (id, project_id) on delete restrict
);

-- Only one CURRENT evaluation per (project, milestone-or-final, evaluator). Panels (several evaluators) are allowed.
create unique index evaluations_one_current_idx
  on public.evaluations (project_id, coalesce(milestone_id, '00000000-0000-0000-0000-000000000000'::uuid), evaluation_type, evaluator_id)
  where is_current;

create unique index evaluations_revision_unique_idx
  on public.evaluations (project_id, coalesce(milestone_id, '00000000-0000-0000-0000-000000000000'::uuid), evaluation_type, evaluator_id, revision_number);

comment on table public.evaluations is 'Milestone/final marks. Re-evaluating inserts a new revision; the previous row becomes is_current=false (history kept).';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000015_create_notifications.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 015  notifications
-- =============================================================================
create table public.notifications (
  id                     uuid        primary key default gen_random_uuid(),
  recipient_id           uuid        not null references public.profiles (id) on delete cascade,
  title                  text        not null,
  message                text        not null,
  notification_type      text        not null default 'system',
  related_project_id     uuid        references public.projects (id)    on delete set null,
  related_submission_id  uuid        references public.submissions (id) on delete set null,
  related_milestone_id   uuid        references public.milestones (id)  on delete set null,
  is_read                boolean     not null default false,
  read_at                timestamptz,
  created_at             timestamptz not null default now(),

  constraint notifications_title_check   check (length(btrim(title)) between 1 and 200),
  constraint notifications_message_check check (length(message) between 1 and 2000),
  constraint notifications_type_check    check (notification_type in
    ('project_update', 'proposal_decision', 'supervisor_feedback', 'milestone_deadline',
     'submission_update', 'evaluation', 'assignment', 'system')),
  constraint notifications_read_consistency check (is_read = (read_at is not null))
);

comment on table public.notifications is 'In-app notifications. Created by triggers / trusted server code; recipients may only mark them read or delete them.';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000016_create_audit_logs.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000017_create_indexes.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 017  Indexes (beyond PK / UNIQUE constraints / partial-unique indexes already created)
-- =============================================================================
-- Strategy: index foreign keys that are joined/filtered often, plus composite and
-- partial indexes for the dashboard queries. Low-cardinality columns are never
-- indexed alone (except where combined/partial) to avoid write overhead.

-- profiles: "users by role", "users by department"
create index profiles_role_idx            on public.profiles (role);
create index profiles_department_idx      on public.profiles (department_id) where department_id is not null;

-- teams
create index teams_department_idx         on public.teams (department_id);
create index teams_session_idx            on public.teams (academic_session_id);
create index teams_created_by_idx         on public.teams (created_by);

-- team_members: "teams of a student" (all history); active lookups are served by the partial unique index
create index team_members_student_idx     on public.team_members (student_id);

-- projects
create index projects_status_idx          on public.projects (project_status);
create index projects_proposal_status_idx on public.projects (proposal_status) where proposal_status in ('submitted', 'under_review');
create index projects_department_idx      on public.projects (department_id);
create index projects_session_status_idx  on public.projects (academic_session_id, project_status);
create index projects_team_idx            on public.projects (team_id);
create index projects_supervisor_idx      on public.projects (assigned_supervisor_id) where assigned_supervisor_id is not null;
create index projects_created_by_idx      on public.projects (created_by);

-- proposal history
create index proposal_revisions_submitted_by_idx on public.proposal_revisions (submitted_by);
create index proposal_reviews_project_idx        on public.proposal_reviews (project_id, created_at desc);
create index proposal_reviews_reviewer_idx       on public.proposal_reviews (reviewer_id);

-- supervisor_assignments: "projects of a supervisor" (access control hot path), "history of a project"
create index supervisor_assignments_supervisor_idx on public.supervisor_assignments (supervisor_id, assignment_status);
create index supervisor_assignments_project_idx    on public.supervisor_assignments (project_id, assigned_at desc);
create index supervisor_assignments_assigned_by_idx on public.supervisor_assignments (assigned_by);

-- milestones: per project ordering is covered by UNIQUE (project_id, milestone_number)
create index milestones_open_due_date_idx on public.milestones (due_date)
  where milestone_status not in ('approved', 'completed');
create index milestones_created_by_idx    on public.milestones (created_by);

-- submissions
create index submissions_project_idx      on public.submissions (project_id, submitted_at desc);
create index submissions_milestone_idx    on public.submissions (milestone_id) where milestone_id is not null;
create index submissions_submitted_by_idx on public.submissions (submitted_by);
create index submissions_review_queue_idx on public.submissions (project_id) where submission_status in ('submitted', 'under_review');
create index submissions_reviewed_by_idx  on public.submissions (reviewed_by) where reviewed_by is not null;

-- documents
create index documents_project_idx        on public.documents (project_id, created_at desc);
create index documents_submission_idx     on public.documents (submission_id) where submission_id is not null;
create index documents_uploaded_by_idx    on public.documents (uploaded_by);

-- feedback
create index feedback_project_idx         on public.feedback (project_id, created_at desc);
create index feedback_milestone_idx       on public.feedback (milestone_id)  where milestone_id  is not null;
create index feedback_submission_idx      on public.feedback (submission_id) where submission_id is not null;
create index feedback_student_idx         on public.feedback (student_id)    where student_id    is not null;
create index feedback_supervisor_idx      on public.feedback (supervisor_id);

-- evaluations
create index evaluations_project_idx      on public.evaluations (project_id) where is_current;
create index evaluations_milestone_idx    on public.evaluations (milestone_id) where milestone_id is not null;
create index evaluations_evaluator_idx    on public.evaluations (evaluator_id);

-- notifications: "my unread notifications, newest first"
create index notifications_recipient_idx  on public.notifications (recipient_id, is_read, created_at desc);
create index notifications_project_idx    on public.notifications (related_project_id) where related_project_id is not null;
create index notifications_deadline_dedupe_idx
  on public.notifications (related_milestone_id, recipient_id)
  where notification_type = 'milestone_deadline';

-- audit_logs
create index audit_logs_entity_idx        on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_actor_idx         on public.audit_logs (actor_id, created_at desc) where actor_id is not null;
create index audit_logs_created_idx       on public.audit_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000018_create_helper_functions.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 018  Role + relationship helper functions (used by RLS policies and triggers)
-- =============================================================================
-- Why SECURITY DEFINER here?
--   RLS policies on table A often need to look at table B (e.g. "is the caller a
--   member of this project's team?"). If those lookups ran with the caller's
--   rights they would themselves be filtered by RLS and could recurse infinitely.
--   These helpers are tiny, read-only, STABLE, pinned to search_path = '' and
--   always derive identity from auth.uid() - they never accept a user id from
--   the caller for authorization decisions about "me".

-- ---- generic -----------------------------------------------------------------
create or replace function private.safe_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end;
$$;

-- True for server-side callers: SQL editor / migrations (postgres), service role key.
-- Client JWTs run as `authenticated` / `anon`, never as these roles.
create or replace function private.is_trusted_caller()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('postgres', 'supabase_admin', 'service_role');
$$;

-- ---- identity ----------------------------------------------------------------
-- Role of the calling user, or NULL when not logged in / no profile / not active.
create or replace function private.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.account_status = 'active';
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'admin', false); $$;

create or replace function private.is_worker()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'worker', false); $$;

create or replace function private.is_student()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'user', false); $$;

create or replace function private.my_department_id()
returns uuid language sql stable security definer set search_path = ''
as $$ select p.department_id from public.profiles p where p.id = auth.uid(); $$;

-- ---- teams -------------------------------------------------------------------
-- Active membership.
create or replace function private.is_active_team_member(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.student_id = auth.uid() and tm.status = 'active');
$$;

-- Read access to a team: active OR historical ('left') members. 'removed' members lose access.
create or replace function private.is_team_member_read(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.student_id = auth.uid() and tm.status in ('active', 'left'));
$$;

create or replace function private.is_team_leader(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.student_id = auth.uid()
      and tm.member_role = 'leader' and tm.status = 'active');
$$;

create or replace function private.is_team_creator(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.teams t where t.id = p_team_id and t.created_by = auth.uid());
$$;

create or replace function private.team_has_members(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.team_members tm where tm.team_id = p_team_id); $$;

-- Supervisor (worker) assigned to any live-or-finished project of this team.
create or replace function private.is_team_supervisor_read(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'worker', false) and exists (
    select 1
    from public.projects pr
    join public.supervisor_assignments a on a.project_id = pr.id
    where pr.team_id = p_team_id
      and a.supervisor_id = auth.uid()
      and a.assignment_status in ('active', 'completed'));
$$;

-- ---- projects ----------------------------------------------------------------
-- WRITE-grade supervision: only the ACTIVE assignee.
create or replace function private.is_project_supervisor(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'worker', false) and exists (
    select 1 from public.supervisor_assignments a
    where a.project_id = p_project_id and a.supervisor_id = auth.uid() and a.assignment_status = 'active');
$$;

-- READ-grade supervision: active, or finished ('completed') assignments. Reassigned/revoked supervisors lose access.
create or replace function private.is_project_supervisor_read(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'worker', false) and exists (
    select 1 from public.supervisor_assignments a
    where a.project_id = p_project_id and a.supervisor_id = auth.uid()
      and a.assignment_status in ('active', 'completed'));
$$;

create or replace function private.is_active_project_member(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1
    from public.projects pr
    join public.team_members tm on tm.team_id = pr.team_id
    where pr.id = p_project_id and tm.student_id = auth.uid() and tm.status = 'active');
$$;

create or replace function private.is_project_member_read(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1
    from public.projects pr
    join public.team_members tm on tm.team_id = pr.team_id
    where pr.id = p_project_id and tm.student_id = auth.uid() and tm.status in ('active', 'left'));
$$;

create or replace function private.is_project_leader(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1
    from public.projects pr
    join public.team_members tm on tm.team_id = pr.team_id
    where pr.id = p_project_id and tm.student_id = auth.uid()
      and tm.member_role = 'leader' and tm.status = 'active');
$$;

create or replace function private.can_read_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or private.is_project_member_read(p_project_id)
      or private.is_project_supervisor_read(p_project_id);
$$;

create or replace function private.project_is_open(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.projects pr
                 where pr.id = p_project_id and pr.project_status not in ('rejected', 'cancelled', 'completed'));
$$;

-- Students may attach files to a submission only while it is still 'submitted' (not yet reviewed).
create or replace function private.submission_accepts_documents(p_submission_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.submissions s
                 where s.id = p_submission_id and s.submission_status = 'submitted');
$$;

-- ---- profiles ----------------------------------------------------------------
-- Who may SEE a profile row: self, admins, teammates, supervisors of the student's project,
-- and students of the supervisor's project. Everyone else: no.
create or replace function private.can_view_profile(p_profile_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    p_profile_id = auth.uid()
    or private.is_admin()
    -- teammate (shares a team with me, I am active/left member)
    or exists (
      select 1
      from public.team_members mine
      join public.team_members theirs on theirs.team_id = mine.team_id
      where mine.student_id = auth.uid() and mine.status in ('active', 'left')
        and theirs.student_id = p_profile_id and theirs.status in ('active', 'left'))
    -- I supervise a project of this student's team
    or exists (
      select 1
      from public.supervisor_assignments a
      join public.projects pr on pr.id = a.project_id
      join public.team_members tm on tm.team_id = pr.team_id
      where a.supervisor_id = auth.uid() and a.assignment_status in ('active', 'completed')
        and tm.student_id = p_profile_id and tm.status in ('active', 'left'))
    -- this profile supervises a project of MY team
    or exists (
      select 1
      from public.supervisor_assignments a
      join public.projects pr on pr.id = a.project_id
      join public.team_members tm on tm.team_id = pr.team_id
      where a.supervisor_id = p_profile_id and a.assignment_status in ('active', 'completed')
        and tm.student_id = auth.uid() and tm.status in ('active', 'left'));
$$;

-- ---- storage path helpers ----------------------------------------------------
-- Object names follow  <project_id>/<general | submission_id>/<file_name>  (see documents CHECK).
create or replace function private.storage_path_project(p_name text)
returns uuid language sql immutable set search_path = ''
as $$ select private.safe_uuid(split_part(p_name, '/', 1)); $$;

create or replace function private.can_read_storage_object(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_bucket in ('project-documents', 'project-submissions')
     and private.storage_path_project(p_name) is not null
     and private.can_read_project(private.storage_path_project(p_name));
$$;

create or replace function private.can_upload_storage_object(p_bucket text, p_name text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  v_project uuid := private.storage_path_project(p_name);
  v_seg2    text := split_part(p_name, '/', 2);
  v_sub     uuid;
begin
  if v_project is null or p_bucket not in ('project-documents', 'project-submissions') then
    return false;
  end if;
  -- exactly 3 path segments: <project>/<general|submission>/<file>
  if array_length(string_to_array(p_name, '/'), 1) is distinct from 3 or split_part(p_name, '/', 3) = '' then
    return false;
  end if;
  if not private.project_is_open(v_project) then
    return false;
  end if;

  if p_bucket = 'project-documents' then
    if v_seg2 <> 'general' then return false; end if;
    return private.is_admin() or private.is_project_supervisor(v_project) or private.is_active_project_member(v_project);
  end if;

  -- project-submissions: second segment must be an existing submission of this project
  v_sub := private.safe_uuid(v_seg2);
  if v_sub is null or not exists (select 1 from public.submissions s where s.id = v_sub and s.project_id = v_project) then
    return false;
  end if;
  return private.is_admin()
      or private.is_project_supervisor(v_project)
      or (private.is_active_project_member(v_project) and private.submission_accepts_documents(v_sub));
end;
$$;

create or replace function private.can_delete_storage_object(p_bucket text, p_name text, p_owner_id text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_bucket in ('project-documents', 'project-submissions')
     and private.storage_path_project(p_name) is not null
     and (
       private.is_admin()
       or (
         p_owner_id is not null and p_owner_id = auth.uid()::text
         and private.project_is_open(private.storage_path_project(p_name))
         and (p_bucket = 'project-documents'
              or private.submission_accepts_documents(private.safe_uuid(split_part(p_name, '/', 2))))
       )
     );
$$;

-- ---- notification helpers (used by trigger functions) -------------------------
create or replace function private.notify_user(
  p_recipient uuid, p_type text, p_title text, p_message text,
  p_project uuid default null, p_submission uuid default null, p_milestone uuid default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (recipient_id, notification_type, title, message,
                                    related_project_id, related_submission_id, related_milestone_id)
  select p_recipient, p_type, p_title, p_message, p_project, p_submission, p_milestone
  where p_recipient is not null;
$$;

create or replace function private.notify_project_team(
  p_project uuid, p_type text, p_title text, p_message text,
  p_submission uuid default null, p_milestone uuid default null, p_exclude uuid default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (recipient_id, notification_type, title, message,
                                    related_project_id, related_submission_id, related_milestone_id)
  select tm.student_id, p_type, p_title, p_message, p_project, p_submission, p_milestone
  from public.projects pr
  join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
  where pr.id = p_project
    and tm.student_id is distinct from p_exclude;
$$;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000019_triggers_identity_and_teams.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 019  Triggers: updated_at, profile provisioning, profile/team guards
-- =============================================================================

-- ---- updated_at on every table that has the column ---------------------------
do $$
declare t text;
begin
  foreach t in array array['departments','academic_sessions','profiles','teams','projects',
                           'milestones','submissions','feedback','evaluations']
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

-- ---- Profile provisioning contract (auth.users -> profiles) -------------------
-- SAFE DEFAULT. Cloud 3 (auth) may extend it but must keep these rules:
--   * role is ALWAYS 'user' for self-registration; auth metadata is user-controlled and is NEVER used for role
--   * promotion to worker/admin happens only via public.admin_set_user_role() or the service role
--   * users without an email (phone/anonymous auth) get NO profile and therefore NO access (fail closed)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;

  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    btrim(new.email),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''), 200)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep profiles.email aligned with auth.users.email (email change flow).
create or replace function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and btrim(new.email) <> '' then
    update public.profiles set email = btrim(new.email)
    where id = new.id and email is distinct from btrim(new.email);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- ---- profiles: privileged columns are read-only for client sessions ----------
-- Defence in depth on top of column-level GRANTs: even if a GRANT or policy is
-- loosened by mistake, role/status/email/department/registration cannot be changed
-- by an `authenticated` session. Admins use the admin_* RPCs (SECURITY DEFINER,
-- which run as the table owner and are therefore "trusted" here).
create or replace function private.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;

  if new.id                  is distinct from old.id
     or new.role             is distinct from old.role
     or new.account_status   is distinct from old.account_status
     or new.email            is distinct from old.email
     or new.department_id    is distinct from old.department_id
     or new.registration_number is distinct from old.registration_number
     or new.created_at       is distinct from old.created_at then
    raise exception 'profiles: role, account_status, email, department, registration number and id cannot be changed directly'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_profile_update
  before update on public.profiles
  for each row execute function private.guard_profile_update();

-- ---- teams --------------------------------------------------------------------
create or replace function private.validate_team()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_dept_status text;
  v_session_status text;
begin
  if tg_op = 'INSERT' or new.created_by is distinct from old.created_by then
    select role into v_role from public.profiles where id = new.created_by;
    if v_role is distinct from 'user' then
      raise exception 'teams.created_by must be a student (role user)' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    select status into v_dept_status from public.departments where id = new.department_id;
    select status into v_session_status from public.academic_sessions where id = new.academic_session_id;
    if v_dept_status is distinct from 'active' then
      raise exception 'teams: department is not active' using errcode = '23514';
    end if;
    if v_session_status not in ('upcoming', 'current') then
      raise exception 'teams: academic session is not open for new teams' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_team
  before insert or update of created_by on public.teams
  for each row execute function private.validate_team();

-- Non-admin team leaders may only rename the team.
create or replace function private.guard_team_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() or private.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.team_code is distinct from old.team_code
     or new.department_id is distinct from old.department_id
     or new.academic_session_id is distinct from old.academic_session_id
     or new.created_by is distinct from old.created_by
     or new.status is distinct from old.status
     or new.created_at is distinct from old.created_at then
    raise exception 'teams: only the team name can be changed by team leaders' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_team_update
  before update on public.teams
  for each row execute function private.guard_team_update();

-- ---- team_members -------------------------------------------------------------
create or replace function private.validate_team_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_student_dept uuid;
  v_team record;
begin
  -- left_at is derived from status (keeps the CHECK satisfiable for every caller)
  if new.status = 'active' then
    new.left_at := null;
  else
    new.left_at := coalesce(new.left_at, now());
  end if;

  if tg_op = 'INSERT' then
    select t.academic_session_id, t.department_id, t.status
      into v_team
      from public.teams t where t.id = new.team_id;
    if not found then
      raise exception 'team_members: team not found' using errcode = '23503';
    end if;
    new.academic_session_id := v_team.academic_session_id;

    select p.role, p.department_id into v_role, v_student_dept
      from public.profiles p where p.id = new.student_id;
    if v_role is distinct from 'user' then
      raise exception 'team_members: only students (role user) can be team members' using errcode = '23514';
    end if;
    if v_student_dept is not null and v_student_dept <> v_team.department_id then
      raise exception 'team_members: student belongs to a different department than the team' using errcode = '23514';
    end if;
    if new.status = 'active' and v_team.status not in ('forming', 'active') then
      raise exception 'team_members: team is % and cannot accept new active members', v_team.status using errcode = '23514';
    end if;
  else
    -- identity of a membership row never changes
    if new.team_id is distinct from old.team_id
       or new.student_id is distinct from old.student_id
       or new.academic_session_id is distinct from old.academic_session_id then
      raise exception 'team_members: team, student and session are immutable' using errcode = '23514';
    end if;
    if new.status = 'active' and old.status <> 'active' then
      select t.status into v_team from public.teams t where t.id = new.team_id;
      if v_team.status not in ('forming', 'active') then
        raise exception 'team_members: team is % and cannot re-activate members', v_team.status using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_team_member
  before insert or update on public.team_members
  for each row execute function private.validate_team_member();

-- Who may change a membership row (RLS only decides row visibility).
create or replace function private.guard_team_member_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() or private.is_admin() then
    return new;
  end if;

  -- everything except status is frozen for non-admins (roles change via transfer_team_leadership())
  if new.member_role is distinct from old.member_role or new.joined_at is distinct from old.joined_at then
    raise exception 'team_members: member role can only be changed by an admin or transfer_team_leadership()' using errcode = '42501';
  end if;

  -- a student leaving the team themselves
  if old.student_id = auth.uid() and old.member_role = 'member' and old.status = 'active' and new.status = 'left' then
    return new;
  end if;

  -- the team leader managing OTHER members
  if private.is_team_leader(old.team_id) and old.student_id <> auth.uid() and old.member_role = 'member' then
    if old.status = 'active' and new.status = 'removed' then return new; end if;
    if old.status = 'left'   and new.status = 'active'  then return new; end if;  -- re-invite someone who left
  end if;

  raise exception 'team_members: this membership change is not permitted' using errcode = '42501';
end;
$$;

create trigger guard_team_member_update
  before update on public.team_members
  for each row execute function private.guard_team_member_update();

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000020_triggers_project_lifecycle.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 020  Triggers: project lifecycle, proposal reviews, supervisor assignments
-- =============================================================================
-- Pattern used below:
--   * Guard triggers that decide "who is calling" are SECURITY INVOKER, so
--     current_user / auth.uid() reflect the real caller.
--   * Data lookups they need (which RLS would filter) go through tiny
--     SECURITY DEFINER helpers that take explicit ids.

-- ---- lifecycle maps ------------------------------------------------------------
create or replace function private.proposal_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('draft',              'submitted'),
      ('submitted',          'under_review'),
      ('submitted',          'approved'),
      ('submitted',          'rejected'),
      ('submitted',          'revision_requested'),
      ('under_review',       'approved'),
      ('under_review',       'rejected'),
      ('under_review',       'revision_requested'),
      ('revision_requested', 'submitted')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

-- Manual (post-approval) project transitions. draft/pending_review/approved/rejected are DERIVED from proposal_status.
create or replace function private.project_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('draft',          'cancelled'),
      ('pending_review', 'cancelled'),
      ('approved',       'in_progress'),
      ('approved',       'cancelled'),
      ('in_progress',    'under_review'),
      ('in_progress',    'completed'),
      ('in_progress',    'cancelled'),
      ('under_review',   'in_progress'),
      ('under_review',   'completed'),
      ('under_review',   'cancelled')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

-- ---- definer lookups used by the guards ------------------------------------------
create or replace function private.active_supervisor_id(p_project uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select a.supervisor_id from public.supervisor_assignments a
  where a.project_id = p_project and a.assignment_status = 'active';
$$;

create or replace function private.has_matching_review(p_project uuid, p_revision int, p_status text, p_reviewer uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.proposal_reviews r
    where r.project_id = p_project and r.revision_number = p_revision
      and r.review_status = p_status
      and (p_reviewer is null or r.reviewer_id = p_reviewer));
$$;

create or replace function private.has_current_final_evaluation(p_project uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.evaluations e
                 where e.project_id = p_project and e.evaluation_type = 'final' and e.is_current);
$$;

create or replace function private.student_in_team(p_student uuid, p_team uuid, p_active_only boolean)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.team_members tm
                 where tm.team_id = p_team and tm.student_id = p_student
                   and (tm.status = 'active' or (not p_active_only and tm.status = 'left')));
$$;

create or replace function private.snapshot_proposal(
  p_project uuid, p_revision int, p_title text, p_abstract text, p_description text, p_category text, p_by uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.proposal_revisions (project_id, revision_number, project_title, abstract, description, category, submitted_by)
  values (p_project, p_revision, p_title, p_abstract, p_description, p_category, p_by);
$$;

-- ---- projects: INSERT validation ---------------------------------------------------
create or replace function private.validate_project_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The creator must be an active member of the team (admins create on behalf of a team member).
  if not private.student_in_team(new.created_by, new.team_id, true) then
    raise exception 'projects.created_by must be an active member of the team' using errcode = '23514';
  end if;

  if not private.is_trusted_caller()
     and (new.project_status <> 'draft' or new.proposal_status <> 'draft'
          or new.proposal_revision <> 0 or new.assigned_supervisor_id is not null
          or new.actual_completion_date is not null) then
    raise exception 'new projects must start as draft proposals without a supervisor' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_project_insert
  before insert on public.projects
  for each row execute function private.validate_project_insert();

-- ---- projects: UPDATE guard (authorisation + lifecycle) -----------------------------
create or replace function private.guard_project_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_trusted boolean := private.is_trusted_caller();
  v_admin   boolean := false;
  v_sup     boolean := false;
  v_leader  boolean := false;
  v_uid     uuid    := auth.uid();
  v_mapped  text;
begin
  if not v_trusted then
    v_admin  := private.is_admin();
    v_sup    := private.is_project_supervisor(old.id);
    v_leader := private.is_project_leader(old.id);

    if not (v_admin or v_sup or v_leader) then
      raise exception 'projects: not permitted to modify this project' using errcode = '42501';
    end if;
    if old.project_status in ('cancelled', 'rejected') then
      raise exception 'projects: a % project is closed and cannot be modified', old.project_status using errcode = '42501';
    end if;
    if old.project_status = 'completed' and not v_admin then
      raise exception 'projects: a completed project can only be modified by an admin' using errcode = '42501';
    end if;

    -- identity / system-managed columns
    if new.id is distinct from old.id
       or new.project_code           is distinct from old.project_code
       or new.created_by             is distinct from old.created_by
       or new.team_id                is distinct from old.team_id
       or new.department_id          is distinct from old.department_id
       or new.academic_session_id    is distinct from old.academic_session_id
       or new.created_at             is distinct from old.created_at
       or new.proposal_revision      is distinct from old.proposal_revision then
      raise exception 'projects: identity and system-managed columns are read-only' using errcode = '42501';
    end if;

    -- The supervisor cache can only mirror the active assignment (maintained by trigger)
    if new.assigned_supervisor_id is distinct from private.active_supervisor_id(old.id) then
      raise exception 'projects.assigned_supervisor_id is maintained from supervisor_assignments; use assign_supervisor()' using errcode = '42501';
    end if;

    -- proposal content: admin, or the team leader while the proposal is editable
    if (new.project_title, new.abstract, new.description, new.category)
         is distinct from (old.project_title, old.abstract, old.description, old.category) then
      if not (v_admin or (v_leader and old.proposal_status in ('draft', 'revision_requested'))) then
        raise exception 'projects: proposal content can only be edited by the team leader while the proposal is draft or revision_requested' using errcode = '42501';
      end if;
    end if;

    -- planning fields: admin or active supervisor
    if (new.priority, new.start_date, new.expected_completion_date)
         is distinct from (old.priority, old.start_date, old.expected_completion_date) then
      if not (v_admin or v_sup) then
        raise exception 'projects: priority and planning dates are managed by admins and supervisors' using errcode = '42501';
      end if;
    end if;

    if new.actual_completion_date is distinct from old.actual_completion_date
       and new.project_status = old.project_status then
      raise exception 'projects.actual_completion_date is set automatically on completion' using errcode = '42501';
    end if;
  end if;

  -- ---- proposal workflow ----------------------------------------------------------
  if new.proposal_status is distinct from old.proposal_status then
    if not private.proposal_transition_allowed(old.proposal_status, new.proposal_status) then
      raise exception 'projects: invalid proposal transition % -> %', old.proposal_status, new.proposal_status using errcode = '23514';
    end if;

    if not v_trusted then
      if new.proposal_status = 'submitted' then
        if not (v_admin or v_leader) then
          raise exception 'projects: only the team leader or an admin can submit a proposal' using errcode = '42501';
        end if;
      elsif not (v_admin or v_sup) then
        raise exception 'projects: only an admin or the assigned supervisor can review a proposal' using errcode = '42501';
      end if;
    end if;

    -- A decision must be backed by a review row for THIS revision (history is never skipped).
    if new.proposal_status in ('approved', 'rejected', 'revision_requested')
       and not private.has_matching_review(old.id, old.proposal_revision, new.proposal_status,
                                           case when v_trusted then null else v_uid end) then
      raise exception 'projects: insert a matching proposal_reviews row (status %) before changing proposal_status', new.proposal_status
        using errcode = '23514';
    end if;

    v_mapped := case new.proposal_status
                  when 'draft'              then 'draft'
                  when 'submitted'          then 'pending_review'
                  when 'under_review'       then 'pending_review'
                  when 'approved'           then 'approved'
                  when 'rejected'           then 'rejected'
                  when 'revision_requested' then 'draft'
                end;
    if new.project_status is distinct from old.project_status and new.project_status is distinct from v_mapped then
      raise exception 'projects: project_status is derived from proposal_status during the proposal phase' using errcode = '23514';
    end if;
    new.project_status := v_mapped;

    if new.proposal_status = 'submitted' then
      new.proposal_revision := old.proposal_revision + 1;
      perform private.snapshot_proposal(old.id, new.proposal_revision, new.project_title, new.abstract,
                                        new.description, new.category, coalesce(v_uid, new.created_by));
    end if;

  -- ---- delivery workflow ------------------------------------------------------------
  elsif new.project_status is distinct from old.project_status then
    if new.project_status in ('draft', 'pending_review', 'approved', 'rejected') then
      raise exception 'projects: % is derived from proposal_status and cannot be set directly', new.project_status using errcode = '23514';
    end if;
    if not private.project_transition_allowed(old.project_status, new.project_status) then
      raise exception 'projects: invalid status transition % -> %', old.project_status, new.project_status using errcode = '23514';
    end if;

    if not v_trusted then
      if new.project_status = 'cancelled' then
        if not (v_admin or (v_leader and old.project_status = 'draft')) then
          raise exception 'projects: only an admin can cancel a project (leaders may cancel their own draft)' using errcode = '42501';
        end if;
      elsif not (v_admin or v_sup) then
        raise exception 'projects: only an admin or the assigned supervisor can move the project to %', new.project_status using errcode = '42501';
      end if;
    end if;

    if new.project_status = 'in_progress' and old.project_status = 'approved' then
      if new.assigned_supervisor_id is null and private.active_supervisor_id(old.id) is null then
        raise exception 'projects: assign a supervisor before starting the project' using errcode = '23514';
      end if;
      new.start_date := coalesce(new.start_date, current_date);
    end if;

    if new.project_status = 'completed' then
      if not private.has_current_final_evaluation(old.id) then
        raise exception 'projects: a final evaluation is required before completion' using errcode = '23514';
      end if;
      new.actual_completion_date := coalesce(new.actual_completion_date, current_date);
    end if;
  end if;

  return new;
end;
$$;

create trigger guard_project_update
  before update on public.projects
  for each row execute function private.guard_project_update();

-- ---- proposal_reviews ---------------------------------------------------------------
create or replace function private.validate_proposal_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer_role text;
  v_project record;
begin
  select p.role into v_reviewer_role from public.profiles p
   where p.id = new.reviewer_id and p.account_status = 'active';
  if v_reviewer_role is null or v_reviewer_role not in ('admin', 'worker') then
    raise exception 'proposal_reviews: reviewer must be an active admin or supervisor' using errcode = '23514';
  end if;

  select pr.proposal_status, pr.proposal_revision into v_project
    from public.projects pr where pr.id = new.project_id;
  if not found then
    raise exception 'proposal_reviews: project not found' using errcode = '23503';
  end if;
  if v_project.proposal_status not in ('submitted', 'under_review') then
    raise exception 'proposal_reviews: project proposal is % and cannot be reviewed', v_project.proposal_status using errcode = '23514';
  end if;

  if v_reviewer_role = 'worker' and not exists (
       select 1 from public.supervisor_assignments a
       where a.project_id = new.project_id and a.supervisor_id = new.reviewer_id and a.assignment_status = 'active') then
    raise exception 'proposal_reviews: supervisor is not assigned to this project' using errcode = '23514';
  end if;

  if new.revision_number is not null and new.revision_number <> v_project.proposal_revision then
    raise exception 'proposal_reviews: review must reference the current proposal revision (%)', v_project.proposal_revision using errcode = '23514';
  end if;
  new.revision_number := v_project.proposal_revision;
  return new;
end;
$$;

-- NOTE: revision_number is NOT NULL but has no default on purpose; the trigger above fills it
-- (NOT NULL is checked after BEFORE triggers run), so callers may simply omit it.

create trigger validate_proposal_review
  before insert on public.proposal_reviews
  for each row execute function private.validate_proposal_review();

-- ---- supervisor_assignments -----------------------------------------------------------
create or replace function private.validate_supervisor_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_status text;
begin
  if tg_op = 'INSERT' then
    select role into v_role from public.profiles where id = new.supervisor_id and account_status = 'active';
    if v_role is distinct from 'worker' then
      raise exception 'supervisor_assignments: supervisor must be an active worker' using errcode = '23514';
    end if;
    select role into v_role from public.profiles where id = new.assigned_by and account_status = 'active';
    if v_role is distinct from 'admin' then
      raise exception 'supervisor_assignments: assigned_by must be an active admin' using errcode = '23514';
    end if;
    select project_status into v_status from public.projects where id = new.project_id;
    if v_status in ('rejected', 'cancelled', 'completed') then
      raise exception 'supervisor_assignments: cannot assign a supervisor to a % project', v_status using errcode = '23514';
    end if;
  else
    if new.project_id is distinct from old.project_id
       or new.supervisor_id is distinct from old.supervisor_id
       or new.assigned_by is distinct from old.assigned_by
       or new.assigned_at is distinct from old.assigned_at then
      raise exception 'supervisor_assignments: only the status can change' using errcode = '23514';
    end if;
    if old.assignment_status <> 'active' and new.assignment_status is distinct from old.assignment_status then
      raise exception 'supervisor_assignments: a closed assignment cannot be changed' using errcode = '23514';
    end if;
    if new.assignment_status <> 'active' then
      new.ended_at := coalesce(new.ended_at, now());
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_supervisor_assignment
  before insert or update on public.supervisor_assignments
  for each row execute function private.validate_supervisor_assignment();

-- Keep projects.assigned_supervisor_id in step with the active assignment.
create or replace function private.sync_project_supervisor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects pr
     set assigned_supervisor_id = private.active_supervisor_id(new.project_id)
   where pr.id = new.project_id
     and pr.assigned_supervisor_id is distinct from private.active_supervisor_id(new.project_id);
  return new;
end;
$$;

create trigger sync_project_supervisor
  after insert or update on public.supervisor_assignments
  for each row execute function private.sync_project_supervisor();

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000021_triggers_delivery_workflow.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 021  Triggers: milestones, submissions, documents, feedback, evaluations
-- =============================================================================

-- ---- milestones ------------------------------------------------------------------------
create or replace function private.milestone_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('pending',            'in_progress'),
      ('pending',            'submitted'),
      ('pending',            'overdue'),
      ('in_progress',        'submitted'),
      ('in_progress',        'overdue'),
      ('submitted',          'under_review'),
      ('submitted',          'approved'),
      ('submitted',          'revision_requested'),
      ('under_review',       'approved'),
      ('under_review',       'revision_requested'),
      ('revision_requested', 'in_progress'),
      ('revision_requested', 'submitted'),
      ('revision_requested', 'overdue'),
      ('approved',           'completed'),
      ('approved',           'revision_requested'),
      ('overdue',            'in_progress'),
      ('overdue',            'submitted')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

create or replace function private.project_state(p_project uuid)
returns table (proposal_status text, project_status text)
language sql stable security definer set search_path = ''
as $$ select pr.proposal_status, pr.project_status from public.projects pr where pr.id = p_project; $$;

create or replace function private.validate_milestone_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_state record;
  v_role  text;
begin
  select * into v_state from private.project_state(new.project_id);
  if not found or v_state.proposal_status <> 'approved' or v_state.project_status not in ('approved', 'in_progress', 'under_review') then
    raise exception 'milestones: the project must have an approved proposal and be active' using errcode = '23514';
  end if;
  select role into v_role from private.profile_role(new.created_by);
  if v_role is null or v_role not in ('admin', 'worker') then
    raise exception 'milestones.created_by must be an admin or supervisor' using errcode = '23514';
  end if;
  -- new milestones always start pending (status moves through the workflow)
  if not private.is_trusted_caller() and (new.milestone_status <> 'pending' or new.completion_percentage <> 0) then
    raise exception 'milestones: new milestones must start as pending with 0%% completion' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.profile_role(p_profile uuid)
returns table (role text) language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.id = p_profile and p.account_status = 'active'; $$;

create trigger validate_milestone_insert
  before insert on public.milestones
  for each row execute function private.validate_milestone_insert();

create or replace function private.guard_milestone_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id
     or new.created_by is distinct from old.created_by
     or new.id is distinct from old.id then
    raise exception 'milestones: project and creator are immutable' using errcode = '23514';
  end if;

  if new.milestone_status is distinct from old.milestone_status then
    if not private.milestone_transition_allowed(old.milestone_status, new.milestone_status) then
      raise exception 'milestones: invalid status transition % -> %', old.milestone_status, new.milestone_status using errcode = '23514';
    end if;
    -- only the scheduled job (trusted) may mark a milestone overdue
    if new.milestone_status = 'overdue' and not private.is_trusted_caller() then
      raise exception 'milestones: overdue is set automatically by the deadline job' using errcode = '42501';
    end if;
    if new.milestone_status = 'completed' then
      new.completion_percentage := 100;
      new.completion_date := coalesce(new.completion_date, current_date);
    end if;
  elsif old.milestone_status = 'completed' then
    raise exception 'milestones: a completed milestone is frozen' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger guard_milestone_update
  before update on public.milestones
  for each row execute function private.guard_milestone_update();

-- ---- submissions ---------------------------------------------------------------------------
create or replace function private.validate_submission_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_state record;
  v_ms_status text;
  v_next int;
begin
  if (select role from private.profile_role(new.submitted_by)) is distinct from 'user' then
    raise exception 'submissions: submitted_by must be an active student' using errcode = '23514';
  end if;

  select * into v_state from private.project_state(new.project_id);
  if not found or v_state.project_status in ('rejected', 'cancelled', 'completed') then
    raise exception 'submissions: project is closed' using errcode = '23514';
  end if;

  if not private.is_trusted_caller() then
    if not exists (select 1 from private.project_team_student(new.project_id, new.submitted_by)) then
      raise exception 'submissions: submitter must be an active member of the project team' using errcode = '42501';
    end if;
    new.submission_status := 'submitted';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;

  case new.submission_type
    when 'proposal' then
      if v_state.proposal_status not in ('draft', 'revision_requested', 'submitted', 'under_review') then
        raise exception 'submissions: proposal is already decided' using errcode = '23514';
      end if;
    when 'milestone' then
      if v_state.project_status not in ('approved', 'in_progress') then
        raise exception 'submissions: milestone work can only be submitted while the project is approved/in progress' using errcode = '23514';
      end if;
      select milestone_status into v_ms_status from private.milestone_status(new.milestone_id);
      if v_ms_status not in ('pending', 'in_progress', 'revision_requested', 'overdue') then
        raise exception 'submissions: milestone is % and does not accept submissions', v_ms_status using errcode = '23514';
      end if;
    when 'final_project' then
      if v_state.project_status <> 'in_progress' then
        raise exception 'submissions: the final submission requires an in-progress project' using errcode = '23514';
      end if;
    else
      null;
  end case;

  select coalesce(max(revision_number), 0) + 1 into v_next
    from private.submission_revisions(new.project_id, new.milestone_id, new.submission_type);
  new.revision_number := v_next;
  new.submitted_at := now();
  return new;
end;
$$;

create or replace function private.project_team_student(p_project uuid, p_student uuid)
returns table (ok int) language sql stable security definer set search_path = ''
as $$
  select 1 from public.projects pr
  join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
  where pr.id = p_project and tm.student_id = p_student;
$$;

create or replace function private.milestone_status(p_milestone uuid)
returns table (milestone_status text) language sql stable security definer set search_path = ''
as $$ select m.milestone_status from public.milestones m where m.id = p_milestone; $$;

create or replace function private.submission_revisions(p_project uuid, p_milestone uuid, p_type text)
returns table (revision_number int) language sql stable security definer set search_path = ''
as $$
  select s.revision_number from public.submissions s
  where s.project_id = p_project
    and s.milestone_id is not distinct from p_milestone
    and s.submission_type = p_type;
$$;

create trigger validate_submission_insert
  before insert on public.submissions
  for each row execute function private.validate_submission_insert();

-- After a milestone submission, move the milestone to 'submitted' (students cannot update milestones themselves).
create or replace function private.on_submission_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.submission_type = 'milestone' then
    update public.milestones
       set milestone_status = 'submitted'
     where id = new.milestone_id
       and milestone_status in ('pending', 'in_progress', 'revision_requested', 'overdue');
  end if;
  return new;
end;
$$;

create trigger on_submission_created
  after insert on public.submissions
  for each row execute function private.on_submission_created();

create or replace function private.submission_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('submitted',    'under_review'),
      ('submitted',    'approved'),
      ('submitted',    'rejected'),
      ('submitted',    'revision_requested'),
      ('under_review', 'approved'),
      ('under_review', 'rejected'),
      ('under_review', 'revision_requested')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

-- Submissions are immutable except for the review outcome.
create or replace function private.guard_submission_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.project_id      is distinct from old.project_id
     or new.milestone_id    is distinct from old.milestone_id
     or new.submitted_by    is distinct from old.submitted_by
     or new.submission_type is distinct from old.submission_type
     or new.title           is distinct from old.title
     or new.description     is distinct from old.description
     or new.revision_number is distinct from old.revision_number
     or new.submitted_at    is distinct from old.submitted_at then
    raise exception 'submissions: submitted content is immutable; create a new revision instead' using errcode = '42501';
  end if;

  if new.submission_status is distinct from old.submission_status then
    if not private.submission_transition_allowed(old.submission_status, new.submission_status) then
      raise exception 'submissions: invalid status transition % -> %', old.submission_status, new.submission_status using errcode = '23514';
    end if;
    if not private.is_trusted_caller() then
      new.reviewed_by := auth.uid();
    else
      new.reviewed_by := coalesce(new.reviewed_by, old.reviewed_by);
    end if;
    new.reviewed_at := now();
    if new.reviewed_by is null then
      -- trusted caller without a reviewer id: keep the pair-consistency CHECK satisfiable
      new.reviewed_at := null;
    end if;
  elsif new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at then
    raise exception 'submissions: review fields are set automatically with the status' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_submission_update
  before update on public.submissions
  for each row execute function private.guard_submission_update();

-- ---- documents -------------------------------------------------------------------------------
-- Metadata must describe an object that really exists in Storage (upload first, then insert metadata).
create or replace function private.validate_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = new.uploaded_by and account_status = 'active';
  if v_role is null then
    raise exception 'documents: uploader must be an active user' using errcode = '23514';
  end if;

  if not exists (select 1 from storage.objects o where o.bucket_id = new.bucket_name and o.name = new.file_path) then
    raise exception 'documents: storage object %/% does not exist; upload the file first', new.bucket_name, new.file_path
      using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger validate_document
  before insert on public.documents
  for each row execute function private.validate_document();

-- ---- feedback --------------------------------------------------------------------------------
create or replace function private.validate_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev record;
  v_team uuid;
begin
  if not exists (select 1 from public.profiles p
                 where p.id = new.supervisor_id and p.role = 'worker' and p.account_status = 'active') then
    raise exception 'feedback: author must be an active supervisor' using errcode = '23514';
  end if;
  if not exists (select 1 from public.supervisor_assignments a
                 where a.project_id = new.project_id and a.supervisor_id = new.supervisor_id and a.assignment_status = 'active') then
    raise exception 'feedback: supervisor is not assigned to this project' using errcode = '23514';
  end if;

  if new.student_id is not null then
    select pr.team_id into v_team from public.projects pr where pr.id = new.project_id;
    if not exists (select 1 from public.team_members tm
                   where tm.team_id = v_team and tm.student_id = new.student_id and tm.status in ('active', 'left')) then
      raise exception 'feedback: student is not a member of the project team' using errcode = '23514';
    end if;
  end if;

  if new.supersedes_id is not null then
    select f.project_id, f.supervisor_id into v_prev from public.feedback f where f.id = new.supersedes_id;
    if not found or v_prev.project_id <> new.project_id or v_prev.supervisor_id <> new.supervisor_id then
      raise exception 'feedback: can only supersede your own earlier feedback on the same project' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_feedback
  before insert on public.feedback
  for each row execute function private.validate_feedback();

-- ---- evaluations -----------------------------------------------------------------------------
-- Inserting a new evaluation for the same (project, target, evaluator) creates the next REVISION:
-- the previous row is kept but flagged is_current = false.
create or replace function private.validate_evaluation_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role   text;
  v_status text;
  v_prev   record;
begin
  select p.role into v_role from public.profiles p where p.id = new.evaluator_id and p.account_status = 'active';
  if v_role is null or v_role not in ('admin', 'worker') then
    raise exception 'evaluations: evaluator must be an active admin or supervisor' using errcode = '23514';
  end if;
  if v_role = 'worker' and not exists (
       select 1 from public.supervisor_assignments a
       where a.project_id = new.project_id and a.supervisor_id = new.evaluator_id and a.assignment_status = 'active') then
    raise exception 'evaluations: supervisor is not assigned to this project' using errcode = '23514';
  end if;

  select pr.project_status into v_status from public.projects pr where pr.id = new.project_id;
  if v_status is null or v_status not in ('in_progress', 'under_review', 'completed') then
    raise exception 'evaluations: project is % and cannot be evaluated', coalesce(v_status, 'missing') using errcode = '23514';
  end if;

  select e.id, e.revision_number into v_prev
    from public.evaluations e
   where e.project_id = new.project_id
     and e.milestone_id is not distinct from new.milestone_id
     and e.evaluation_type = new.evaluation_type
     and e.evaluator_id = new.evaluator_id
     and e.is_current
   for update;

  if found then
    update public.evaluations set is_current = false where id = v_prev.id;
    new.revision_number := v_prev.revision_number + 1;
    new.supersedes_id := v_prev.id;
  else
    new.revision_number := 1;
    new.supersedes_id := null;
  end if;
  new.is_current := true;
  return new;
end;
$$;

create trigger validate_evaluation_insert
  before insert on public.evaluations
  for each row execute function private.validate_evaluation_insert();

-- Evaluation content is immutable; only the release flag can be toggled (by admin/evaluator via RLS).
create or replace function private.guard_evaluation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.project_id      is distinct from old.project_id
     or new.milestone_id    is distinct from old.milestone_id
     or new.evaluator_id    is distinct from old.evaluator_id
     or new.evaluation_type is distinct from old.evaluation_type
     or new.marks_obtained  is distinct from old.marks_obtained
     or new.total_marks     is distinct from old.total_marks
     or new.comments        is distinct from old.comments
     or new.evaluation_date is distinct from old.evaluation_date
     or new.revision_number is distinct from old.revision_number
     or new.is_current      is distinct from old.is_current
     or new.supersedes_id   is distinct from old.supersedes_id then
    raise exception 'evaluations: marks are immutable; insert a new revision instead' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_evaluation_update
  before update on public.evaluations
  for each row execute function private.guard_evaluation_update();

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000022_triggers_notifications_and_audit.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 022  Triggers: notifications for key lifecycle events + audit logging
-- =============================================================================
-- Kept deliberately small: only events a user must be told about.

-- ---- notifications -----------------------------------------------------------------------
create or replace function private.notify_on_project_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.proposal_status is distinct from old.proposal_status then
    if new.proposal_status = 'submitted' then
      -- tell every active admin (and the assigned supervisor, if any) that a proposal awaits review
      insert into public.notifications (recipient_id, notification_type, title, message, related_project_id)
      select p.id, 'project_update', 'Proposal submitted for review',
             'Project "' || new.project_title || '" (' || new.project_code || ') was submitted for review.', new.id
      from public.profiles p
      where p.role = 'admin' and p.account_status = 'active';

      perform private.notify_user(new.assigned_supervisor_id, 'project_update', 'Proposal submitted for review',
                                  'Project "' || new.project_title || '" (' || new.project_code || ') was submitted for review.', new.id);
    else
      perform private.notify_project_team(
        new.id, 'proposal_decision',
        case new.proposal_status
          when 'under_review'       then 'Proposal is under review'
          when 'approved'           then 'Proposal approved'
          when 'rejected'           then 'Proposal rejected'
          when 'revision_requested' then 'Proposal revisions requested'
          else 'Proposal updated' end,
        'Your project "' || new.project_title || '" proposal status is now ' || replace(new.proposal_status, '_', ' ') || '.');
    end if;
  elsif new.project_status is distinct from old.project_status then
    perform private.notify_project_team(
      new.id, 'project_update', 'Project status updated',
      'Project "' || new.project_title || '" is now ' || replace(new.project_status, '_', ' ') || '.');
  end if;
  return new;
end;
$$;

create trigger notify_on_project_change
  after update on public.projects
  for each row execute function private.notify_on_project_change();

create or replace function private.notify_on_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_title text; v_code text;
begin
  if new.assignment_status = 'active' then
    select project_title, project_code into v_title, v_code from public.projects where id = new.project_id;
    perform private.notify_user(new.supervisor_id, 'assignment', 'New project assigned',
                                'You were assigned to supervise "' || v_title || '" (' || v_code || ').', new.project_id);
    perform private.notify_project_team(new.project_id, 'assignment', 'Supervisor assigned',
                                'A supervisor has been assigned to your project "' || v_title || '".');
  end if;
  return new;
end;
$$;

create trigger notify_on_assignment
  after insert on public.supervisor_assignments
  for each row execute function private.notify_on_assignment();

create or replace function private.notify_on_milestone_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_project_team(new.project_id, 'project_update', 'New milestone',
            'Milestone ' || new.milestone_number || ': "' || new.milestone_title || '" is due ' || new.due_date::text || '.',
            null, new.id);
  return new;
end;
$$;

create trigger notify_on_milestone_created
  after insert on public.milestones
  for each row execute function private.notify_on_milestone_created();

create or replace function private.notify_on_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.student_id is not null then
    perform private.notify_user(new.student_id, 'supervisor_feedback', 'New supervisor feedback',
                                'Your supervisor left feedback on your project.', new.project_id, new.submission_id, new.milestone_id);
  else
    perform private.notify_project_team(new.project_id, 'supervisor_feedback', 'New supervisor feedback',
                                'Your supervisor left feedback on your project.', new.submission_id, new.milestone_id);
  end if;
  return new;
end;
$$;

create trigger notify_on_feedback
  after insert on public.feedback
  for each row execute function private.notify_on_feedback();

create or replace function private.notify_on_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_supervisor uuid;
begin
  if tg_op = 'INSERT' then
    select assigned_supervisor_id into v_supervisor from public.projects where id = new.project_id;
    perform private.notify_user(v_supervisor, 'submission_update', 'New submission',
                                'A new submission "' || new.title || '" is awaiting your review.', new.project_id, new.id);
  elsif new.submission_status is distinct from old.submission_status then
    perform private.notify_project_team(new.project_id, 'submission_update', 'Submission ' || replace(new.submission_status, '_', ' '),
                                'Your submission "' || new.title || '" is now ' || replace(new.submission_status, '_', ' ') || '.',
                                new.id, null, new.reviewed_by);
  end if;
  return new;
end;
$$;

create trigger notify_on_submission
  after insert or update on public.submissions
  for each row execute function private.notify_on_submission();

create or replace function private.notify_on_evaluation_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.released_to_students and not old.released_to_students then
    perform private.notify_project_team(new.project_id, 'evaluation', 'Evaluation results available',
                                        'An evaluation of your project has been released.', null, new.milestone_id);
  end if;
  return new;
end;
$$;

create trigger notify_on_evaluation_release
  after update of released_to_students on public.evaluations
  for each row execute function private.notify_on_evaluation_release();

-- ---- audit logging --------------------------------------------------------------------------
-- Usage: create trigger ... execute function private.audit_change('col1', 'col2', ...)
-- Only the listed (non-secret) columns are snapshotted; UPDATEs that touch none of them are not logged.
create or replace function private.audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     jsonb := '{}'::jsonb;
  v_new     jsonb := '{}'::jsonb;
  v_changed boolean := false;
  c         text;
  v_row     jsonb;
  v_actor   uuid;
begin
  foreach c in array tg_argv loop
    if tg_op = 'INSERT' then
      v_new := v_new || jsonb_build_object(c, to_jsonb(new) -> c);
    elsif tg_op = 'DELETE' then
      v_old := v_old || jsonb_build_object(c, to_jsonb(old) -> c);
    elsif (to_jsonb(old) -> c) is distinct from (to_jsonb(new) -> c) then
      v_old := v_old || jsonb_build_object(c, to_jsonb(old) -> c);
      v_new := v_new || jsonb_build_object(c, to_jsonb(new) -> c);
      v_changed := true;
    end if;
  end loop;

  if tg_op = 'UPDATE' and not v_changed then
    return null;
  end if;

  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select p.id into v_actor from public.profiles p where p.id = auth.uid();

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_actor, tg_table_name || '.' || lower(tg_op), tg_table_name,
          (v_row ->> 'id')::uuid,
          nullif(v_old, '{}'::jsonb), nullif(v_new, '{}'::jsonb));
  return null;
end;
$$;

create trigger audit_profiles after insert or update on public.profiles
  for each row execute function private.audit_change('role', 'account_status', 'department_id', 'registration_number', 'email');
create trigger audit_departments after insert or update or delete on public.departments
  for each row execute function private.audit_change('department_name', 'department_code', 'status');
create trigger audit_academic_sessions after insert or update or delete on public.academic_sessions
  for each row execute function private.audit_change('session_name', 'start_date', 'end_date', 'status');
create trigger audit_teams after insert or update or delete on public.teams
  for each row execute function private.audit_change('team_name', 'status', 'department_id', 'academic_session_id');
create trigger audit_team_members after insert or update on public.team_members
  for each row execute function private.audit_change('team_id', 'student_id', 'member_role', 'status');
create trigger audit_projects after insert or update or delete on public.projects
  for each row execute function private.audit_change('project_status', 'proposal_status', 'assigned_supervisor_id', 'priority');
create trigger audit_supervisor_assignments after insert or update on public.supervisor_assignments
  for each row execute function private.audit_change('project_id', 'supervisor_id', 'assigned_by', 'assignment_status');
create trigger audit_evaluations after insert or update on public.evaluations
  for each row execute function private.audit_change('project_id', 'milestone_id', 'evaluator_id', 'evaluation_type',
    'marks_obtained', 'total_marks', 'revision_number', 'is_current', 'released_to_students');

-- Audit rows are immutable for EVERYONE (including service role / admins).
create or replace function private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;

create trigger audit_logs_no_update_delete
  before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_mutation();

create trigger audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function private.prevent_audit_mutation();

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000023_create_rpc_functions.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 023  RPC functions (public schema => callable through the Data API)
-- =============================================================================
-- Only operations that cannot be expressed safely as plain table writes live here.
-- Every function authorises with auth.uid() itself; none accepts a "who am I" argument.
-- EXECUTE is revoked from PUBLIC/anon and granted selectively in migration 024.

-- ---- admin profile management --------------------------------------------------------------
create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can change roles' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('admin', 'worker', 'user') then
    raise exception 'invalid role %', p_role using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'admins cannot change their own role' using errcode = '42501';
  end if;

  select * into v_row from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile % not found', p_user_id using errcode = 'P0002';
  end if;
  if v_row.role = p_role then
    return v_row;
  end if;
  if v_row.role = 'user' and exists (select 1 from public.team_members where student_id = p_user_id) then
    raise exception 'student has team history; role cannot be changed (create a new account instead)' using errcode = '23514';
  end if;
  if v_row.role = 'worker' and exists (
       select 1 from public.supervisor_assignments where supervisor_id = p_user_id and assignment_status = 'active') then
    raise exception 'supervisor still has active assignments; reassign them first' using errcode = '23514';
  end if;

  update public.profiles set role = p_role where id = p_user_id returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can change account status' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('active', 'pending', 'suspended', 'deactivated') then
    raise exception 'invalid account status %', p_status using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'admins cannot change their own account status' using errcode = '42501';
  end if;
  update public.profiles set account_status = p_status where id = p_user_id returning * into v_row;
  if not found then
    raise exception 'profile % not found', p_user_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create or replace function public.admin_update_profile_details(
  p_user_id uuid, p_department_id uuid, p_registration_number text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can update department/registration details' using errcode = '42501';
  end if;
  update public.profiles
     set department_id = p_department_id,
         registration_number = nullif(btrim(p_registration_number), '')
   where id = p_user_id
   returning * into v_row;
  if not found then
    raise exception 'profile % not found', p_user_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

-- ---- supervisor assignment (atomic reassignment keeping history) -----------------------------
create or replace function public.assign_supervisor(p_project_id uuid, p_supervisor_id uuid)
returns public.supervisor_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.supervisor_assignments;
  v_new      public.supervisor_assignments;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can assign supervisors' using errcode = '42501';
  end if;

  perform 1 from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'project % not found', p_project_id using errcode = 'P0002';
  end if;

  select * into v_existing from public.supervisor_assignments
   where project_id = p_project_id and assignment_status = 'active';
  if found then
    if v_existing.supervisor_id = p_supervisor_id then
      return v_existing;
    end if;
    update public.supervisor_assignments set assignment_status = 'reassigned' where id = v_existing.id;
  end if;

  insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by)
  values (p_project_id, p_supervisor_id, auth.uid())
  returning * into v_new;
  return v_new;
end;
$$;

-- ---- team leadership transfer ---------------------------------------------------------------------
create or replace function public.transfer_team_leadership(p_team_id uuid, p_new_leader uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (private.is_admin() or private.is_team_leader(p_team_id)) then
    raise exception 'only the team leader or an admin can transfer leadership' using errcode = '42501';
  end if;
  if not exists (select 1 from public.team_members
                 where team_id = p_team_id and student_id = p_new_leader and status = 'active') then
    raise exception 'new leader must be an active member of the team' using errcode = '23514';
  end if;

  -- demote first: the "one active leader" unique index is checked per statement
  update public.team_members set member_role = 'member'
   where team_id = p_team_id and member_role = 'leader' and status = 'active' and student_id <> p_new_leader;
  update public.team_members set member_role = 'leader'
   where team_id = p_team_id and student_id = p_new_leader and status = 'active';
end;
$$;

-- ---- student lookup for team invitations -----------------------------------------------------------
-- Students cannot browse other profiles (RLS). This returns the minimum needed to invite a
-- classmate: exact registration number match, same department, active students only.
create or replace function public.find_student_by_registration(p_registration_number text)
returns table (id uuid, full_name text, registration_number text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.app_role() is null or private.app_role() not in ('user', 'admin') then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.registration_number
    from public.profiles p
    where p.role = 'user'
      and p.account_status = 'active'
      and p.registration_number = btrim(p_registration_number)
      and (private.is_admin() or p.department_id = private.my_department_id());
end;
$$;

-- ---- scheduled jobs (service role only; call from pg_cron / Edge Function / Vercel cron) --------------
create or replace function public.mark_overdue_milestones()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with upd as (
    update public.milestones m
       set milestone_status = 'overdue'
     where m.due_date < current_date
       and m.milestone_status in ('pending', 'in_progress', 'revision_requested')
       and exists (select 1 from public.projects pr
                   where pr.id = m.project_id and pr.project_status in ('approved', 'in_progress', 'under_review'))
    returning m.id, m.project_id, m.milestone_title
  ), n as (
    insert into public.notifications (recipient_id, notification_type, title, message, related_project_id, related_milestone_id)
    select r.recipient_id, 'milestone_deadline', 'Milestone overdue',
           'Milestone "' || u.milestone_title || '" is past its due date.', u.project_id, u.id
    from upd u
    cross join lateral (
      select tm.student_id as recipient_id
        from public.projects pr join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
       where pr.id = u.project_id
      union
      select pr.assigned_supervisor_id from public.projects pr
       where pr.id = u.project_id and pr.assigned_supervisor_id is not null
    ) r
    returning 1
  )
  select count(*) into v_count from upd;
  return v_count;
end;
$$;

create or replace function public.notify_upcoming_milestone_deadlines(p_days_ahead integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.notifications (recipient_id, notification_type, title, message, related_project_id, related_milestone_id)
  select r.recipient_id, 'milestone_deadline', 'Milestone due soon',
         'Milestone "' || m.milestone_title || '" is due on ' || m.due_date::text || '.', m.project_id, m.id
  from public.milestones m
  cross join lateral (
    select tm.student_id as recipient_id
      from public.projects pr join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
     where pr.id = m.project_id
    union
    select pr.assigned_supervisor_id from public.projects pr
     where pr.id = m.project_id and pr.assigned_supervisor_id is not null
  ) r
  where m.due_date between current_date and current_date + greatest(p_days_ahead, 0)
    and m.milestone_status in ('pending', 'in_progress', 'revision_requested')
    and exists (select 1 from public.projects pr
                where pr.id = m.project_id and pr.project_status in ('approved', 'in_progress', 'under_review'))
    -- at most one reminder per milestone/recipient per day
    and not exists (select 1 from public.notifications n
                    where n.related_milestone_id = m.id and n.recipient_id = r.recipient_id
                      and n.notification_type = 'milestone_deadline' and n.created_at::date = current_date);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000024_enable_rls_and_grants.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 024  Enable RLS on every table + least-privilege GRANTs
-- =============================================================================
-- Supabase grants ALL on new public tables to anon/authenticated by default.
-- We reset that and grant only what each table needs. RLS policies (migration 025)
-- then decide which ROWS those privileges apply to. Column-level GRANTs and guard
-- triggers decide which COLUMNS can change.

alter table public.departments           enable row level security;
alter table public.academic_sessions     enable row level security;
alter table public.profiles              enable row level security;
alter table public.teams                 enable row level security;
alter table public.team_members          enable row level security;
alter table public.projects              enable row level security;
alter table public.proposal_revisions    enable row level security;
alter table public.proposal_reviews      enable row level security;
alter table public.supervisor_assignments enable row level security;
alter table public.milestones            enable row level security;
alter table public.submissions           enable row level security;
alter table public.documents             enable row level security;
alter table public.feedback              enable row level security;
alter table public.evaluations           enable row level security;
alter table public.notifications         enable row level security;
alter table public.audit_logs            enable row level security;

-- Start from zero for the browser-facing roles. (service_role keeps its defaults and bypasses RLS.)
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- anon (not logged in) gets NOTHING on application tables.

-- Reference data: read for everyone logged in; writes are admin-only via RLS policies.
grant select, insert, update, delete on public.departments, public.academic_sessions to authenticated;

-- Profiles: browser sessions may only edit these three columns of their own row.
-- (role / status / department / registration number: admin_* RPCs or service role only.)
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;

grant select, insert, update          on public.teams, public.team_members to authenticated;
grant delete                          on public.teams to authenticated;        -- admin-only via RLS
grant select, insert, update, delete  on public.projects to authenticated;
grant select                          on public.proposal_revisions to authenticated;  -- written by trigger only
grant select, insert                  on public.proposal_reviews to authenticated;    -- append-only
grant select, insert, update          on public.supervisor_assignments to authenticated; -- no delete: history
grant select, insert, update, delete  on public.milestones to authenticated;
grant select, insert, update          on public.submissions to authenticated;          -- no delete: history
grant select, insert, delete          on public.documents to authenticated;            -- no update
grant select, insert                  on public.feedback to authenticated;             -- append-only
grant select, insert                  on public.evaluations to authenticated;
grant update (released_to_students)   on public.evaluations to authenticated;
grant select, delete                  on public.notifications to authenticated;
grant update (is_read, read_at)       on public.notifications to authenticated;
grant select                          on public.audit_logs to authenticated;           -- admin-only via RLS

-- Default values call nextval(): the inserting role needs USAGE on these sequences.
grant usage on sequence public.team_code_seq, public.project_code_seq to authenticated;

-- ---- function privileges --------------------------------------------------------------------------
-- Public RPCs: nobody by default; grant exactly what the app needs.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.admin_set_user_role(uuid, text)                 to authenticated;
grant execute on function public.admin_set_account_status(uuid, text)            to authenticated;
grant execute on function public.admin_update_profile_details(uuid, uuid, text)  to authenticated;
grant execute on function public.assign_supervisor(uuid, uuid)                   to authenticated;
grant execute on function public.transfer_team_leadership(uuid, uuid)            to authenticated;
grant execute on function public.find_student_by_registration(text)              to authenticated;
-- scheduled jobs: trusted server only
grant execute on function public.mark_overdue_milestones()                       to service_role;
grant execute on function public.notify_upcoming_milestone_deadlines(integer)    to service_role;

-- Private helpers: never reachable by anon; callable by logged-in sessions because RLS policies
-- and invoker guard triggers evaluate them as the session user. The schema is not exposed via the API.
revoke execute on all functions in schema private from public, anon;
grant  execute on all functions in schema private to authenticated, service_role;
-- notification fan-out helpers are only ever called from SECURITY DEFINER triggers
revoke execute on function private.notify_user(uuid, text, text, text, uuid, uuid, uuid)                  from authenticated;
revoke execute on function private.notify_project_team(uuid, text, text, text, uuid, uuid, uuid)          from authenticated;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000025_create_rls_policies.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 025  Row Level Security policies
-- =============================================================================
-- Conventions
--   * Identity always comes from auth.uid(); wrapped as (select auth.uid()) so Postgres caches it per statement.
--   * Cross-table checks go through private.* SECURITY DEFINER helpers (no policy recursion).
--   * Policies are PERMISSIVE and additive; every table lists SELECT/INSERT/UPDATE/DELETE explicitly.
--     A command with no policy is denied.
--   * Column-level rules live in GRANTs + guard triggers (see migrations 019-021, 024).

-- ---- departments ------------------------------------------------------------------------
create policy departments_select on public.departments for select to authenticated
  using (status = 'active' or (select private.is_admin()));
create policy departments_insert on public.departments for insert to authenticated
  with check ((select private.is_admin()));
create policy departments_update on public.departments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy departments_delete on public.departments for delete to authenticated
  using ((select private.is_admin()));

-- ---- academic_sessions --------------------------------------------------------------------
create policy academic_sessions_select on public.academic_sessions for select to authenticated
  using (status <> 'archived' or (select private.is_admin()));
create policy academic_sessions_insert on public.academic_sessions for insert to authenticated
  with check ((select private.is_admin()));
create policy academic_sessions_update on public.academic_sessions for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy academic_sessions_delete on public.academic_sessions for delete to authenticated
  using ((select private.is_admin()));

-- ---- profiles -----------------------------------------------------------------------------
-- No INSERT/DELETE policies: profiles are provisioned by the auth trigger / service role.
create policy profiles_select on public.profiles for select to authenticated
  using (private.can_view_profile(id));
-- Own row only; the column GRANT limits this to full_name / phone / avatar_url.
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---- teams ---------------------------------------------------------------------------------
create policy teams_select on public.teams for select to authenticated
  using ((select private.is_admin())
         or created_by = (select auth.uid())
         or private.is_team_member_read(id)
         or private.is_team_supervisor_read(id));
-- A student creates a team for THEIR OWN department, as themselves, in 'forming' state.
create policy teams_insert on public.teams for insert to authenticated
  with check ((select private.is_admin())
              or ((select private.is_student())
                  and created_by = (select auth.uid())
                  and status = 'forming'
                  and department_id = (select private.my_department_id())));
create policy teams_update on public.teams for update to authenticated
  using ((select private.is_admin()) or private.is_team_leader(id))
  with check ((select private.is_admin()) or private.is_team_leader(id));
create policy teams_delete on public.teams for delete to authenticated
  using ((select private.is_admin()));

-- ---- team_members ----------------------------------------------------------------------------
create policy team_members_select on public.team_members for select to authenticated
  using ((select private.is_admin())
         or student_id = (select auth.uid())
         or private.is_team_member_read(team_id)
         or private.is_team_supervisor_read(team_id));
-- Insert paths: (1) admin; (2) the team creator bootstraps themselves as the first (leader) member;
-- (3) the active leader adds ordinary members. Nobody can add themselves to someone else's team.
create policy team_members_insert on public.team_members for insert to authenticated
  with check ((select private.is_admin())
              or (student_id = (select auth.uid())
                  and member_role = 'leader' and status = 'active'
                  and private.is_team_creator(team_id)
                  and not private.team_has_members(team_id))
              or (member_role = 'member' and status = 'active' and private.is_team_leader(team_id)));
-- Row-level scope only; exactly which transitions are allowed is enforced by guard_team_member_update.
create policy team_members_update on public.team_members for update to authenticated
  using ((select private.is_admin()) or student_id = (select auth.uid()) or private.is_team_leader(team_id))
  with check ((select private.is_admin()) or student_id = (select auth.uid()) or private.is_team_leader(team_id));
-- No DELETE policy: membership history is permanent (leave/remove = status change).

-- ---- projects ---------------------------------------------------------------------------------
create policy projects_select on public.projects for select to authenticated
  using (private.can_read_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select private.is_admin())
              or (created_by = (select auth.uid())
                  and private.is_team_leader(team_id)
                  and proposal_status = 'draft' and project_status = 'draft'
                  and assigned_supervisor_id is null));
-- Who: admin, the ACTIVE supervisor, or the team leader while the proposal is editable.
-- What exactly may change (content vs status vs planning fields): guard_project_update.
create policy projects_update on public.projects for update to authenticated
  using ((select private.is_admin())
         or private.is_project_supervisor(id)
         or (private.is_project_leader(id) and proposal_status in ('draft', 'revision_requested')))
  with check ((select private.is_admin())
              or private.is_project_supervisor(id)
              or private.is_project_leader(id));
-- Deleting is only for never-submitted drafts (or admins).
create policy projects_delete on public.projects for delete to authenticated
  using ((select private.is_admin())
         or (private.is_project_leader(id) and project_status = 'draft' and proposal_revision = 0));

-- ---- proposal_revisions / proposal_reviews --------------------------------------------------------
create policy proposal_revisions_select on public.proposal_revisions for select to authenticated
  using (private.can_read_project(project_id));

create policy proposal_reviews_select on public.proposal_reviews for select to authenticated
  using (private.can_read_project(project_id));
create policy proposal_reviews_insert on public.proposal_reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid())
              and ((select private.is_admin()) or private.is_project_supervisor(project_id)));

-- ---- supervisor_assignments ------------------------------------------------------------------------
create policy supervisor_assignments_select on public.supervisor_assignments for select to authenticated
  using ((select private.is_admin())
         or supervisor_id = (select auth.uid())
         or private.is_project_member_read(project_id));
create policy supervisor_assignments_insert on public.supervisor_assignments for insert to authenticated
  with check ((select private.is_admin()) and assigned_by = (select auth.uid()));
create policy supervisor_assignments_update on public.supervisor_assignments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---- milestones --------------------------------------------------------------------------------------
create policy milestones_select on public.milestones for select to authenticated
  using (private.can_read_project(project_id));
create policy milestones_insert on public.milestones for insert to authenticated
  with check (created_by = (select auth.uid())
              and ((select private.is_admin()) or private.is_project_supervisor(project_id)));
create policy milestones_update on public.milestones for update to authenticated
  using ((select private.is_admin()) or private.is_project_supervisor(project_id))
  with check ((select private.is_admin()) or private.is_project_supervisor(project_id));
create policy milestones_delete on public.milestones for delete to authenticated
  using ((select private.is_admin()));

-- ---- submissions ---------------------------------------------------------------------------------------
-- Team members see their TEAM's submissions (shared work); supervisors see their projects'; nobody else.
create policy submissions_select on public.submissions for select to authenticated
  using (private.can_read_project(project_id));
create policy submissions_insert on public.submissions for insert to authenticated
  with check (submitted_by = (select auth.uid())
              and submission_status = 'submitted'
              and private.is_active_project_member(project_id));
-- Review decisions only; content is frozen by guard_submission_update.
create policy submissions_update on public.submissions for update to authenticated
  using ((select private.is_admin()) or private.is_project_supervisor(project_id))
  with check ((select private.is_admin()) or private.is_project_supervisor(project_id));

-- ---- documents -------------------------------------------------------------------------------------------
create policy documents_select on public.documents for select to authenticated
  using (private.can_read_project(project_id));
create policy documents_insert on public.documents for insert to authenticated
  with check (uploaded_by = (select auth.uid())
              and private.project_is_open(project_id)
              and ((select private.is_admin())
                   or private.is_project_supervisor(project_id)
                   or (private.is_active_project_member(project_id)
                       and (submission_id is null or private.submission_accepts_documents(submission_id)))));
create policy documents_delete on public.documents for delete to authenticated
  using ((select private.is_admin())
         or (uploaded_by = (select auth.uid())
             and private.project_is_open(project_id)
             and (submission_id is null or private.submission_accepts_documents(submission_id))));

-- ---- feedback ---------------------------------------------------------------------------------------------
-- Team-wide feedback (student_id IS NULL) is visible to the team; personal feedback only to that student.
create policy feedback_select on public.feedback for select to authenticated
  using ((select private.is_admin())
         or supervisor_id = (select auth.uid())
         or private.is_project_supervisor_read(project_id)
         or (private.is_project_member_read(project_id)
             and (student_id is null or student_id = (select auth.uid()))));
create policy feedback_insert on public.feedback for insert to authenticated
  with check (supervisor_id = (select auth.uid()) and private.is_project_supervisor(project_id));

-- ---- evaluations ---------------------------------------------------------------------------------------------
-- Students only see CURRENT, RELEASED marks for their own project.
create policy evaluations_select on public.evaluations for select to authenticated
  using ((select private.is_admin())
         or evaluator_id = (select auth.uid())
         or private.is_project_supervisor_read(project_id)
         or (released_to_students and is_current and private.is_project_member_read(project_id)));
create policy evaluations_insert on public.evaluations for insert to authenticated
  with check (evaluator_id = (select auth.uid())
              and released_to_students = false
              and ((select private.is_admin()) or private.is_project_supervisor(project_id)));
-- Only the release flag can change (column GRANT + guard trigger); admin or the evaluator.
create policy evaluations_update on public.evaluations for update to authenticated
  using ((select private.is_admin()) or evaluator_id = (select auth.uid()))
  with check ((select private.is_admin()) or evaluator_id = (select auth.uid()));

-- ---- notifications -----------------------------------------------------------------------------------------------
-- No INSERT policy: notifications are created by triggers / trusted server code only.
create policy notifications_select_own on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

-- ---- audit_logs --------------------------------------------------------------------------------------------------------
-- Admins can read. Nobody can write through the API (no INSERT/UPDATE/DELETE policy or privilege).
create policy audit_logs_select_admin on public.audit_logs for select to authenticated
  using ((select private.is_admin()));

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000026_create_storage_buckets.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 026  Storage buckets
-- =============================================================================
-- Consolidation rationale (5 requested purposes -> 3 buckets):
--   project-documents   proposal documents + general project files   (private, 25 MB)
--   project-submissions milestone + final submissions + proposal-submission attachments (private, 50 MB)
--   avatars             profile pictures                              (private, 2 MB, images only)
-- Proposal / milestone / final submissions share identical access rules (project team + assigned
-- supervisor + admin); the distinction is metadata (documents.document_category / submissions.submission_type),
-- not security, so separate buckets would only duplicate policies. Size and MIME limits differ, hence 3 buckets.
-- NOTE: the global Supabase upload cap (Dashboard > Storage > Settings) also applies; raise it for 50 MB files.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('project-documents', 'project-documents', false, 26214400,
    array['application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain', 'image/png', 'image/jpeg']),
  ('project-submissions', 'project-submissions', false, 52428800,
    array['application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain', 'image/png', 'image/jpeg',
          'application/zip', 'application/x-zip-compressed']),
  ('avatars', 'avatars', false, 2097152,
    array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000027_create_storage_policies.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 027  storage.objects policies
-- =============================================================================
-- Path contract (enforced here AND by documents.documents_path_convention):
--   project-documents  : <project_id>/general/<file_name>
--   project-submissions: <project_id>/<submission_id>/<file_name>
--   avatars            : <user_id>/<file_name>
-- There is deliberately NO UPDATE policy on the project buckets: files are immutable (no overwrite /
-- upsert). Upload a new file name instead. Private buckets => use signed URLs (createSignedUrl), never public URLs.

-- READ / signed-URL creation: anyone who can read the project.
create policy "project files: read if you can read the project"
  on storage.objects for select to authenticated
  using (private.can_read_storage_object(bucket_id, name));

-- UPLOAD: admin, the active supervisor, or an active team member (for submissions: while still 'submitted').
create policy "project files: upload if you can contribute to the project"
  on storage.objects for insert to authenticated
  with check (private.can_upload_storage_object(bucket_id, name));

-- DELETE: admin, or the original uploader while the project/submission is still editable.
create policy "project files: delete own or admin"
  on storage.objects for delete to authenticated
  using (private.can_delete_storage_object(bucket_id, name, owner_id::text));

-- Avatars: private bucket; any signed-in user may view avatars, but only write inside their own folder.
create policy "avatars: authenticated read"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars');
create policy "avatars: write own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: update own folder"
  on storage.objects for update to authenticated
  using      (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261210000028_create_views.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 028  Views
-- =============================================================================
-- security_invoker = true => the view runs with the CALLER's rights, so evaluations RLS still applies
-- (students only see released marks; supervisors only their projects; admins all).
create view public.v_project_final_marks
with (security_invoker = true) as
select
  e.project_id,
  count(*)                                                           as evaluator_count,
  round(avg(e.marks_obtained / e.total_marks * 100), 2)              as final_percentage,
  sum(e.marks_obtained)                                              as total_marks_obtained,
  sum(e.total_marks)                                                 as total_marks_possible,
  max(e.evaluation_date)                                             as last_evaluated_on
from public.evaluations e
where e.evaluation_type = 'final' and e.is_current
group by e.project_id;

comment on view public.v_project_final_marks is
  'Current FINAL evaluations aggregated per project (average % across evaluators). Respects evaluations RLS.';

revoke all on public.v_project_final_marks from anon, authenticated;
grant select on public.v_project_final_marks to authenticated;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000029_profile_provisioning_department.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 029  Registration: accept an (optional, validated) department at sign-up
-- =============================================================================
-- DEFECT: the frontend register form (components/auth/AuthForms.jsx) has a required `department`
-- field, but profiles.department_id is read-only for browser sessions (guard_profile_update) and the
-- original handle_new_user() ignored metadata. A freshly registered student therefore had
-- department_id = NULL, and could not create a team (teams_insert requires department_id = my_department_id()).
--
-- FIX: handle_new_user() now reads raw_user_meta_data->>'department_id' ONLY at profile creation and
-- ONLY if it is the id of an ACTIVE department. Department is not a privilege (unlike role/status);
-- after creation it stays admin-only (guard_profile_update is unchanged).
-- role is STILL always 'user' and account_status the default; metadata is never used for either.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dept uuid := private.safe_uuid(new.raw_user_meta_data ->> 'department_id');
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;

  if v_dept is not null and not exists (
       select 1 from public.departments d where d.id = v_dept and d.status = 'active') then
    v_dept := null;
  end if;

  insert into public.profiles (id, email, full_name, department_id)
  values (
    new.id,
    btrim(new.email),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''), 200),
    v_dept
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000030_supervisor_profile_fields.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 030  Supervisor profile fields: designation, expertise, supervision capacity
-- =============================================================================
-- DEFECT (frontend gap): the admin "Add supervisor" form and the assignment/ dashboard screens use
-- designation, expertise[] and capacity (assignment load bars, "3 of 5 teams"). No columns existed.
-- These are persistent, admin-managed attributes. Browser sessions still cannot write them (column GRANT on
-- profiles is limited to full_name/phone/avatar_url); admins use admin_update_supervisor_details().
alter table public.profiles
  add column designation          text,
  add column expertise            text[] not null default '{}',
  add column supervision_capacity integer;

alter table public.profiles
  add constraint profiles_designation_length check (designation is null or length(btrim(designation)) between 1 and 100),
  add constraint profiles_expertise_size     check (coalesce(array_length(expertise, 1), 0) <= 20),
  add constraint profiles_capacity_range     check (supervision_capacity is null or supervision_capacity between 0 and 50);

comment on column public.profiles.designation          is 'Staff title (e.g. Lecturer). Admin-managed; meaningful for role worker/admin.';
comment on column public.profiles.expertise            is 'Areas of expertise (supervisors). Admin-managed.';
comment on column public.profiles.supervision_capacity is 'Advisory maximum of concurrently supervised projects. NOT enforced by assign_supervisor(); drives UI load bars.';

-- Defence in depth: extend the direct-update guard to the new admin-managed columns.
create or replace function private.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;

  if new.id                  is distinct from old.id
     or new.role             is distinct from old.role
     or new.account_status   is distinct from old.account_status
     or new.email            is distinct from old.email
     or new.department_id    is distinct from old.department_id
     or new.registration_number is distinct from old.registration_number
     or new.designation      is distinct from old.designation
     or new.expertise        is distinct from old.expertise
     or new.supervision_capacity is distinct from old.supervision_capacity
     or new.created_at       is distinct from old.created_at then
    raise exception 'profiles: role, account_status, email, department, registration number, staff details and id cannot be changed directly'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.admin_update_supervisor_details(
  p_user_id uuid, p_designation text, p_expertise text[], p_capacity integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can update supervisor details' using errcode = '42501';
  end if;
  update public.profiles
     set designation = nullif(btrim(p_designation), ''),
         expertise = coalesce(p_expertise, '{}'),
         supervision_capacity = p_capacity
   where id = p_user_id and role in ('worker', 'admin')
   returning * into v_row;
  if not found then
    raise exception 'staff profile % not found', p_user_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

revoke execute on function public.admin_update_supervisor_details(uuid, text, text[], integer) from public, anon;
grant  execute on function public.admin_update_supervisor_details(uuid, text, text[], integer) to authenticated;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000031_evaluation_criteria_scores.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 031  Evaluations: per-criterion rubric scores
-- =============================================================================
-- DEFECT (frontend gap): the evaluation form (components/dashboard/views/Evaluation.jsx) records six rubric
-- scores (problem, design, implementation, testing, documentation, presentation = 15/20/30/15/10/10).
-- evaluations only stored the total, so the breakdown could not be persisted or re-displayed.
-- criteria_scores is an optional flat JSON object {criterion: number >= 0}; when present its values must add up
-- to marks_obtained, so the total can never disagree with the breakdown. Per-criterion maxima stay an
-- application rule (rubric config), not a database rule.
create or replace function private.criteria_scores_valid(p_scores jsonb, p_total numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_scores is null then true
    when jsonb_typeof(p_scores) <> 'object' then false      -- CASE guarantees evaluation order (AND does not)
    else
      (select count(*) from jsonb_object_keys(p_scores)) between 1 and 20
      and not exists (select 1 from jsonb_each(p_scores) e
                      where case when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric < 0 else true end)
      and (select coalesce(sum(case when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric else 0 end), 0)
             from jsonb_each(p_scores) e) = p_total
  end;
$$;
revoke execute on function private.criteria_scores_valid(jsonb, numeric) from public, anon;
grant  execute on function private.criteria_scores_valid(jsonb, numeric) to authenticated, service_role;

alter table public.evaluations add column criteria_scores jsonb;
alter table public.evaluations
  add constraint evaluations_criteria_scores_check check (private.criteria_scores_valid(criteria_scores, marks_obtained));
comment on column public.evaluations.criteria_scores is
  'Optional rubric breakdown {criterion: score}. Sum must equal marks_obtained. Immutable like the other marks columns.';

create or replace function private.guard_evaluation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.project_id      is distinct from old.project_id
     or new.milestone_id    is distinct from old.milestone_id
     or new.evaluator_id    is distinct from old.evaluator_id
     or new.evaluation_type is distinct from old.evaluation_type
     or new.marks_obtained  is distinct from old.marks_obtained
     or new.total_marks     is distinct from old.total_marks
     or new.criteria_scores is distinct from old.criteria_scores
     or new.comments        is distinct from old.comments
     or new.evaluation_date is distinct from old.evaluation_date
     or new.revision_number is distinct from old.revision_number
     or new.is_current      is distinct from old.is_current
     or new.supersedes_id   is distinct from old.supersedes_id then
    raise exception 'evaluations: marks are immutable; insert a new revision instead' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000032_allow_mp4_submissions.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 032  Allow video/mp4 for project submissions
-- =============================================================================
-- DEFECT (frontend/storage mismatch): the milestone-submission uploader accepts
-- .pdf .doc .docx .zip .pptx .mp4 (app/student/submissions/page.js) but neither documents_mime_check nor the
-- project-submissions bucket allowed video/mp4, so demo videos would be rejected. Only project-submissions
-- (50 MB) gets mp4; project-documents (25 MB, proposals/general files) stays document-only.
alter table public.documents drop constraint documents_mime_check;
alter table public.documents add constraint documents_mime_check check (mime_type in (
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'image/png', 'image/jpeg',
    'application/zip', 'application/x-zip-compressed', 'video/mp4'));

-- video only in the submissions bucket
alter table public.documents add constraint documents_video_only_in_submissions
  check (mime_type <> 'video/mp4' or bucket_name = 'project-submissions');

update storage.buckets
   set allowed_mime_types = array['application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain', 'image/png', 'image/jpeg',
          'application/zip', 'application/x-zip-compressed', 'video/mp4']
 where id = 'project-submissions';

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000033_milestone_weight_and_team_size.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 033  Milestone weight (% of project marks) + maximum team size
-- =============================================================================
-- A. milestones.weight_percentage
-- DEFECT (frontend gap): milestone lists, the student dashboard "Milestone weights" chart and "progress weighted by
-- milestone" all use a per-milestone weight (%). No column existed. Default 0 keeps old rows valid. The weights of one
-- project may not add up to more than 100.
alter table public.milestones
  add column weight_percentage numeric(5, 2) not null default 0;
alter table public.milestones
  add constraint milestones_weight_range check (weight_percentage between 0 and 100);
comment on column public.milestones.weight_percentage is 'Share (%) of the project outcome this milestone carries. Sum per project <= 100 (trigger).';

create or replace function private.validate_milestone_weight()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_other numeric;
begin
  perform 1 from public.projects where id = new.project_id for update;   -- serialise concurrent edits
  select coalesce(sum(m.weight_percentage), 0) into v_other
    from public.milestones m
   where m.project_id = new.project_id and m.id is distinct from new.id;
  if v_other + new.weight_percentage > 100 then
    raise exception 'milestones: weights of a project cannot exceed 100%% (others use %, this one %)', v_other, new.weight_percentage
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_milestone_weight
  before insert or update of weight_percentage on public.milestones
  for each row execute function private.validate_milestone_weight();

-- B. Maximum team size
-- DEFECT (rule only in the UI): app/student/team/page.js enforces MAX_MEMBERS = 4, the database enforced nothing, so
-- a direct API call could exceed it. Limit is one function so it is easy to change in a later migration.
create or replace function private.max_team_size() returns integer
language sql immutable set search_path = '' as $$ select 4; $$;

create or replace function private.enforce_team_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_active integer;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    perform 1 from public.teams where id = new.team_id for update;       -- serialise concurrent joins
    select count(*) into v_active from public.team_members
     where team_id = new.team_id and status = 'active' and id is distinct from new.id;
    if v_active >= private.max_team_size() then
      raise exception 'team_members: a team can have at most % active members', private.max_team_size() using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger enforce_team_size
  before insert or update of status on public.team_members
  for each row execute function private.enforce_team_size();

revoke execute on function private.validate_milestone_weight(), private.max_team_size(), private.enforce_team_size() from public, anon;
grant  execute on function private.validate_milestone_weight(), private.max_team_size(), private.enforce_team_size() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000034_workflow_rpcs.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 034  Workflow RPCs (atomic multi-statement operations + one lookup)
-- =============================================================================
-- PostgREST executes one statement per request, so "insert review + change status" or "create team + add leader"
-- cannot be atomic from a Route Handler. These functions are SECURITY INVOKER: they run with the caller's rights, so
-- every RLS policy, GRANT and guard trigger still applies unchanged. Nothing here widens access.
-- (find_student_by_email is SECURITY DEFINER, mirroring find_student_by_registration, and returns the minimum.)

-- ---- create_team ------------------------------------------------------------------------------
-- Student creates a team in THEIR department for the CURRENT academic session and becomes its leader.
create or replace function public.create_team(p_team_name text)
returns public.teams
language plpgsql
set search_path = ''
as $$
declare
  v_dept uuid := private.my_department_id();
  v_ses  uuid;
  v_team public.teams;
begin
  if not private.is_student() then
    raise exception 'only students can create teams' using errcode = '42501';
  end if;
  if v_dept is null then
    raise exception 'your profile has no department yet; ask an admin to set it' using errcode = '23514';
  end if;
  select id into v_ses from public.academic_sessions where status = 'current';
  if v_ses is null then
    raise exception 'there is no current academic session' using errcode = '23514';
  end if;

  insert into public.teams (team_name, department_id, academic_session_id, created_by)
  values (btrim(p_team_name), v_dept, v_ses, auth.uid())
  returning * into v_team;

  insert into public.team_members (team_id, student_id, member_role)
  values (v_team.id, auth.uid(), 'leader');

  return v_team;
end;
$$;

-- ---- find_student_by_email --------------------------------------------------------------------
-- The UI adds teammates by e-mail (app/student/team/page.js). Students cannot browse profiles (RLS), so this returns
-- the minimum needed: exact e-mail match, active student, same department (admins: any department), never self.
create or replace function public.find_student_by_email(p_email text)
returns table (id uuid, full_name text, registration_number text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.app_role() is null or private.app_role() not in ('user', 'admin') then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.registration_number
    from public.profiles p
    where p.role = 'user'
      and p.account_status = 'active'
      and lower(p.email) = lower(btrim(p_email))
      and p.id <> auth.uid()
      and (private.is_admin() or p.department_id = private.my_department_id());
end;
$$;

-- ---- review_proposal ----------------------------------------------------------------------------
-- Atomically: insert the proposal_reviews row for the CURRENT revision, then move proposal_status.
create or replace function public.review_proposal(p_project_id uuid, p_decision text, p_comments text default null)
returns public.projects
language plpgsql
set search_path = ''
as $$
declare
  v_row public.projects;
begin
  if p_decision is null or p_decision not in ('under_review', 'approved', 'rejected', 'revision_requested') then
    raise exception 'invalid decision %', p_decision using errcode = '22023';
  end if;
  if not (private.is_admin() or private.is_project_supervisor(p_project_id)) then
    raise exception 'only an admin or the assigned supervisor can review this proposal' using errcode = '42501';
  end if;

  insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments)
  values (p_project_id, auth.uid(), p_decision, nullif(btrim(p_comments), ''));

  update public.projects set proposal_status = p_decision where id = p_project_id returning * into v_row;
  if not found then
    raise exception 'project % not found', p_project_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

-- ---- review_submission --------------------------------------------------------------------------
-- Assigned supervisor decides on a submission; the milestone follows and optional feedback is recorded - atomically.
--   decision approved           -> milestone approved,           feedback_type approval
--   decision revision_requested -> milestone revision_requested, feedback_type revision_request (feedback REQUIRED)
--   decision rejected           -> milestone revision_requested, feedback_type revision_request (feedback REQUIRED)
--   decision under_review       -> milestone under_review,       feedback_type submission
create or replace function public.review_submission(p_submission_id uuid, p_decision text, p_feedback text default null)
returns public.submissions
language plpgsql
set search_path = ''
as $$
declare
  v_sub public.submissions;
  v_fb  text := nullif(btrim(p_feedback), '');
begin
  if p_decision is null or p_decision not in ('under_review', 'approved', 'rejected', 'revision_requested') then
    raise exception 'invalid decision %', p_decision using errcode = '22023';
  end if;

  select * into v_sub from public.submissions where id = p_submission_id;
  if not found then
    raise exception 'submission % not found', p_submission_id using errcode = 'P0002';
  end if;
  if not private.is_project_supervisor(v_sub.project_id) then
    raise exception 'only the assigned supervisor can review submissions' using errcode = '42501';
  end if;
  if p_decision in ('rejected', 'revision_requested') and v_fb is null then
    raise exception 'feedback is required when rejecting or requesting a revision' using errcode = '23514';
  end if;

  update public.submissions set submission_status = p_decision where id = p_submission_id returning * into v_sub;

  if v_sub.milestone_id is not null then
    update public.milestones
       set milestone_status = case p_decision
                                when 'under_review' then 'under_review'
                                when 'approved'     then 'approved'
                                else 'revision_requested' end
     where id = v_sub.milestone_id
       and milestone_status in ('submitted', 'under_review');
  end if;

  if v_fb is not null then
    insert into public.feedback (project_id, milestone_id, submission_id, supervisor_id, feedback_text, feedback_type)
    values (v_sub.project_id, v_sub.milestone_id, v_sub.id, auth.uid(), v_fb,
            case p_decision when 'approved' then 'approval'
                            when 'under_review' then 'submission'
                            else 'revision_request' end);
  end if;
  return v_sub;
end;
$$;

-- default privileges in Supabase open new public functions to anon: close them explicitly
revoke execute on function public.create_team(text)                       from public, anon;
revoke execute on function public.find_student_by_email(text)             from public, anon;
revoke execute on function public.review_proposal(uuid, text, text)       from public, anon;
revoke execute on function public.review_submission(uuid, text, text)     from public, anon;
grant  execute on function public.create_team(text)                       to authenticated;
grant  execute on function public.find_student_by_email(text)             to authenticated;
grant  execute on function public.review_proposal(uuid, text, text)       to authenticated;
grant  execute on function public.review_submission(uuid, text, text)     to authenticated;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000035_dashboard_views.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 035  Read-only dashboard views (all security_invoker => the caller's RLS applies)
-- =============================================================================
-- DEFECT (frontend gap): dashboards show derived values that no table holds: a UI status (pending / changes_requested /
-- in_progress ...), weighted progress, "behind schedule", milestone counts, a recent-activity feed visible to students
-- and supervisors (audit_logs is admin-only), and supervisor load. Views keep that logic in one place.

-- UI status mapping (frontend PROJECT_STATUSES): draft | pending | changes_requested | approved | in_progress |
-- completed | rejected | cancelled.  'under_review' (delivery phase) is shown as in_progress.
create view public.v_project_overview
with (security_invoker = true) as
select
  p.id                       as project_id,
  p.project_code,
  p.project_title,
  p.category,
  p.team_id,
  p.department_id,
  p.academic_session_id,
  p.assigned_supervisor_id,
  p.project_status,
  p.proposal_status,
  case
    when p.proposal_status = 'revision_requested'                  then 'changes_requested'
    when p.project_status  = 'pending_review'                      then 'pending'
    when p.project_status  in ('in_progress', 'under_review')      then 'in_progress'
    else p.project_status
  end                        as ui_status,
  coalesce(ms.progress, 0)   as progress,
  coalesce(ms.milestones_total, 0)     as milestones_total,
  coalesce(ms.milestones_completed, 0) as milestones_completed,
  ms.next_due_date,
  coalesce(ms.is_delayed, false)       as is_delayed,
  p.expected_completion_date as due_date,
  p.created_at,
  p.updated_at
from public.projects p
left join lateral (
  select
    count(*)                                                   as milestones_total,
    count(*) filter (where m.milestone_status = 'completed')   as milestones_completed,
    case when sum(m.weight_percentage) > 0
         then round(sum(m.weight_percentage * m.completion_percentage) / sum(m.weight_percentage), 0)
         else round(avg(m.completion_percentage), 0) end       as progress,
    min(m.due_date) filter (where m.milestone_status not in ('approved', 'completed')) as next_due_date,
    bool_or(m.milestone_status = 'overdue'
            or (m.due_date < current_date and m.milestone_status not in ('approved', 'completed'))) as is_delayed
  from public.milestones m
  where m.project_id = p.id
) ms on true;

comment on view public.v_project_overview is
  'Per-project derived UI values: ui_status, weighted progress (0-100), milestone counts, next due date, is_delayed. RLS of caller applies.';

-- Recent activity feed built only from RLS-protected source tables (so each role sees only what it may read).
create view public.v_project_activity
with (security_invoker = true) as
select r.id, r.project_id, r.submitted_by as actor_id, 'proposal'::text as activity_type,
       'submitted proposal revision ' || r.revision_number as message, r.created_at
  from public.proposal_revisions r
union all
select v.id, v.project_id, v.reviewer_id, 'proposal_review',
       'recorded proposal review: ' || replace(v.review_status, '_', ' '), v.reviewed_at
  from public.proposal_reviews v
union all
select s.id, s.project_id, s.submitted_by, 'submission',
       'submitted "' || s.title || '"', s.submitted_at
  from public.submissions s
union all
select s.id, s.project_id, s.reviewed_by, 'submission_review',
       'marked "' || s.title || '" as ' || replace(s.submission_status, '_', ' '), s.reviewed_at
  from public.submissions s
 where s.reviewed_at is not null
union all
select f.id, f.project_id, f.supervisor_id, 'feedback', 'left feedback', f.created_at
  from public.feedback f
union all
select e.id, e.project_id, e.evaluator_id, 'evaluation', 'recorded an evaluation', e.created_at
  from public.evaluations e;

comment on view public.v_project_activity is
  'UNION of proposal / review / submission / feedback / evaluation events. Order and limit in the query. RLS of caller applies.';

create view public.v_supervisor_load
with (security_invoker = true) as
select
  p.id                    as supervisor_id,
  p.full_name,
  p.email,
  p.department_id,
  p.account_status,
  p.designation,
  p.expertise,
  p.supervision_capacity,
  (select count(*) from public.supervisor_assignments a
    where a.supervisor_id = p.id and a.assignment_status = 'active') as active_projects
from public.profiles p
where p.role = 'worker';

comment on view public.v_supervisor_load is 'Supervisors with their number of ACTIVE assignments (admin sees all; others only visible rows).';

revoke all on public.v_project_overview, public.v_project_activity, public.v_supervisor_load from anon, authenticated;
grant select on public.v_project_overview, public.v_project_activity, public.v_supervisor_load to authenticated;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000036_suspended_users_profile_visibility.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 036  Suspended / deactivated users must not see other people's profiles
-- =============================================================================
-- DEFECT (information leak, found by the suspended-user probe in tests/sql/06): can_view_profile() allowed the
-- teammate and supervisor<->student branches WITHOUT checking that the caller's own account is active. A suspended or
-- deactivated student therefore kept read access to the profile rows (full name, e-mail, phone, registration number)
-- of every teammate and of their supervisor, contradicting "suspended users must not retain ordinary access".
-- FIX: only the caller's OWN row stays visible for a non-active account (needed so the login flow can read
-- account_status and show a proper message); every other branch requires private.app_role() IS NOT NULL
-- (i.e. an active account with a profile).
create or replace function private.can_view_profile(p_profile_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    p_profile_id = auth.uid()
    or (
      private.app_role() is not null
      and (
        private.is_admin()
        -- teammate (shares a team with me, I am active/left member)
        or exists (
          select 1
          from public.team_members mine
          join public.team_members theirs on theirs.team_id = mine.team_id
          where mine.student_id = auth.uid() and mine.status in ('active', 'left')
            and theirs.student_id = p_profile_id and theirs.status in ('active', 'left'))
        -- I supervise a project of this student's team
        or exists (
          select 1
          from public.supervisor_assignments a
          join public.projects pr on pr.id = a.project_id
          join public.team_members tm on tm.team_id = pr.team_id
          where a.supervisor_id = auth.uid() and a.assignment_status in ('active', 'completed')
            and tm.student_id = p_profile_id and tm.status in ('active', 'left'))
        -- this profile supervises a project of MY team
        or exists (
          select 1
          from public.supervisor_assignments a
          join public.projects pr on pr.id = a.project_id
          join public.team_members tm on tm.team_id = pr.team_id
          where a.supervisor_id = p_profile_id and a.assignment_status in ('active', 'completed')
            and tm.student_id = auth.uid() and tm.status in ('active', 'left'))
      )
    );
$$;

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261216000037_suspended_users_notifications.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 037  Suspended / deactivated users must not read or change their notifications
-- =============================================================================
-- DEFECT (found by the suspended-user probe in tests/sql/06): notifications_*_own only checked recipient_id = auth.uid().
-- A suspended user kept reading a live feed of project/milestone/submission events (titles and messages).
-- FIX: the three own-row policies additionally require an ACTIVE account (private.app_role() IS NOT NULL).
-- Rows are untouched; a reactivated user sees them again.
drop policy notifications_select_own on public.notifications;
drop policy notifications_update_own on public.notifications;
drop policy notifications_delete_own on public.notifications;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()) and (select private.app_role()) is not null);

create policy notifications_update_own on public.notifications
  for update to authenticated
  using      (recipient_id = (select auth.uid()) and (select private.app_role()) is not null)
  with check (recipient_id = (select auth.uid()) and (select private.app_role()) is not null);

create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (recipient_id = (select auth.uid()) and (select private.app_role()) is not null);

-- ----------------------------------------------------------------------------
-- MIGRATION: 20261219000038_contact_messages.sql
-- ----------------------------------------------------------------------------
-- =============================================================================
-- 038  contact_messages  (public "Contact" form storage)
-- =============================================================================
-- WHY: the public contact form (components/landing/ContactForm.jsx) had no table or API (Phase 2 issue C-7/N-4).
-- DESIGN (smallest safe change, forward-only):
--   * One table, RLS enabled. Only ADMINS can read or triage rows (policies below).
--   * `anon` keeps ZERO table privileges (QA-DB-02 invariant is preserved). Rows are inserted by the server route
--     POST /api/contact, which validates input, rate-limits per IP and inserts with the service-role client. The
--     service role never reaches the browser.
--   * Length constraints are enforced here as well as in the API (defence in depth).
-- ROLLBACK (manual, destructive - only if no messages must be kept):
--   drop table public.contact_messages;
--   (nothing else depends on this table)

create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  email       text not null,
  institution text,
  subject     text not null,
  message     text not null,
  status      text not null default 'new',
  created_at  timestamptz not null default now(),
  constraint contact_messages_name_len        check (length(btrim(full_name)) between 2 and 120),
  constraint contact_messages_email_shape     check (position('@' in email) > 1 and length(email) <= 320),
  constraint contact_messages_institution_len check (institution is null or length(institution) <= 160),
  constraint contact_messages_subject_len     check (length(btrim(subject)) between 3 and 160),
  constraint contact_messages_message_len     check (length(btrim(message)) between 20 and 5000),
  constraint contact_messages_status_check    check (status in ('new', 'read', 'archived'))
);
create index contact_messages_status_created_idx on public.contact_messages (status, created_at desc);

alter table public.contact_messages enable row level security;

create policy contact_messages_select on public.contact_messages for select to authenticated
  using ((select private.is_admin()));
create policy contact_messages_update on public.contact_messages for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

revoke all on public.contact_messages from public, anon, authenticated;
grant select on public.contact_messages to authenticated;
grant update (status) on public.contact_messages to authenticated;
grant select, insert on public.contact_messages to service_role;

comment on table public.contact_messages is
  'Public contact-form submissions. Inserted only by the server (service role). Admins read/triage via RLS.';

-- ----------------------------------------------------------------------------
-- SEED DATA: 01_dev_reference_data.sql (Active Departments + Current Academic Session)
-- ----------------------------------------------------------------------------
-- =============================================================================
-- DEVELOPMENT SEED 1/2 - reference data only (safe, idempotent, no users)
-- Loaded automatically by `supabase db reset` (see [db.seed] in config.toml).
-- DO NOT run against production: departments/sessions there are managed by admins.
-- =============================================================================
insert into public.departments (department_name, department_code, description) values
  ('Computer Science',        'CS',  'Computer science and artificial intelligence'),
  ('Software Engineering',    'SE',  'Software engineering and information systems'),
  ('Electrical Engineering',  'EE',  'Electrical, electronic and embedded systems'),
  ('Business Administration', 'BBA', 'Business and management studies'),
  ('Data Science',            'DS',  'Data science, analytics and machine learning'),
  ('Textile Engineering',     'TE',  'Textile and fabric engineering')
on conflict (department_code) do nothing;

insert into public.academic_sessions (session_name, start_date, end_date, status) values
  ('2025-2026', '2025-09-01', '2026-06-30', 'completed'),
  ('2026-2027', '2026-09-01', '2027-06-30', 'current'),
  ('2027-2028', '2027-09-01', '2028-06-30', 'upcoming')
on conflict (session_name) do nothing;


-- ----------------------------------------------------------------------------
-- MIGRATION: 20261226000039_service_role_grants.sql
-- ----------------------------------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
