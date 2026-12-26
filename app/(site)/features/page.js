import { Check } from "lucide-react";
import { PageHero, Section } from "@/components/landing/Section";
import { FinalCta } from "@/components/landing/HomeSections";
import { TiltCard } from "@/components/effects/TiltCard";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { FEATURES } from "@/lib/site-content";

export const metadata = { title: "Features" };

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        kicker="Features"
        title="Eight modules that cover the whole project year"
        text="Each module handles one part of the final-year process, and all of them write to the same project record."
      />
      <Section className="pt-4">
        <div className="grid gap-5 md:grid-cols-2">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 2) * 0.08}>
              <TiltCard as="article" className="flex h-full flex-col gap-5 p-6 sm:flex-row sm:p-7" max={4}>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D6A66B] via-[#B58B61] to-[#7E5735] text-[#211C18] shadow-[0_10px_26px_-6px_rgb(181_139_97/0.65)]">
                  <Icon name={f.icon} className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-mist">Module {i + 1} of 8</p>
                  <h2 className="mt-1 text-xl font-semibold">{f.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-mist">{f.summary}</p>
                  <ul className="mt-4 space-y-2">
                    {f.points.map((p) => (
                      <li key={p} className="flex items-center gap-2.5 text-sm">
                        <Check className="h-4 w-4 shrink-0 text-aqua" aria-hidden="true" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </Section>
      <FinalCta />
    </>
  );
}
