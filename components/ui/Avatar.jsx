import { cn, initials } from "@/lib/utils";

const HUES = ["from-[#B58B61] to-[#D6A66B]", "from-[#7E5735] to-[#B58B61]", "from-[#5A4232] to-[#C89B6B]", "from-[#8C633E] to-[#E4BE8A]"];

export function Avatar({ name = "", size = "md", className }) {
  const hue = HUES[name.length % HUES.length];
  const dims = size === "sm" ? "h-8 w-8 text-[11px]" : size === "lg" ? "h-14 w-14 text-base" : "h-10 w-10 text-xs";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white ring-2 ring-night", hue, dims, className)} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ names = [], max = 4 }) {
  return (
    <div className="flex -space-x-2">
      {names.slice(0, max).map((n) => (
        <Avatar key={n} name={n} size="sm" />
      ))}
      {names.length > max && <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-[11px] font-semibold text-mist ring-2 ring-night">+{names.length - max}</span>}
    </div>
  );
}
