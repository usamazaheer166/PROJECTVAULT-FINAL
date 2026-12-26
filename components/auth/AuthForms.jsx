"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleCheck, Info, MailCheck, TriangleAlert } from "lucide-react";
import { FormField, Checkbox } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { messageFor } from "@/lib/auth/errors";
import {
  validateEmail, validateLogin, validatePasswordReset, validateRegistration,
} from "@/lib/auth/validation";
import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from "@/app/actions/auth";

function useForm(initial, validate) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setValues((v) => ({ ...v, [name]: type === "checkbox" ? checked : value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: undefined }));
  };
  const check = () => {
    const found = validate(values);
    setErrors(found);
    return Object.keys(found).length === 0;
  };
  return { values, errors, setErrors, onChange, check, submitting, setSubmitting };
}

function Heading({ title, text }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-mist">{text}</p>
    </div>
  );
}

function Notice({ tone = "info", children }) {
  const Icon = tone === "error" ? TriangleAlert : Info;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`mt-5 flex gap-3 rounded-xl border p-4 text-sm ${tone === "error" ? "border-danger/40 bg-danger/10" : "border-glow/30 bg-electric/10"}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone === "error" ? "text-danger" : "text-glow"}`} aria-hidden="true" />
      <div className="text-mist">{children}</div>
    </div>
  );
}

/** Banner for ?error=<code> coming from the proxy / e-mail link route. */
export function UrlNotice({ code }) {
  if (!code) return null;
  return <Notice tone="error">{messageFor(code)}</Notice>;
}

export function LoginForm({ next, notice }) {
  const router = useRouter();
  const [formError, setFormError] = useState("");
  const { values, errors, setErrors, onChange, check, submitting, setSubmitting } = useForm({ email: "", password: "", remember: true }, validateLogin);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !check()) return;
    setSubmitting(true);
    setFormError("");
    try {
      const result = await loginAction({ email: values.email, password: values.password, remember: values.remember, next });
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        setFormError(result.message);
        toast.error(result.message);
        setSubmitting(false);
        return;
      }
      toast.success("Signed in. Redirecting…");
      router.replace(result.redirectTo);
      router.refresh();
    } catch {
      const message = messageFor("network");
      setFormError(message);
      toast.error(message);
      setSubmitting(false);
    }
  };

  return (
    <>
      <Heading title="Sign in" text="Welcome back. Sign in to continue to your workspace." />
      <UrlNotice code={notice} />
      <form noValidate onSubmit={onSubmit} className="mt-4 space-y-4" aria-busy={submitting}>
        <FormField label="Email" name="email" type="email" autoComplete="email" value={values.email} onChange={onChange} error={errors.email} required />
        <FormField as="password" label="Password" name="password" autoComplete="current-password" value={values.password} onChange={onChange} error={errors.password} required />
        <div className="flex items-center justify-between">
          <Checkbox label="Remember me" name="remember" checked={values.remember} onChange={onChange} />
          <Link href="/forgot-password" className="text-sm font-medium text-glow hover:text-aqua">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={submitting}>{submitting ? "Signing in…" : "Sign in"}</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      <p className="mt-8 text-center text-sm text-mist">
        New student? <Link href="/register" className="font-semibold text-glow hover:text-aqua">Create an account</Link>
      </p>
    </>
  );
}

