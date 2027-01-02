-- =============================================================================
-- 040  Fix projects_select RLS policy for INSERT ... RETURNING
-- =============================================================================
-- Previously, projects_select called private.can_read_project(id), which queries
-- public.projects inside a STABLE function. In PostgreSQL, STABLE functions see
-- the snapshot taken BEFORE the current INSERT statement begins, so INSERT ...
-- RETURNING failed with 42501 for students even when projects_insert passed.
-- Checking private.is_team_member_read(team_id) directly uses the row's team_id
-- column without re-querying public.projects.

drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select to authenticated
  using (private.is_team_member_read(team_id) or private.can_read_project(id));


-- =============================================================================
-- 041  Project Collaboration Workspace (Kanban, Subtasks, Comments, Files/Folders,
--      Discussions, Notes, Meetings, Attendance, Activity & Notifications)
-- =============================================================================
-- Additive, non-destructive migration. Reuses public.projects, public.teams,
-- public.team_members, public.profiles, public.documents, public.notifications,
-- and private.* authorization helper functions.

-- 1. Extend notifications_type_check with collaboration notification types
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  notification_type in (
    'project_update', 'proposal_decision', 'supervisor_feedback', 'milestone_deadline',
    'submission_update', 'evaluation', 'assignment', 'system',
    'task_update', 'mention', 'meeting', 'discussion'
  )
);

-- 2. Project Tasks (Kanban Board)
create table if not exists public.project_tasks (
  id                 uuid        primary key default gen_random_uuid(),
  project_id         uuid        not null references public.projects (id) on delete cascade,
  title              text        not null,
  description        text        not null default '',
  status             text        not null default 'backlog',
  priority           text        not null default 'medium',
  position           integer     not null default 0,
  assignee_id        uuid        references public.profiles (id) on delete set null,
  created_by         uuid        not null references public.profiles (id) on delete restrict,
  is_supervisor_task boolean     not null default false,
  labels             text[]      not null default '{}',
  category           text        not null default 'General',
  start_date         date,
  due_date           date,
  completed_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint project_tasks_title_check    check (length(btrim(title)) between 2 and 200),
  constraint project_tasks_desc_check     check (length(description) <= 10000),
  constraint project_tasks_status_check   check (status in ('backlog', 'todo', 'in_progress', 'in_review', 'completed')),
  constraint project_tasks_priority_check check (priority in ('low', 'medium', 'high', 'critical')),
  constraint project_tasks_category_check check (length(btrim(category)) between 1 and 60),
  constraint project_tasks_dates_check    check (due_date is null or start_date is null or due_date >= start_date)
);

create index if not exists project_tasks_project_status_idx on public.project_tasks (project_id, status, position);
create index if not exists project_tasks_assignee_idx       on public.project_tasks (assignee_id) where assignee_id is not null;
create index if not exists project_tasks_due_date_idx       on public.project_tasks (project_id, due_date) where due_date is not null;

-- 3. Task Subtasks / Checklists
create table if not exists public.task_checklists (
  id           uuid        primary key default gen_random_uuid(),
  task_id      uuid        not null references public.project_tasks (id) on delete cascade,
  project_id   uuid        not null references public.projects (id) on delete cascade,
  title        text        not null,
  is_completed boolean     not null default false,
  position     integer     not null default 0,
  created_by   uuid        not null references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint task_checklists_title_check check (length(btrim(title)) between 1 and 200)
);

create index if not exists task_checklists_task_idx on public.task_checklists (task_id, position);

-- 4. Task Comments (with threaded replies & @mentions)
create table if not exists public.task_comments (
  id                 uuid        primary key default gen_random_uuid(),
  task_id            uuid        not null references public.project_tasks (id) on delete cascade,
  project_id         uuid        not null references public.projects (id) on delete cascade,
  parent_id          uuid        references public.task_comments (id) on delete cascade,
  author_id          uuid        not null references public.profiles (id) on delete restrict,
  body               text        not null,
  mentioned_user_ids uuid[]      not null default '{}',
  is_edited          boolean     not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint task_comments_body_check check (length(btrim(body)) between 1 and 4000)
);

create index if not exists task_comments_task_idx on public.task_comments (task_id, created_at);

-- 5. Extend public.documents for workspace folder organization & task attachments
alter table public.documents add column if not exists folder_name text not null default 'General';
alter table public.documents add column if not exists task_id uuid references public.project_tasks (id) on delete set null;
create index if not exists documents_task_idx on public.documents (task_id) where task_id is not null;

