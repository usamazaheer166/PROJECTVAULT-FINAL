import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { PUBLIC_NAV } from "@/lib/navigation";

const GROUPS = [
  { title: "Product", links: PUBLIC_NAV.slice(1) },
  { title: "Account", links: [{ label: "Sign in", href: "/login" }, { label: "Create student account", href: "/register" }, { label: "Reset password", href: "/forgot-password" }] },
  { title: "Portals", links: [{ label: "Student portal", href: "/student/dashboard" }, { label: "Supervisor portal", href: "/supervisor/dashboard" }, { label: "Administrator portal", href: "/admin/dashboard" }] },
];

export function Footer() {
  return (
    <footer className="relative border-t border-line bg-deep/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-8">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-mist">
            One platform for university final-year projects: proposals, teams, supervision, milestones, submissions, feedback, and evaluations.
          </p>
        </div>
        {GROUPS.map((g) => (
          <div key={g.title}>
            <h2 className="text-sm font-semibold">{g.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-mist transition-colors hover:text-aqua">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-mist/85 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getUTCFullYear()} ProjectVault. University Final Year Project Management Platform.</p>
          <p>Midnight Indigo Edition · Role-secured with Supabase Row Level Security</p>
        </div>
      </div>
    </footer>
  );
}
