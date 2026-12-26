import { cn } from "@/lib/utils";

// Deterministic particle layout (no Math.random, so server and client match).
const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  top: 40 + ((i * 53) % 55),
  size: 2 + (i % 3),
  duration: 9 + (i % 5) * 2,
  delay: (i * 0.9) % 8,
}));

/**
 * Layered ambient backdrop: gradient mesh orbs, a drifting grid, radial light
 * and a few rising particles. Pure CSS animation; particles hide on small
 * screens and everything stops under prefers-reduced-motion.
 */
export function AmbientBackground({ className, grid = true, particles = true, intensity = "normal" }) {
  const strong = intensity === "strong";
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgb(214_166_107/0.24),transparent_62%)]" />
      <div
        className={cn(
          "animate-orb absolute -left-[10%] top-[8%] h-[42rem] w-[42rem] rounded-full blur-3xl",
          strong ? "bg-electric/24" : "bg-electric/14"
        )}
      />
      <div
        className="animate-orb absolute -right-[12%] top-[30%] h-[34rem] w-[34rem] rounded-full bg-aqua/10 blur-3xl"
        style={{ animationDelay: "-6s", animationDuration: "20s" }}
      />
      <div className="absolute bottom-[-20%] left-1/3 h-[30rem] w-[30rem] rounded-full bg-glow/12 blur-3xl" />
      {grid && (
        <div className="grid-lines animate-grid-drift absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_30%,#000_30%,transparent_75%)]" />
      )}
      {particles && (
        <div className="absolute inset-0 hidden md:block">
          {PARTICLES.map((p, i) => (
            <span
              key={i}
              className="animate-particle absolute rounded-full bg-glow/75 shadow-[0_0_8px_rgb(214_166_107/0.75)]"
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: p.size,
                height: p.size,
                animationDuration: `${p.duration}s`,
                animationDelay: `-${p.delay}s`,
              }}
            />
          ))}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-night" />
    </div>
  );
}
