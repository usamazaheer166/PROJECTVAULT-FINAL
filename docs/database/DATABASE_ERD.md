# ProjectVault — Database ERD & Data Dictionary

> **Generated from the final schema** (all 37 migrations applied to a clean PostgreSQL via `supabase/tests/runner/introspect.mjs`). Column names, types, keys and foreign keys are the real ones. Regenerate with `node supabase/tests/runner/introspect.mjs && python3 docs/gen_erd.py` after any migration.

16 tables · 4 views · 46 foreign keys. Columns added after migration 28 are marked ⚑ (see CHANGELOG.md).

## 1. Entity-relationship diagram

```mermaid
erDiagram
  departments {
    uuid id PK
    text department_name
    text department_code
    text description
    text status
    timestamptz created_at
    timestamptz updated_at
  }
  academic_sessions {
    uuid id PK
    text session_name
    date start_date
    date end_date
    text status
    timestamptz created_at
    timestamptz updated_at
  }
  profiles {
    uuid id PK FK
    text full_name
    text email
    text role
    uuid department_id FK
    text registration_number
    text phone
    text avatar_url
    text account_status
    timestamptz created_at
    timestamptz updated_at
    text designation
    text_array expertise
    int supervision_capacity
  }
  teams {
    uuid id PK
    text team_name
    text team_code
    uuid department_id FK
    uuid academic_session_id FK
    uuid created_by FK
    text status
    timestamptz created_at
    timestamptz updated_at
  }
  team_members {
    uuid id PK
    uuid team_id FK
    uuid student_id FK
    uuid academic_session_id FK
    text member_role
    text status
    timestamptz joined_at
    timestamptz left_at
  }
  projects {
    uuid id PK
    text project_title
    text project_code
    text abstract
    text description
    text category
    uuid department_id FK
    uuid academic_session_id FK
    uuid team_id FK
    uuid created_by FK
    uuid assigned_supervisor_id FK
    text project_status
    text proposal_status
    int proposal_revision
    text priority
    date start_date
    date expected_completion_date
    date actual_completion_date
    timestamptz created_at
    timestamptz updated_at
  }
  proposal_revisions {
    uuid id PK
    uuid project_id FK
    int revision_number
    text project_title
    text abstract
    text description
    text category
    uuid submitted_by FK
    timestamptz created_at
  }
  proposal_reviews {
    uuid id PK
    uuid project_id FK
    int revision_number FK
    uuid reviewer_id FK
    text review_status
    text comments
    timestamptz reviewed_at
    timestamptz created_at
  }
  supervisor_assignments {
    uuid id PK
    uuid project_id FK
    uuid supervisor_id FK
    uuid assigned_by FK
    text assignment_status
    timestamptz assigned_at
    timestamptz ended_at
    timestamptz created_at
  }
  milestones {
    uuid id PK
    uuid project_id FK
    text milestone_title
    text description
    int milestone_number
    date start_date
    date due_date
    date completion_date
    text milestone_status
    numeric completion_percentage
    uuid created_by FK
    timestamptz created_at
    timestamptz updated_at
    numeric weight_percentage
  }
  submissions {
    uuid id PK
    uuid project_id FK
    uuid milestone_id FK
    uuid submitted_by FK
    text submission_type
    text title
    text description
    text submission_status
    int revision_number
    timestamptz submitted_at
    uuid reviewed_by FK
    timestamptz reviewed_at
    timestamptz created_at
    timestamptz updated_at
  }
  documents {
    uuid id PK
    uuid project_id FK
    uuid submission_id FK
    uuid uploaded_by FK
    text file_name
    text file_path
    text bucket_name
    text file_type
    text mime_type
    bigint file_size
    text document_category
    timestamptz created_at
  }
  feedback {
    uuid id PK
    uuid project_id FK
    uuid milestone_id FK
    uuid submission_id FK
    uuid supervisor_id FK
    uuid student_id FK
    text feedback_text
    text feedback_type
    uuid supersedes_id FK
    timestamptz created_at
    timestamptz updated_at
  }
  evaluations {
    uuid id PK
    uuid project_id FK
    uuid milestone_id FK
    uuid evaluator_id FK
    text evaluation_type
    numeric marks_obtained
    numeric total_marks
    text comments
    date evaluation_date
    int revision_number
    bool is_current
    uuid supersedes_id FK
    bool released_to_students
    timestamptz created_at
    timestamptz updated_at
    jsonb criteria_scores
  }
  notifications {
    uuid id PK
    uuid recipient_id FK
    text title
    text message
    text notification_type
    uuid related_project_id FK
    uuid related_submission_id FK
    uuid related_milestone_id FK
    bool is_read
    timestamptz read_at
    timestamptz created_at
  }
  audit_logs {
    uuid id PK
    uuid actor_id FK
    text action
    text entity_type
    uuid entity_id
    jsonb old_values
    jsonb new_values
    timestamptz created_at
  }
  departments ||--o| profiles : "department_id"
  academic_sessions ||--o{ teams : "academic_session_id"
  profiles ||--o{ teams : "created_by"
  departments ||--o{ teams : "department_id"
  academic_sessions ||--o{ team_members : "academic_session_id"
  profiles ||--o{ team_members : "student_id"
  teams ||--o{ team_members : "team_id"
  teams ||--o{ team_members : "team_id+academic_session_id"
  academic_sessions ||--o{ projects : "academic_session_id"
  profiles ||--o| projects : "assigned_supervisor_id"
  profiles ||--o{ projects : "created_by"
  departments ||--o{ projects : "department_id"
  teams ||--o{ projects : "team_id+department_id+academic_session_id"
  projects ||--o{ proposal_revisions : "project_id"
  profiles ||--o{ proposal_revisions : "submitted_by"
  projects ||--o{ proposal_reviews : "project_id"
  profiles ||--o{ proposal_reviews : "reviewer_id"
  proposal_revisions ||--o{ proposal_reviews : "project_id+revision_number"
  profiles ||--o{ supervisor_assignments : "assigned_by"
  projects ||--o{ supervisor_assignments : "project_id"
  profiles ||--o{ supervisor_assignments : "supervisor_id"
  profiles ||--o{ milestones : "created_by"
  projects ||--o{ milestones : "project_id"
  milestones ||--o{ submissions : "milestone_id+project_id"
  projects ||--o{ submissions : "project_id"
  profiles ||--o| submissions : "reviewed_by"
  profiles ||--o{ submissions : "submitted_by"
  projects ||--o{ documents : "project_id"
  submissions ||--o{ documents : "submission_id+project_id"
  profiles ||--o{ documents : "uploaded_by"
  milestones ||--o{ feedback : "milestone_id+project_id"
  projects ||--o{ feedback : "project_id"
  profiles ||--o| feedback : "student_id"
  submissions ||--o{ feedback : "submission_id+project_id"
  feedback ||--o| feedback : "supersedes_id"
  profiles ||--o{ feedback : "supervisor_id"
  profiles ||--o{ evaluations : "evaluator_id"
  milestones ||--o{ evaluations : "milestone_id+project_id"
  projects ||--o{ evaluations : "project_id"
  evaluations ||--o| evaluations : "supersedes_id"
  profiles ||--o{ notifications : "recipient_id"
  milestones ||--o| notifications : "related_milestone_id"
  projects ||--o| notifications : "related_project_id"
  submissions ||--o| notifications : "related_submission_id"
  profiles ||--o| audit_logs : "actor_id"
```

