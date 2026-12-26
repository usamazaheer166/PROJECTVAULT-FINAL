import { Building2, Clock, Mail } from "lucide-react";
import { PageHero, Section } from "@/components/landing/Section";
import { ContactForm } from "@/components/landing/ContactForm";
import { Reveal } from "@/components/ui/Reveal";

export const metadata = { title: "Contact" };

const INFO = [
  { icon: Building2, title: "For departments", text: "Planning to run your FYP cycle on ProjectVault? Tell us about your department size and calendar." },
  { icon: Mail, title: "For students and supervisors", text: "Questions about accounts or access are best sent to your FYP office first." },
  { icon: Clock, title: "Response time", text: "We aim to reply within two working days." },
];

export default function ContactPage() {
  return (
    <>
      <PageHero kicker="Contact" title="Talk to the ProjectVault team" text="Send a question, a request for a department walkthrough, or feedback on the platform." />
      <Section className="pt-2">
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="space-y-4">
            {INFO.map(({ icon: I, title, text }, i) => (
              <Reveal key={title} delay={i * 0.06}>
                <div className="flex gap-4 rounded-2xl border border-line bg-deep/40 p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-electric/15 text-glow ring-1 ring-glow/25">
                    <I className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-semibold">{title}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-mist">{text}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.1}>
            <div className="surface rounded-3xl p-6 sm:p-8">
              <ContactForm />
            </div>
          </Reveal>
        </div>
      </Section>
    </>
  );
}
