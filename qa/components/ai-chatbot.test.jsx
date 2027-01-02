import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AiChatbot } from "@/components/ai/AiChatbot";

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockDel = vi.fn();

vi.mock("@/lib/api-client/client", () => ({
  api: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    patch: (...args) => mockPatch(...args),
    del: (...args) => mockDel(...args),
  },
}));

describe("ProjectVault AI Assistant (AiChatbot UI)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({
      data: {
        schemaReady: true,
        configured: true,
        model: "gemini-3.5-flash-lite",
        roleProfile: { key: "user", label: "Student" },
        suggestedQuestions: ["What is the current status and progress of my FYP project?"],
        conversations: [],
      },
    });
    mockPost.mockImplementation(async (path, body) => {
      if (path === "/ai/conversations") {
        return { data: { id: "conv-1", title: body?.title || "New conversation", message_count: 0 } };
      }
      return {
        data: {
          conversation: { id: "conv-1", title: body.content, message_count: 2 },
          userMessage: { id: "m-1", role: "user", content: body.content, created_at: "2027-01-02T10:00:00Z" },
          assistantMessage: {
            id: "m-2",
            role: "assistant",
            content: "**Project Status:** Your FYP is `in_progress` at 65%.",
            created_at: "2027-01-02T10:00:02Z",
          },
        },
      };
    });
  });

  it("opens from floating button, sends a suggested question, renders Markdown reply, and toggles full-screen", async () => {
    const user = userEvent.setup();
    render(<AiChatbot role="student" user={{ id: "u-1", name: "Usama Student" }} />);

    await user.click(screen.getByRole("button", { name: /Open ProjectVault AI Assistant/i }));
    expect(await screen.findByRole("heading", { name: /ProjectVault AI Assistant/i })).toBeTruthy();
    expect(await screen.findByText(/Student Assistant/i)).toBeTruthy();

    const suggestion = await screen.findByRole("button", { name: /What is the current status/i });
    await user.click(suggestion);

    await waitFor(() => {
      expect(screen.getByText(/Project Status:/i)).toBeTruthy();
      expect(screen.getByText("in_progress")).toBeTruthy();
    });

    // Toggle full-screen and minimize cleanly
    await user.click(screen.getByRole("button", { name: /Expand to full screen/i }));
    expect(screen.getByRole("button", { name: /Exit full screen/i })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Minimize chat/i }));
    expect(screen.getByRole("button", { name: /Open ProjectVault AI Assistant/i })).toBeTruthy();
  });

  it("displays an error alert with Retry button when Gemini request fails", async () => {
    const user = userEvent.setup();
    mockPost.mockImplementation(async (path) => {
      if (path === "/ai/conversations") return { data: { id: "conv-1", title: "New conversation", message_count: 0 } };
      throw new Error("The AI service is temporarily busy. Please retry.");
    });

    render(<AiChatbot role="admin" user={{ id: "a-1", name: "Admin User" }} />);
    await user.click(screen.getByRole("button", { name: /Open ProjectVault AI Assistant/i }));
    expect(await screen.findByText(/Admin Assistant/i)).toBeTruthy();

    const box = screen.getByLabelText(/Message ProjectVault AI Assistant/i);
    await user.type(box, "Summarize pending proposals{Enter}");

    expect(await screen.findByText(/temporarily busy/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeTruthy();
  });
});
