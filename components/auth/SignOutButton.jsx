"use client";

import { useState } from "react";
import { toast } from "sonner";
import { logoutAction } from "@/app/actions/auth";

/** Real sign-out: revokes the Supabase session, then hard-navigates so no cached protected page survives. */
export function SignOutButton({ className, children, ...props }) {
  const [busy, setBusy] = useState(false);
  const onClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await logoutAction();
      // Full reload on purpose: clears the client router cache so no protected page can be restored.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    } catch {
      toast.error("We couldn't sign you out. Please try again.");
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={onClick} disabled={busy} className={className} {...props}>
      {children}
    </button>
  );
}