`profiles.id → auth.users(id)` (Supabase Auth, ON DELETE CASCADE) is not drawn because `auth` is outside `public`. Composite foreign keys (e.g. `projects(team_id, department_id, academic_session_id) → teams`) force a project, its team, the department and the academic session to agree.

## 2. Views (read-only, `security_invoker` — the caller's RLS applies)

| View | Purpose |
|---|---|
| `v_project_final_marks` | Final marks per project (current, released final evaluations) — migration 028 |
| `v_project_overview` ⚑ | Per project: `ui_status`, weighted `progress`, `milestones_total/completed`, `next_due_date`, `is_delayed` — migration 035 |
| `v_project_activity` ⚑ | Role-safe activity feed (proposal revisions, reviews, submissions, feedback, evaluations) — migration 035 |
| `v_supervisor_load` ⚑ | Supervisors with `active_projects`, `supervision_capacity`, `designation`, `expertise` — migration 035 |

## 3. Foreign keys

| Table | Column(s) | References | On delete |
|---|---|---|---|
| `profiles` | `department_id` | `departments(id)` | RESTRICT |
| `profiles` | `id` | `auth.users(id)` | CASCADE |
| `teams` | `academic_session_id` | `academic_sessions(id)` | RESTRICT |
| `teams` | `created_by` | `profiles(id)` | RESTRICT |
| `teams` | `department_id` | `departments(id)` | RESTRICT |
| `team_members` | `academic_session_id` | `academic_sessions(id)` | RESTRICT |
| `team_members` | `student_id` | `profiles(id)` | RESTRICT |
| `team_members` | `team_id` | `teams(id)` | RESTRICT |
| `team_members` | `team_id, academic_session_id` | `teams(id, academic_session_id)` | RESTRICT |
| `projects` | `academic_session_id` | `academic_sessions(id)` | RESTRICT |
| `projects` | `assigned_supervisor_id` | `profiles(id)` | RESTRICT |
| `projects` | `created_by` | `profiles(id)` | RESTRICT |
| `projects` | `department_id` | `departments(id)` | RESTRICT |
| `projects` | `team_id, department_id, academic_session_id` | `teams(id, department_id, academic_session_id)` | RESTRICT |
| `proposal_revisions` | `project_id` | `projects(id)` | RESTRICT |
| `proposal_revisions` | `submitted_by` | `profiles(id)` | RESTRICT |
| `proposal_reviews` | `project_id` | `projects(id)` | RESTRICT |
| `proposal_reviews` | `reviewer_id` | `profiles(id)` | RESTRICT |
| `proposal_reviews` | `project_id, revision_number` | `proposal_revisions(project_id, revision_number)` | RESTRICT |
| `supervisor_assignments` | `assigned_by` | `profiles(id)` | RESTRICT |
| `supervisor_assignments` | `project_id` | `projects(id)` | RESTRICT |
| `supervisor_assignments` | `supervisor_id` | `profiles(id)` | RESTRICT |
| `milestones` | `created_by` | `profiles(id)` | RESTRICT |
| `milestones` | `project_id` | `projects(id)` | RESTRICT |
| `submissions` | `milestone_id, project_id` | `milestones(id, project_id)` | RESTRICT |
| `submissions` | `project_id` | `projects(id)` | RESTRICT |
| `submissions` | `reviewed_by` | `profiles(id)` | RESTRICT |
| `submissions` | `submitted_by` | `profiles(id)` | RESTRICT |
| `documents` | `project_id` | `projects(id)` | RESTRICT |
| `documents` | `submission_id, project_id` | `submissions(id, project_id)` | RESTRICT |
| `documents` | `uploaded_by` | `profiles(id)` | RESTRICT |
| `feedback` | `milestone_id, project_id` | `milestones(id, project_id)` | RESTRICT |
| `feedback` | `project_id` | `projects(id)` | RESTRICT |
| `feedback` | `student_id` | `profiles(id)` | RESTRICT |
| `feedback` | `submission_id, project_id` | `submissions(id, project_id)` | RESTRICT |
| `feedback` | `supersedes_id` | `feedback(id)` | RESTRICT |
| `feedback` | `supervisor_id` | `profiles(id)` | RESTRICT |
| `evaluations` | `evaluator_id` | `profiles(id)` | RESTRICT |
| `evaluations` | `milestone_id, project_id` | `milestones(id, project_id)` | RESTRICT |
| `evaluations` | `project_id` | `projects(id)` | RESTRICT |
| `evaluations` | `supersedes_id` | `evaluations(id)` | RESTRICT |
| `notifications` | `recipient_id` | `profiles(id)` | CASCADE |
| `notifications` | `related_milestone_id` | `milestones(id)` | SET NULL |
| `notifications` | `related_project_id` | `projects(id)` | SET NULL |
| `notifications` | `related_submission_id` | `submissions(id)` | SET NULL |
| `audit_logs` | `actor_id` | `profiles(id)` | RESTRICT |

