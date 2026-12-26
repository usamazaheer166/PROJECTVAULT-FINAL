import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { rawAs } from "../helpers/workspace-fixture";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push, refresh: vi.fn() }), useParams: () => ({ id: "p1" }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/api-client/client", () => {
  class ApiClientError extends Error { constructor(message, { status, code, details } = {}) { super(message); this.status = status; this.code = code; this.details = details; } }
  return { ApiClientError, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), upload: vi.fn() }, uploadLargeFile: vi.fn() };
});
vi.mock("@/app/actions/auth", () => ({ provisionAccountAction: vi.fn(), loginAction: vi.fn(), registerAction: vi.fn(), forgotPasswordAction: vi.fn(), resetPasswordAction: vi.fn() }));
import { api, ApiClientError, uploadLargeFile } from "@/lib/api-client/client";
import { provisionAccountAction } from "@/app/actions/auth";
import { WorkspaceProvider, WorkspaceGate } from "@/components/workspace/WorkspaceProvider";
import StudentSubmissions from "@/app/student/submissions/page";
import SupervisorSubmissions from "@/app/supervisor/submissions/page";
import SupervisorFeedback from "@/app/supervisor/feedback/page";
import AdminUsers from "@/app/admin/users/page";
import AdminAssignments from "@/app/admin/assignments/page";
import AdminProjects from "@/app/admin/projects/page";
import StudentTeam from "@/app/student/team/page";

const mount = (Page, userId, role) => {
  api.get.mockResolvedValue({ data: rawAs(userId, role) });
  return render(<WorkspaceProvider><WorkspaceGate><Page /></WorkspaceGate></WorkspaceProvider>);
};
// DataTable renders each row twice (desktop table + mobile cards): interact with the first rendering.
const firstButton = async (name) => (await screen.findAllByRole("button", { name }))[0];
const file = (name, bytes = 10, type = "application/pdf") => new File([new Uint8Array(bytes)], name, { type });
beforeEach(() => vi.clearAllMocks());

