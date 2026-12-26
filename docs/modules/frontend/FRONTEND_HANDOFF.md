# ProjectVault — Frontend Handoff (Cloud 1)

Frontend only. **Nothing in this document is implemented on the backend.** Sections marked *Proposed* are contracts for the backend/integration agents to confirm or change. No Supabase client, SQL, API route handlers, real authentication, secrets or deployment exist in this repo.

Stack: Next.js 16.5 App Router, React 19, Tailwind CSS v4, Framer Motion, lucide-react, sonner. JavaScript only. Charts are in-house SVG (no chart dependency). Fonts: `@fontsource-variable/sora` and `@fontsource-variable/manrope` (self-hosted, no build-time network call).

> **Conflict with GEMINI.md.** GEMINI.md says "zero mock data", a slate sidebar, and DB roles `admin / worker / user`. The Cloud 1 brief overrides the first two (centralized mock data, navy theme). Role mapping used in the UI: **Student → `user`**, **Supervisor → `worker`**, **Administrator → `admin`**. Confirm this with the database agent before writing the profiles schema.

---

## 1. Routes

| Area | Route | Notes |
|---|---|---|
| Public | `/`, `/about`, `/features`, `/how-it-works`, `/contact` | Route group `app/(site)`; shared Navbar + Footer |
| Auth | `/login`, `/register`, `/forgot-password` | Route group `app/(auth)`; UI only |
| Student | `/student` (redirects), `/student/dashboard`, `/student/projects`, `/student/projects/new`, `/student/projects/[id]`, `/student/team`, `/student/milestones`, `/student/submissions`, `/student/feedback` | |
| Supervisor | `/supervisor` (redirects), `/supervisor/dashboard`, `/supervisor/projects`, `/supervisor/projects/[id]`, `/supervisor/submissions`, `/supervisor/feedback`, `/supervisor/evaluations` | `[id]` shows a review panel for pending proposals |
| Admin | `/admin` (redirects), `/admin/dashboard`, `/admin/users`, `/admin/projects`, `/admin/projects/[id]` *(extra)*, `/admin/assignments`, `/admin/teams`, `/admin/monitoring`, `/admin/evaluations` | |

Dashboard `[id]` pages are client components using `useParams()`; unknown ids render a "Project not found" state. Each role segment has `layout.js` (DashboardLayout), `template.js` (page transition) and `loading.js` (skeleton).

## 2. Component architecture

```
components/
  layout/      Navbar, Footer, PublicShell
  landing/     HomeSections (Hero, FeatureOverview, RolesSection, WorkflowPreview,
               BenefitsSection, FinalCta), DashboardPreview (3-role interactive demo),
               LifecycleTimeline, ContactForm, Section/SectionHeading/PageHero
  auth/        AuthShell, AuthForms (LoginForm, RegisterForm, ForgotPasswordForm)
  dashboard/   DashboardLayout, DashboardSidebar (desktop + mobile drawer), DashboardNavbar
               (breadcrumb, search, notifications, profile menu), WelcomeBanner,
               Widgets (PageHeader, StatGrid, StatCard, AnalyticsCard, PanelLink,
               ProjectCard, DataTable, ActivityTimeline)
    views/     ProjectsBrowser (search + filters + card/table), ProjectDetail + ReviewPanel,
               Lists (MilestoneList, SubmissionsTable, FeedbackList), Evaluation
               (EvaluationForm, EvaluationTable)
  charts/      Charts (AreaChart, BarChart, DonutChart, RadialGauge)
  effects/     ClickRipple, CursorGlow, AmbientBackground, TiltCard, PageTransition
  ui/          Button, Logo, Icon, Avatar, StatusBadge, ProgressBar, FormField (+Checkbox),
               Modal, ConfirmationDialog, FileUpload, Controls (SearchBar, FilterDropdown,
               Tabs), States (EmptyState, ErrorState, LoadingSkeleton), Reveal, AnimatedCounter
lib/
  mock-data.js   all sample data (the only place data is defined)
  data.js        selector layer — REPLACE WITH API CALLS
  navigation.js  public + per-role nav config
  site-content.js marketing copy
  animations.js  shared motion variants
  demo.js        demoAction(): "preview only — nothing saved" toast
  hooks.js, utils.js
```

