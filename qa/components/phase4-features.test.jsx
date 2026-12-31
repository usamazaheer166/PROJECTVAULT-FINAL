import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { rawAs } from "../helpers/workspace-fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }), useParams: () => ({ id: "p1" }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/api-client/client", () => {
  class ApiClientError extends Error { constructor(message, { status, code, details } = {}) { super(message); this.status = status; this.code = code; this.details = details; } }
  return { ApiClientError, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), upload: vi.fn() }, uploadLargeFile: vi.fn() };
});
vi.mock("@/app/actions/auth", () => ({ provisionAccountAction: vi.fn(), loginAction: vi.fn(), registerAction: vi.fn(), forgotPasswordAction: vi.fn(), resetPasswordAction: vi.fn() }));

import { api } from "@/lib/api-client/client";
import { WorkspaceProvider, WorkspaceGate } from "@/components/workspace/WorkspaceProvider";
import AdminContactInbox from "@/app/admin/contact/page";
import AdminDepartments from "@/app/admin/departments/page";
import AdminSessions from "@/app/admin/sessions/page";
import AdminUsers from "@/app/admin/users/page";
import StudentTeam from "@/app/student/team/page";
import { MilestonePlanner } from "@/components/dashboard/views/MilestonePlanner";
import { ProjectDetail } from "@/components/dashboard/views/ProjectDetail";
import { ThemeProvider, ThemeToggle } from "@/components/ui/ThemeProvider";
import StudentSubmissions from "@/app/student/submissions/page";
import StudentMilestones from "@/app/student/milestones/page";
import { buildWorkspace } from "@/lib/adapters";

beforeEach(() => vi.clearAllMocks());

describe("Phase 4 admin portals: Contact Inbox, Departments, Academic Sessions", () => {
  it("Admin Contact Inbox loads messages, opens detail drawer, and updates status via PATCH /contact/:id", async () => {
    api.get.mockResolvedValue({
      data: [
        { id: "m1", full_name: "Dr. Ali", email: "ali@uni.edu", institution: "CS Dept", subject: "Onboarding", message: "We want to deploy ProjectVault for 120 teams.", status: "new", created_at: "2026-12-20T00:00:00Z" },
      ],
    });
    api.patch.mockResolvedValue({ data: { updated: true } });
    render(<AdminContactInbox />);
    expect((await screen.findAllByText("Onboarding")).length).toBeGreaterThan(0);
    await userEvent.click((await screen.findAllByRole("button", { name: "Archive" }))[0]);
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/contact/m1", { status: "archived" }));
    expect(toast.success).toHaveBeenCalled();
  });

  it("Admin Departments lists departments and creates a new department via POST /departments", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/workspace") return Promise.resolve({ data: rawAs("u-admin", "admin") });
      return Promise.resolve({ data: [{ id: "d1", department_name: "Computer Science", department_code: "CS", description: "CS", status: "active" }] });
    });
    api.post.mockResolvedValue({ data: { id: "d2" } });
    render(<WorkspaceProvider><WorkspaceGate><AdminDepartments /></WorkspaceGate></WorkspaceProvider>);
    expect((await screen.findAllByText("Computer Science")).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /new department/i }));
    const dlg = screen.getByRole("dialog");
    await userEvent.type(within(dlg).getByLabelText(/Department name/i), "Software Engineering");
    await userEvent.type(within(dlg).getByLabelText(/Department code/i), "SE");
    await userEvent.click(within(dlg).getByRole("button", { name: /create department/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/departments", {
      departmentName: "Software Engineering",
      departmentCode: "SE",
      description: null,
      status: "active",
    }));
  });

  it("Admin Academic Sessions lists sessions and creates a new session via POST /academic-sessions", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/workspace") return Promise.resolve({ data: rawAs("u-admin", "admin") });
      return Promise.resolve({ data: [{ id: "s1", session_name: "2026-2027", start_date: "2026-09-01", end_date: "2027-06-30", status: "current" }] });
    });
    api.post.mockResolvedValue({ data: { id: "s2" } });
    render(<WorkspaceProvider><WorkspaceGate><AdminSessions /></WorkspaceGate></WorkspaceProvider>);
    expect((await screen.findAllByText("2026-2027")).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /new session/i }));
    const dlg = screen.getByRole("dialog");
    await userEvent.type(within(dlg).getByLabelText(/Session name/i), "2027-2028");
    await userEvent.type(within(dlg).getByLabelText(/Start date/i), "2027-09-01");
    await userEvent.type(within(dlg).getByLabelText(/End date/i), "2028-06-30");
    await userEvent.click(within(dlg).getByRole("button", { name: /create session/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/academic-sessions", {
      sessionName: "2027-2028",
      startDate: "2027-09-01",
      endDate: "2028-06-30",
      status: "upcoming",
    }));
  });

  it("Admin Users allows editing supervisor capacity via PATCH /users/:id", async () => {
    api.get.mockResolvedValue({ data: rawAs("u-admin", "admin") });
    api.patch.mockResolvedValue({ data: {} });
    render(<WorkspaceProvider><WorkspaceGate><AdminUsers /></WorkspaceGate></WorkspaceProvider>);
    await userEvent.click((await screen.findAllByRole("button", { name: /capacity/i }))[0]);
    const dlg = screen.getByRole("dialog");
    const capInput = within(dlg).getByLabelText(/Supervision capacity/i);
    await userEvent.clear(capInput);
    await userEvent.type(capInput, "8");
    await userEvent.click(within(dlg).getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/users/u-sup", expect.objectContaining({ supervisionCapacity: 8 })));
  });
});

