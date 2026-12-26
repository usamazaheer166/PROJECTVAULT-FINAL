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
