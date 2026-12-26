import Link from "next/link";
import { ArrowUpRight, Check, Database, Layers, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { Section, SectionHeading } from "@/components/landing/Section";
import { DashboardPreview } from "@/components/landing/DashboardPreview";
import { ContactForm } from "@/components/landing/ContactForm";
import { CursorGlow } from "@/components/effects/CursorGlow";
import { TiltCard } from "@/components/effects/TiltCard";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { Reveal, Stagger, StaggerItem } from "@/components/ui/Reveal";
import { BENEFITS, FEATURES, LIFECYCLE, ROLES } from "@/lib/site-content";

export function Hero() {
  return (
    <section className="relative px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8">
      <CursorGlow />
      <div className="relative mx-auto max-w-7xl">
        <Reveal className="max-w-4xl">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-glow/35 bg-electric/12 py-1 pl-1 pr-3.5 text-xs font-medium text-glow">
            <span className="inline-flex items-center gap-1 rounded-full bg-electric px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <Sparkles className="h-3 w-3" aria-hidden="true" /> FYP Platform
            </span>
            Built for university students, faculty supervisors &amp; FYP offices
          </p>
          <h1 className="text-[40px] font-semibold leading-[1.04] sm:text-6xl lg:text-[72px]">
            <span className="text-gradient">Manage Your Final Year Project. From Idea to Completion.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-mist">
            ProjectVault connects students, supervisors, and university administrators in one intelligent SaaS platform to manage proposals, teams, milestones, submissions, feedback, and final evaluations.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Button href="/register" size="lg" magnetic>Create student account</Button>
            <Button href="/how-it-works" size="lg" variant="secondary">Explore lifecycle</Button>
            <Button href="/login" size="lg" variant="ghost">Sign in to portal</Button>
          </div>
        </Reveal>
        <Reveal delay={0.15} className="mt-16">
          <DashboardPreview />
        </Reveal>
      </div>
    </section>
  );
}

export function ProductIntroduction() {
  const pillars = [
    { icon: Layers, title: "Unified academic lifecycle", text: "Every team, proposal revision, milestone weight, submission version, feedback thread, and rubric mark lives in one structured record." },
    { icon: ShieldCheck, title: "Enforced role governance", text: "Three canonical database roles — Student, Supervisor, and Administrator — protected by server-side guards and PostgreSQL Row Level Security." },
    { icon: Lock, title: "Private academic storage", text: "Proposal PDFs and milestone deliverables stay inside private buckets delivered exclusively through short-lived, verified signed URLs." },
  ];
  return (
    <Section className="border-t border-line">
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
        <Reveal>
          <Badge tone="violet" dot>Introducing ProjectVault</Badge>
          <h2 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">
            Purpose-built software for university Final Year Project administration
          </h2>
          <p className="mt-4 text-base leading-relaxed text-mist">
            Final-year capstones span two semesters, dozens of faculty supervisors, and hundreds of deliverables. ProjectVault replaces scattered email chains, spreadsheets, and shared folders with a single auditable platform engineered for academic rigor.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button href="/about" variant="outline">Read our architecture</Button>
            <Button href="/features" variant="ghost">Inspect all capabilities <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Button>
          </div>
        </Reveal>
        <Stagger className="space-y-4">
          {pillars.map((p) => (
            <StaggerItem key={p.title}>
              <div className="surface flex gap-4 rounded-2xl p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-electric/15 text-glow ring-1 ring-glow/30">
                  <p.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-semibold">{p.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-mist">{p.text}</p>
                </div>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </Section>
  );
}

export function FeatureOverview() {
  return (
    <Section className="border-t border-line">
      <SectionHeading kicker="Core features" title="Everything a final-year project needs, in one record" text="Eight connected modules replace the email threads, spreadsheets and shared drives most departments rely on today." />
      <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <StaggerItem key={f.title}>
            <TiltCard className="h-full p-5">
              <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-electric/15 text-glow ring-1 ring-glow/25">
                <Icon name={f.icon} className="h-5 w-5" />
              </span>
              <h3 className="font-display text-[15px] font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mist">{f.summary}</p>
            </TiltCard>
          </StaggerItem>
        ))}
      </Stagger>
      <Reveal className="mt-8">
        <Link href="/features" className="inline-flex items-center gap-1.5 text-sm font-semibold text-glow hover:text-aqua">
          Explore all features <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Reveal>
    </Section>
  );
}

const WORKFLOW_STEPS = {
  student: ["Register with department & reg. no.", "Form a team (up to 4 members)", "Submit & revise proposal PDFs", "Upload versioned milestone work & view released marks"],
  supervisor: ["Review assigned team proposals", "Plan weighted milestones (≤100%)", "Evaluate submissions & send structured feedback", "Record rubric scores & release final grades"],
  admin: ["Manage departments & academic sessions", "Invite supervisors & tune supervision capacities", "Assign or reassign supervisors with live load bars", "Monitor delayed projects, evaluations & contact inbox"],
};

export function RolesSection() {
  return (
    <Section className="border-y border-line bg-deep/40">
      <SectionHeading kicker="Role workflows" title="Dedicated portals for Students, Supervisors, and Admins" text="Each role has a purpose-built workspace, permissions boundary, and step-by-step workflow." />
      <div className="grid gap-5 lg:grid-cols-3">
        {ROLES.map((r, i) => (
          <Reveal key={r.key} delay={i * 0.08}>
            <TiltCard className="flex h-full flex-col p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#D6A66B] via-[#B58B61] to-[#7E5735] text-[#211C18] shadow-[0_8px_22px_-4px_rgb(181_139_97/0.65)]">
                    <Icon name={r.icon} className="h-5 w-5" />
                  </span>
                  <h3 className="text-lg font-semibold">{r.name}</h3>
                </div>
                <Badge tone={r.key === "supervisor" ? "cyan" : "violet"}>{r.key === "admin" ? "Admin" : r.key === "supervisor" ? "Faculty" : "Student"}</Badge>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-mist">{r.text}</p>
              <ol className="mt-5 space-y-2.5">
                {(WORKFLOW_STEPS[r.key] || r.items).map((it, idx) => (
                  <li key={it} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-electric/15 text-[11px] font-semibold text-glow">{idx + 1}</span>
                    <span>{it}</span>
                  </li>
                ))}
              </ol>
              <Link href={`/${r.key}/dashboard`} className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-glow hover:text-aqua">
                Open {r.key === "admin" ? "admin" : r.key} portal <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </TiltCard>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

const WORKFLOW_PICK = [0, 2, 4, 7, 10];

export function WorkflowPreview() {
  const steps = WORKFLOW_PICK.map((i) => ({ ...LIFECYCLE[i], n: i + 1 }));
  return (
    <Section>
      <SectionHeading kicker="Project lifecycle" title="From proposal to grade, in eleven tracked steps" text="Here are the key checkpoints. Every step has an owner, a status and a date." />
      <div className="relative">
        <div aria-hidden="true" className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-electric/0 via-glow/55 to-aqua/0 lg:block" />
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 0.08} className="relative">
              <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-glow/40 bg-panel text-glow shadow-[0_0_24px_-6px_rgb(214_166_107/0.60)]">
                <Icon name={s.icon} className="h-5 w-5" />
              </span>
              <p className="mt-4 text-xs font-semibold text-aqua">Step {s.n} · {s.actor}</p>
              <h3 className="mt-1 font-display text-base font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-mist">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
      <Reveal className="mt-10">
        <Button href="/how-it-works" variant="outline">View all 11 lifecycle steps</Button>
      </Reveal>
    </Section>
  );
}

export function PlatformStatsSection({ stats }) {
  const available = Boolean(stats?.available && stats?.counts);
  const c = stats?.counts;
  return (
    <Section className="border-y border-line bg-deep/40">
      <SectionHeading
        kicker="Live platform status"
        title={available ? "Real-time workspace metrics" : "Real database telemetry, zero fabricated numbers"}
        text={
          available
            ? `Aggregated directly from the connected Supabase PostgreSQL instance${c.currentSession ? ` · Current session: ${c.currentSession}` : ""}.`
            : "ProjectVault never displays fake testimonials or fabricated usage statistics. Connect your Supabase project to surface live department, project, and user totals here."
        }
      />
      {available ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Active departments", value: c.departments, hint: "Configured in Supabase" },
            { label: "Tracked projects", value: c.projects, hint: "Proposals & active capstones" },
            { label: "Active students", value: c.students, hint: "Verified student accounts" },
            { label: "Faculty supervisors", value: c.supervisors, hint: "Active supervising faculty" },
          ].map((item) => (
            <div key={item.label} className="surface rounded-2xl p-6">
              <p className="text-xs font-medium text-mist">{item.label}</p>
              <p className="mt-2 font-display text-4xl font-semibold tabular-nums text-gradient">
                <AnimatedCounter value={item.value} />
              </p>
              <p className="mt-2 text-xs text-mist">{item.hint}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="surface flex flex-col items-start justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-electric/15 text-glow ring-1 ring-glow/30">
              <Database className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-base font-semibold">Live statistics activate on database connection</p>
              <p className="mt-1 text-sm text-mist">
                Once your Supabase environment variables are configured and migrations 001–038 are applied, real aggregate counts appear automatically.
              </p>
            </div>
          </div>
          <Badge tone="cyan" dot>Supabase Ready</Badge>
        </div>
      )}
    </Section>
  );
}

export function BenefitsSection() {
  return (
    <Section>
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <SectionHeading className="mb-0" kicker="Why departments switch" title="Less chasing. More supervising." text="ProjectVault gives the whole department one source of truth for final-year work, so time goes into the projects rather than tracking them." />
        <div className="grid gap-4 sm:grid-cols-2">
          {BENEFITS.map((b, i) => (
            <Reveal key={b.title} delay={i * 0.06}>
              <div className="surface h-full rounded-2xl p-5">
                <Icon name={b.icon} className="h-5 w-5 text-aqua" />
                <h3 className="mt-4 font-display text-base font-semibold">{b.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-mist">{b.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  );
}

export function LandingContactSection() {
  return (
    <Section id="contact" className="border-t border-line bg-deep/35">
      <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <Reveal>
          <Badge tone="cyan" dot>Department onboarding</Badge>
          <h2 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">Get in touch with the FYP team</h2>
          <p className="mt-3 text-sm leading-relaxed text-mist">
            Questions about setting up departments, academic sessions, or deploying ProjectVault for your faculty? Send a message directly to the administrator inbox.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-mist">
            <li className="flex items-center gap-2.5"><Check className="h-4 w-4 text-aqua" aria-hidden="true" /> Stored securely in PostgreSQL (`contact_messages`)</li>
            <li className="flex items-center gap-2.5"><Check className="h-4 w-4 text-aqua" aria-hidden="true" /> Visible exclusively to authenticated administrators</li>
            <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 text-glow" aria-hidden="true" /> Protected by origin checks and IP rate limiting</li>
          </ul>
        </Reveal>
        <Reveal delay={0.08} className="surface rounded-3xl p-6 sm:p-8">
          <ContactForm />
        </Reveal>
      </div>
    </Section>
  );
}

export function FinalCta() {
  return (
    <Section className="pb-28">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl border border-glow/35 bg-gradient-to-br from-electric/30 via-raised to-deep px-6 py-14 text-center sm:px-12 sm:py-20">
          <CursorGlow size={420} />
          <div aria-hidden="true" className="grid-lines absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,#000,transparent_70%)]" />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold leading-tight sm:text-[44px]">Start your final-year project on solid ground</h2>
            <p className="mx-auto mt-4 max-w-xl text-mist">Create a student account, form your team, and submit your first proposal in minutes.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button href="/register" size="lg" magnetic>Create student account</Button>
              <Button href="/contact" size="lg" variant="secondary">Talk to us about your department</Button>
            </div>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
