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
