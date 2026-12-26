import Link from "next/link";
import { cn } from "@/lib/utils";

/** ProjectVault mark: a stacked-vault glyph in Sandstone Caramel & Champagne Gold, plus wordmark. */
export function LogoMark({ className }) {
  return (
    <span
      className={cn(
        "relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#D6A66B] via-[#B58B61] to-[#7A5434] shadow-[0_6px_22px_-4px_rgb(181_139_97/0.65)] ring-1 ring-[#FAF7F2]/25",
        className
      )}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#211C18]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3.5" y="4" width="17" height="16" rx="3" />
        <circle cx="12" cy="12" r="3.2" />
        <path d="M12 8.8V7M12 17v-1.8M15.2 12H17M7 12h1.8" />
      </svg>
    </span>
  );
}

export function Logo({ href = "/", className, compact = false }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 rounded-lg font-display text-lg font-semibold tracking-tight text-frost", className)}
      aria-label="ProjectVault home"
    >
      <LogoMark />
      {!compact && <span>ProjectVault</span>}
    </Link>
  );
}