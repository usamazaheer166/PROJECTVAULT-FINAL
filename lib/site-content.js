/** Copy for the public marketing pages. */
export const FEATURES = [
  { title: "Project proposal management", icon: "FileText", summary: "Draft, submit and revise proposals with a structured abstract, scope and category.", points: ["Versioned proposal documents", "Approve, reject or request changes", "Full revision history"] },
  { title: "Team collaboration", icon: "Users", summary: "Form a team, invite members by email and keep everyone on the same project record.", points: ["Team leader and member roles", "Shared documents and milestones", "Member activity in one feed"] },
  { title: "Supervisor assignment", icon: "UserCheck", summary: "Coordinators match approved projects to faculty by expertise and current load.", points: ["Capacity-aware supervisor list", "One-step reassignment", "Assignment history"] },
  { title: "Milestone tracking", icon: "Flag", summary: "A shared academic calendar of checkpoints from proposal defense to final thesis.", points: ["Weighted milestones", "Due-date reminders", "Overdue flags"] },
  { title: "Document management", icon: "FolderArchive", summary: "Every proposal, report and build lives with its project, in order and easy to find.", points: ["Per-milestone uploads", "File type and size checks", "Download history"] },
  { title: "Feedback and reviews", icon: "MessageSquareText", summary: "Supervisors comment on the exact submission, so feedback never gets lost in email.", points: ["Approval or revision decisions", "Threaded by milestone", "Dated, attributable comments"] },
  { title: "Project progress monitoring", icon: "Activity", summary: "Department-wide visibility into which projects are on track and which need attention.", points: ["Progress against plan", "Delayed project alerts", "Submission trends"] },
  { title: "Final project evaluation", icon: "ClipboardCheck", summary: "Rubric-based marking with criteria, comments and a finalized grade record.", points: ["Configurable rubric", "Draft and final states", "Exportable mark sheets"] },
];

export const LIFECYCLE = [
  { title: "Student registration", actor: "Student", icon: "UserPlus", text: "Students create an account with their university email and department." },
  { title: "Team creation", actor: "Student", icon: "Users", text: "A team leader creates the team and invites up to three members." },
  { title: "Proposal submission", actor: "Student", icon: "FileUp", text: "The team submits the title, abstract, category and proposal document." },
  { title: "Admin review", actor: "Admin", icon: "ShieldCheck", text: "The FYP office checks eligibility, duplication and scope." },
  { title: "Supervisor assignment", actor: "Admin", icon: "UserCheck", text: "An eligible proposal is matched with a supervisor by expertise and load." },
  { title: "Supervisor review", actor: "Supervisor", icon: "SearchCheck", text: "The supervisor approves, rejects, or requests changes with comments." },
  { title: "Project development", actor: "Student", icon: "Code2", text: "The team builds the project against the agreed scope and plan." },
  { title: "Milestone submissions", actor: "Student", icon: "UploadCloud", text: "Deliverables are uploaded against each milestone before its due date." },
  { title: "Supervisor feedback", actor: "Supervisor", icon: "MessageSquareText", text: "Each submission receives a decision and written feedback." },
  { title: "Final submission", actor: "Student", icon: "PackageCheck", text: "The team submits the final thesis, source code and demo." },
  { title: "Project evaluation", actor: "Supervisor", icon: "Award", text: "The project is marked against the rubric and the grade is finalized." },
];

export const ROLES = [
  { key: "student", name: "Students", icon: "GraduationCap", text: "Propose projects, manage the team, submit milestone work and follow feedback.", items: ["Proposal drafting and resubmission", "Milestone uploads", "Progress and feedback in one place"] },
  { key: "supervisor", name: "Supervisors", icon: "BriefcaseBusiness", text: "Review proposals, guide assigned teams and evaluate their work.", items: ["Review queue across teams", "Decisions with written comments", "Rubric-based evaluation"] },
  { key: "admin", name: "Administrators", icon: "ShieldCheck", text: "Run the FYP cycle for the department, from approvals to final grades.", items: ["Users and supervisor accounts", "Proposal approval and assignment", "Department-wide monitoring"] },
];

export const BENEFITS = [
  { title: "One record per project", text: "Proposal, team, milestones, files, feedback and marks stay together for the whole year.", icon: "Database" },
  { title: "Fewer missed deadlines", text: "Everyone sees the same milestone calendar, and delays surface before they become failures.", icon: "CalendarClock" },
  { title: "Feedback that sticks", text: "Comments are tied to the submission they refer to, so revisions are easy to follow.", icon: "MessagesSquare" },
  { title: "Fair, consistent marking", text: "A shared rubric makes evaluation transparent for students and comparable across supervisors.", icon: "Scale" },
];

export const PROBLEMS = [
  { title: "Scattered communication", text: "Proposals, drafts and feedback travel through email threads, chat groups and USB drives.", icon: "MailWarning" },
  { title: "No shared view of progress", text: "Coordinators rarely know which teams are behind until a deadline has already passed.", icon: "EyeOff" },
  { title: "Manual supervisor allocation", text: "Matching dozens of projects to faculty is done in spreadsheets with no view of workload.", icon: "Sheet" },
  { title: "Inconsistent evaluation", text: "Marks and comments are recorded differently by every supervisor and are hard to audit.", icon: "FileQuestion" },
];

export const OBJECTIVES = [
  "Give every final-year project a single, structured record from idea to grade.",
  "Make proposal review and supervisor assignment transparent and traceable.",
  "Track milestones and submissions against a shared academic calendar.",
  "Keep supervisor feedback attached to the work it refers to.",
  "Standardize final evaluation with a rubric the whole department can trust.",
];