-- 6. Workspace Team Discussions (threads + replies + @mentions)
create table if not exists public.workspace_discussions (
  id                 uuid        primary key default gen_random_uuid(),
  project_id         uuid        not null references public.projects (id) on delete cascade,
  parent_id          uuid        references public.workspace_discussions (id) on delete cascade,
  author_id          uuid        not null references public.profiles (id) on delete restrict,
  topic              text,
  body               text        not null,
  mentioned_user_ids uuid[]      not null default '{}',
  is_pinned          boolean     not null default false,
  is_edited          boolean     not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint workspace_discussions_body_check  check (length(btrim(body)) between 1 and 5000),
  constraint workspace_discussions_topic_check check (topic is null or length(btrim(topic)) <= 160)
);

create index if not exists workspace_discussions_project_idx on public.workspace_discussions (project_id, created_at desc);

-- 7. Shared Project Notes
create table if not exists public.project_notes (
  id          uuid        primary key default gen_random_uuid(),
  project_id  uuid        not null references public.projects (id) on delete cascade,
  title       text        not null,
  content     text        not null default '',
  category    text        not null default 'General',
  is_pinned   boolean     not null default false,
  created_by  uuid        not null references public.profiles (id) on delete restrict,
  updated_by  uuid        not null references public.profiles (id) on delete restrict,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint project_notes_title_check    check (length(btrim(title)) between 2 and 200),
  constraint project_notes_content_check  check (length(content) <= 40000),
  constraint project_notes_category_check check (length(btrim(category)) between 1 and 60)
);

create index if not exists project_notes_project_idx on public.project_notes (project_id, is_pinned desc, updated_at desc);

-- 8. Team Meetings (with agenda, minutes, location/link)
create table if not exists public.team_meetings (
  id               uuid        primary key default gen_random_uuid(),
  project_id       uuid        not null references public.projects (id) on delete cascade,
  title            text        not null,
  description      text        not null default '',
  scheduled_at     timestamptz not null,
  duration_minutes integer     not null default 45,
  location_or_link text        not null default '',
  agenda           text        not null default '',
  minutes          text        not null default '',
  status           text        not null default 'scheduled',
  created_by       uuid        not null references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint team_meetings_title_check    check (length(btrim(title)) between 2 and 200),
  constraint team_meetings_duration_check check (duration_minutes between 5 and 480),
  constraint team_meetings_status_check   check (status in ('scheduled', 'completed', 'cancelled'))
);

create index if not exists team_meetings_project_sched_idx on public.team_meetings (project_id, scheduled_at);

-- 9. Meeting Participants & Attendance
create table if not exists public.meeting_participants (
  id                uuid        primary key default gen_random_uuid(),
  meeting_id        uuid        not null references public.team_meetings (id) on delete cascade,
  project_id        uuid        not null references public.projects (id) on delete cascade,
  user_id           uuid        not null references public.profiles (id) on delete cascade,
  rsvp_status       text        not null default 'invited',
  attendance_status text        not null default 'pending',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint meeting_participants_unique      unique (meeting_id, user_id),
  constraint meeting_participants_rsvp_check  check (rsvp_status in ('invited', 'attending', 'declined')),
  constraint meeting_participants_att_check   check (attendance_status in ('pending', 'present', 'absent'))
);

create index if not exists meeting_participants_meeting_idx on public.meeting_participants (meeting_id);

-- 10. Workspace Activity Log
create table if not exists public.workspace_activities (
  id            uuid        primary key default gen_random_uuid(),
  project_id    uuid        not null references public.projects (id) on delete cascade,
  actor_id      uuid        not null references public.profiles (id) on delete restrict,
  activity_type text        not null,
  entity_type   text        not null,
  entity_id     uuid,
  summary       text        not null,
  metadata      jsonb       not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),

  constraint workspace_activities_summary_check check (length(btrim(summary)) between 1 and 500)
);

create index if not exists workspace_activities_project_idx on public.workspace_activities (project_id, created_at desc);

-- 11. updated_at Triggers on all new tables
do $$
declare
  t text;
begin
  foreach t in array array[
    'project_tasks', 'task_checklists', 'task_comments',
    'workspace_discussions', 'project_notes', 'team_meetings', 'meeting_participants'
  ] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

-- 12. Helper: Can caller collaborate (write) inside a project workspace?
create or replace function private.can_collaborate_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
      or private.is_active_project_member(p_project_id)
      or private.is_project_supervisor(p_project_id);
$$;

