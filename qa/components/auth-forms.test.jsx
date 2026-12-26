import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Phase 2 re-baseline: the forms now call Server Actions (app/actions/auth.js). The actions and next/navigation are mocked
// here, so these tests verify client behaviour only (validation, payload, honest error/success handling), NOT real Supabase auth.
const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh, push: vi.fn() }) }));
vi.mock("@/app/actions/auth", () => ({
  loginAction: vi.fn(),
  registerAction: vi.fn(),
  forgotPasswordAction: vi.fn(),
  resetPasswordAction: vi.fn(),
}));

import { loginAction, registerAction, forgotPasswordAction } from "@/app/actions/auth";
import { LoginForm, RegisterForm, ForgotPasswordForm } from "@/components/auth/AuthForms";

const DEPT = { id: "3f2b1c9e-5a4d-4e6f-8a1b-2c3d4e5f6a7b", name: "Computer Science" };
const submit = (name) => userEvent.click(screen.getByRole("button", { name }));
beforeEach(() => vi.clearAllMocks());

describe("LoginForm", () => {
  it("shows errors for empty submit and never calls the server action", async () => {
    render(<LoginForm />);
    await submit("Sign in");
    expect(screen.getByText("Enter the email you registered with.")).toBeTruthy();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
    expect(loginAction).not.toHaveBeenCalled();
  });
  it("rejects a malformed email", async () => {
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText(/Email/), "not-an-email");
    await userEvent.type(screen.getByLabelText(/^Password/), "x");
    await submit("Sign in");
    expect(screen.getByText("Enter the email you registered with.")).toBeTruthy();
    expect(loginAction).not.toHaveBeenCalled();
  });
  it("valid input calls loginAction with only email/password/remember/next (no role) and redirects to the server's target", async () => {
    loginAction.mockResolvedValue({ ok: true, redirectTo: "/student/dashboard" });
    render(<LoginForm next="/student/projects" />);
    await userEvent.type(screen.getByLabelText(/Email/), "a@b.co");
    await userEvent.type(screen.getByLabelText(/^Password/), "secret");
    await submit("Sign in");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/student/dashboard"));
    expect(loginAction).toHaveBeenCalledWith({ email: "a@b.co", password: "secret", remember: true, next: "/student/projects" });
  });
  it("shows the server's failure message and does not redirect", async () => {
    loginAction.mockResolvedValue({ ok: false, message: "Incorrect email or password." });
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText(/Email/), "a@b.co");
    await userEvent.type(screen.getByLabelText(/^Password/), "wrong");
    await submit("Sign in");
    expect(await screen.findByText("Incorrect email or password.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
  it("no longer exposes unauthenticated dashboard preview links", () => {
    render(<LoginForm />);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    for (const p of ["/student/dashboard", "/supervisor/dashboard", "/admin/dashboard"]) expect(hrefs).not.toContain(p);
  });
  it("has a Remember-me checkbox whose value is sent to the server (default on)", () => {
    render(<LoginForm />);
    expect(screen.getByLabelText("Remember me").checked).toBe(true);
  });
});

describe("RegisterForm", () => {
  const fill = async (o = {}) => {
    const v = { name: "Test Student", email: "test.student@uni.edu.pk", dept: DEPT.id, pw: "Passw0rdOK", pw2: "Passw0rdOK", ...o };
    await userEvent.type(screen.getByLabelText(/Full name/), v.name);
    await userEvent.type(screen.getByLabelText(/University email/), v.email);
    if (v.dept) await userEvent.selectOptions(screen.getByLabelText(/Department/), v.dept);
    await userEvent.type(screen.getByLabelText(/^Password/), v.pw);
    await userEvent.type(screen.getByLabelText(/Confirm password/), v.pw2);
  };
  it("has no role field (students only)", () => {
    const { container } = render(<RegisterForm departments={[DEPT]} />);
    expect(container.querySelector('[name="role"]')).toBeNull();
    expect([...container.querySelectorAll("input,select,textarea")].map((e) => e.name).sort()).toEqual(["confirmPassword", "department", "email", "fullName", "password", "registrationNumber"]);
  });
  it("requires every mandatory field", async () => {
    render(<RegisterForm departments={[DEPT]} />);
    await submit("Create account");
    for (const t of ["Enter your full name.", "Enter a valid email address.", "Choose your department.", "Use at least 8 characters with letters and a number.", "Passwords don't match."]) expect(screen.getByText(t)).toBeTruthy();
    expect(registerAction).not.toHaveBeenCalled();
  });
  it.each([["short1", "weak (7 chars)"], ["allletters", "no digit"], ["12345678", "no letter"]])("rejects password %s (%s)", async (pw) => {
    render(<RegisterForm departments={[DEPT]} />);
    await fill({ pw, pw2: pw });
    await submit("Create account");
    expect(screen.getByText("Use at least 8 characters with letters and a number.")).toBeTruthy();
    expect(registerAction).not.toHaveBeenCalled();
  });
  it("rejects mismatched confirmation", async () => {
    render(<RegisterForm departments={[DEPT]} />);
    await fill({ pw2: "Different1" });
    await submit("Create account");
    expect(screen.getByText("Passwords don't match.")).toBeTruthy();
  });
  it("valid input calls registerAction (no role in payload) and shows the neutral check-your-email state", async () => {
    registerAction.mockResolvedValue({ ok: true, status: "verification_sent" });
    render(<RegisterForm departments={[DEPT]} />);
    await fill();
    await submit("Create account");
    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(registerAction.mock.calls[0][0]).not.toHaveProperty("role");
    expect(registerAction.mock.calls[0][0]).toMatchObject({ fullName: "Test Student", department: DEPT.id });
  });
  it("shows a server error and does not claim success", async () => {
    registerAction.mockResolvedValue({ ok: false, message: "Registration is unavailable right now." });
    render(<RegisterForm departments={[DEPT]} />);
    await fill();
    await submit("Create account");
    expect(await screen.findByText("Registration is unavailable right now.")).toBeTruthy();
    expect(screen.queryByText("Check your email")).toBeNull();
  });
  it("password inputs default to type=password", () => {
    render(<RegisterForm departments={[DEPT]} />);
    expect(screen.getByLabelText(/^Password/).getAttribute("type")).toBe("password");
  });
});

describe("ForgotPasswordForm", () => {
  it("validates email, then shows the neutral confirmation after the server accepts", async () => {
    forgotPasswordAction.mockResolvedValue({ ok: true });
    render(<ForgotPasswordForm />);
    await userEvent.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(document.querySelector('[aria-invalid="true"]')).toBeTruthy();
    expect(forgotPasswordAction).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/Email/), "a@b.co");
    await userEvent.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(await screen.findByText("a@b.co")).toBeTruthy();
    expect(forgotPasswordAction).toHaveBeenCalledWith({ email: "a@b.co" });
  });
});