describe("Phase 4 workflow upgrades: team rename, milestone edit/delete, proposal revision, theme toggle", () => {
  it("Student team leader can rename the team via PATCH /teams/:id", async () => {
    api.get.mockResolvedValue({ data: rawAs("u-student", "user") });
    api.patch.mockResolvedValue({ data: {} });
    render(<WorkspaceProvider><WorkspaceGate><StudentTeam /></WorkspaceGate></WorkspaceProvider>);
    await userEvent.click(await screen.findByRole("button", { name: /rename/i }));
    const dlg = screen.getByRole("dialog");
    const input = within(dlg).getByLabelText(/Team name/i);
    await userEvent.clear(input);
    await userEvent.type(input, "Midnight Innovators");
    await userEvent.click(within(dlg).getByRole("button", { name: /save name/i }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/teams/t1", { teamName: "Midnight Innovators" }));
  });

  it("MilestonePlanner supports deleting a milestone after confirmation via DELETE /milestones/:id", async () => {
    api.get.mockResolvedValue({ data: rawAs("u-sup", "worker") });
    api.delete.mockResolvedValue({});
    render(<WorkspaceProvider><WorkspaceGate><MilestonePlanner projectId="p1" /></WorkspaceGate></WorkspaceProvider>);
    await userEvent.click(await screen.findByRole("button", { name: /Delete milestone Proposal/i }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Delete milestone/i }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/milestones/ms1"));
  });

  it("Student can edit and resubmit a proposal in changes_requested status", async () => {
    const raw = rawAs("u-student", "user");
    raw.projects[0].project_status = "draft";
    raw.projects[0].proposal_status = "revision_requested";
    raw.projects[0].abstract = "A".repeat(80);
    raw.projects[0].description = "B".repeat(120);
    raw.v_project_overview[0].ui_status = "changes_requested";
    api.get.mockResolvedValue({ data: raw });
    api.patch.mockResolvedValue({ data: {} });
    api.post.mockResolvedValue({ data: {} });
    render(<WorkspaceProvider><WorkspaceGate><ProjectDetail projectId="p1" backHref="/student/projects" /></WorkspaceGate></WorkspaceProvider>);
    await userEvent.click(await screen.findByRole("button", { name: /Edit & resubmit proposal/i }));
    const dlg = screen.getByRole("dialog");
    await userEvent.click(within(dlg).getByRole("button", { name: /Save & resubmit/i }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/projects/p1", expect.objectContaining({ title: raw.projects[0].project_title })));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/projects/p1/submit"));
  });

  it("ThemeToggle switches data-theme between dark (Deep Ocean Dark) and light (Deep Ocean Light)", async () => {
    render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    const btn = screen.getByRole("button", { name: /switch to deep ocean light theme/i });
    await userEvent.click(btn);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    await userEvent.click(screen.getByRole("button", { name: /switch to deep ocean dark theme/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("Student can view milestones and upload submissions on a newly approved project (before in_progress)", async () => {
    const raw = rawAs("u-student", "user");
    raw.projects[0].project_status = "approved";
    raw.v_project_overview[0].ui_status = "approved";
    api.get.mockResolvedValue({ data: raw });
    render(<WorkspaceProvider><WorkspaceGate><StudentMilestones /></WorkspaceGate></WorkspaceProvider>);
    expect((await screen.findAllByText("Build")).length).toBeGreaterThan(0);

    render(<WorkspaceProvider><WorkspaceGate><StudentSubmissions /></WorkspaceGate></WorkspaceProvider>);
    expect(await screen.findByRole("button", { name: "Upload submission" })).toBeTruthy();
  });

  it("buildWorkspace deduplicates superseded feedback rows and marks corrected rows as edited", () => {
    const raw = rawAs("u-student", "user");
    raw.feedback = [
      { id: "fb1", project_id: "p1", supervisor_id: "u-sup", feedback_type: "general", feedback_text: "Old draft note.", supersedes_id: null, created_at: "2026-12-01T00:00:00Z" },
      { id: "fb2", project_id: "p1", supervisor_id: "u-sup", feedback_type: "approval", feedback_text: "Updated final note.", supersedes_id: "fb1", created_at: "2026-12-02T00:00:00Z" },
    ];
    const ws = buildWorkspace(raw);
    const items = ws.getFeedback(["p1"]);
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("fb2");
    expect(items[0].edited).toBe(true);
  });
});