-- 13. Secure RPC for sending collaboration notifications to authorized project participants only
create or replace function public.notify_workspace_users(
  p_project_id    uuid,
  p_recipient_ids uuid[],
  p_title         text,
  p_message       text,
  p_type          text default 'task_update'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null or not private.can_collaborate_project(p_project_id) then
    raise exception 'Not permitted to notify members of this project' using errcode = '42501';
  end if;

  if p_type not in ('task_update', 'mention', 'meeting', 'discussion', 'project_update', 'supervisor_feedback') then
    p_type := 'task_update';
  end if;

  insert into public.notifications (recipient_id, notification_type, title, message, related_project_id)
  select distinct r_id, p_type, left(btrim(p_title), 200), left(btrim(p_message), 2000), p_project_id
  from unnest(coalesce(p_recipient_ids, '{}')) as r_id
  where r_id is not null
    and r_id <> v_uid
    and (
      exists (
        select 1
        from public.projects pr
        join public.team_members tm on tm.team_id = pr.team_id
        where pr.id = p_project_id and tm.student_id = r_id and tm.status = 'active'
      )
      or exists (
        select 1
        from public.supervisor_assignments sa
        where sa.project_id = p_project_id and sa.supervisor_id = r_id and sa.assignment_status = 'active'
      )
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 14. Enable RLS on all new tables
alter table public.project_tasks         enable row level security;
alter table public.task_checklists       enable row level security;
alter table public.task_comments         enable row level security;
alter table public.workspace_discussions enable row level security;
alter table public.project_notes         enable row level security;
alter table public.team_meetings         enable row level security;
alter table public.meeting_participants  enable row level security;
alter table public.workspace_activities  enable row level security;

-- 15. Least-Privilege GRANTs (start from zero for public/anon!)
revoke all on public.project_tasks, public.task_checklists, public.task_comments,
  public.workspace_discussions, public.project_notes, public.team_meetings,
  public.meeting_participants, public.workspace_activities from public, anon;

grant select, insert, update, delete on public.project_tasks         to authenticated;
grant select, insert, update, delete on public.task_checklists       to authenticated;
grant select, insert, update, delete on public.task_comments         to authenticated;
grant select, insert, update, delete on public.workspace_discussions to authenticated;
grant select, insert, update, delete on public.project_notes         to authenticated;
grant select, insert, update, delete on public.team_meetings         to authenticated;
grant select, insert, update, delete on public.meeting_participants  to authenticated;
grant select, insert                 on public.workspace_activities  to authenticated;
grant update (folder_name, task_id)  on public.documents             to authenticated;

revoke execute on function private.can_collaborate_project(uuid) from public, anon;
revoke execute on function public.notify_workspace_users(uuid, uuid[], text, text, text) from public, anon;
grant execute on function private.can_collaborate_project(uuid) to authenticated, service_role;
grant execute on function public.notify_workspace_users(uuid, uuid[], text, text, text) to authenticated;

-- 16. Row Level Security Policies (Strict Project Isolation + Role Boundaries)

-- project_tasks
drop policy if exists project_tasks_select on public.project_tasks;
create policy project_tasks_select on public.project_tasks for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists project_tasks_insert on public.project_tasks;
create policy project_tasks_insert on public.project_tasks for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists project_tasks_update on public.project_tasks;
create policy project_tasks_update on public.project_tasks for update to authenticated
  using (private.can_collaborate_project(project_id))
  with check (private.can_collaborate_project(project_id));

drop policy if exists project_tasks_delete on public.project_tasks;
create policy project_tasks_delete on public.project_tasks for delete to authenticated
  using ((select private.is_admin())
         or private.is_project_leader(project_id)
         or private.is_project_supervisor(project_id)
         or (created_by = (select auth.uid()) and private.is_active_project_member(project_id)));

-- task_checklists
drop policy if exists task_checklists_select on public.task_checklists;
create policy task_checklists_select on public.task_checklists for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists task_checklists_insert on public.task_checklists;
create policy task_checklists_insert on public.task_checklists for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists task_checklists_update on public.task_checklists;
create policy task_checklists_update on public.task_checklists for update to authenticated
  using (private.can_collaborate_project(project_id))
  with check (private.can_collaborate_project(project_id));

drop policy if exists task_checklists_delete on public.task_checklists;
create policy task_checklists_delete on public.task_checklists for delete to authenticated
  using (private.can_collaborate_project(project_id));

-- task_comments (edit/delete own comment, or admin/leader moderation)
drop policy if exists task_comments_select on public.task_comments;
create policy task_comments_select on public.task_comments for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists task_comments_insert on public.task_comments;
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists task_comments_update on public.task_comments;
create policy task_comments_update on public.task_comments for update to authenticated
  using (author_id = (select auth.uid()) and private.can_collaborate_project(project_id))
  with check (author_id = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists task_comments_delete on public.task_comments;
create policy task_comments_delete on public.task_comments for delete to authenticated
  using ((author_id = (select auth.uid()) and private.can_collaborate_project(project_id))
         or (select private.is_admin()));

-- workspace_discussions
drop policy if exists workspace_discussions_select on public.workspace_discussions;
create policy workspace_discussions_select on public.workspace_discussions for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists workspace_discussions_insert on public.workspace_discussions;
create policy workspace_discussions_insert on public.workspace_discussions for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists workspace_discussions_update on public.workspace_discussions;
create policy workspace_discussions_update on public.workspace_discussions for update to authenticated
  using ((author_id = (select auth.uid()) or private.is_project_leader(project_id) or (select private.is_admin()))
         and private.can_collaborate_project(project_id))
  with check (private.can_collaborate_project(project_id));

drop policy if exists workspace_discussions_delete on public.workspace_discussions;
create policy workspace_discussions_delete on public.workspace_discussions for delete to authenticated
  using ((author_id = (select auth.uid()) and private.can_collaborate_project(project_id))
         or private.is_project_leader(project_id)
         or (select private.is_admin()));

-- project_notes
drop policy if exists project_notes_select on public.project_notes;
create policy project_notes_select on public.project_notes for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists project_notes_insert on public.project_notes;
create policy project_notes_insert on public.project_notes for insert to authenticated
  with check (created_by = (select auth.uid()) and updated_by = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists project_notes_update on public.project_notes;
create policy project_notes_update on public.project_notes for update to authenticated
  using (private.can_collaborate_project(project_id))
  with check (updated_by = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists project_notes_delete on public.project_notes;
create policy project_notes_delete on public.project_notes for delete to authenticated
  using ((created_by = (select auth.uid()) and private.can_collaborate_project(project_id))
         or private.is_project_leader(project_id)
         or (select private.is_admin()));

-- team_meetings
drop policy if exists team_meetings_select on public.team_meetings;
create policy team_meetings_select on public.team_meetings for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists team_meetings_insert on public.team_meetings;
create policy team_meetings_insert on public.team_meetings for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_collaborate_project(project_id));

drop policy if exists team_meetings_update on public.team_meetings;
create policy team_meetings_update on public.team_meetings for update to authenticated
  using (private.can_collaborate_project(project_id))
  with check (private.can_collaborate_project(project_id));

drop policy if exists team_meetings_delete on public.team_meetings;
create policy team_meetings_delete on public.team_meetings for delete to authenticated
  using ((created_by = (select auth.uid()) and private.can_collaborate_project(project_id))
         or private.is_project_leader(project_id)
         or private.is_project_supervisor(project_id)
         or (select private.is_admin()));

-- meeting_participants
drop policy if exists meeting_participants_select on public.meeting_participants;
create policy meeting_participants_select on public.meeting_participants for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists meeting_participants_insert on public.meeting_participants;
create policy meeting_participants_insert on public.meeting_participants for insert to authenticated
  with check (private.can_collaborate_project(project_id));

drop policy if exists meeting_participants_update on public.meeting_participants;
create policy meeting_participants_update on public.meeting_participants for update to authenticated
  using (private.can_collaborate_project(project_id))
  with check (private.can_collaborate_project(project_id));

drop policy if exists meeting_participants_delete on public.meeting_participants;
create policy meeting_participants_delete on public.meeting_participants for delete to authenticated
  using (private.can_collaborate_project(project_id));

-- workspace_activities
drop policy if exists workspace_activities_select on public.workspace_activities;
create policy workspace_activities_select on public.workspace_activities for select to authenticated
  using (private.can_read_project(project_id));

drop policy if exists workspace_activities_insert on public.workspace_activities;
create policy workspace_activities_insert on public.workspace_activities for insert to authenticated
  with check (actor_id = (select auth.uid()) and private.can_collaborate_project(project_id));

-- Allow updating document folder_name / task_id for authorized project collaborators
drop policy if exists documents_update_collab on public.documents;
create policy documents_update_collab on public.documents for update to authenticated
  using (private.can_collaborate_project(project_id))
  with check (private.can_collaborate_project(project_id));

