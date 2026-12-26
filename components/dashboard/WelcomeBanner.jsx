"use client";

import { useViewer } from "@/components/auth/ViewerContext";
import { Avatar } from "@/components/ui/Avatar";

/** Reference-inspired hero panel: greeting, profile summary and a glowing orb. */
export function WelcomeBanner({ name: sampleName, subtitle, details = [], children }) {
  const viewer = useViewer();
  const name = viewer?.name || sampleName; // real signed-in user wins over sample data
  return (
    <section className="surface-strong relative min-w-0 overflow-hidden rounded-3xl p-6 sm:p-7">
      <div aria-hidden="true" className="absolute -right-10 -top-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgb(214_166_107/0.38),rgb(181_139_97/0.18)_48%,transparent_72%)] blur-2xl" />
      <div aria-hidden="true" className="grid-lines absolute inset-0 opacity-50 [mask-image:linear-gradient(to_left,#000,transparent_70%)]" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
        <Avatar name={name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-mist">Welcome back,</p>
          <h1 className="text-2xl font-semibold sm:text-3xl">{name}</h1>
          <p className="mt-1 text-sm text-mist">{subtitle}</p>
          {details.length > 0 && (
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {details.map((d) => (
                <div key={d.label} className="flex gap-1.5">
                  <dt className="text-mist">{d.label}:</dt>
                  <dd className="font-medium">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {children && <div className="relative">{children}</div>}
      </div>
    </section>
  );
}
