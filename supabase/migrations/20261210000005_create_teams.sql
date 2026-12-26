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