## 4. Data dictionary

### `departments`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `department_name` | text | no |  |
| `department_code` | text | no |  |
| `description` | text | yes |  |
| `status` | text | no | `'active'::text` |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `departments_code_format` — `CHECK ((department_code ~ '^[A-Z0-9]{2,10}$'::text))`
* `departments_name_not_blank` — `CHECK (((length(btrim(department_name)) >= 2) AND (length(btrim(department_name)) <= 200)))`
* `departments_status_check` — `CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])))`
* `departments_code_key` — `UNIQUE (department_code)`

Indexes: `departments_code_key`, `departments_name_unique_idx`

### `academic_sessions`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `session_name` | text | no |  |
| `start_date` | date | no |  |
| `end_date` | date | no |  |
| `status` | text | no | `'upcoming'::text` |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `academic_sessions_dates_check` — `CHECK ((end_date > start_date))`
* `academic_sessions_name_check` — `CHECK (((length(btrim(session_name)) >= 2) AND (length(btrim(session_name)) <= 100)))`
* `academic_sessions_status_check` — `CHECK ((status = ANY (ARRAY['upcoming'::text, 'current'::text, 'completed'::text, 'archived'::text])))`
* `academic_sessions_name_key` — `UNIQUE (session_name)`

Indexes: `academic_sessions_name_key`, `academic_sessions_single_current_idx`

