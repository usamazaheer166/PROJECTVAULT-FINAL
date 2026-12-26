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
