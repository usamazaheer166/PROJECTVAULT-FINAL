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