### `profiles` ⚑
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no |  |
| `full_name` | text | no | `''::text` |
| `email` | text | no |  |
| `role` | text | no | `'user'::text` |
| `department_id` | uuid | yes |  |
| `registration_number` | text | yes |  |
| `phone` | text | yes |  |
| `avatar_url` | text | yes |  |
| `account_status` | text | no | `'active'::text` |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |
| `designation` ⚑ | text | yes |  |
| `expertise` ⚑ | text_array | no | `'{}'::text[]` |
| `supervision_capacity` ⚑ | int | yes |  |

Unique / check constraints:

* `profiles_account_status_check` — `CHECK ((account_status = ANY (ARRAY['active'::text, 'pending'::text, 'suspended'::text, 'deactivated'::text])))`
* `profiles_avatar_url_length` — `CHECK (((avatar_url IS NULL) OR (length(avatar_url) <= 2048)))`
* `profiles_capacity_range` — `CHECK (((supervision_capacity IS NULL) OR ((supervision_capacity >= 0) AND (supervision_capacity <= 50))))`
* `profiles_designation_length` — `CHECK (((designation IS NULL) OR ((length(btrim(designation)) >= 1) AND (length(btrim(designation)) <= 100))))`
* `profiles_email_format_check` — `CHECK (((POSITION(('@'::text) IN (email)) > 1) AND (length(email) <= 320)))`
* `profiles_expertise_size` — `CHECK ((COALESCE(array_length(expertise, 1), 0) <= 20))`
* `profiles_full_name_length` — `CHECK ((length(full_name) <= 200))`
* `profiles_phone_length` — `CHECK (((phone IS NULL) OR (length(phone) <= 32)))`
* `profiles_registration_not_blank` — `CHECK (((registration_number IS NULL) OR (length(btrim(registration_number)) > 0)))`
* `profiles_role_check` — `CHECK ((role = ANY (ARRAY['admin'::text, 'worker'::text, 'user'::text])))`

Indexes: `profiles_department_idx`, `profiles_email_unique_idx`, `profiles_registration_number_unique_idx`, `profiles_role_idx`

### `teams`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `team_name` | text | no |  |
| `team_code` | text | no | `('TM-'::text \|\| lpad((nextval('team_code_seq'::regclass))::text, 5, '0'::text))` |
| `department_id` | uuid | no |  |
| `academic_session_id` | uuid | no |  |
| `created_by` | uuid | no |  |
| `status` | text | no | `'forming'::text` |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `teams_name_check` — `CHECK (((length(btrim(team_name)) >= 2) AND (length(btrim(team_name)) <= 120)))`
* `teams_status_check` — `CHECK ((status = ANY (ARRAY['forming'::text, 'active'::text, 'locked'::text, 'disbanded'::text])))`
* `teams_team_code_format` — `CHECK ((team_code ~ '^[A-Z0-9-]{3,24}$'::text))`
* `teams_id_dept_session_key` — `UNIQUE (id, department_id, academic_session_id)`
* `teams_id_session_key` — `UNIQUE (id, academic_session_id)`
* `teams_team_code_key` — `UNIQUE (team_code)`

Indexes: `teams_created_by_idx`, `teams_department_idx`, `teams_id_dept_session_key`, `teams_id_session_key`, `teams_name_per_session_unique_idx`, `teams_session_idx`, `teams_team_code_key`

