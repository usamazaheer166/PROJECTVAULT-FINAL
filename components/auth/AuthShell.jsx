import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeProvider";
import { AmbientBackground } from "@/components/effects/AmbientBackground";
import { CursorGlow } from "@/components/effects/CursorGlow";

const POINTS = ["Proposals, teams and milestones in one record", "Feedback tied to every submission", "Clear progress for you and your supervisor"];

export function AuthShell({ children }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-deep lg:flex lg:flex-col lg:justify-between lg:p-12">
        <AmbientBackground intensity="strong" />
        <CursorGlow />
        <div className="relative"><Logo /></div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-semibold leading-tight"><span className="text-gradient">Your final-year project, organized from day one.</span></h2>
          <ul className="mt-8 space-y-3.5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-mist">
                <CircleCheck className="h-5 w-5 shrink-0 text-aqua" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-mist/70">Secure sign-in powered by Supabase Auth.</p>
      </aside>
      <main id="main" className="relative flex flex-col px-4 py-8 sm:px-8">
        <div className="flex items-center justify-between lg:justify-end">
          <span className="lg:hidden"><Logo /></span>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/" className="text-sm text-mist hover:text-frost">Back to site</Link>
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
