import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/utils";

export function Section({ children, className, id }) {
  return (
    <section id={id} className={cn("relative px-4 py-20 sm:px-6 sm:py-24 lg:px-8", className)}>
      <div className="mx-auto max-w-7xl">{children}</div>
    </section>
  );
}

export function SectionHeading({ kicker, title, text, align = "left", className }) {
  return (
    <Reveal className={cn("mb-12 max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {kicker && <p className="mb-3 text-sm font-semibold text-aqua">{kicker}</p>}
      <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-base leading-relaxed text-mist">{text}</p>}
    </Reveal>
  );
}

/** Compact page hero for inner marketing pages. */
export function PageHero({ kicker, title, text, children }) {
  return (
    <section className="relative px-4 pb-14 pt-16 sm:px-6 sm:pt-24 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <Reveal className="max-w-3xl">
          {kicker && <p className="mb-4 inline-flex rounded-full border border-glow/30 bg-electric/10 px-3 py-1 text-xs font-semibold text-glow">{kicker}</p>}
          <h1 className="text-4xl font-semibold leading-[1.08] sm:text-5xl lg:text-[56px]">{title}</h1>
          {text && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-mist">{text}</p>}
          {children}
        </Reveal>
      </div>
    </section>
  );
}