### `team_members`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `team_id` | uuid | no |  |
| `student_id` | uuid | no |  |
| `academic_session_id` | uuid | no |  |
| `member_role` | text | no | `'member'::text` |
| `status` | text | no | `'active'::text` |
| `joined_at` | timestamptz | no | `now()` |
| `left_at` | timestamptz | yes |  |

Unique / check constraints:

* `team_members_leader_active` — `CHECK (((member_role <> 'leader'::text) OR (status = 'active'::text)))`
* `team_members_left_at_check` — `CHECK (((status = 'active'::text) = (left_at IS NULL)))`
* `team_members_role_check` — `CHECK ((member_role = ANY (ARRAY['leader'::text, 'member'::text])))`
* `team_members_status_check` — `CHECK ((status = ANY (ARRAY['active'::text, 'left'::text, 'removed'::text])))`
* `team_members_team_student_key` — `UNIQUE (team_id, student_id)`

Indexes: `team_members_one_active_leader_idx`, `team_members_one_active_team_per_session_idx`, `team_members_student_idx`, `team_members_team_student_key`

### `projects`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_title` | text | no |  |
| `project_code` | text | no | `((('PV-'::text \|\| to_char(now(), 'YYYY'::text)) \|\| '-'::text) \|\| lpad((nextval('project_code_seq'::regclass))::text, 4, '0'::text))` |
| `abstract` | text | yes |  |
| `description` | text | yes |  |
| `category` | text | yes |  |
| `department_id` | uuid | no |  |
| `academic_session_id` | uuid | no |  |
| `team_id` | uuid | no |  |
| `created_by` | uuid | no |  |
| `assigned_supervisor_id` | uuid | yes |  |
| `project_status` | text | no | `'draft'::text` |
| `proposal_status` | text | no | `'draft'::text` |
| `proposal_revision` | int | no | `0` |
| `priority` | text | no | `'medium'::text` |
| `start_date` | date | yes |  |
| `expected_completion_date` | date | yes |  |
| `actual_completion_date` | date | yes |  |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `projects_abstract_check` — `CHECK (((abstract IS NULL) OR (length(abstract) <= 5000)))`
* `projects_actual_dates_check` — `CHECK (((actual_completion_date IS NULL) OR (start_date IS NULL) OR (actual_completion_date >= start_date)))`
* `projects_category_check` — `CHECK (((category IS NULL) OR (length(category) <= 100)))`
* `projects_completion_consistency` — `CHECK (((project_status = 'completed'::text) = (actual_completion_date IS NOT NULL)))`
* `projects_description_check` — `CHECK (((description IS NULL) OR (length(description) <= 50000)))`
* `projects_expected_dates_check` — `CHECK (((expected_completion_date IS NULL) OR (start_date IS NULL) OR (expected_completion_date >= start_date)))`
* `projects_priority_check` — `CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text])))`
* `projects_project_status_check` — `CHECK ((project_status = ANY (ARRAY['draft'::text, 'pending_review'::text, 'approved'::text, 'rejected'::text, 'in_progress'::text, 'under_review'::text, 'completed'::text, 'cancelled'::text])))`
* `projects_proposal_status_check` — `CHECK ((proposal_status = ANY (ARRAY['draft'::text, 'submitted'::text, 'under_review'::text, 'approved'::text, 'rejected'::text, 'revision_requested'::text])))`
* `projects_revision_check` — `CHECK ((proposal_revision >= 0))`
* `projects_title_check` — `CHECK (((length(btrim(project_title)) >= 5) AND (length(btrim(project_title)) <= 300)))`
* `projects_project_code_key` — `UNIQUE (project_code)`

Indexes: `projects_created_by_idx`, `projects_department_idx`, `projects_one_live_project_per_team_idx`, `projects_project_code_key`, `projects_proposal_status_idx`, `projects_session_status_idx`, `projects_status_idx`, `projects_supervisor_idx`, `projects_team_idx`

