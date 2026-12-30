'use client';

import React from 'react';

export type WeddingKpiTone = 'teal' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';

export const WEDDING_KPI_TONE_FILL: Record<WeddingKpiTone, string> = {
  teal: 'bg-teal-600 dark:bg-teal-400',
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  slate: 'bg-slate-400 dark:bg-zinc-500',
};

export const WEDDING_KPI_TONE_STROKE: Record<WeddingKpiTone, string> = {
  teal: 'stroke-teal-600 dark:stroke-teal-400',
  emerald: 'stroke-emerald-600 dark:stroke-emerald-400',
  amber: 'stroke-amber-500 dark:stroke-amber-400',
  rose: 'stroke-rose-500 dark:stroke-rose-400',
  sky: 'stroke-sky-500 dark:stroke-sky-400',
  slate: 'stroke-slate-400 dark:stroke-zinc-500',
};

export const WEDDING_KPI_TONE_DOT: Record<WeddingKpiTone, string> = {
  teal: 'bg-teal-600 dark:bg-teal-400',
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  slate: 'bg-slate-400 dark:bg-zinc-500',
};

export const WEDDING_KPI_TONE_ACTIVE_CHIP: Record<WeddingKpiTone, string> = {
  teal: 'bg-teal-600/14 text-teal-900 dark:text-teal-200 ring-1 ring-teal-500/45',
  emerald: 'bg-emerald-600/14 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500/45',
  amber: 'bg-amber-500/16 text-amber-950 dark:text-amber-200 ring-1 ring-amber-500/45',
  rose: 'bg-rose-500/14 text-rose-900 dark:text-rose-200 ring-1 ring-rose-500/45',
  sky: 'bg-sky-500/14 text-sky-900 dark:text-sky-200 ring-1 ring-sky-500/45',
  slate: 'bg-slate-900/10 dark:bg-white/15 text-slate-900 dark:text-white ring-1 ring-slate-400/45',
};

export function clampPct(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)));
}

/**
 * Restrained Apple-grade inline SVG progress ring (`0–100%`, `NaN`-safe).
 */
export const WeddingOccupancyRing: React.FC<{
  pct: number;
  tone?: WeddingKpiTone;
  sizePx?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ pct, tone = 'teal', sizePx = 40, strokeWidth = 4, label }) => {
  const safePct = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  const r = (sizePx - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - safePct / 100);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: sizePx, height: sizePx }}
      aria-label={label || `${safePct}%`}
    >
      <svg
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${sizePx} ${sizePx}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={sizePx / 2}
          cy={sizePx / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200/90 dark:stroke-white/[0.10]"
        />
        <circle
          cx={sizePx / 2}
          cy={sizePx / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className={`${WEDDING_KPI_TONE_STROKE[tone]} transition-[stroke-dashoffset] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none`}
        />
      </svg>
      <span className="absolute text-[9.5px] font-bold tabular-nums text-slate-900 dark:text-white leading-none">
        {safePct}%
      </span>
    </div>
  );
};
