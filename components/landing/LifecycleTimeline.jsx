"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { LIFECYCLE } from "@/lib/site-content";
import { cn } from "@/lib/utils";

const ACTOR_STYLE = {
  Student: "bg-electric/15 text-glow ring-glow/30",
  Admin: "bg-white/5 text-frost ring-white/15",
  Supervisor: "bg-aqua/12 text-aqua ring-aqua/30",
};

/** Vertical lifecycle timeline; the glowing line fills as the user scrolls. */
export function LifecycleTimeline() {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 70%", "end 60%"] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  return (
    <div ref={ref} className="relative mx-auto max-w-4xl">
      <div aria-hidden="true" className="absolute bottom-0 left-6 top-0 w-px bg-line md:left-1/2" />
      <motion.div aria-hidden="true" style={{ scaleY: reduce ? 1 : scaleY }} className="absolute bottom-0 left-6 top-0 w-px origin-top bg-gradient-to-b from-electric via-glow to-aqua shadow-[0_0_12px_#D6A66B] md:left-1/2" />
      <ol className="space-y-10">
        {LIFECYCLE.map((step, i) => {
          const right = i % 2 === 1;
          return (
            <li key={step.title} className="relative grid grid-cols-[48px_minmax(0,1fr)] gap-5 md:grid-cols-[1fr_48px_1fr] md:gap-8">
              <div className={cn("hidden md:block", right ? "md:order-1" : "md:order-3")} />
              <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-glow/40 bg-panel text-glow shadow-[0_0_24px_-6px_rgb(214_166_107/0.60)] md:order-2">
                <Icon name={step.icon} className="h-5 w-5" />
              </span>
              <Reveal className={cn(right ? "md:order-3" : "md:order-1 md:text-right")} y={14}>
                <div className="surface rounded-2xl p-5">
                  <div className={cn("flex items-center gap-2", !right && "md:justify-end")}>
                    <span className="font-display text-xs font-semibold text-mist">Step {i + 1}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", ACTOR_STYLE[step.actor])}>{step.actor}</span>
                  </div>
                  <h3 className="mt-2 font-display text-lg font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-mist">{step.text}</p>
                </div>
              </Reveal>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