### `proposal_revisions`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `revision_number` | int | no |  |
| `project_title` | text | no |  |
| `abstract` | text | yes |  |
| `description` | text | yes |  |
| `category` | text | yes |  |
| `submitted_by` | uuid | no |  |
| `created_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `proposal_revisions_number_check` — `CHECK ((revision_number >= 1))`
* `proposal_revisions_project_revision_key` — `UNIQUE (project_id, revision_number)`

Indexes: `proposal_revisions_project_revision_key`, `proposal_revisions_submitted_by_idx`

### `proposal_reviews`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `revision_number` | int | no |  |
| `reviewer_id` | uuid | no |  |
| `review_status` | text | no |  |
| `comments` | text | yes |  |
| `reviewed_at` | timestamptz | no | `now()` |
| `created_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `proposal_reviews_comments_length` — `CHECK (((comments IS NULL) OR (length(comments) <= 10000)))`
* `proposal_reviews_reason_required` — `CHECK (((review_status = ANY (ARRAY['under_review'::text, 'approved'::text])) OR (length(btrim(COALESCE(comments, ''::text))) > 0)))`
* `proposal_reviews_status_check` — `CHECK ((review_status = ANY (ARRAY['under_review'::text, 'approved'::text, 'rejected'::text, 'revision_requested'::text])))`

Indexes: `proposal_reviews_project_idx`, `proposal_reviews_reviewer_idx`

