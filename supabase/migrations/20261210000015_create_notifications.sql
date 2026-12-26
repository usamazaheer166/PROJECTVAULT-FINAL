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