Effects: `ClickRipple` is mounted once in the root layout (one delegated `pointerdown` listener, DOM nodes removed on `animationend`, capped at 12 live). `CursorGlow` writes CSS variables from a rAF loop (no React state) and only runs when `(pointer: fine)` and motion is allowed. `TiltCard` writes CSS variables directly. All respect `prefers-reduced-motion`.

## 3. Forms and field names

| Form | Fields (`name`) | Validation (client-side) |
|---|---|---|
| Login | `email`, `password`, `remember` | valid email; password required |
| Register | `fullName`, `email`, `department`, `password`, `confirmPassword` | name ≥3; email; department chosen; password ≥8 with letter + number; passwords match. **Student role only — no role field.** |
| Forgot password | `email` | valid email |
| Contact | `name`, `email`, `institution`, `subject`, `message` | message ≥20 chars |
| New proposal | `title`, `abstract`, `description`, `category`, `teamId`, file | title ≥10; abstract 50–600; description ≥80; file required (.pdf/.doc/.docx, ≤10 MB) |
| Create team / add member | `teamName` / `memberEmail` | name ≥3 / valid email; max 4 members |
| Milestone submission | `milestoneId`, files (multiple), `note` | ≥1 file |
| Proposal review (supervisor/admin) | `reviewComment`, decision `approve | changes | reject` | comment ≥10 chars unless approving; confirmation dialog |
| Submission review | decision `accepted | revision_requested`, `feedback` | feedback ≥10 |
| Feedback | `projectId`, `milestoneId` (optional), `type`, `comment` | comment ≥10 |
| Evaluation | `score_<criterion>` ×6, `comments` | each 0–max; comment ≥15 |
| Add supervisor (admin) | `fullName`, `email`, `department`, `designation`, `expertise` | |
| Admin reject proposal | `reason` | ≥10 |
| Assignment | per project `supervisorId` | inactive supervisors disabled |

## 4. Dashboard data requirements

- **Student:** own user; team; projects of that team; milestones of the active project (completed/pending counts, next due); activity + feedback for those projects; progress series (planned vs actual by month).
- **Supervisor:** own user; assigned projects; distinct students; submissions awaiting review; pending proposals; recent activity; monthly review series.
- **Admin:** counts by role and project status; recent registrations; activity series (submissions/reviews); status distribution; delayed projects; all submissions; all evaluations; supervisor load (active projects vs `capacity`).
- **All roles:** notifications list (`{id,title,body,createdAt,read}`).

## 5. Mock data structure (`lib/mock-data.js`)

```
User        { id, name, email, role: student|supervisor|admin, department, status: active|inactive|pending,
              joinedAt, regNo? (students), designation?, expertise[]?, capacity? (supervisors) }
Team        { id, name, leaderId, memberIds[], projectId, createdAt }
Project     { id, title, abstract, description, category, status, teamId, supervisorId|null, progress 0-100,
              createdAt, updatedAt, dueDate, delayed, documents[{id,name,type,size,uploadedAt}] }
              status ∈ pending | changes_requested | approved | in_progress | completed | rejected
Milestone   { id, projectId, title, dueDate, weight, status: completed|submitted|pending|overdue }
Submission  { id, projectId, milestoneId, title, fileName, fileSize, submittedBy, submittedAt,
              status: under_review|accepted|revision_requested, version }
Feedback    { id, projectId, milestoneId, submissionId|null, authorId, type: approval|revision|comment,
              comment, createdAt }
Evaluation  { id, projectId, evaluatorId, scores{problem,design,implementation,testing,documentation,presentation},
              comments, status: draft|finalized, evaluatedAt }   // rubric maxima: 15/20/30/15/10/10 = 100
Activity    { id, actorId, type, message, projectId, createdAt }
```
Dates are ISO strings; the UI formats them in UTC (`en-GB`) to avoid hydration mismatches. Demo identities: `CURRENT_USER_IDS`.