### `supervisor_assignments`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `supervisor_id` | uuid | no |  |
| `assigned_by` | uuid | no |  |
| `assignment_status` | text | no | `'active'::text` |
| `assigned_at` | timestamptz | no | `now()` |
| `ended_at` | timestamptz | yes |  |
| `created_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `supervisor_assignments_dates_check` — `CHECK (((ended_at IS NULL) OR (ended_at >= assigned_at)))`
* `supervisor_assignments_ended_check` — `CHECK (((assignment_status = 'active'::text) = (ended_at IS NULL)))`
* `supervisor_assignments_status_check` — `CHECK ((assignment_status = ANY (ARRAY['active'::text, 'completed'::text, 'reassigned'::text, 'revoked'::text])))`

Indexes: `supervisor_assignments_assigned_by_idx`, `supervisor_assignments_one_active_per_project_idx`, `supervisor_assignments_project_idx`, `supervisor_assignments_supervisor_idx`

### `milestones` ⚑
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `milestone_title` | text | no |  |
| `description` | text | yes |  |
| `milestone_number` | int | no |  |
| `start_date` | date | yes |  |
| `due_date` | date | no |  |
| `completion_date` | date | yes |  |
| `milestone_status` | text | no | `'pending'::text` |
| `completion_percentage` | numeric | no | `0` |
| `created_by` | uuid | no |  |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |
| `weight_percentage` ⚑ | numeric | no | `0` |

Unique / check constraints:

* `milestones_completed_is_100` — `CHECK (((milestone_status <> 'completed'::text) OR (completion_percentage = (100)::numeric)))`
* `milestones_completion_date_check` — `CHECK (((completion_date IS NULL) OR (start_date IS NULL) OR (completion_date >= start_date)))`
* `milestones_dates_check` — `CHECK (((start_date IS NULL) OR (due_date >= start_date)))`
* `milestones_description_check` — `CHECK (((description IS NULL) OR (length(description) <= 10000)))`
* `milestones_number_check` — `CHECK ((milestone_number > 0))`
* `milestones_percentage_check` — `CHECK (((completion_percentage >= (0)::numeric) AND (completion_percentage <= (100)::numeric)))`
* `milestones_status_check` — `CHECK ((milestone_status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'submitted'::text, 'under_review'::text, 'approved'::text, 'revision_requested'::text, 'overdue'::text, 'completed'::text])))`
* `milestones_title_check` — `CHECK (((length(btrim(milestone_title)) >= 2) AND (length(btrim(milestone_title)) <= 200)))`
* `milestones_weight_range` — `CHECK (((weight_percentage >= (0)::numeric) AND (weight_percentage <= (100)::numeric)))`
* `milestones_id_project_key` — `UNIQUE (id, project_id)`
* `milestones_project_number_key` — `UNIQUE (project_id, milestone_number)`

Indexes: `milestones_created_by_idx`, `milestones_id_project_key`, `milestones_open_due_date_idx`, `milestones_project_number_key`

### `submissions`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `milestone_id` | uuid | yes |  |
| `submitted_by` | uuid | no |  |
| `submission_type` | text | no |  |
| `title` | text | no |  |
| `description` | text | yes |  |
| `submission_status` | text | no | `'submitted'::text` |
| `revision_number` | int | no | `1` |
| `submitted_at` | timestamptz | no | `now()` |
| `reviewed_by` | uuid | yes |  |
| `reviewed_at` | timestamptz | yes |  |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `submissions_description_check` — `CHECK (((description IS NULL) OR (length(description) <= 10000)))`
* `submissions_milestone_required` — `CHECK (((submission_type = 'milestone'::text) = (milestone_id IS NOT NULL)))`
* `submissions_review_pair_check` — `CHECK (((reviewed_by IS NULL) = (reviewed_at IS NULL)))`
* `submissions_revision_check` — `CHECK ((revision_number >= 1))`
* `submissions_status_check` — `CHECK ((submission_status = ANY (ARRAY['submitted'::text, 'under_review'::text, 'approved'::text, 'rejected'::text, 'revision_requested'::text])))`
* `submissions_title_check` — `CHECK (((length(btrim(title)) >= 2) AND (length(btrim(title)) <= 200)))`
* `submissions_type_check` — `CHECK ((submission_type = ANY (ARRAY['milestone'::text, 'final_project'::text, 'proposal'::text, 'other'::text])))`
* `submissions_id_project_key` — `UNIQUE (id, project_id)`

Indexes: `submissions_id_project_key`, `submissions_milestone_idx`, `submissions_project_idx`, `submissions_review_queue_idx`, `submissions_reviewed_by_idx`, `submissions_revision_unique_idx`, `submissions_submitted_by_idx`

### `documents`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `submission_id` | uuid | yes |  |
| `uploaded_by` | uuid | no |  |
| `file_name` | text | no |  |
| `file_path` | text | no |  |
| `bucket_name` | text | no |  |
| `file_type` | text | no |  |
| `mime_type` | text | no |  |
| `file_size` | bigint | no |  |
| `document_category` | text | no | `'other'::text` |
| `created_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `documents_bucket_check` — `CHECK ((bucket_name = ANY (ARRAY['project-documents'::text, 'project-submissions'::text])))`
* `documents_bucket_matches_submission` — `CHECK (((bucket_name = 'project-submissions'::text) = (submission_id IS NOT NULL)))`
* `documents_category_check` — `CHECK ((document_category = ANY (ARRAY['proposal'::text, 'milestone_report'::text, 'final_report'::text, 'source_code'::text, 'presentation'::text, 'supporting'::text, 'other'::text])))`
* `documents_extension_matches` — `CHECK (("right"(lower(file_name), (length(file_type) + 1)) = ('.'::text \|\| file_type)))`
* `documents_file_name_check` — `CHECK ((((length(file_name) >= 1) AND (length(file_name) <= 255)) AND (POSITION(('/'::text) IN (file_name)) = 0)))`
* `documents_file_type_check` — `CHECK ((file_type ~ '^[a-z0-9]{1,10}$'::text))`
* `documents_mime_check` — `CHECK ((mime_type = ANY (ARRAY['application/pdf'::text, 'application/msword'::text, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text, 'application/vnd.ms-powerpoint'::text, 'application/vnd.openxmlformats-officedocument.presentationml.presentation'::text, 'application/`
* `documents_path_convention` — `CHECK (((array_length(string_to_array(file_path, '/'::text), 1) = 3) AND ((string_to_array(file_path, '/'::text))[1] = (project_id)::text) AND ((string_to_array(file_path, '/'::text))[2] = COALESCE((submission_id)::text, 'general'::text)) AND ((string_to_array(file_path, '/'::text))[3] = file_name))`
* `documents_size_check` — `CHECK (((file_size > 0) AND (file_size <= 104857600)))`
* `documents_video_only_in_submissions` — `CHECK (((mime_type <> 'video/mp4'::text) OR (bucket_name = 'project-submissions'::text)))`
* `documents_bucket_path_key` — `UNIQUE (bucket_name, file_path)`

Indexes: `documents_bucket_path_key`, `documents_project_idx`, `documents_submission_idx`, `documents_uploaded_by_idx`

### `feedback`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `milestone_id` | uuid | yes |  |
| `submission_id` | uuid | yes |  |
| `supervisor_id` | uuid | no |  |
| `student_id` | uuid | yes |  |
| `feedback_text` | text | no |  |
| `feedback_type` | text | no | `'general'::text` |
| `supersedes_id` | uuid | yes |  |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `feedback_milestone_required` — `CHECK (((feedback_type <> 'milestone'::text) OR (milestone_id IS NOT NULL)))`
* `feedback_not_self_superseding` — `CHECK ((supersedes_id IS DISTINCT FROM id))`
* `feedback_submission_required` — `CHECK (((feedback_type <> 'submission'::text) OR (submission_id IS NOT NULL)))`
* `feedback_text_check` — `CHECK (((length(btrim(feedback_text)) >= 1) AND (length(btrim(feedback_text)) <= 10000)))`
* `feedback_type_check` — `CHECK ((feedback_type = ANY (ARRAY['general'::text, 'milestone'::text, 'submission'::text, 'revision_request'::text, 'approval'::text, 'final'::text])))`