export function RegisterForm({ departments = [] }) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState("");
  const { values, errors, setErrors, onChange, check, submitting, setSubmitting } = useForm(
    { fullName: "", email: "", department: "", registrationNumber: "", password: "", confirmPassword: "" },
    validateRegistration
  );

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !check()) return;
    setSubmitting(true);
    setFormError("");
    try {
      // No role field exists or is sent: the server always creates role "user".
      const result = await registerAction({ ...values });
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        setFormError(result.message);
        toast.error(result.message);
        setSubmitting(false);
        return;
      }
      if (result.status === "signed_in") {
        toast.success("Account created.");
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      toast.success("Check your email to finish registration.");
      setDone(true);
    } catch {
      const message = messageFor("network");
      setFormError(message);
      toast.error(message);
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-electric/15 text-glow ring-1 ring-glow/30">
          <MailCheck className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-mist">
          If <span className="font-semibold text-frost">{values.email.trim()}</span> can be registered, we&apos;ve sent a verification link. Verify your email, then sign in. Already have an account? Sign in or reset your password.
        </p>
        <Button href="/login" variant="secondary" className="mt-6">Go to sign in</Button>
      </div>
    );
  }

  return (
    <>
      <Heading title="Create your student account" text="Register to form a team and submit your project proposal." />
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        <FormField label="Full name" name="fullName" autoComplete="name" value={values.fullName} onChange={onChange} error={errors.fullName} required />
        <FormField label="University email" name="email" type="email" autoComplete="email" value={values.email} onChange={onChange} error={errors.email} required />
        <FormField as="select" label="Department" name="department" value={values.department} onChange={onChange} error={errors.department} required>
          <option value="" className="bg-panel">{departments.length ? "Select department" : "No departments available"}</option>
          {departments.map((d) => <option key={d.id} value={d.id} className="bg-panel">{d.name}</option>)}
        </FormField>
        <FormField label="Registration number" name="registrationNumber" autoComplete="off" value={values.registrationNumber} onChange={onChange} error={errors.registrationNumber} hint="Optional. Your university registration number." />
        <FormField as="password" label="Password" name="password" autoComplete="new-password" value={values.password} onChange={onChange} error={errors.password} hint="At least 8 characters, including a number." required />
        <FormField as="password" label="Confirm password" name="confirmPassword" autoComplete="new-password" value={values.confirmPassword} onChange={onChange} error={errors.confirmPassword} required />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>{submitting ? "Creating account…" : "Create account"}</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      <p className="mt-6 text-center text-xs leading-relaxed text-mist">Supervisor and administrator accounts are created by the FYP office.</p>
      <p className="mt-4 text-center text-sm text-mist">
        Already registered? <Link href="/login" className="font-semibold text-glow hover:text-aqua">Sign in</Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm({ notice }) {
  const [sentTo, setSentTo] = useState("");
  const [formError, setFormError] = useState("");
  const { values, errors, setErrors, onChange, check, submitting, setSubmitting } = useForm({ email: "" }, (v) => {
    const p = validateEmail(v.email);
    return p ? { email: "Enter the email linked to your account." } : {};
  });

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !check()) return;
    setSubmitting(true);
    setFormError("");
    try {
      const result = await forgotPasswordAction({ email: values.email });
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        setFormError(result.message);
        toast.error(result.message);
        setSubmitting(false);
        return;
      }
      setSentTo(values.email.trim());
    } catch {
      const message = messageFor("network");
      setFormError(message);
      toast.error(message);
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-electric/15 text-glow ring-1 ring-glow/30">
          <MailCheck className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold">Check your inbox</h1>
        <p className="mt-2 text-sm text-mist">If an account exists for <span className="font-semibold text-frost">{sentTo}</span>, a reset link has been sent to it. The link expires after a short time.</p>
        <Button href="/login" variant="secondary" className="mt-6">Back to sign in</Button>
      </div>
    );
  }

  return (
    <>
      <Heading title="Reset your password" text="Enter your account email and we'll send you a link to choose a new password." />
      <UrlNotice code={notice} />
      <form noValidate onSubmit={onSubmit} className="mt-4 space-y-4" aria-busy={submitting}>
        <FormField label="Email" name="email" type="email" autoComplete="email" value={values.email} onChange={onChange} error={errors.email} required />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>{submitting ? "Sending…" : "Send reset link"}</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      <p className="mt-6 text-center text-sm text-mist">
        Remembered it? <Link href="/login" className="font-semibold text-glow hover:text-aqua">Sign in</Link>
      </p>
    </>
  );
}

export function ResetPasswordForm() {
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState("");
  const [expired, setExpired] = useState(false);
  const { values, errors, setErrors, onChange, check, submitting, setSubmitting } = useForm({ password: "", confirmPassword: "" }, validatePasswordReset);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !check()) return;
    setSubmitting(true);
    setFormError("");
    try {
      const result = await resetPasswordAction({ password: values.password, confirmPassword: values.confirmPassword });
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        if (result.code === "link_expired" || result.code === "session_expired") setExpired(true);
        setFormError(result.message);
        toast.error(result.message);
        setSubmitting(false);
        return;
      }
      toast.success("Password updated.");
      setDone(true);
    } catch {
      const message = messageFor("network");
      setFormError(message);
      toast.error(message);
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-electric/15 text-glow ring-1 ring-glow/30">
          <CircleCheck className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold">Password updated</h1>
        <p className="mt-2 text-sm text-mist">For your security you&apos;ve been signed out everywhere. Sign in with your new password.</p>
        <Button href="/login" className="mt-6">Go to sign in</Button>
      </div>
    );
  }
  if (expired) return <ExpiredLink />;

  return (
    <>
      <Heading title="Choose a new password" text="Enter a new password for your account." />
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        <FormField as="password" label="New password" name="password" autoComplete="new-password" value={values.password} onChange={onChange} error={errors.password} hint="At least 8 characters, including a number." required />
        <FormField as="password" label="Confirm new password" name="confirmPassword" autoComplete="new-password" value={values.confirmPassword} onChange={onChange} error={errors.confirmPassword} required />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>{submitting ? "Updating…" : "Update password"}</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
    </>
  );
}

export function ExpiredLink() {
  return (
    <div className="text-center" role="alert">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/10 text-danger ring-1 ring-danger/30">
        <TriangleAlert className="h-7 w-7" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold">Link expired</h1>
      <p className="mt-2 text-sm text-mist">{messageFor("link_expired")}</p>
      <Button href="/forgot-password" className="mt-6">Request a new link</Button>
    </div>
  );
}
