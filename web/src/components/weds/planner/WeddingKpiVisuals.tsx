'use client';

import React from 'react';
import { Car, KeyRound, Plane } from 'lucide-react';

export type WeddingKpiTone = 'teal' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';

const TONE_FILL: Record<WeddingKpiTone, string> = {
  teal: 'bg-teal-600 dark:bg-teal-400',
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  slate: 'bg-slate-400 dark:bg-zinc-500',
};

const TONE_STROKE: Record<WeddingKpiTone, string> = {
  teal: 'stroke-teal-600 dark:stroke-teal-400',
  emerald: 'stroke-emerald-600 dark:stroke-emerald-400',
  amber: 'stroke-amber-500 dark:stroke-amber-400',
  rose: 'stroke-rose-500 dark:stroke-rose-400',
  sky: 'stroke-sky-500 dark:stroke-sky-400',
  slate: 'stroke-slate-400 dark:stroke-zinc-500',
};

const TONE_DOT: Record<WeddingKpiTone, string> = {
  teal: 'bg-teal-600 dark:bg-teal-400',
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  slate: 'bg-slate-400 dark:bg-zinc-500',
};

const TONE_ACTIVE_CHIP: Record<WeddingKpiTone, string> = {
  teal: 'bg-teal-600/14 text-teal-900 dark:text-teal-200 ring-1 ring-teal-500/40',
  emerald: 'bg-emerald-600/14 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500/40',
  amber: 'bg-amber-500/16 text-amber-950 dark:text-amber-200 ring-1 ring-amber-500/40',
  rose: 'bg-rose-500/14 text-rose-900 dark:text-rose-200 ring-1 ring-rose-500/40',
  sky: 'bg-sky-500/14 text-sky-900 dark:text-sky-200 ring-1 ring-sky-500/40',
  slate: 'bg-slate-900/10 dark:bg-white/15 text-slate-900 dark:text-white ring-1 ring-slate-400/40',
};

export function clampPct(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)));
}

export interface ClickableKpiSegment {
  id: string;
  label: string;
  count: number;
  tone: WeddingKpiTone;
  isActive?: boolean;
  onSelect: () => void;
}

/**
 * Proportional horizontal track + crisp clickable legend chips.
 * Avoids invalid nested buttons when placed inside a non-button `SalonKpiCard`.
 */
