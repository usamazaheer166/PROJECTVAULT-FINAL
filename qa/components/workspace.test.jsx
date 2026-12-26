import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { rawWorkspace } from "../helpers/workspace-fixture";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }), useParams: () => ({ id: "p1" }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/api-client/client", () => {
  class ApiClientError extends Error { constructor(message, { status, code, details } = {}) { super(message); this.status = status; this.code = code; this.details = details; } }
  return { ApiClientError, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), upload: vi.fn() }, uploadLargeFile: vi.fn() };
});
import { api, ApiClientError } from "@/lib/api-client/client";
import { WorkspaceProvider, WorkspaceGate, useData } from "@/components/workspace/WorkspaceProvider";

function Probe() {
  const { getCurrentUser, getProjects, act: run } = useData();
  return (
    <div>
      <p data-testid="me">{getCurrentUser().name}</p>
      <p data-testid="count">{getProjects().length}</p>
      <button onClick={() => run(() => api.post("/x"), { success: "Saved on the server" })}>do</button>
    </div>
  );
}
const mountGate = () => render(<WorkspaceProvider><WorkspaceGate><Probe /></WorkspaceGate></WorkspaceProvider>);
beforeEach(() => vi.clearAllMocks());

describe("WorkspaceProvider / WorkspaceGate", () => {
  it("shows the skeleton while loading, then the page with adapted data", async () => {
    let release; api.get.mockReturnValue(new Promise((r) => { release = r; }));
    mountGate();
    expect(screen.getByLabelText("Loading")).toBeTruthy();
    expect(screen.queryByTestId("me")).toBeNull();
    await act(async () => release({ data: rawWorkspace() }));
    expect(await screen.findByTestId("me")).toHaveProperty("textContent", "Sara Ali");
    expect(screen.getByTestId("count").textContent).toBe("2");
    expect(api.get).toHaveBeenCalledWith("/workspace");
  });
  it("shows the error state with the server message and Retry reloads", async () => {
    api.get.mockRejectedValueOnce(new ApiClientError("Database unavailable", { status: 500 }));
    mountGate();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Database unavailable")).toBeTruthy();
    api.get.mockResolvedValueOnce({ data: rawWorkspace() });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("me")).toBeTruthy();
    expect(api.get).toHaveBeenCalledTimes(2);
  });
  it("a 401 sends the user to /login instead of showing data", async () => {
    api.get.mockRejectedValue(new ApiClientError("Session expired", { status: 401 }));
    mountGate();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByTestId("me")).toBeNull();
  });
  it("tells the user when a collection was capped (never silently partial)", async () => {
    api.get.mockResolvedValue({ data: { ...rawWorkspace(), truncated: ["projects"] } });
    mountGate();
    expect(await screen.findByText(/first 1,000 records for: projects/)).toBeTruthy();
  });
  it("act(): success toast ONLY after the server confirmed, and the data is refreshed", async () => {
    api.get.mockResolvedValue({ data: rawWorkspace() });
    api.post.mockResolvedValue({ data: { ok: true } });
    mountGate();
    await userEvent.click(await screen.findByRole("button", { name: "do" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved on the server"));
    expect(api.get).toHaveBeenCalledTimes(2); // initial load + refresh after the mutation
  });
  it("act(): on failure shows the server's error, no success toast, and does not pretend to refresh", async () => {
    api.get.mockResolvedValue({ data: rawWorkspace() });
    api.post.mockRejectedValue(new ApiClientError("Team already has 4 active members", { status: 409 }));
    mountGate();
    await userEvent.click(await screen.findByRole("button", { name: "do" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Team already has 4 active members"));
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.get).toHaveBeenCalledTimes(1);
  });
  it("a failed background refresh keeps the last good data on screen", async () => {
    api.get.mockResolvedValueOnce({ data: rawWorkspace() }).mockRejectedValueOnce(new ApiClientError("blip", { status: 503 }));
    api.post.mockResolvedValue({ data: {} });
    mountGate();
    await userEvent.click(await screen.findByRole("button", { name: "do" }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("me").textContent).toBe("Sara Ali");
  });
  it("useData outside a ready gate throws (pages can never render on missing data)", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow();
    spy.mockRestore();
  });
});
