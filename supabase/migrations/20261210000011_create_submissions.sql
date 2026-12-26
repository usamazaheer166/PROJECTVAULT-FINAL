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
