/** Route configuration shared by the public navbar, footer, and dashboard sidebars. */
export const PUBLIC_NAV = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Features", href: "/features" },
  { label: "How it works", href: "/how-it-works" },
  { label: "Contact", href: "/contact" },
];

export const DASHBOARD_NAV = {
  student: [
    { label: "Dashboard", href: "/student/dashboard", icon: "LayoutDashboard" },
    { label: "My projects", href: "/student/projects", icon: "FolderKanban" },
    { label: "Workspace", href: "/student/workspace", icon: "Layers" },
    { label: "New proposal", href: "/student/projects/new", icon: "FilePlus2" },
    { label: "Team", href: "/student/team", icon: "Users" },
    { label: "Milestones", href: "/student/milestones", icon: "Flag" },
    { label: "Submissions", href: "/student/submissions", icon: "UploadCloud" },
    { label: "Feedback", href: "/student/feedback", icon: "MessageSquareText" },
  ],
  supervisor: [
    { label: "Dashboard", href: "/supervisor/dashboard", icon: "LayoutDashboard" },
    { label: "Assigned projects", href: "/supervisor/projects", icon: "FolderKanban" },
    { label: "Submissions", href: "/supervisor/submissions", icon: "Inbox" },
    { label: "Feedback", href: "/supervisor/feedback", icon: "MessageSquareText" },
    { label: "Evaluations", href: "/supervisor/evaluations", icon: "ClipboardCheck" },
  ],
  admin: [
    { label: "Dashboard", href: "/admin/dashboard", icon: "LayoutDashboard" },
    { label: "Users", href: "/admin/users", icon: "UserCog" },
    { label: "Projects", href: "/admin/projects", icon: "FolderKanban" },
    { label: "Assignments", href: "/admin/assignments", icon: "UserCheck" },
    { label: "Teams", href: "/admin/teams", icon: "Users" },
    { label: "Departments", href: "/admin/departments", icon: "Building2" },
    { label: "Sessions", href: "/admin/sessions", icon: "CalendarRange" },
    { label: "Monitoring", href: "/admin/monitoring", icon: "Activity" },
    { label: "Evaluations", href: "/admin/evaluations", icon: "ClipboardCheck" },
    { label: "Contact inbox", href: "/admin/contact", icon: "Mail" },
  ],
};

export const ROLE_LABELS = { student: "Student", supervisor: "Supervisor", admin: "Administrator" };
