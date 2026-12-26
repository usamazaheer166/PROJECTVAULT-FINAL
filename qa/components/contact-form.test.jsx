import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
vi.mock("@/lib/api-client/client", () => {
  class ApiClientError extends Error { constructor(message, { status, code, details } = {}) { super(message); this.status = status; this.code = code; this.details = details; } }
  return { ApiClientError, api: { post: vi.fn() } };
});
import { api, ApiClientError } from "@/lib/api-client/client";
import { ContactForm } from "@/components/landing/ContactForm";
beforeEach(() => vi.clearAllMocks());

describe("ContactForm", () => {
  const fillAll = async (message) => {
    await userEvent.type(screen.getByLabelText(/Full name/), "Ayesha Siddiqui");
    await userEvent.type(screen.getByLabelText(/Email/), "a@uni.edu.pk");
    await userEvent.type(screen.getByLabelText(/University|Institution|department/i), "NUST");
    await userEvent.type(screen.getByLabelText(/Subject/), "Demo request");
    await userEvent.type(screen.getByLabelText(/Message/), message);
  };
  it("blocks empty submit with field errors", async () => {
    render(<ContactForm />);
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    expect(screen.getByText("Enter your full name.")).toBeTruthy();
    expect(screen.getByText(/at least 20 characters/)).toBeTruthy();
  });
  it("enforces 20-character minimum message (19 fails)", async () => {
    render(<ContactForm />);
    await fillAll("1234567890123456789");
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    expect(screen.getByText(/at least 20 characters/)).toBeTruthy();
  });
  it("valid input POSTs /contact and shows 'Message sent' ONLY after the server confirmed", async () => {
    let release; api.post.mockReturnValue(new Promise((r) => { release = r; }));
    render(<ContactForm />);
    await fillAll("12345678901234567890");
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    expect(api.post).toHaveBeenCalledWith("/contact", { name: "Ayesha Siddiqui", email: "a@uni.edu.pk", institution: "NUST", subject: "Demo request", message: "12345678901234567890" });
    expect(screen.queryByText("Message sent")).toBeNull(); // not yet: the request is still in flight
    release({ data: { received: true } });
    expect(await screen.findByText("Message sent")).toBeTruthy();
  });
  it("server failure: error toast, form stays editable, no success", async () => {
    api.post.mockRejectedValue(new ApiClientError("Saving message failed due to a server error", { status: 500 }));
    render(<ContactForm />);
    await fillAll("12345678901234567890");
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Saving message failed due to a server error"));
    expect(screen.queryByText("Message sent")).toBeNull();
    expect(screen.getByRole("button", { name: /Send message/ })).toBeTruthy();
  });
  it("rate limit (429) gets a specific message; server field errors land on the fields", async () => {
    api.post.mockRejectedValueOnce(new ApiClientError("Too many requests", { status: 429 }));
    render(<ContactForm />);
    await fillAll("12345678901234567890");
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    await waitFor(() => expect(toast.error.mock.calls[0][0]).toMatch(/Too many messages/));
    api.post.mockRejectedValueOnce(new ApiClientError("Request validation failed", { status: 422, details: [{ field: "email", message: "must be a valid email" }] }));
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    expect(await screen.findByText("must be a valid email")).toBeTruthy();
  });
  it("renders markup in input as text (no HTML injection through the form)", async () => {
    render(<ContactForm />);
    api.post.mockResolvedValue({ data: {} });
    await fillAll("<img src=x onerror=alert(1)> padding padding");
    await userEvent.click(screen.getByRole("button", { name: /Send message/ }));
    expect(document.querySelector("img[src='x']")).toBeNull();
  });
});
