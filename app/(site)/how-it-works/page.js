import { PageHero, Section } from "@/components/landing/Section";
import { FinalCta } from "@/components/landing/HomeSections";
import { LifecycleTimeline } from "@/components/landing/LifecycleTimeline";

export const metadata = { title: "How it works" };

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        kicker="How it works"
        title="The complete project lifecycle, step by step"
        text="Eleven steps take a project from student registration to a finalized grade. Each step belongs to a student, a supervisor or the FYP office."
      />
      <Section className="pt-4">
        <LifecycleTimeline />
      </Section>
      <FinalCta />
    </>
  );
}
