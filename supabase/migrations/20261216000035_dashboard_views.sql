-- =============================================================================
-- 035  Read-only dashboard views (all security_invoker => the caller's RLS applies)
-- =============================================================================
-- DEFECT (frontend gap): dashboards show derived values that no table holds: a UI status (pending / changes_requested /
-- in_progress ...), weighted progress, "behind schedule", milestone counts, a recent-activity feed visible to students
-- and supervisors (audit_logs is admin-only), and supervisor load. Views keep that logic in one place.

-- UI status mapping (frontend PROJECT_STATUSES): draft | pending | changes_requested | approved | in_progress |
-- completed | rejected | cancelled.  'under_review' (delivery phase) is shown as in_progress.
create view public.v_project_overview
with (security_invoker = true) as
select
  p.id                       as project_id,
  p.project_code,
  p.project_title,
  p.category,
  p.team_id,
  p.department_id,
  p.academic_session_id,
  p.assigned_supervisor_id,
  p.project_status,
  p.proposal_status,
  case
    when p.proposal_status = 'revision_requested'                  then 'changes_requested'
    when p.project_status  = 'pending_review'                      then 'pending'
    when p.project_status  in ('in_progress', 'under_review')      then 'in_progress'
    else p.project_status
  end                        as ui_status,
  coalesce(ms.progress, 0)   as progress,
  coalesce(ms.milestones_total, 0)     as milestones_total,
  coalesce(ms.milestones_completed, 0) as milestones_completed,
  ms.next_due_date,
  coalesce(ms.is_delayed, false)       as is_delayed,
  p.expected_completion_date as due_date,
  p.created_at,
  p.updated_at
from public.projects p
left join lateral (
  select
    count(*)                                                   as milestones_total,
    count(*) filter (where m.milestone_status = 'completed')   as milestones_completed,
    case when sum(m.weight_percentage) > 0
         then round(sum(m.weight_percentage * m.completion_percentage) / sum(m.weight_percentage), 0)
         else round(avg(m.completion_percentage), 0) end       as progress,
    min(m.due_date) filter (where m.milestone_status not in ('approved', 'completed')) as next_due_date,
    bool_or(m.milestone_status = 'overdue'
            or (m.due_date < current_date and m.milestone_status not in ('approved', 'completed'))) as is_delayed
  from public.milestones m
  where m.project_id = p.id
) ms on true;

comment on view public.v_project_overview is
  'Per-project derived UI values: ui_status, weighted progress (0-100), milestone counts, next due date, is_delayed. RLS of caller applies.';

-- Recent activity feed built only from RLS-protected source tables (so each role sees only what it may read).
create view public.v_project_activity
with (security_invoker = true) as
select r.id, r.project_id, r.submitted_by as actor_id, 'proposal'::text as activity_type,
       'submitted proposal revision ' || r.revision_number as message, r.created_at
  from public.proposal_revisions r
union all
select v.id, v.project_id, v.reviewer_id, 'proposal_review',
       'recorded proposal review: ' || replace(v.review_status, '_', ' '), v.reviewed_at
  from public.proposal_reviews v
union all
select s.id, s.project_id, s.submitted_by, 'submission',
       'submitted "' || s.title || '"', s.submitted_at
  from public.submissions s
union all
select s.id, s.project_id, s.reviewed_by, 'submission_review',
       'marked "' || s.title || '" as ' || replace(s.submission_status, '_', ' '), s.reviewed_at
  from public.submissions s
 where s.reviewed_at is not null
union all
select f.id, f.project_id, f.supervisor_id, 'feedback', 'left feedback', f.created_at
  from public.feedback f
union all
select e.id, e.project_id, e.evaluator_id, 'evaluation', 'recorded an evaluation', e.created_at
  from public.evaluations e;

comment on view public.v_project_activity is
  'UNION of proposal / review / submission / feedback / evaluation events. Order and limit in the query. RLS of caller applies.';

create view public.v_supervisor_load
with (security_invoker = true) as
select
  p.id                    as supervisor_id,
  p.full_name,
  p.email,
  p.department_id,
  p.account_status,
  p.designation,
  p.expertise,
  p.supervision_capacity,
  (select count(*) from public.supervisor_assignments a
    where a.supervisor_id = p.id and a.assignment_status = 'active') as active_projects
from public.profiles p
where p.role = 'worker';

comment on view public.v_supervisor_load is 'Supervisors with their number of ACTIVE assignments (admin sees all; others only visible rows).';

revoke all on public.v_project_overview, public.v_project_activity, public.v_supervisor_load from anon, authenticated;
grant select on public.v_project_overview, public.v_project_activity, public.v_supervisor_load to authenticated;
