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