## 6. *Proposed* API integration points

Replace the functions in `lib/data.js` with these (all *proposed*, none exist):

| Selector | Proposed endpoint |
|---|---|
| `getCurrentUser` | `GET /api/me` |
| `getUsers` | `GET /api/users?role=` (admin) |
| `getProjects`, `getProjectsForStudent/Supervisor` | `GET /api/projects?scope=mine\|assigned\|all&status=&category=&q=` |
| `getProject` | `GET /api/projects/:id` |
| new proposal | `POST /api/projects` (multipart: fields + proposal file) |
| proposal review | `POST /api/projects/:id/review` `{decision, comment}` |
| assignment | `PUT /api/projects/:id/supervisor` `{supervisorId}` |
| `getTeam*` | `GET /api/teams`, `POST /api/teams`, `POST /api/teams/:id/members` |
| `getMilestones` | `GET /api/projects/:id/milestones` |
| `getSubmissions` + upload | `GET /api/submissions`, `POST /api/submissions` (multipart) |
| submission review | `POST /api/submissions/:id/review` |
| `getFeedback` | `GET /api/feedback`, `POST /api/feedback` |
| `getEvaluations` | `GET /api/evaluations`, `PUT /api/projects/:id/evaluation` `{scores, comments, status}` |
| dashboard aggregates | `GET /api/dashboard/:role` (server-side counts) |
| contact | `POST /api/contact` |
| supervisor accounts | `POST /api/admin/supervisors`, `PATCH /api/users/:id` `{status}` |
| notifications | `GET /api/notifications`, `POST /api/notifications/read` |

Every action that needs these currently calls `demoAction(...)` from `lib/demo.js`. Search for `demoAction` to find each write point. Authorization (role checks, ownership) must be enforced server-side; the UI only hides things.

## 7. *Proposed* authentication integration points

- `components/auth/AuthForms.jsx` — comments mark `signInWithPassword`, `signUp` (with `role: "student"` forced server-side), `resetPasswordForEmail`.
- `components/dashboard/DashboardLayout.jsx` — wrap in a session/role guard; redirect to `/login`.
- `DashboardSidebar` / `DashboardNavbar` — the "Sign out" link currently just goes to `/login`; call sign-out first.
- Do not trust the client for role: ignore any role submitted from the register form.

## 8. Expected project data structures

See §5. Additional UI assumptions: `project.delayed` is shown as "Behind schedule" (backend should derive it from overdue milestones); `progress` is weighted milestone completion; `supervisor.capacity` drives the assignment load bars.

## 9. File upload requirements (UI contract)

- Proposal: `.pdf .doc .docx`, ≤ 10 MB, single file.
- Milestone submission: `.pdf .doc .docx .zip .pptx .mp4`, ≤ 50 MB each, multiple files.
- `FileUpload` validates type/size in the browser only; files are never uploaded. Needs Supabase Storage (private bucket, signed URLs for download) and server-side re-validation. Download buttons call `demoAction`.

## 10. Known frontend limitations

- All data is static sample data; no write persists. Filters, drafts and staged assignments reset on reload.
- No real authentication: all dashboards are openly reachable.
- Notification read state, profile/settings, and the dashboard search are not backed by data (search routes to the projects list with `?q=`).
- Project IDs in routes are mock IDs (`p-01`…).
- Charts are simple SVG: no zoom, export or large-data handling.
- `useSearchParams` in `ProjectsBrowser` is wrapped in Suspense; keep that when refactoring.
- Dashboard preview role-switch animation is slow in software-rendered browsers (see TESTING_REPORT.md).
- Accessibility was built in (labels, `aria-*`, focus management in modals/drawer, skip links) but not audited with a screen reader.
