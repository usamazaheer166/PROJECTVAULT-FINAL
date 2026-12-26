"use client";

import { useId, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/*
 * Dependency-free responsive SVG charts. Each chart scales with its container
 * via viewBox, animates in once, and exposes an accessible text summary.
 */

function smoothPath(points) {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const SERIES_COLORS = ["#D6A66B", "#B58B61", "#8C633E"];

export function AreaChart({ labels, series, height = 240, max, className, ariaLabel }) {
  const uid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const [hover, setHover] = useState(null);
  const W = 640;
  const H = height;
  const pad = { t: 16, r: 12, b: 28, l: 34 };
  const peak = Math.max(...series.flatMap((s) => s.data), 1);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 250, 500].find((n) => n * 4 >= peak) || Math.ceil(peak / 4);
  const top = max || step * 4;
  const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / (labels.length - 1);
  const y = (v) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(top * f));

  return (
    <div className={cn("relative", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={ariaLabel}>
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`${uid}-g${si}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={s.color || SERIES_COLORS[si]} stopOpacity={si === 0 ? 0.45 : 0.25} />
              <stop offset="100%" stopColor={s.color || SERIES_COLORS[si]} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="rgb(214 166 107 / 0.16)" strokeDasharray="3 5" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-mist text-[11px]">{t}</text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={l} x={x(i)} y={H - 6} textAnchor="middle" className="fill-mist text-[11px]">{l}</text>
        ))}
        {series.map((s, si) => {
          const pts = s.data.map((v, i) => [x(i), y(v)]);
          const line = smoothPath(pts);
          const area = `${line} L ${x(s.data.length - 1)} ${H - pad.b} L ${x(0)} ${H - pad.b} Z`;
          const color = s.color || SERIES_COLORS[si];
          return (
            <g key={s.name}>
              <motion.path d={area} fill={`url(#${uid}-g${si})`} initial={reduce ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.3 }} />
              <motion.path d={line} fill="none" stroke={color} strokeWidth={si === 0 ? 2.5 : 2} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color}99)` }} initial={reduce ? false : { pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }} />
            </g>
          );
        })}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="rgb(214 166 107 / 0.48)" />
            {series.map((s, si) => (
              <circle key={si} cx={x(hover)} cy={y(s.data[hover])} r="4.5" fill="var(--color-night)" stroke={s.color || SERIES_COLORS[si]} strokeWidth="2.5" />
            ))}
          </g>
        )}
        {labels.map((l, i) => (
          <rect key={`h-${l}`} x={x(i) - (W - pad.l - pad.r) / (labels.length - 1) / 2} y={pad.t} width={(W - pad.l - pad.r) / (labels.length - 1)} height={H - pad.t - pad.b} fill="transparent" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
        ))}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-2 rounded-lg border border-line-strong bg-night/90 px-3 py-2 text-xs shadow-glow backdrop-blur" style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 60px), calc(100% - 130px))` }}>
          <p className="mb-1 font-semibold">{labels[hover]}</p>
          {series.map((s, si) => (
            <p key={s.name} className="flex items-center gap-2 text-mist">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color || SERIES_COLORS[si] }} />
              {s.name}: <span className="font-semibold text-frost">{s.data[hover]}</span>
            </p>
          ))}
        </div>
      )}
      <ChartLegend items={series.map((s, si) => ({ label: s.name, color: s.color || SERIES_COLORS[si] }))} />
    </div>
  );
}

export function BarChart({ labels, data, height = 200, className, ariaLabel, suffix = "" }) {
  const reduce = useReducedMotion();
  const top = Math.max(...data, 1);
  return (
    <div className={cn("flex items-end gap-2 sm:gap-3", className)} style={{ height }} role="img" aria-label={ariaLabel}>
      {data.map((v, i) => (
        <div key={labels[i]} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
          <span className="text-[11px] font-semibold tabular-nums text-frost opacity-0 transition-opacity group-hover:opacity-100">{v}{suffix}</span>
          <div className="relative flex w-full max-w-8 flex-1 items-end overflow-hidden rounded-full bg-frost/[0.06]">
            <motion.div
              className="w-full rounded-full bg-gradient-to-t from-electric via-glow to-aqua shadow-[0_0_14px_rgb(214_166_107/0.45)]"
              initial={reduce ? false : { height: 0 }}
              whileInView={{ height: `${(v / top) * 100}%` }}
              style={reduce ? { height: `${(v / top) * 100}%` } : undefined}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <span className="text-[11px] text-mist">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function DonutChart({ segments, size = 180, thickness = 18, centerLabel, centerValue, className }) {
  const reduce = useReducedMotion();
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const offsets = segments.map((_, i) => segments.slice(0, i).reduce((sum, x) => sum + (x.value / total) * c, 0));
  return (
    <div className={cn("flex flex-col items-center gap-5 sm:flex-row sm:items-center xl:flex-col 2xl:flex-row", className)}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" role="img" aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(", ")}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(214 166 107 / 0.14)" strokeWidth={thickness} />
          {segments.map((s, i) => {
            const len = (s.value / total) * c;
            return (
              <motion.circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max(len - 3, 0)} ${c}`}
                strokeDashoffset={-offsets[i]}
                strokeLinecap="butt"
                initial={reduce ? false : { opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold">{centerValue}</span>
          <span className="text-xs text-mist">{centerLabel}</span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-1">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-mist">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="font-semibold tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Semicircular gauge, as in the reference dashboard's satisfaction meter. */
export function RadialGauge({ value, label, sublabel, size = 200 }) {
  const reduce = useReducedMotion();
  const r = size / 2 - 14;
  const half = Math.PI * r;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size / 2 + 24 }}>
      <svg viewBox={`0 0 ${size} ${size / 2 + 10}`} className="w-full" role="img" aria-label={`${label}: ${value}%`}>
        <defs>
          <linearGradient id="gauge-grad" x1="0" x2="1">
            <stop offset="0%" stopColor="#8C633E" />
            <stop offset="55%" stopColor="#B58B61" />
            <stop offset="100%" stopColor="#D6A66B" />
          </linearGradient>
        </defs>
        <path d={`M 14 ${size / 2} A ${r} ${r} 0 0 1 ${size - 14} ${size / 2}`} fill="none" stroke="rgb(214 166 107 / 0.16)" strokeWidth="12" strokeLinecap="round" />
        <motion.path
          d={`M 14 ${size / 2} A ${r} ${r} 0 0 1 ${size - 14} ${size / 2}`}
          fill="none"
          stroke="url(#gauge-grad)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={half}
          initial={reduce ? false : { strokeDashoffset: half }}
          whileInView={{ strokeDashoffset: half * (1 - value / 100) }}
          style={reduce ? { strokeDashoffset: half * (1 - value / 100) } : { filter: "drop-shadow(0 0 8px rgb(214 166 107 / 0.55))" }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <span className="font-display text-3xl font-semibold">{value}%</span>
        <span className="text-xs text-mist">{sublabel}</span>
      </div>
    </div>
  );
}

export function ChartLegend({ items }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-4">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-2 text-xs text-mist">
          <span className="h-2 w-4 rounded-full" style={{ background: it.color }} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}
