"use client";

import { useState } from "react";
import { CircleCheck, Send } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";
import { EMAIL_PATTERN } from "@/lib/utils";

const EMPTY = { name: "", email: "", institution: "", subject: "", message: "" };

function validate(v) {
  const e = {};
  if (v.name.trim().length < 2) e.name = "Enter your full name.";
  if (!EMAIL_PATTERN.test(v.email.trim())) e.email = "Enter a valid email address.";
  if (!v.institution.trim()) e.institution = "Enter your university or department.";
  if (v.subject.trim().length < 3) e.subject = "Add a short subject.";
  if (v.message.trim().length < 20) e.message = "Tell us a little more (at least 20 characters).";
  return e;
}

/**
 * Contact form. Real flow: POST /api/contact (same-origin, validated, rate-limited per IP) stores the message in
 * contact_messages (migration 038). The "sent" state is shown ONLY after the server confirmed the save.
 */
export function ContactForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/contact", { name: values.name.trim(), email: values.email.trim(), institution: values.institution.trim(), subject: values.subject.trim(), message: values.message.trim() });
      setDone(true);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors((er) => ({ ...er, ...fe }));
      toast.error(error.status === 429 ? "Too many messages from this connection. Please try again in a few minutes." : error.message || "Your message could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="flex flex-col items-center py-10 text-center" role="status">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-aqua/15 text-aqua ring-1 ring-aqua/30">
          <CircleCheck className="h-7 w-7" aria-hidden="true" />
        </span>
        <h2 className="mt-5 text-xl font-semibold">Message sent</h2>
        <p className="mt-2 max-w-sm text-sm text-mist">
          Thank you. We have received your message and will reply to the email address you provided.
        </p>
        <Button variant="secondary" className="mt-6" onClick={() => { setValues(EMPTY); setDone(false); }}>
          Write another message
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" name="name" value={values.name} onChange={onChange} error={errors.name} autoComplete="name" required />
        <FormField label="Email" name="email" type="email" value={values.email} onChange={onChange} error={errors.email} autoComplete="email" required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Institution" name="institution" value={values.institution} onChange={onChange} error={errors.institution} autoComplete="organization" required />
        <FormField label="Subject" name="subject" value={values.subject} onChange={onChange} error={errors.subject} required />
      </div>
      <FormField as="textarea" label="Message" name="message" rows={5} value={values.message} onChange={onChange} error={errors.message} required />
      <Button type="submit" size="lg" className="w-full sm:w-auto" magnetic disabled={busy}>
        <Send className="h-4 w-4" aria-hidden="true" /> {busy ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