describe("student submission: record first, then files; honest partial failure; retry reuses the SAME record", () => {
  const attach = async (...files) => userEvent.upload(document.querySelector('input[type="file"]'), files);
  it("validates before calling the server", async () => {
    mount(StudentSubmissions, "u-student", "user");
    await userEvent.click(await screen.findByRole("button", { name: "Upload submission" }));
    expect(await screen.findByText("Attach at least one file.")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });
  it("happy path: POST /milestones/:id/submit, then direct multipart upload with projectId + submissionId + category", async () => {
    api.post.mockResolvedValue({ data: { id: "sub-new" } });
    api.upload.mockResolvedValue({ data: { id: "doc-new" } });
    mount(StudentSubmissions, "u-student", "user");
    await screen.findByText("New submission");
    await attach(file("report.pdf"));
    await userEvent.click(screen.getByRole("button", { name: "Upload submission" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith("/milestones/ms3/submit", { title: "Build", description: null });
    const [path, form] = api.upload.mock.calls[0];
    expect(path).toBe("/documents/upload");
    expect(form.get("projectId")).toBe("p1"); expect(form.get("submissionId")).toBe("sub-new"); expect(form.get("category")).toBe("milestone_report");
    expect(toast.error).not.toHaveBeenCalled();
  });
  it("files above the direct-upload limit use the signed-URL flow with the right category", async () => {
    api.post.mockResolvedValue({ data: { id: "sub-big" } });
    uploadLargeFile.mockResolvedValue({ id: "doc-big" });
    mount(StudentSubmissions, "u-student", "user");
    await screen.findByText("New submission");
    const big = file("source.zip", 5 * 1024 * 1024, "application/zip");
    await attach(big);
    await userEvent.click(screen.getByRole("button", { name: "Upload submission" }));
    await waitFor(() => expect(uploadLargeFile).toHaveBeenCalled());
    expect(api.upload).not.toHaveBeenCalled();
    expect(uploadLargeFile.mock.calls[0][0]).toMatchObject({ projectId: "p1", submissionId: "sub-big", category: "source_code" });
  });
  it("record creation failure: error toast with the server message, no upload attempted, no success", async () => {
    api.post.mockRejectedValue(new ApiClientError("Milestone is not open for submission", { status: 409 }));
    mount(StudentSubmissions, "u-student", "user");
    await screen.findByText("New submission");
    await attach(file("a.pdf"));
    await userEvent.click(screen.getByRole("button", { name: "Upload submission" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Milestone is not open for submission"));
    expect(api.upload).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it("partial upload failure: error shown, no success; retry uploads to the existing submission WITHOUT creating another", async () => {
    api.post.mockResolvedValue({ data: { id: "sub-1" } });
    api.upload.mockRejectedValueOnce(new ApiClientError("File contents do not match its extension", { status: 415 })).mockResolvedValue({ data: {} });
    mount(StudentSubmissions, "u-student", "user");
    await screen.findByText("New submission");
    await attach(file("fake.pdf"));
    await userEvent.click(screen.getByRole("button", { name: "Upload submission" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][0]).toMatch(/File contents do not match/);
    expect(toast.success).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Retry upload" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledTimes(1); // the record was NOT created twice
    expect(api.upload.mock.calls[1][1].get("submissionId")).toBe("sub-1");
  });
});

describe("student team", () => {
  it("add by e-mail: POST /teams/:id/members {email}; success only after the server confirms", async () => {
    api.post.mockResolvedValue({ data: {} });
    mount(StudentTeam, "u-student", "user");
    await userEvent.click(await screen.findByRole("button", { name: /add member/i }));
    await userEvent.type(screen.getByLabelText(/email/i), "new.mate@uni.edu.pk");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /add member/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/teams/t1/members", { email: "new.mate@uni.edu.pk" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
  it("server refusal (team full / not eligible) is shown in the dialog and no success toast fires", async () => {
    api.post.mockRejectedValue(new ApiClientError("No eligible student was found for that lookup", { status: 404 }));
    mount(StudentTeam, "u-student", "user");
    await userEvent.click(await screen.findByRole("button", { name: /add member/i }));
    await userEvent.type(screen.getByLabelText(/email/i), "ghost@uni.edu.pk");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /add member/i }));
    expect(await within(screen.getByRole("dialog")).findByText("No eligible student was found for that lookup")).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it("rejects a malformed e-mail client-side (no request)", async () => {
    mount(StudentTeam, "u-student", "user");
    await userEvent.click(await screen.findByRole("button", { name: /add member/i }));
    await userEvent.type(screen.getByLabelText(/email/i), "a@b..com");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /add member/i }));
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("supervisor workflows", () => {
  it("submission review sends the DB decision (accepted -> approved) with feedback to the atomic review endpoint", async () => {
    api.post.mockResolvedValue({ data: {} });
    mount(SupervisorSubmissions, "u-sup", "worker");
    await userEvent.click(await firstButton(/Review Design doc/));
    await userEvent.type(screen.getByLabelText("Feedback"), "Solid design, proceed.");
    await userEvent.click(screen.getByRole("button", { name: "Save review" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/submissions/sb2/review", { decision: "approved", feedback: "Solid design, proceed." }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Submission accepted."));
  });
  it("review needs at least 10 characters of feedback before any request", async () => {
    mount(SupervisorSubmissions, "u-sup", "worker");
    await userEvent.click(await firstButton(/Review Design doc/));
    await userEvent.type(screen.getByLabelText("Feedback"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Save review" }));
    expect(await screen.findByText("Add feedback of at least 10 characters.")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });
  it("only submissions still under review offer a Review action", async () => {
    mount(SupervisorSubmissions, "u-sup", "worker");
    await screen.findByText("2 submissions");
    expect(screen.queryAllByRole("button", { name: /Review Proposal doc/ })).toHaveLength(0);
    expect(screen.getAllByRole("button", { name: /Review Design doc/ }).length).toBeGreaterThan(0);
  });
  it("review failure from the server (not the assigned supervisor) is displayed; no success", async () => {
    api.post.mockRejectedValue(new ApiClientError("Only the assigned supervisor can review this submission", { status: 403 }));
    mount(SupervisorSubmissions, "u-sup", "worker");
    await userEvent.click(await firstButton(/Review Design doc/));
    await userEvent.type(screen.getByLabelText("Feedback"), "Looks fine to me.");
    await userEvent.click(screen.getByRole("button", { name: "Save review" }));
    expect(await screen.findByText("Only the assigned supervisor can review this submission")).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it("feedback maps the UI type to the DB type (revision -> revision_request)", async () => {
    api.post.mockResolvedValue({ data: {} });
    mount(SupervisorFeedback, "u-sup", "worker");
    await screen.findByText("New feedback");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "revision");
    await userEvent.type(screen.getByLabelText("Feedback"), "Please add unit tests.");
    await userEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/feedback", { projectId: "p1", milestoneId: null, feedbackType: "revision_request", feedbackText: "Please add unit tests." }));
  });
});

describe("admin workflows", () => {
  it("suspend: PATCH /users/:id { accountStatus: 'suspended' } after confirmation", async () => {
    api.patch.mockResolvedValue({ data: {} });
    mount(AdminUsers, "u-admin", "admin");
    const row = (await screen.findAllByText("Sara Ali"))[0].closest("tr");
    await userEvent.click(within(row).getByRole("button", { name: "Suspend" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/users/u-student", { accountStatus: "suspended" }));
  });
  it("suspended accounts offer Reactivate (all four DB statuses are distinct in the UI)", async () => {
    mount(AdminUsers, "u-admin", "admin");
    const row = (await screen.findAllByText("Omar Khan"))[0].closest("tr");
    expect(within(row).getByText("Suspended")).toBeTruthy();
    expect(within(row).getByRole("button", { name: "Reactivate" })).toBeTruthy();
  });
  it("an admin cannot change their own account status from the list", async () => {
    mount(AdminUsers, "u-admin", "admin");
    const row = (await screen.findAllByText("Admin Adeel"))[0].closest("tr");
    expect(within(row).queryByRole("button")).toBeNull();
  });
  it("add supervisor: server action provisions role=worker; details saved via PATCH; success only after both", async () => {
    provisionAccountAction.mockResolvedValue({ ok: true, userId: "u-new" });
    api.patch.mockResolvedValue({ data: {} });
    mount(AdminUsers, "u-admin", "admin");
    await userEvent.click(await screen.findByRole("button", { name: /add supervisor/i }));
    const dlg = screen.getByRole("dialog");
    await userEvent.type(within(dlg).getByLabelText(/Full name/), "Dr. New Person");
    await userEvent.type(within(dlg).getByLabelText(/University email/), "new.person@uni.edu.pk");
    await userEvent.type(within(dlg).getByLabelText(/Expertise/), "AI, IoT");
    await userEvent.click(within(dlg).getByRole("button", { name: "Add supervisor" }));
    await waitFor(() => expect(provisionAccountAction).toHaveBeenCalled());
    expect(provisionAccountAction.mock.calls[0][0]).toMatchObject({ role: "worker", fullName: "Dr. New Person", email: "new.person@uni.edu.pk" });
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/users/u-new", { designation: "Lecturer", expertise: "AI, IoT" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
  it("provisioning failure shows the server message in the dialog; nothing else is called", async () => {
    provisionAccountAction.mockResolvedValue({ ok: false, message: "That email can't be used." });
    mount(AdminUsers, "u-admin", "admin");
    await userEvent.click(await screen.findByRole("button", { name: /add supervisor/i }));
    const dlg = screen.getByRole("dialog");
    await userEvent.type(within(dlg).getByLabelText(/Full name/), "Dr. New Person");
    await userEvent.type(within(dlg).getByLabelText(/University email/), "x@uni.edu.pk");
    await userEvent.type(within(dlg).getByLabelText(/Expertise/), "AI");
    await userEvent.click(within(dlg).getByRole("button", { name: "Add supervisor" }));
    expect(await within(dlg).findByText("That email can't be used.")).toBeTruthy();
    expect(api.patch).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it("assignments: changing a supervisor then saving POSTs /supervisor-assignments (assign_supervisor RPC)", async () => {
    api.post.mockResolvedValue({ data: {} });
    mount(AdminAssignments, "u-admin", "admin");
    const select = (await screen.findAllByLabelText(/Supervisor for Old idea/))[0];
    await userEvent.selectOptions(select, "u-sup");
    await userEvent.click(screen.getByRole("button", { name: /Save 1 assignment/ }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save assignments" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/supervisor-assignments", { projectId: "p0", supervisorId: "u-sup" }));
  });
  it("assignments: choosing 'Unassigned' revokes the active assignment", async () => {
    api.patch.mockResolvedValue({ data: {} });
    mount(AdminAssignments, "u-admin", "admin");
    const select = (await screen.findAllByLabelText(/Supervisor for Smart Farm/))[0];
    await userEvent.selectOptions(select, "");
    await userEvent.click(screen.getByRole("button", { name: /Save 1 assignment/ }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save assignments" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/supervisor-assignments/as1", { status: "revoked" }));
  });
  it("proposal queue: only PENDING proposals offer Approve/Reject; reject needs a reason and posts the review", async () => {
    const raw = rawAs("u-admin", "admin");
    raw.projects.push({ id: "p9", project_title: "Queued idea", team_id: "t1", project_status: "pending_review", proposal_status: "submitted", created_at: "2026-12-01T00:00:00Z" });
    api.get.mockResolvedValue({ data: raw }); api.post.mockResolvedValue({ data: {} });
    render(<WorkspaceProvider><WorkspaceGate><AdminProjects /></WorkspaceGate></WorkspaceProvider>);
    const approves = await screen.findAllByRole("button", { name: "Approve" });
    expect(approves.length).toBeGreaterThan(0);
    // only the single PENDING proposal (p9) is actionable: every Approve/Reject belongs to it (2 renderings each)
    expect(screen.getAllByRole("button", { name: "Reject" })).toHaveLength(approves.length);
    await userEvent.click(screen.getAllByRole("button", { name: "Reject" })[0]);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject" }));
    expect(await screen.findByText(/at least 10 characters/)).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Reason for rejection"), "Scope is too broad for one year.");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/projects/p9/review", { decision: "reject", comments: "Scope is too broad for one year." }));
  });
});

describe("project detail shows evaluation results", () => {
  it("renders released and recorded evaluations with the rubric breakdown (RLS decides which rows a role receives)", async () => {
    const { ProjectDetail } = await import("@/components/dashboard/views/ProjectDetail");
    api.get.mockResolvedValue({ data: rawAs("u-sup", "worker") });
    render(<WorkspaceProvider><WorkspaceGate><ProjectDetail projectId="p1" backHref="/supervisor/projects" /></WorkspaceGate></WorkspaceProvider>);
    expect(await screen.findByText("Evaluation")).toBeTruthy();
    expect(screen.getByText("75")).toBeTruthy();
    expect(screen.getByText("Implementation quality (22/30)")).toBeTruthy();
    expect(screen.getByText("Recorded (staff only)")).toBeTruthy();
  });
  it("shows an honest empty state when nothing has been released", async () => {
    const { ProjectDetail } = await import("@/components/dashboard/views/ProjectDetail");
    const raw = rawAs("u-student", "user"); raw.evaluations = [];
    api.get.mockResolvedValue({ data: raw });
    render(<WorkspaceProvider><WorkspaceGate><ProjectDetail projectId="p1" backHref="/student/projects" /></WorkspaceGate></WorkspaceProvider>);
    expect(await screen.findByText("No evaluation has been released for this project yet.")).toBeTruthy();
  });
});

describe("supervisor milestone planning", () => {
  it("validates, then POSTs the milestone with the weight; server refusal (weights > 100%) is shown, never a fake success", async () => {
    const { MilestonePlanner } = await import("@/components/dashboard/views/MilestonePlanner");
    api.get.mockResolvedValue({ data: rawAs("u-sup", "worker") });
    api.post.mockRejectedValueOnce(new ApiClientError("Milestone weights for a project cannot exceed 100%", { status: 409 })).mockResolvedValue({ data: {} });
    render(<WorkspaceProvider><WorkspaceGate><MilestonePlanner projectId="p1" /></WorkspaceGate></WorkspaceProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "Add" }));
    expect(await screen.findByText(/at least 3 characters/)).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Title"), "Testing phase");
    await userEvent.type(screen.getByLabelText("Due date"), "2027-03-15");
    await userEvent.type(screen.getByLabelText("Weight %"), "60"); // fixture already allocates 100%: client pre-check
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Only 0% of the weight is left for this project.")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText("Weight %"));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/projects/p1/milestones", { title: "Testing phase", dueDate: "2027-03-15" }));
    expect(await screen.findByText("Milestone weights for a project cannot exceed 100%")).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
