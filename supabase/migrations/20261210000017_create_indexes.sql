-- =============================================================================
-- 017  Indexes (beyond PK / UNIQUE constraints / partial-unique indexes already created)
-- =============================================================================
-- Strategy: index foreign keys that are joined/filtered often, plus composite and
-- partial indexes for the dashboard queries. Low-cardinality columns are never
-- indexed alone (except where combined/partial) to avoid write overhead.

-- profiles: "users by role", "users by department"
create index profiles_role_idx            on public.profiles (role);
create index profiles_department_idx      on public.profiles (department_id) where department_id is not null;

-- teams
create index teams_department_idx         on public.teams (department_id);
create index teams_session_idx            on public.teams (academic_session_id);
create index teams_created_by_idx         on public.teams (created_by);

-- team_members: "teams of a student" (all history); active lookups are served by the partial unique index
create index team_members_student_idx     on public.team_members (student_id);

-- projects
create index projects_status_idx          on public.projects (project_status);
create index projects_proposal_status_idx on public.projects (proposal_status) where proposal_status in ('submitted', 'under_review');
create index projects_department_idx      on public.projects (department_id);
create index projects_session_status_idx  on public.projects (academic_session_id, project_status);
create index projects_team_idx            on public.projects (team_id);
create index projects_supervisor_idx      on public.projects (assigned_supervisor_id) where assigned_supervisor_id is not null;
create index projects_created_by_idx      on public.projects (created_by);

-- proposal history
create index proposal_revisions_submitted_by_idx on public.proposal_revisions (submitted_by);
create index proposal_reviews_project_idx        on public.proposal_reviews (project_id, created_at desc);
create index proposal_reviews_reviewer_idx       on public.proposal_reviews (reviewer_id);

-- supervisor_assignments: "projects of a supervisor" (access control hot path), "history of a project"
create index supervisor_assignments_supervisor_idx on public.supervisor_assignments (supervisor_id, assignment_status);
create index supervisor_assignments_project_idx    on public.supervisor_assignments (project_id, assigned_at desc);
create index supervisor_assignments_assigned_by_idx on public.supervisor_assignments (assigned_by);

-- milestones: per project ordering is covered by UNIQUE (project_id, milestone_number)
create index milestones_open_due_date_idx on public.milestones (due_date)
  where milestone_status not in ('approved', 'completed');
create index milestones_created_by_idx    on public.milestones (created_by);

-- submissions
create index submissions_project_idx      on public.submissions (project_id, submitted_at desc);
create index submissions_milestone_idx    on public.submissions (milestone_id) where milestone_id is not null;
create index submissions_submitted_by_idx on public.submissions (submitted_by);
create index submissions_review_queue_idx on public.submissions (project_id) where submission_status in ('submitted', 'under_review');
create index submissions_reviewed_by_idx  on public.submissions (reviewed_by) where reviewed_by is not null;

-- documents
create index documents_project_idx        on public.documents (project_id, created_at desc);
create index documents_submission_idx     on public.documents (submission_id) where submission_id is not null;
create index documents_uploaded_by_idx    on public.documents (uploaded_by);

-- feedback
create index feedback_project_idx         on public.feedback (project_id, created_at desc);
create index feedback_milestone_idx       on public.feedback (milestone_id)  where milestone_id  is not null;
create index feedback_submission_idx      on public.feedback (submission_id) where submission_id is not null;
create index feedback_student_idx         on public.feedback (student_id)    where student_id    is not null;
create index feedback_supervisor_idx      on public.feedback (supervisor_id);

-- evaluations
create index evaluations_project_idx      on public.evaluations (project_id) where is_current;
create index evaluations_milestone_idx    on public.evaluations (milestone_id) where milestone_id is not null;
create index evaluations_evaluator_idx    on public.evaluations (evaluator_id);

-- notifications: "my unread notifications, newest first"
create index notifications_recipient_idx  on public.notifications (recipient_id, is_read, created_at desc);
create index notifications_project_idx    on public.notifications (related_project_id) where related_project_id is not null;
create index notifications_deadline_dedupe_idx
  on public.notifications (related_milestone_id, recipient_id)
  where notification_type = 'milestone_deadline';

-- audit_logs
create index audit_logs_entity_idx        on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_actor_idx         on public.audit_logs (actor_id, created_at desc) where actor_id is not null;
create index audit_logs_created_idx       on public.audit_logs (created_at desc);
