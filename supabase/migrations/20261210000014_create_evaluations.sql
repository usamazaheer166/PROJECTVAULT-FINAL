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