Indexes: `feedback_milestone_idx`, `feedback_project_idx`, `feedback_student_idx`, `feedback_submission_idx`, `feedback_supervisor_idx`

### `evaluations` ⚑
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `project_id` | uuid | no |  |
| `milestone_id` | uuid | yes |  |
| `evaluator_id` | uuid | no |  |
| `evaluation_type` | text | no |  |
| `marks_obtained` | numeric | no |  |
| `total_marks` | numeric | no |  |
| `comments` | text | yes |  |
| `evaluation_date` | date | no | `CURRENT_DATE` |
| `revision_number` | int | no | `1` |
| `is_current` | bool | no | `true` |
| `supersedes_id` | uuid | yes |  |
| `released_to_students` | bool | no | `false` |
| `created_at` | timestamptz | no | `now()` |
| `updated_at` | timestamptz | no | `now()` |
| `criteria_scores` ⚑ | jsonb | yes |  |

Unique / check constraints:

* `evaluations_comments_check` — `CHECK (((comments IS NULL) OR (length(comments) <= 10000)))`
* `evaluations_criteria_scores_check` — `CHECK (private.criteria_scores_valid(criteria_scores, marks_obtained))`
* `evaluations_marks_nonneg` — `CHECK ((marks_obtained >= (0)::numeric))`
* `evaluations_marks_within_total` — `CHECK ((marks_obtained <= total_marks))`
* `evaluations_milestone_required` — `CHECK (((evaluation_type = 'milestone'::text) = (milestone_id IS NOT NULL)))`
* `evaluations_revision_check` — `CHECK ((revision_number >= 1))`
* `evaluations_total_positive` — `CHECK ((total_marks > (0)::numeric))`
* `evaluations_type_check` — `CHECK ((evaluation_type = ANY (ARRAY['milestone'::text, 'final'::text])))`

Indexes: `evaluations_evaluator_idx`, `evaluations_milestone_idx`, `evaluations_one_current_idx`, `evaluations_project_idx`, `evaluations_revision_unique_idx`

### `notifications`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `recipient_id` | uuid | no |  |
| `title` | text | no |  |
| `message` | text | no |  |
| `notification_type` | text | no | `'system'::text` |
| `related_project_id` | uuid | yes |  |
| `related_submission_id` | uuid | yes |  |
| `related_milestone_id` | uuid | yes |  |
| `is_read` | bool | no | `false` |
| `read_at` | timestamptz | yes |  |
| `created_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `notifications_message_check` — `CHECK (((length(message) >= 1) AND (length(message) <= 2000)))`
* `notifications_read_consistency` — `CHECK ((is_read = (read_at IS NOT NULL)))`
* `notifications_title_check` — `CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 200)))`
* `notifications_type_check` — `CHECK ((notification_type = ANY (ARRAY['project_update'::text, 'proposal_decision'::text, 'supervisor_feedback'::text, 'milestone_deadline'::text, 'submission_update'::text, 'evaluation'::text, 'assignment'::text, 'system'::text])))`

Indexes: `notifications_deadline_dedupe_idx`, `notifications_project_idx`, `notifications_recipient_idx`

### `audit_logs`
Primary key: `id`

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `actor_id` | uuid | yes |  |
| `action` | text | no |  |
| `entity_type` | text | no |  |
| `entity_id` | uuid | yes |  |
| `old_values` | jsonb | yes |  |
| `new_values` | jsonb | yes |  |
| `created_at` | timestamptz | no | `now()` |

Unique / check constraints:

* `audit_logs_action_check` — `CHECK (((length(action) >= 1) AND (length(action) <= 100)))`
* `audit_logs_entity_type_check` — `CHECK (((length(entity_type) >= 1) AND (length(entity_type) <= 100)))`

Indexes: `audit_logs_actor_idx`, `audit_logs_created_idx`, `audit_logs_entity_idx`