export const WeddingClickableSegmentBar: React.FC<{
  segments: ClickableKpiSegment[];
  total: number;
  ariaLabel: string;
}> = ({ segments, total, ariaLabel }) => {
  const safeTotal = total > 0 && Number.isFinite(total) ? total : 0;

  return (
    <div className="space-y-1.5 w-full min-w-0" role="group" aria-label={ariaLabel}>
      <div className="flex h-2 w-full rounded-full overflow-hidden bg-slate-200/85 dark:bg-white/[0.08] gap-[1px]">
        {safeTotal === 0 ? (
          <div className="h-full w-full bg-slate-200/60 dark:bg-white/[0.06]" />
        ) : (
          segments.map((seg) => {
            if (seg.count <= 0) return null;
            const rawPct = (seg.count / safeTotal) * 100;
            const pct = Math.max(3, Math.min(100, rawPct));
            const labelPct = clampPct(seg.count, safeTotal);
            return (
              <button
                key={seg.id}
                type="button"
                onClick={seg.onSelect}
                aria-label={`${seg.label}: ${seg.count} (${labelPct}%)`}
                aria-pressed={Boolean(seg.isActive)}
                title={`${seg.label}: ${seg.count} (${labelPct}%)`}
                data-tahoe-tooltip={`${seg.label}: ${seg.count} (${labelPct}%)`}
                style={{ width: `${pct}%` }}
                className={`h-full transition-[opacity,filter] duration-200 ease-out motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900/50 dark:focus-visible:ring-white/60 hover:brightness-110 ${
                  TONE_FILL[seg.tone]
                } ${seg.isActive ? 'opacity-100' : 'opacity-85 hover:opacity-100'}`}
              />
            );
          })
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1 min-w-0">
        {segments.map((seg) => {
          const pct = clampPct(seg.count, safeTotal);
          return (
            <button
              key={`${seg.id}-chip`}
              type="button"
              onClick={seg.onSelect}
              aria-label={`Filter by ${seg.label}: ${seg.count}`}
              aria-pressed={Boolean(seg.isActive)}
              title={`${seg.label}: ${seg.count} (${pct}%)`}
              className={`min-h-[24px] sm:min-h-[20px] px-1.5 rounded-md inline-flex items-center gap-1 text-[10px] font-medium tabular-nums whitespace-nowrap transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
                seg.isActive
                  ? TONE_ACTIVE_CHIP[seg.tone]
                  : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${TONE_DOT[seg.tone]} ${
                  seg.tone === 'rose' && seg.count > 0 ? 'animate-pulse motion-reduce:animate-none' : ''
                }`}
                aria-hidden="true"
              />
              <span>{seg.label}</span>
              <span className="font-semibold text-slate-900 dark:text-white">{seg.count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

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
          className={`${TONE_STROKE[tone]} transition-[stroke-dashoffset] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none`}
        />
      </svg>
      <span className="absolute text-[9.5px] font-bold tabular-nums text-slate-900 dark:text-white leading-none">
        {safePct}%
      </span>
    </div>
  );
};

export interface HamperStepItem {
  key: 'pending' | 'packed' | 'placed_in_room' | 'handed_over';
  label: string;
  count: number;
  tone: WeddingKpiTone;
}

/**
 * Clickable 4-step Welcome Hamper progress strip: Pending → Packed → In Room → Delivered.
 */
export const WeddingHamperStepStrip: React.FC<{
  steps: HamperStepItem[];
  activeKey: string;
  onSelectStep: (key: HamperStepItem['key']) => void;
}> = ({ steps, activeKey, onSelectStep }) => (
  <div
    className="w-full grid grid-cols-2 @[210px]/kpi:grid-cols-4 gap-1 min-w-0"
    role="group"
    aria-label="Welcome hamper progress steps"
  >
    {steps.map((step, idx) => {
      const isActive = activeKey === step.key;
      return (
        <button
          key={step.key}
          type="button"
          onClick={() => onSelectStep(step.key)}
          aria-pressed={isActive}
          aria-label={`Filter hampers: ${step.label} (${step.count})`}
          title={`${step.label}: ${step.count}`}
          className={`relative min-w-0 min-h-[28px] sm:min-h-0 flex flex-col items-start gap-1 px-1.5 py-1 rounded-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
            isActive
              ? TONE_ACTIVE_CHIP[step.tone]
              : 'hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]'
          }`}
        >
          <div className="w-full flex items-center gap-1">
            <span
              className={`h-1.5 flex-1 rounded-full ${
                step.count > 0 || isActive
                  ? TONE_FILL[step.tone]
                  : 'bg-slate-200/90 dark:bg-white/[0.10]'
              } ${step.count > 0 && !isActive ? 'opacity-80' : ''}`}
            />
            {idx < steps.length - 1 && (
              <span
                className="hidden @[210px]/kpi:inline text-[8px] text-slate-300 dark:text-zinc-600 shrink-0 leading-none"
                aria-hidden="true"
              >
                ›
              </span>
            )}
          </div>
          <div className="w-full flex items-baseline justify-between gap-0.5 min-w-0">
            <span className="text-[9.5px] font-medium text-slate-600 dark:text-zinc-300 truncate">
              {step.label}
            </span>
            <span className="text-[10px] font-bold tabular-nums text-slate-950 dark:text-white shrink-0">
              {step.count}
            </span>
          </div>
        </button>
      );
    })}
  </div>
);

/**
 * Clickable key-handover ratio pill inside the Rooms & Keys KPI card.
 */
export const WeddingKeysMicroPill: React.FC<{
  handedOver: number;
  allocated: number;
  isActive: boolean;
  onClick: () => void;
}> = ({ handedOver, allocated, isActive, onClick }) => {
  const pct = clampPct(handedOver, allocated);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      aria-label={`Filter checked-in keys handed over: ${handedOver} of ${allocated}`}
      className={`min-h-[24px] sm:min-h-[20px] px-2 rounded-full inline-flex items-center gap-1.5 text-[10px] font-semibold tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
        isActive
          ? 'bg-teal-600 text-white'
          : 'bg-slate-900/[0.05] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.12]'
      }`}
    >
      <KeyRound className="w-3 h-3 shrink-0" />
      <span>
        {handedOver}/{allocated} Keys · {pct}%
      </span>
    </button>
  );
};

/**
 * Minimalist Apple-grade animated route track (Airport/Station ↔ Hotel).
 * Car icon glides smoothly to live completion ratio; pulses softly when vehicles are en_route.
 */
export const WeddingAnimatedRouteTrack: React.FC<{
  direction: 'arrival' | 'departure';
  completionPct: number;
  enRouteCount: number;
  pickedUpCount: number;
  droppedCount: number;
  scheduledCount: number;
  totalBatches: number;
}> = ({
  direction,
  completionPct,
  enRouteCount,
  pickedUpCount,
  droppedCount,
  scheduledCount,
  totalBatches,
}) => {
  const safePct = Number.isFinite(completionPct) ? Math.max(0, Math.min(100, completionPct)) : 0;
  const originLabel = direction === 'departure' ? 'Hotel' : 'Airport / Stn';
  const destLabel = direction === 'departure' ? 'Airport / Stn' : 'Hotel';
  // Position car slightly inside track ends so it never clips
  const carPos = totalBatches === 0 ? 4 : Math.max(6, Math.min(94, safePct));

  return (
    <div className="w-full space-y-1 min-w-0" aria-hidden="true">
      <div className="relative h-5 flex items-center">
        {/* Track base */}
        <div className="w-full h-[2px] rounded-full bg-slate-200/95 dark:bg-white/[0.14] overflow-hidden">
          <div
            style={{ width: `${safePct}%` }}
            className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          />
        </div>
        {/* Endpoint dots */}
        <span className="absolute left-0 w-2 h-2 rounded-full bg-slate-400 dark:bg-zinc-400 border border-white dark:border-[#131316]" />
        <span
          className={`absolute right-0 w-2 h-2 rounded-full border border-white dark:border-[#131316] ${
            safePct >= 100 && totalBatches > 0
              ? 'bg-emerald-500'
              : 'bg-slate-300 dark:bg-zinc-600'
          }`}
        />
        {/* Live car marker */}
        <div
          style={{ left: `${carPos}%` }}
          className="absolute -translate-x-1/2 -top-[1px] transition-[left] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none flex items-center justify-center"
        >
          <span
            className={`relative inline-flex items-center justify-center w-5 h-5 rounded-full bg-white dark:bg-[#17181b] border shadow-xs ${
              enRouteCount > 0
                ? 'border-teal-500 text-teal-600 dark:text-teal-300'
                : totalBatches > 0
                ? 'border-slate-300 dark:border-white/20 text-slate-700 dark:text-zinc-200'
                : 'border-slate-200 dark:border-white/10 text-slate-400 dark:text-zinc-500'
            }`}
          >
            {enRouteCount > 0 && (
              <span className="absolute -inset-0.5 rounded-full border border-teal-500/45 animate-ping motion-reduce:animate-none" />
            )}
            <Car className="w-3 h-3" />
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-[9.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
        <span className="truncate">{originLabel}</span>
        <span className="truncate text-center text-slate-600 dark:text-zinc-300">
          {enRouteCount > 0
            ? `${enRouteCount} en route`
            : totalBatches > 0
            ? `${scheduledCount} sched · ${pickedUpCount + droppedCount} done`
            : 'No dispatches yet'}
        </span>
        <span className="truncate text-right">{destLabel}</span>
      </div>
    </div>
  );
};

/**
 * Minimalist flight/arrival arc radar contrasting scheduled legs vs missing details.
 */
export const WeddingFlightRadarVisual: React.FC<{
  scheduledCount: number;
  missingCount: number;
}> = ({ scheduledCount, missingCount }) => {
  const total = Math.max(0, scheduledCount) + Math.max(0, missingCount);
  const readyPct = clampPct(scheduledCount, total);
  const arcLen = 62;
  const filledLen = (readyPct / 100) * arcLen;

  return (
    <div className="relative w-14 h-9 shrink-0 flex flex-col items-center justify-end" aria-hidden="true">
      <svg width="56" height="30" viewBox="0 0 56 30" className="overflow-visible">
        <path
          d="M 4 26 Q 28 2 52 26"
          fill="none"
          strokeWidth="2"
          strokeDasharray="3 3"
          className="stroke-slate-300 dark:stroke-white/[0.16]"
        />
        <path
          d="M 4 26 Q 28 2 52 26"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray={`${filledLen} ${arcLen}`}
          className={`transition-[stroke-dasharray] duration-500 ease-out motion-reduce:transition-none ${
            missingCount > 0
              ? 'stroke-amber-500 dark:stroke-amber-400'
              : total > 0
              ? 'stroke-teal-600 dark:stroke-teal-400'
              : 'stroke-slate-300 dark:stroke-zinc-600'
          }`}
        />
        <circle cx="4" cy="26" r="2.2" className="fill-slate-400 dark:fill-zinc-500" />
        <circle
          cx="52"
          cy="26"
          r="2.2"
          className={
            missingCount > 0
              ? 'fill-amber-500 dark:fill-amber-400 animate-pulse motion-reduce:animate-none'
              : total > 0
              ? 'fill-teal-600 dark:fill-teal-400'
              : 'fill-slate-300 dark:fill-zinc-600'
          }
        />
      </svg>
      <Plane
        className={`w-3 h-3 absolute top-0 left-1/2 -translate-x-1/2 rotate-45 ${
          missingCount > 0
            ? 'text-amber-600 dark:text-amber-400'
            : total > 0
            ? 'text-teal-600 dark:text-teal-400'
            : 'text-slate-400 dark:text-zinc-500'
        }`}
      />
      <span className="text-[8.5px] font-semibold tabular-nums text-slate-500 dark:text-zinc-400 leading-none">
        {total > 0 ? `${readyPct}% info` : 'Empty'}
      </span>
    </div>
  );
};
