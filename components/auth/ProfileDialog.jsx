"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { validateProfileUpdate } from "@/lib/auth/validation";
import { updateProfileAction } from "@/app/actions/auth";

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2 text-sm last:border-0">
      <dt className="text-mist">{label}</dt>
      <dd className="truncate text-right font-medium">{value || "—"}</dd>
    </div>
  );
}

/** Profile modal: name and phone are editable; role, status, department, e-mail and registration number are read-only. */
export function ProfileDialog({ open, onClose, user }) {
  const router = useRouter();
  const [values, setValues] = useState({ fullName: user?.name || "", phone: user?.phone || "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const found = validateProfileUpdate(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const result = await updateProfileAction(values);
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        toast.error(result.message);
      } else {
        toast.success("Profile updated.");
        router.refresh();
        onClose();
      }
    } catch {
      toast.error("We couldn't reach the server. Try again.");
    }
    setBusy(false);
  };

  return (
    <Modal open={open} onClose={onClose} title="Your profile" description="You can update your name and phone number.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormField label="Full name" name="fullName" value={values.fullName} onChange={(e) => setValues((v) => ({ ...v, fullName: e.target.value }))} error={errors.fullName} required />
        <FormField label="Phone number" name="phone" type="tel" autoComplete="tel" value={values.phone} onChange={(e) => setValues((v) => ({ ...v, phone: e.target.value }))} error={errors.phone} />
        <dl className="rounded-xl border border-line bg-deep/50 px-4 py-1">
          <Row label="Email" value={user?.email} />
          <Row label="Role" value={user?.roleLabel} />
          <Row label="Account status" value={user?.accountStatus} />
          <Row label="Department" value={user?.department} />
          {user?.role === "user" && <Row label="Registration no." value={user?.registrationNumber} />}
        </dl>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}
