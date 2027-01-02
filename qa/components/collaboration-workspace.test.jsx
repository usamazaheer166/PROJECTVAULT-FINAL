import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StudentWorkspacePage from "@/app/student/workspace/page";

vi.mock("@/components/workspace/WorkspaceProvider", () => ({
  useData: () => ({
    getCurrentUser: () => ({ id: "u-leader", name: "Usama Leader", role: "student" }),
    getProjectsForStudent: () => [{ id: "p-1", title: "ProjectVault FYP" }],
  }),
}));

const MOCK_WORKSPACE = {
  schemaReady: true,
  project: {
    id: "p-1",
    project_title: "ProjectVault FYP",
    project_code: "FYP-01",
    description: "End-to-end FYP platform",
    category: "Web Application",
    project_status: "in_progress",
    proposal_status: "approved",
    expected_completion_date: "2027-06-01",
    team: { id: "t-1", team_name: "Alpha Team", team_code: "T-01" },
  },
  members: [
    { id: "u-leader", name: "Usama Leader", email: "usama@uni.edu", isLeader: true, memberRole: "leader", role: "student" },
    { id: "u-mem", name: "Faizan", email: "faizan@uni.edu", isLeader: false, memberRole: "member", role: "student" },
  ],
  supervisor: { id: "u-sup", name: "Dr. Ayesha", email: "ayesha@uni.edu", designation: "Supervisor", role: "supervisor" },
  people: [
    { id: "u-leader", name: "Usama Leader", email: "usama@uni.edu", role: "student" },
    { id: "u-mem", name: "Faizan", email: "faizan@uni.edu", role: "student" },
    { id: "u-sup", name: "Dr. Ayesha", email: "ayesha@uni.edu", role: "supervisor" },
  ],
  permissions: { canEdit: true, isLeader: true, isMember: true, isSupervisor: false, isAdmin: false, canManageAllTasks: true },
  tasks: [
    {
      id: "task-1", project_id: "p-1", title: "Build Kanban board", description: "Drag and drop",
      status: "in_progress", priority: "high", position: 0, assignee_id: "u-leader", created_by: "u-leader",
      is_supervisor_task: false, labels: ["UI", "API"], category: "Frontend", start_date: "2027-01-01", due_date: "2027-02-01",
      created_at: "2027-01-01T10:00:00Z", updated_at: "2027-01-02T10:00:00Z",
    },
  ],
  checklists: [{ id: "chk-1", task_id: "task-1", project_id: "p-1", title: "Wire API", is_completed: true, position: 0 }],
  comments: [{ id: "c-1", task_id: "task-1", project_id: "p-1", parent_id: null, author_id: "u-leader", body: "Looking good @Faizan", created_at: "2027-01-02T10:00:00Z" }],
  discussions: [{ id: "d-1", project_id: "p-1", parent_id: null, author_id: "u-leader", topic: "Sprint Kickoff", body: "Let's finalize API", is_pinned: true, created_at: "2027-01-02T09:00:00Z" }],
  notes: [{ id: "n-1", project_id: "p-1", title: "Architecture Notes", content: "Next.js + Supabase", category: "Architecture", is_pinned: true, updated_at: "2027-01-02T09:00:00Z", updated_by: "u-leader", created_by: "u-leader" }],
  meetings: [{ id: "m-1", project_id: "p-1", title: "Weekly Sync", description: "Progress review", scheduled_at: "2027-01-10T10:00:00Z", duration_minutes: 45, location_or_link: "https://meet.google.com/abc", agenda: "Demo Kanban", minutes: "", status: "scheduled", created_by: "u-leader" }],
  participants: [{ id: "mp-1", meeting_id: "m-1", project_id: "p-1", user_id: "u-leader", rsvp_status: "attending", attendance_status: "present" }],
  documents: [{ id: "doc-1", project_id: "p-1", uploaded_by: "u-leader", file_name: "proposal.pdf", mime_type: "application/pdf", file_size: 102400, folder_name: "General", task_id: "task-1", created_at: "2027-01-01T10:00:00Z" }],
  milestones: [{ id: "ms-1", milestone_title: "SRS Document", due_date: "2027-03-01", weight_percentage: 20, milestone_status: "pending", completion_percentage: 0 }],
  activities: [{ id: "a-1", project_id: "p-1", actor_id: "u-leader", activity_type: "task.created", entity_type: "task", entity_id: "task-1", summary: "Usama Leader created task Build Kanban board", created_at: "2027-01-01T10:00:00Z" }],
  analytics: {
    totalTasks: 1, completedTasks: 0, pendingTasks: 1, overdueTasks: 0, completionRate: 0,
    byStatus: { backlog: 0, todo: 0, in_progress: 1, in_review: 0, completed: 0 },
    byPriority: { low: 0, medium: 0, high: 1, critical: 0 },
    memberWorkload: [{ id: "u-leader", name: "Usama Leader", total: 1, completed: 0, inProgress: 1, overdue: 0 }],
    weeklyActivity: { labels: ["W1", "W2", "W3", "W4"], created: [0, 0, 0, 1], completed: [0, 0, 0, 0] },
    upcomingDeadlines: [{ kind: "task", id: "task-1", title: "Build Kanban board", date: "2027-02-01", status: "in_progress" }],
  },
};

vi.mock("@/lib/api-client/client", () => ({
  api: {
    get: vi.fn(async () => ({ data: MOCK_WORKSPACE })),
    post: vi.fn(async () => ({ data: {} })),
    patch: vi.fn(async () => ({ data: {} })),
    del: vi.fn(async () => ({ data: null })),
  },
}));

describe("ProjectCollaborationWorkspace renders all 9 tabs and TaskDetailModal without runtime errors", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("StudentWorkspacePage mounts with getProjectsForStudent and renders all 9 tabs + TaskDetailModal", async () => {
    const user = userEvent.setup();
    render(<StudentWorkspacePage />);

    expect(await screen.findByText("ProjectVault FYP")).toBeTruthy();
    expect(screen.getByText("Build Kanban board")).toBeTruthy();

    // Open TaskDetailModal
    await user.click(screen.getByText("Build Kanban board"));
    expect(await screen.findByText(/Subtasks & Checklist/i)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Close/i }));

    // Cycle through every single tab to guarantee zero runtime crashes
    for (const label of ["Overview", "Calendar", "Files & Folders", "Discussions", "Notes", "Meetings", "Analytics", "Activity", "Kanban Board"]) {
      await user.click(screen.getByRole("button", { name: new RegExp(`^${label}$`, "i") }));
    }

    await waitFor(() => {
      expect(screen.getByText("Build Kanban board")).toBeTruthy();
    });
  });
});
