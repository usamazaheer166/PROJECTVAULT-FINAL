"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/States";

/** Route-segment error boundary: a render exception shows the branded error state instead of the framework default. */
export default function RouteError({ error, reset }) {
  useEffect(() => {
    // Digest only: the message may contain server details, which Next already hides in production.
    console.error("[route-error]", error?.digest || "client");
  }, [error]);

  return (
    <main className="flex min-h-[60vh] items-center justify-center px-6 py-16">
      <ErrorState
        title="Something went wrong"
        description="An unexpected error occurred. You can try again, or return to the home page if it keeps happening."
        onRetry={reset}
        className="w-full max-w-lg"
      />
    </main>
  );
}
