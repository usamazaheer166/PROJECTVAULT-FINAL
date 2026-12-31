import Image from "next/image";
import { Check } from "lucide-react";
import { PageHero, Section, SectionHeading } from "@/components/landing/Section";
import { BenefitsSection, FinalCta, RolesSection } from "@/components/landing/HomeSections";
import { TiltCard } from "@/components/effects/TiltCard";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { OBJECTIVES, PROBLEMS } from "@/lib/site-content";

export const metadata = { title: "About" };

export default function AboutPage() {
  return (
    <>
      <PageHero
        kicker="About ProjectVault"
        title="A shared home for every final-year project in the department"
        text="ProjectVault is a project management platform for university final-year projects. It gives students, supervisors and the FYP office one place to propose, plan, submit, review and evaluate capstone work."
      />

      <Section className="pt-6">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <SectionHeading
            className="mb-0"
            kicker="Problem statement"
            title="Final-year projects are managed with tools built for something else"
            text="In most departments, a single project touches email, messaging groups, shared drives and spreadsheets. Each tool holds part of the story, and nobody holds all of it. Students lose track of feedback, supervisors re-ask for files, and coordinators find out about delays too late."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {PROBLEMS.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.06}>
                <div className="h-full rounded-2xl border border-danger/20 bg-gradient-to-br from-danger/[0.06] to-transparent p-5">
                  <Icon name={p.icon} className="h-5 w-5 text-danger" />
                  <h3 className="mt-4 font-display text-base font-semibold">{p.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-mist">{p.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </Section>

      <Section className="border-t border-line">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <p className="mb-3 text-sm font-semibold text-aqua">Proposed solution</p>
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">One structured record, from idea to grade</h2>
            <p className="mt-4 leading-relaxed text-mist">
              Each project in ProjectVault carries its proposal, team, supervisor, milestones, documents, feedback and evaluation together. Every action has an owner and a date, so the whole department can see where a project stands without asking.
            </p>
            <p className="mt-4 leading-relaxed text-mist">
              Role-based workspaces keep it simple: students see their project, supervisors see their review queue, and the FYP office sees the full picture.
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <TiltCard className="p-6 sm:p-8">
              <h3 className="font-display text-lg font-semibold">Main objectives</h3>
              <ol className="mt-5 space-y-4">
                {OBJECTIVES.map((o, i) => (
                  <li key={o} className="flex gap-4">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-electric/20 font-display text-xs font-semibold text-glow ring-1 ring-glow/30">{i + 1}</span>
                    <span className="text-sm leading-relaxed text-frost/90">{o}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-6 flex items-center gap-2 border-t border-line pt-5 text-sm text-mist">
                <Check className="h-4 w-4 text-aqua" aria-hidden="true" /> Designed around a two-semester capstone calendar.
              </p>
            </TiltCard>
          </Reveal>
        </div>
      </Section>

      <Section className="border-t border-line">
        <SectionHeading
          kicker="Interface showcase"
          title="Crafted in Deep Ocean Dark and Clean Ocean Mist Light themes"
          text="Every portal is responsive across desktop, tablet, and mobile viewports, powered by Next.js App Router and optimized with next/image."
        />
        <div className="grid gap-6 lg:grid-cols-2">
          <Reveal>
            <div className="surface overflow-hidden rounded-2xl p-2">
              <Image
                src="/screenshots/landing-dark.png"
                alt="ProjectVault Deep Ocean dark theme landing page"
                width={1440}
                height={900}
                className="h-auto w-full rounded-xl border border-line"
                priority
              />
              <p className="px-3 py-2.5 text-xs text-mist">Deep Ocean Dark — Deep Teal, Ocean Surfaces &amp; Aqua Accents</p>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="surface overflow-hidden rounded-2xl p-2">
              <Image
                src="/screenshots/landing-light.png"
                alt="ProjectVault Deep Ocean light theme landing page"
                width={1440}
                height={900}
                className="h-auto w-full rounded-xl border border-line"
              />
              <p className="px-3 py-2.5 text-xs text-mist">Deep Ocean Light — Ocean Mist, Pure White Cards &amp; Ocean Teal</p>
            </div>
          </Reveal>
        </div>
      </Section>

      <BenefitsSection />
      <RolesSection />
      <FinalCta />
    </>
  );
}
