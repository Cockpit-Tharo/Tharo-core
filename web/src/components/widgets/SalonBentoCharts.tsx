'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import bentoStyles from './SalonBento.module.css';

/* ─────────────────────────────────────────────────────────────────────────────
 * DOMAIN-CODED EDITORIAL GRADIENT PALETTE (Blue, Purple, Pink, Teal, Sky, Soft Coral)
 * Max 2–3 harmonious tones per chart; pure GPU CSS transitions for locked 60fps.
 * ───────────────────────────────────────────────────────────────────────────── */
export type SalonChartTone =
  | 'blue'
  | 'purple'
  | 'pink'
  | 'teal'
  | 'sky'
  | 'coral'
  | 'amber'
  | 'indigo'
  | 'terracotta'
  | 'slate';

export const SALON_TONE_GRADIENTS: Record<
  SalonChartTone,
  { start: string; end: string; solid: string; softBg: string }
> = {
  blue: { start: '#38BDF8', end: '#2563EB', solid: '#2563EB', softBg: 'rgba(37, 99, 235, 0.14)' },
  purple: { start: '#C084FC', end: '#7C3AED', solid: '#7C3AED', softBg: 'rgba(124, 58, 237, 0.14)' },
  pink: { start: '#F472B6', end: '#DB2777', solid: '#DB2777', softBg: 'rgba(219, 39, 119, 0.14)' },
  teal: { start: '#34D399', end: '#0D9488', solid: '#0D9488', softBg: 'rgba(13, 148, 136, 0.14)' },
  sky: { start: '#7DD3FC', end: '#0284C7', solid: '#0284C7', softBg: 'rgba(2, 132, 199, 0.14)' },
  coral: { start: '#FB7185', end: '#E11D48', solid: '#E11D48', softBg: 'rgba(225, 29, 72, 0.14)' },
  amber: { start: '#FCD34D', end: '#D97706', solid: '#D97706', softBg: 'rgba(217, 119, 6, 0.14)' },
  indigo: { start: '#A78BFA', end: '#6366F1', solid: '#6366F1', softBg: 'rgba(99, 102, 241, 0.14)' },
  terracotta: { start: '#FB923C', end: '#EA582C', solid: '#EA582C', softBg: 'rgba(234, 88, 44, 0.14)' },
  slate: { start: '#94A3B8', end: '#64748B', solid: '#64748B', softBg: 'rgba(100, 116, 139, 0.14)' }
};

function fmtCompactInr(val: number): string {
  const n = Number(val || 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 10000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

/**
 * Measures true pixel width & height via ResizeObserver so every SVG renders with
 * 1:1 mathematical coordinates — zero SVG stretching or oval distortion.
 */
function useContainerSize(fallbackW = 260, fallbackH = 120) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: fallbackW, h: fallbackH });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nw = Math.max(40, Math.round(rect.width));
      const nh = Math.max(32, Math.round(rect.height));
      setSize((prev) => (prev.w === nw && prev.h === nh ? prev : { w: nw, h: nh }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return { ref, w: size.w, h: size.h };
}

function buildSmoothBezier(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 1. DUAL-CURVE / SINGLE-CURVE 1:1 BENCHMARK SPLINE (60fps Pure SVG + CSS)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface SplineDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  subLabel?: string;
}

export const DualCurveBenchmarkSpline: React.FC<{
  data: SplineDatum[];
  primaryLabel?: string;
  secondaryLabel?: string;
  primaryTone?: SalonChartTone;
  secondaryTone?: SalonChartTone;
  compact?: boolean;
  isCurrency?: boolean;
  isDarkMode?: boolean;
}> = ({
  data,
  primaryLabel = 'Revenue',
  secondaryLabel = 'Expenses',
  primaryTone = 'blue',
  secondaryTone = 'coral',
  compact = false,
  isCurrency = true,
  isDarkMode = false
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { ref, w, h } = useContainerSize(compact ? 180 : 320, compact ? 52 : 164);

  const safe =
    data.length >= 2
      ? data
      : [
          { label: 'Start', value: 0, secondaryValue: 0 },
          { label: 'Now', value: 0, secondaryValue: 0 }
        ];
  const hasSecondary = safe.some((d) => typeof d.secondaryValue === 'number' && !compact);
  const allVals = safe.flatMap((d) => [d.value || 0, ...(hasSecondary ? [d.secondaryValue || 0] : [])]);
  const maxVal = Math.max(...allVals, 1);
  const minVal = Math.min(...allVals, 0);
  const span = Math.max(maxVal - minVal, 1);

  const padL = compact ? 6 : 38;
  const padR = compact ? 6 : 12;
  const padT = compact ? 8 : 26;
  const padB = compact ? 8 : 22;
  const plotW = Math.max(20, w - padL - padR);
  const plotH = Math.max(16, h - padT - padB);

  const primaryPts = safe.map((d, i) => ({
    x: padL + (i / Math.max(safe.length - 1, 1)) * plotW,
    y: padT + plotH - (((d.value || 0) - minVal) / span) * plotH
  }));

  const secondaryPts = hasSecondary
    ? safe.map((d, i) => ({
        x: padL + (i / Math.max(safe.length - 1, 1)) * plotW,
        y: padT + plotH - (((d.secondaryValue || 0) - minVal) / span) * plotH
      }))
    : [];

  const primaryPath = buildSmoothBezier(primaryPts);
  const secondaryPath = hasSecondary ? buildSmoothBezier(secondaryPts) : '';
  const areaPath =
    primaryPts.length >= 2
      ? `${primaryPath} L ${primaryPts[primaryPts.length - 1].x} ${padT + plotH} L ${primaryPts[0].x} ${padT + plotH} Z`
      : '';

  const pColors = SALON_TONE_GRADIENTS[primaryTone];
  const sColors = SALON_TONE_GRADIENTS[secondaryTone];

  const peakIdx = safe.reduce((best, item, idx) => (item.value > safe[best].value ? idx : best), 0);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : !compact && maxVal > 0 ? peakIdx : null;
  const activeDatum = activeIdx !== null ? safe[activeIdx] : null;
  const activePt = activeIdx !== null ? primaryPts[activeIdx] : null;
  const formatVal = (v: number) => (isCurrency ? fmtCompactInr(v) : v.toLocaleString('en-IN'));

  return (
    <div
      ref={ref}
      className={`relative w-full ${compact ? 'h-[54px]' : 'flex-1 min-h-[146px]'} select-none`}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block overflow-visible">
        <defs>
          <linearGradient id={`sp-line-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={pColors.start} />
            <stop offset="100%" stopColor={pColors.end} />
          </linearGradient>
          <linearGradient id={`sp-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pColors.solid} stopOpacity={isDarkMode ? 0.3 : 0.18} />
            <stop offset="100%" stopColor={pColors.solid} stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`sp-sec-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={sColors.start} />
            <stop offset="100%" stopColor={sColors.end} />
          </linearGradient>
        </defs>

        {!compact &&
          [0, 0.5, 1].map((ratio) => {
            const yPos = padT + plotH * (1 - ratio);
            const labelVal = minVal + span * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  x2={w - padR}
                  y1={yPos}
                  y2={yPos}
                  stroke={isDarkMode ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)'}
                  strokeDasharray={ratio === 0 ? undefined : '3 4'}
                  strokeWidth="1"
                />
                <text
                  x={padL - 6}
                  y={yPos + 3}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[9px] tabular-nums"
                >
                  {formatVal(labelVal)}
                </text>
              </g>
            );
          })}

        {areaPath && <path d={areaPath} fill={`url(#sp-area-${uid})`} />}

        {activePt && !compact && (
          <line
            x1={activePt.x}
            x2={activePt.x}
            y1={activePt.y}
            y2={padT + plotH}
            stroke={isDarkMode ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.18)'}
            strokeDasharray="2.5 3"
            strokeWidth="1"
          />
        )}

        {secondaryPath && (
          <path
            d={secondaryPath}
            fill="none"
            stroke={`url(#sp-sec-${uid})`}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.9"
          />
        )}

        <path
          d={primaryPath}
          fill="none"
          stroke={`url(#sp-line-${uid})`}
          strokeWidth={compact ? 2.2 : 2.5}
          strokeLinecap="round"
        />

        {primaryPts.map((pt, i) => {
          const isAct = activeIdx === i;
          const hitW = plotW / Math.max(safe.length, 1);
          return (
            <g key={`${safe[i].label}-${i}`}>
              {hasSecondary && isAct && secondaryPts[i] && (
                <circle
                  cx={secondaryPts[i].x}
                  cy={secondaryPts[i].y}
                  r={3.5}
                  fill={isDarkMode ? '#15161b' : '#ffffff'}
                  stroke={sColors.solid}
                  strokeWidth="2"
                />
              )}
              {(isAct || (!compact && safe.length <= 7)) && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isAct ? (compact ? 3.5 : 4.5) : 2.5}
                  fill={isDarkMode ? '#15161b' : '#ffffff'}
                  stroke={pColors.solid}
                  strokeWidth={isAct ? 2.4 : 1.8}
                />
              )}
              <rect
                x={pt.x - hitW / 2}
                y={0}
                width={hitW}
                height={h}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
              />
            </g>
          );
        })}

        {!compact &&
          safe.map((d, i) => {
            const step = safe.length > 8 ? 2 : 1;
            if (i % step !== 0 && i !== safe.length - 1) return null;
            return (
              <text
                key={`x-${d.label}-${i}`}
                x={primaryPts[i].x}
                y={h - 4}
                textAnchor="middle"
                className={`text-[9.5px] tabular-nums ${
                  activeIdx === i
                    ? 'fill-slate-900 dark:fill-white font-semibold'
                    : 'fill-slate-400 dark:fill-zinc-500'
                }`}
              >
                {d.label.slice(0, 4)}
              </text>
            );
          })}
      </svg>

      {activeDatum && activePt && (
        <div
          style={{
            left: `${Math.max(46, Math.min(w - 58, activePt.x))}px`,
            top: compact ? '0px' : `${Math.max(0, activePt.y - 26)}px`
          }}
          className={`pointer-events-none absolute -translate-x-1/2 z-20 px-2 py-[3px] rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap flex items-center gap-1.5 ${
            isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
          }`}
        >
          <span className="text-slate-400 dark:text-zinc-400 font-medium">{activeDatum.label}</span>
          <span style={{ color: pColors.solid }}>{formatVal(activeDatum.value)}</span>
          {hasSecondary && typeof activeDatum.secondaryValue === 'number' && (
            <>
              <span className="opacity-30">·</span>
              <span style={{ color: sColors.solid }} title={secondaryLabel}>
                {formatVal(activeDatum.secondaryValue)}
              </span>
            </>
          )}
          <span className="sr-only">{primaryLabel}</span>
        </div>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 2. HERO MULTI-SEGMENT GRADIENT RING — 60fps PURE CSS HOVER + ZERO CAP OVERLAP
 * Rounded endcaps extend strokeWidth/2 beyond both arc ends, so gap = strokeWidth + 8
 * ensures crisp, non-overlapping separation between every segment!
 * ───────────────────────────────────────────────────────────────────────────── */
export interface DonutSliceDatum {
  id: string;
  name: string;
  pctRevenue: number;
  color?: string;
  tone?: SalonChartTone;
  valueLabel?: string;
  cases?: number;
}

const SLICE_TONE_ORDER: SalonChartTone[] = ['teal', 'blue', 'indigo', 'sky', 'amber'];

function polarPoint(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad)
  };
}

function describeArcPath(cx: number, cy: number, radius: number, startDeg: number, endDeg: number): string {
  const span = Math.max(0.5, endDeg - startDeg);
  const start = polarPoint(cx, cy, radius, startDeg);
  const end = polarPoint(cx, cy, radius, startDeg + span);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const HeroMultiSegmentRing: React.FC<{
  slices: DonutSliceDatum[];
  centerPrimary: string;
  centerSub?: string;
  sizePx?: number;
  strokeWidth?: number;
  isDarkMode?: boolean;
  onHoverSlice?: (slice: DonutSliceDatum | null) => void;
}> = ({
  slices,
  centerPrimary,
  centerSub,
  sizePx = 136,
  strokeWidth = 14,
  isDarkMode = false,
  onHoverSlice
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const safe =
    slices.length > 0
      ? slices.filter((sl) => sl.pctRevenue > 0)
      : [];
  const effectiveSlices =
    safe.length > 0
      ? safe
      : [{ id: 'empty', name: 'No Data', pctRevenue: 100, tone: 'slate' as SalonChartTone }];
  const totalPct = effectiveSlices.reduce((s, sl) => s + Math.max(sl.pctRevenue, 0), 0) || 100;

  const box = 164;
  const cx = box / 2;
  const cy = box / 2;
  const r = 64;

  // Exact polar angular budgeting so rounded caps have 100% identical gaps and NEVER collide
  const n = effectiveSlices.length;
  const capDeg = ((strokeWidth / 2) / r) * (180 / Math.PI);
  const visualGapDeg = (6 / r) * (180 / Math.PI);
  const gapDeg = n > 1 ? Math.min(capDeg * 2 + visualGapDeg, 300 / n) : 0;
  const availableDeg = Math.max(24, 360 - n * gapDeg);
  const minArcDeg = n > 1 ? Math.min(8, availableDeg / (n * 2)) : availableDeg;

  const rawDegs = effectiveSlices.map((sl) => (Math.max(sl.pctRevenue, 0) / totalPct) * availableDeg);
  const deficit = rawDegs.reduce((sum, deg) => sum + Math.max(0, minArcDeg - deg), 0);
  const surplusPool = rawDegs.reduce((sum, deg) => sum + Math.max(0, deg - minArcDeg), 0);

  const normalizedDegs = rawDegs.map((deg) => {
    if (deg < minArcDeg) return minArcDeg;
    if (deficit > 0 && surplusPool > 0) {
      return deg - ((deg - minArcDeg) / surplusPool) * deficit;
    }
    return deg;
  });

  const arcs = normalizedDegs.reduce<
    Array<{
      sl: DonutSliceDatum;
      startDeg: number;
      endDeg: number;
      nextCursor: number;
      gradId: string;
      tone: SalonChartTone;
    }>
  >((acc, spanDeg, idx) => {
    const prevCursor = acc.length > 0 ? acc[acc.length - 1].nextCursor : -90;
    const startDeg = prevCursor + gapDeg / 2;
    const endDeg = startDeg + spanDeg;
    const sl = effectiveSlices[idx];
    const tone = sl.tone || SLICE_TONE_ORDER[idx % SLICE_TONE_ORDER.length];
    acc.push({
      sl,
      startDeg,
      endDeg,
      nextCursor: prevCursor + spanDeg + gapDeg,
      gradId: `ring-${uid}-${idx}`,
      tone
    });
    return acc;
  }, []);

  const hovered = hoveredId ? effectiveSlices.find((s) => s.id === hoveredId) || null : null;
  const isLarge = sizePx >= 156;
  const isSmall = sizePx <= 96;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center select-none"
      style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
      onMouseLeave={() => {
        setHoveredId(null);
        onHoverSlice?.(null);
      }}
    >
      <svg viewBox={`0 0 ${box} ${box}`} className="w-full h-full overflow-visible">
        <defs>
          {arcs.map(({ gradId, tone }) => {
            const g = SALON_TONE_GRADIENTS[tone];
            return (
              <linearGradient key={gradId} id={gradId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={g.start} />
                <stop offset="100%" stopColor={g.end} />
              </linearGradient>
            );
          })}
        </defs>

        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="transparent"
          stroke={isDarkMode ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.055)'}
          strokeWidth={strokeWidth}
        />

        {n === 1 ? (
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="transparent"
            stroke={`url(#${arcs[0].gradId})`}
            strokeWidth={hoveredId === arcs[0].sl.id ? strokeWidth + 2.5 : strokeWidth}
            style={{ transition: 'stroke-width 140ms ease' }}
            className="cursor-pointer"
            onMouseEnter={() => {
              setHoveredId(arcs[0].sl.id);
              onHoverSlice?.(arcs[0].sl);
            }}
          />
        ) : (
          arcs.map(({ sl, startDeg, endDeg, gradId }) => {
            const isActive = hoveredId === sl.id;
            const isDimmed = hoveredId !== null && !isActive;
            return (
              <path
                key={sl.id}
                d={describeArcPath(cx, cy, r, startDeg, endDeg)}
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth={isActive ? strokeWidth + 2.5 : strokeWidth}
                strokeLinecap="round"
                style={{
                  opacity: isDimmed ? 0.38 : 1,
                  transition: 'stroke-width 140ms ease, opacity 140ms ease'
                }}
                className="cursor-pointer"
                onMouseEnter={() => {
                  setHoveredId(sl.id);
                  onHoverSlice?.(sl);
                }}
              />
            );
          })
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
        <span
          className={`${
            isLarge ? 'text-[22px]' : isSmall ? 'text-[13px]' : 'text-[16px]'
          } font-bold tabular-nums tracking-[-0.02em] text-slate-950 dark:text-white leading-none truncate max-w-full`}
        >
          {hovered ? `${hovered.pctRevenue}%` : centerPrimary}
        </span>
        {(hovered?.name || centerSub) && (
          <span
            className={`${
              isLarge ? 'text-[11px] mt-1' : 'text-[9px] mt-0.5'
            } text-slate-500 dark:text-zinc-400 font-medium leading-tight truncate max-w-[90%]`}
          >
            {hovered ? hovered.name : centerSub}
          </span>
        )}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 3. CONCENTRIC MULTI-RING RADIAL ARCS (60fps Pure CSS Transitions)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface ConcentricRingItem {
  label: string;
  pct: number;
  tone: SalonChartTone;
  detail?: string;
}

export const ConcentricRadialRings: React.FC<{
  rings: ConcentricRingItem[];
  sizePx?: number;
  showLeaderLines?: boolean;
  isDarkMode?: boolean;
}> = ({ rings, sizePx = 148, showLeaderLines = true, isDarkMode = false }) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = rings.slice(0, 3);
  const radii = [56, 42, 28];
  const strokeW = sizePx >= 150 ? 9.5 : 8.5;
  const cx = 74;
  const cy = 74;
  const arcSpan = 0.72;

  return (
    <div
      className="flex items-center justify-between gap-3 w-full h-full min-w-0 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {showLeaderLines && (
        <div className="flex flex-col justify-end gap-2.5 self-end pb-1 min-w-0 flex-1">
          {safe.map((ring, idx) => {
            const g = SALON_TONE_GRADIENTS[ring.tone];
            const isAct = hoveredIdx === idx;
            return (
              <div
                key={ring.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="flex items-center gap-2 cursor-pointer group min-w-0"
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: g.solid }} />
                <span
                  className={`text-[11px] truncate transition-colors ${
                    isAct ? 'font-semibold text-slate-950 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {ring.label}
                </span>
                <span className="flex-1 h-[1px] bg-slate-200/80 dark:bg-white/[0.1] min-w-[10px]" />
                <span className="text-[11px] font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                  {ring.pct}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div
        className="relative shrink-0 flex items-center justify-center"
        style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
      >
        <svg viewBox="0 0 148 148" className="w-full h-full overflow-visible">
          <defs>
            {safe.map((ring, idx) => {
              const g = SALON_TONE_GRADIENTS[ring.tone];
              return (
                <linearGradient key={idx} id={`cr-${uid}-${idx}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={g.start} />
                  <stop offset="100%" stopColor={g.end} />
                </linearGradient>
              );
            })}
          </defs>

          <g transform={`rotate(140 ${cx} ${cy})`}>
            {safe.map((ring, idx) => {
              const r = radii[idx];
              const c = 2 * Math.PI * r;
              const trackLen = c * arcSpan;
              const fillLen = Math.max(4, (Math.max(0, Math.min(100, ring.pct)) / 100) * trackLen);
              const isAct = hoveredIdx === idx;
              return (
                <g key={ring.label} className="cursor-pointer" onMouseEnter={() => setHoveredIdx(idx)}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="transparent"
                    stroke={isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.065)'}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeDasharray={`${trackLen} ${c}`}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="transparent"
                    stroke={`url(#cr-${uid}-${idx})`}
                    strokeWidth={isAct ? strokeW + 2.5 : strokeW}
                    strokeLinecap="round"
                    strokeDasharray={`${fillLen} ${c}`}
                    style={{
                      opacity: hoveredIdx !== null && !isAct ? 0.45 : 1,
                      transition: 'stroke-width 140ms ease, opacity 140ms ease, stroke-dasharray 300ms ease'
                    }}
                  />
                </g>
              );
            })}
          </g>
        </svg>

        {hoveredIdx !== null && safe[hoveredIdx] && (
          <div
            className={`pointer-events-none absolute -top-1 right-0 z-20 px-2 py-0.5 rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap ${
              isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
            }`}
          >
            {safe[hoveredIdx].label}: {safe[hoveredIdx].pct}%
          </div>
        )}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 4. SEGMENTED SPEEDOMETER ARCH GAUGE WITH SMOOTH CSS NEEDLE
 * ───────────────────────────────────────────────────────────────────────────── */
export const SegmentedSpeedometerGauge: React.FC<{
  score: number;
  label?: string;
  sizePx?: number;
  isDarkMode?: boolean;
}> = ({ score, label, sizePx = 148, isDarkMode = false }) => {
  const [hoveredSeg, setHoveredSeg] = useState<number | null>(null);
  const clamped = Math.max(0, Math.min(100, score));
  const cx = 100;
  const cy = 92;
  const r = 72;
  const sw = 24;

  const segments = [
    { name: 'Deficit', startDeg: 180, endDeg: 213, color: '#E11D48' },
    { name: 'Watch', startDeg: 216, endDeg: 249, color: '#F59E0B' },
    { name: 'Balanced', startDeg: 252, endDeg: 285, color: '#38BDF8' },
    { name: 'Strong', startDeg: 288, endDeg: 321, color: '#2563EB' },
    { name: 'Optimal', startDeg: 324, endDeg: 358, color: '#7C3AED' }
  ];

  const polar = (deg: number, radius: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };

  const arcPath = (startDeg: number, endDeg: number) => {
    const p1 = polar(startDeg, r);
    const p2 = polar(endDeg, r);
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  };

  const needleAngle = -88 + (clamped / 100) * 176;

  return (
    <div
      className="relative shrink-0 flex flex-col items-center justify-end select-none"
      style={{ width: `${sizePx}px`, height: `${Math.round(sizePx * 0.6)}px` }}
      onMouseLeave={() => setHoveredSeg(null)}
    >
      <svg viewBox="0 0 200 112" className="w-full h-full overflow-visible">
        {segments.map((seg, idx) => {
          const isLit = clamped >= idx * 20;
          const isHov = hoveredSeg === idx;
          return (
            <path
              key={seg.name}
              d={arcPath(seg.startDeg, seg.endDeg)}
              fill="none"
              stroke={
                isLit
                  ? seg.color
                  : isDarkMode
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(15,23,42,0.08)'
              }
              strokeWidth={isHov ? sw + 4 : sw}
              strokeLinecap="butt"
              style={{ transition: 'stroke-width 140ms ease' }}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredSeg(idx)}
            />
          );
        })}

        <g
          style={{
            transform: `rotate(${needleAngle}deg)`,
            transformOrigin: `${cx}px ${cy}px`,
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          <path
            d={`M ${cx - 4.5} ${cy} L ${cx} ${cy - 44} L ${cx + 4.5} ${cy} Z`}
            fill={isDarkMode ? '#f4f4f5' : '#0f172a'}
            opacity="0.9"
          />
          <circle
            cx={cx}
            cy={cy}
            r="8"
            fill={isDarkMode ? '#15161b' : '#ffffff'}
            stroke={isDarkMode ? 'rgba(255,255,255,0.4)' : 'rgba(15,23,42,0.28)'}
            strokeWidth="3"
          />
        </g>
      </svg>

      {hoveredSeg !== null ? (
        <div
          className={`pointer-events-none absolute -top-2 z-20 px-2 py-0.5 rounded-full text-[9.5px] font-semibold whitespace-nowrap ${
            isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
          }`}
        >
          {segments[hoveredSeg].name} Zone
        </div>
      ) : label ? (
        <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 leading-none mt-0.5">
          {label}
        </span>
      ) : null}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 5. FOCUSED CAPSULE BAR CHART + DASHED BENCHMARK (60fps Pure CSS Heights)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface CapsuleBarDatum {
  label: string;
  primary: number;
  secondary?: number;
  primaryText?: string;
  secondaryText?: string;
  badge?: string;
}

export const FocusedCapsuleBarChart: React.FC<{
  data: CapsuleBarDatum[];
  primaryLabel?: string;
  secondaryLabel?: string;
  primaryTone?: SalonChartTone;
  secondaryTone?: SalonChartTone;
  benchmarkPct?: number;
  benchmarkLabel?: string;
  insightText?: string;
  compact?: boolean;
  isDarkMode?: boolean;
}> = ({
  data,
  primaryLabel = 'Primary',
  secondaryLabel = 'Secondary',
  primaryTone = 'pink',
  secondaryTone = 'purple',
  benchmarkPct,
  benchmarkLabel,
  insightText,
  compact = false,
  isDarkMode = false
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = data.slice(0, compact ? 6 : 8);
  const hasSec = safe.some((d) => typeof d.secondary === 'number');
  const maxVal = Math.max(
    ...safe.flatMap((d) => [d.primary || 0, ...(hasSec ? [d.secondary || 0] : [])]),
    1
  );
  const peakIdx = safe.reduce((best, item, idx) => (item.primary > safe[best].primary ? idx : best), 0);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIdx;
  const activeItem = safe[activeIdx];
  const pGrad = SALON_TONE_GRADIENTS[primaryTone];
  const sGrad = SALON_TONE_GRADIENTS[secondaryTone];

  return (
    <div
      className="flex flex-col flex-1 min-h-0 justify-between gap-2 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className={`relative flex-1 ${compact ? 'min-h-[76px]' : 'min-h-[138px]'} flex items-end justify-between gap-1.5 px-1 pt-6 pb-1`}>
        {typeof benchmarkPct === 'number' && !compact && (
          <div
            style={{ bottom: `${Math.max(18, Math.min(86, benchmarkPct))}%` }}
            className="pointer-events-none absolute inset-x-1 border-t border-dashed border-slate-300/90 dark:border-white/20 z-0"
          >
            {benchmarkLabel && (
              <span
                className={`absolute -top-2.5 right-0 px-1.5 py-[1px] rounded-full text-[9px] font-semibold tabular-nums ${
                  isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
                }`}
              >
                {benchmarkLabel}
              </span>
            )}
          </div>
        )}

        {safe.map((d, idx) => {
          const pH = Math.max(10, Math.round(((d.primary || 0) / maxVal) * 100));
          const sH = hasSec ? Math.max(8, Math.round(((d.secondary || 0) / maxVal) * 100)) : 0;
          const isFocus = activeIdx === idx;
          return (
            <div
              key={`${d.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end gap-1.5 rounded-[12px] px-1 pt-1 pb-1 transition-colors duration-150 cursor-pointer ${
                isFocus
                  ? isDarkMode
                    ? 'bg-white/[0.05] ring-1 ring-white/15'
                    : 'bg-slate-900/[0.035] ring-1 ring-slate-900/10'
                  : 'hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.03]'
              }`}
            >
              {isFocus && (
                <div
                  className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 z-20 px-2 py-[1.5px] rounded-full text-[9px] font-semibold tabular-nums whitespace-nowrap ${
                    isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
                  }`}
                >
                  {d.badge || d.primaryText || d.primary.toLocaleString('en-IN')}
                </div>
              )}

              <div className="w-full flex-1 flex items-end justify-center gap-1 min-h-[42px]">
                <div
                  style={{
                    height: `${pH}%`,
                    backgroundImage: `linear-gradient(180deg, ${pGrad.start} 0%, ${pGrad.end} 100%)`,
                    transition: 'height 260ms ease, opacity 140ms ease'
                  }}
                  className={`${
                    hasSec ? 'w-[42%] max-w-[16px]' : 'w-[58%] max-w-[24px]'
                  } rounded-full ${hoveredIdx !== null && !isFocus ? 'opacity-45' : 'opacity-100'}`}
                />
                {hasSec && (
                  <div
                    style={{
                      height: `${sH}%`,
                      backgroundImage: `linear-gradient(180deg, ${sGrad.start} 0%, ${sGrad.end} 100%)`,
                      transition: 'height 260ms ease, opacity 140ms ease'
                    }}
                    className={`w-[42%] max-w-[16px] rounded-full ${
                      hoveredIdx !== null && !isFocus ? 'opacity-40' : 'opacity-95'
                    }`}
                  />
                )}
              </div>

              <span
                className={`text-[9.5px] tabular-nums truncate max-w-full leading-none ${
                  isFocus ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-zinc-500'
                }`}
              >
                {d.label.slice(0, 5)}
              </span>
            </div>
          );
        })}
      </div>

      {(insightText || (activeItem && !compact)) && (
        <div
          className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-2 text-[10px] min-w-0 ${
            isDarkMode ? bentoStyles.innerTileDark : bentoStyles.innerTileLight
          }`}
        >
          {hoveredIdx !== null && activeItem ? (
            <span className="truncate tabular-nums text-slate-700 dark:text-zinc-200">
              <strong className="text-slate-950 dark:text-white">{activeItem.label}</strong>
              {' · '}
              {primaryLabel}: <strong>{activeItem.primaryText || activeItem.primary.toLocaleString('en-IN')}</strong>
              {hasSec && activeItem.secondary !== undefined && (
                <>
                  {' · '}
                  {secondaryLabel}:{' '}
                  <strong>{activeItem.secondaryText || activeItem.secondary.toLocaleString('en-IN')}</strong>
                </>
              )}
            </span>
          ) : (
            <span className="truncate text-slate-600 dark:text-zinc-300">{insightText}</span>
          )}
        </div>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 6. HATCHED WATERFALL CONVERSION FUNNEL (Royal Purple → Violet)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface FunnelStageDatum {
  id: string;
  label: string;
  count: number;
  value: number;
  conversionPct: number;
  dropOffPct: number;
}

export const HatchedWaterfallFunnel: React.FC<{
  stages: FunnelStageDatum[];
  isDarkMode?: boolean;
}> = ({ stages, isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = stages.slice(0, 5);
  const maxCount = Math.max(...safe.map((s) => s.count), 1);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : safe.length > 2 ? 2 : 0;
  const activeStage = safe[activeIdx];

  return (
    <div
      className="relative flex-1 min-h-[168px] flex flex-col justify-between gap-2 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="grid grid-cols-5 gap-1.5">
        {safe.map((st, idx) => {
          const isAct = activeIdx === idx;
          return (
            <div key={st.id} onMouseEnter={() => setHoveredIdx(idx)} className="cursor-pointer min-w-0">
              <div
                className={`text-[9.5px] font-medium truncate transition-colors ${
                  isAct ? 'text-slate-950 dark:text-white font-semibold' : 'text-slate-400 dark:text-zinc-500'
                }`}
              >
                {st.label}
              </div>
              <div
                className={`text-[13px] sm:text-[14px] font-bold tabular-nums leading-tight mt-0.5 truncate ${
                  isAct ? 'text-slate-950 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                {st.count}
              </div>
              <div className="text-[9px] tabular-nums text-slate-400 dark:text-zinc-500 truncate">
                {fmtCompactInr(st.value)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="relative flex-1 min-h-[96px] grid grid-cols-5 gap-1.5 items-end pt-6">
        {activeStage && (
          <div
            className={`pointer-events-none absolute top-0 right-0 z-20 px-2.5 py-[3px] rounded-full text-[9.5px] font-semibold tabular-nums flex items-center gap-1.5 ${
              isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
            }`}
          >
            <span>{activeStage.label}: {activeStage.count}</span>
            <span className="opacity-30">|</span>
            <span className="text-purple-600 dark:text-purple-300">{activeStage.conversionPct}% conv</span>
            {activeStage.dropOffPct > 0 && (
              <>
                <span className="opacity-30">|</span>
                <span className="text-rose-500">-{activeStage.dropOffPct}% drop</span>
              </>
            )}
          </div>
        )}

        {safe.map((st, idx) => {
          const hPct = Math.max(14, Math.round((st.count / maxCount) * 100));
          const isAct = activeIdx === idx;
          return (
            <div
              key={st.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              className="h-full flex flex-col justify-end items-center cursor-pointer"
            >
              <div
                className={`h-[3px] rounded-full mb-1 transition-all ${
                  isAct ? 'bg-[#7C3AED] w-8' : 'bg-purple-300/60 dark:bg-purple-400/30 w-6'
                }`}
              />
              <div
                style={{
                  height: `${hPct}%`,
                  transition: 'height 260ms ease',
                  backgroundImage: isAct
                    ? 'linear-gradient(180deg, #A855F7 0%, #6D28D9 100%)'
                    : isDarkMode
                    ? 'linear-gradient(180deg, rgba(192,132,252,0.42) 0%, rgba(124,58,237,0.12) 100%)'
                    : 'linear-gradient(180deg, rgba(139,92,246,0.48) 0%, rgba(139,92,246,0.12) 100%)'
                }}
                className="w-full rounded-t-[10px] rounded-b-[4px] relative overflow-hidden"
              >
                <div className={`absolute inset-0 ${bentoStyles.hatchedBarOverlay}`} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 7. CALENDAR INTENSITY HEATMAP (Domain-Coded Purple or Teal Intensity!)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface CalendarDayDatum {
  day: number;
  iso: string;
  count: number;
  revenue: number;
  level: number;
  isOff?: boolean;
}

export const CalendarIntensityHeatmap: React.FC<{
  days: CalendarDayDatum[];
  tone?: 'purple' | 'teal' | 'blue';
  isDarkMode?: boolean;
}> = ({ days, tone = 'purple', isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = days.slice(-28);
  const hovered = hoveredIdx !== null ? safe[hoveredIdx] : null;

  const getTileClass = (d: CalendarDayDatum) => {
    if (d.isOff) {
      return `${isDarkMode ? bentoStyles.hatchedInactiveDark : bentoStyles.hatchedInactiveLight} text-slate-400 dark:text-zinc-500`;
    }
    if (tone === 'teal') {
      if (d.level >= 4) return 'bg-[#0D9488] text-white font-bold';
      if (d.level === 3) return 'bg-[#14B8A6]/80 text-white font-semibold';
      if (d.level === 2) return 'bg-[#2DD4BF]/35 text-teal-900 dark:text-teal-100 font-semibold';
      if (d.level === 1) return isDarkMode ? 'bg-white/[0.1] text-zinc-200' : 'bg-slate-200/85 text-slate-700';
      return isDarkMode ? 'bg-white/[0.04] text-zinc-500' : 'bg-slate-100 text-slate-400';
    }
    if (d.level >= 4) return 'bg-[#7C3AED] text-white font-bold';
    if (d.level === 3) return 'bg-[#A855F7]/80 text-white font-semibold';
    if (d.level === 2) return 'bg-[#C084FC]/35 text-purple-950 dark:text-purple-100 font-semibold';
    if (d.level === 1) return isDarkMode ? 'bg-white/[0.1] text-zinc-200' : 'bg-slate-200/85 text-slate-700';
    return isDarkMode ? 'bg-white/[0.04] text-zinc-500' : 'bg-slate-100 text-slate-400';
  };

  return (
    <div className="flex flex-col flex-1 justify-between gap-2 select-none" onMouseLeave={() => setHoveredIdx(null)}>
      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400 min-h-[16px]">
        <span className="font-medium">28-Day Intensity</span>
        {hovered ? (
          <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
            {hovered.iso.slice(5)} · {hovered.count} visits · {fmtCompactInr(hovered.revenue)}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-[9px]">
            <span className="w-2 h-2 rounded-[3px] bg-slate-200 dark:bg-white/10" />
            <span className={`w-2 h-2 rounded-[3px] ${tone === 'teal' ? 'bg-[#14B8A6]' : 'bg-[#A855F7]'}`} />
            <span className={`w-2 h-2 rounded-[3px] ${tone === 'teal' ? 'bg-[#0D9488]' : 'bg-[#7C3AED]'}`} />
            <span>Peak</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1.5 flex-1">
        {safe.map((d, idx) => (
          <div
            key={`${d.iso}-${idx}`}
            onMouseEnter={() => setHoveredIdx(idx)}
            className={`rounded-[8px] flex items-center justify-center text-[10px] tabular-nums cursor-pointer transition-transform duration-150 hover:scale-105 ${getTileClass(d)}`}
          >
            {d.day}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 8. CONTRIBUTION DOT MATRIX
 * ───────────────────────────────────────────────────────────────────────────── */
export interface DotBucketDatum {
  label: string;
  count: number;
  level: number;
  isPeak?: boolean;
}

export const ContributionDotMatrix: React.FC<{
  buckets: DotBucketDatum[];
  tone?: SalonChartTone;
  peakBadge?: string;
  isDarkMode?: boolean;
}> = ({ buckets, tone = 'sky', peakBadge, isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = buckets.slice(0, 7);
  const peakIdx = safe.findIndex((b) => b.isPeak);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIdx >= 0 ? peakIdx : 0;
  const active = safe[activeIdx];
  const palette = SALON_TONE_GRADIENTS[tone];

  return (
    <div
      className="relative flex flex-col items-center justify-end gap-1.5 pt-5 select-none min-w-0 flex-1"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {active && (
        <div
          className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-10 px-2 py-[2px] rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap ${
            isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
          }`}
        >
          {hoveredIdx !== null ? `${active.label}: ${active.count}` : peakBadge || `Peak: ${active.label}`}
        </div>
      )}

      <div className="flex items-end justify-center gap-1.5 w-full">
        {safe.map((b, idx) => {
          const isAct = activeIdx === idx;
          const level = Math.max(1, Math.min(5, b.level));
          return (
            <div key={`${b.label}-${idx}`} onMouseEnter={() => setHoveredIdx(idx)} className="flex flex-col items-center gap-[3px] cursor-pointer">
              {[5, 4, 3, 2, 1].map((row) => {
                const filled = row <= level;
                const opacity = filled ? (isAct ? 1 : 0.4 + row * 0.11) : 1;
                return (
                  <span
                    key={row}
                    style={{
                      backgroundColor: filled
                        ? palette.solid
                        : isDarkMode
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(15,23,42,0.055)',
                      opacity
                    }}
                    className="w-[10px] h-[10px] rounded-[3.5px] transition-opacity duration-150"
                  />
                );
              })}
              <span
                className={`text-[8.5px] tabular-nums mt-0.5 ${
                  isAct ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-zinc-500'
                }`}
              >
                {b.label.slice(0, 3)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 9. PROPORTIONAL SEGMENTED PILL TRACK (60fps Pure CSS)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface ProportionalSegment {
  label: string;
  valueLabel: string;
  pct: number;
  tone: SalonChartTone;
}

export const ProportionalPillTrack: React.FC<{
  segments: ProportionalSegment[];
  showLegendRows?: boolean;
  compact?: boolean;
  isDarkMode?: boolean;
}> = ({ segments, showLegendRows = true, compact = false, isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.pct), 0) || 100;

  return (
    <div className="space-y-2 w-full min-w-0 select-none" onMouseLeave={() => setHoveredIdx(null)}>
      <div className={`w-full ${compact ? 'h-[8px]' : 'h-[11px]'} rounded-full bg-slate-200/75 dark:bg-white/[0.08] p-[1.5px] flex gap-[3px]`}>
        {segments.map((seg, idx) => {
          const widthPct = Math.max(seg.pct > 0 ? 6 : 0, (Math.max(0, seg.pct) / total) * 100);
          if (widthPct <= 0) return null;
          const g = SALON_TONE_GRADIENTS[seg.tone];
          const isAct = hoveredIdx === idx;
          return (
            <div
              key={seg.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              style={{
                width: `${widthPct}%`,
                backgroundImage: `linear-gradient(90deg, ${g.start} 0%, ${g.end} 100%)`,
                transition: 'width 240ms ease, opacity 140ms ease'
              }}
              className={`h-full rounded-full cursor-pointer ${hoveredIdx !== null && !isAct ? 'opacity-40' : 'opacity-100'}`}
              title={`${seg.label}: ${seg.valueLabel} (${Math.round(seg.pct)}%)`}
            />
          );
        })}
      </div>

      {showLegendRows && (
        <div className="space-y-1.5">
          {segments.map((seg, idx) => {
            const g = SALON_TONE_GRADIENTS[seg.tone];
            const isAct = hoveredIdx === idx;
            return (
              <div
                key={seg.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                className={`flex items-center justify-between gap-2 text-[11px] rounded-lg px-1 -mx-1 py-0.5 transition-colors cursor-pointer ${
                  isAct ? (isDarkMode ? 'bg-white/[0.06]' : 'bg-slate-900/[0.04]') : ''
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: g.solid }} />
                  <span className="text-slate-600 dark:text-zinc-300 font-medium truncate">{seg.label}</span>
                </span>
                <span className="font-semibold tabular-nums text-slate-950 dark:text-white shrink-0">
                  {seg.valueLabel}
                  <span className="text-[9.5px] font-normal text-slate-400 dark:text-zinc-500 ml-1">
                    {Math.round(seg.pct)}%
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 10. LINEAR SENTIMENT SCALE + CIRCULAR STEP PROGRESS + REAL PER-SLIDE SPOTLIGHT BARS
 * ───────────────────────────────────────────────────────────────────────────── */
export const LinearSentimentScale: React.FC<{
  rating: number;
  isDarkMode?: boolean;
}> = ({ rating }) => {
  const clamped = Math.max(0, Math.min(5, rating));
  const pct = (clamped / 5) * 100;
  const stops = ['1★', '2★', '3★', '4★', '5★'];

  return (
    <div className="w-full space-y-1.5 select-none">
      <div className="relative w-full h-2.5 rounded-full bg-slate-200/80 dark:bg-white/[0.09] flex items-center">
        <div
          style={{
            width: `${pct}%`,
            transition: 'width 280ms ease',
            backgroundImage: 'linear-gradient(90deg, #E11D48 0%, #F59E0B 50%, #0D9488 100%)'
          }}
          className="h-full rounded-full"
        />
        <div
          style={{
            left: `calc(${pct}% - 7px)`,
            transition: 'left 280ms ease'
          }}
          className="absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-[#0D9488] shadow-sm"
        />
      </div>
      <div className="flex items-center justify-between text-[9.5px] tabular-nums text-slate-400 dark:text-zinc-500">
        {stops.map((s, idx) => (
          <span key={s} className={Math.round(clamped) === idx + 1 ? 'font-semibold text-slate-900 dark:text-white' : ''}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
};

export const CircularStepProgress: React.FC<{
  filled: number;
  total?: number;
  tone?: SalonChartTone;
  sizePx?: number;
}> = ({ filled, total = 6, tone = 'pink', sizePx = 16 }) => {
  const g = SALON_TONE_GRADIENTS[tone];
  const clamped = Math.max(0, Math.min(total, filled));
  return (
    <div className="flex items-center gap-1.5 select-none">
      {Array.from({ length: total }).map((_, idx) => {
        const isFilled = idx < clamped;
        return (
          <span
            key={idx}
            style={{
              width: `${sizePx}px`,
              height: `${sizePx}px`,
              backgroundImage: isFilled ? `linear-gradient(135deg, ${g.start} 0%, ${g.end} 100%)` : undefined
            }}
            className={`rounded-full shrink-0 ${isFilled ? 'shadow-xs' : 'bg-slate-200/80 dark:bg-white/[0.09]'}`}
          />
        );
      })}
    </div>
  );
};

export interface SpotlightChartPoint {
  label: string;
  value: number;
  valueLabel: string;
}

/**
 * Real, labeled interactive bar visualization inside Operational Spotlight.
 * Dynamically updates mathematically whenever the user switches slides!
 */
export const SpotlightInteractiveBars: React.FC<{
  title: string;
  series: SpotlightChartPoint[];
}> = ({ title, series }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = series.slice(0, 6);
  const maxVal = Math.max(...safe.map((s) => s.value), 1);
  const active = hoveredIdx !== null ? safe[hoveredIdx] : safe[0];

  return (
    <div
      className="w-full rounded-[14px] px-2.5 py-2 bg-white/[0.11] border border-white/20 space-y-1.5 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="flex items-center justify-between gap-2 text-[9.5px] min-h-[14px]">
        <span className="text-white/75 truncate">{title}</span>
        {active && (
          <span className="font-semibold tabular-nums text-white shrink-0 truncate max-w-[55%]">
            {hoveredIdx !== null ? active.valueLabel : `${active.label}: ${active.valueLabel}`}
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-2 h-[48px] pt-1">
        {safe.map((pt, idx) => {
          const hPct = Math.max(16, Math.round((pt.value / maxVal) * 100));
          const isHov = hoveredIdx === idx;
          return (
            <div
              key={`${pt.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              className="flex-1 h-full flex flex-col items-center justify-end gap-1 cursor-pointer min-w-0"
            >
              <div className="w-full flex-1 flex items-end justify-center">
                <div
                  style={{
                    height: `${hPct}%`,
                    transition: 'height 240ms ease, opacity 140ms ease'
                  }}
                  className={`w-full max-w-[20px] rounded-full ${
                    isHov ? 'bg-white shadow-xs' : 'bg-white/70 hover:bg-white/90'
                  }`}
                />
              </div>
              <span className={`text-[8.5px] leading-none truncate max-w-full ${isHov ? 'text-white font-semibold' : 'text-white/70'}`}>
                {pt.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────────
 * 11. 5 DASHBOARD-GRADE 60fps MICRO-VISUALS FOR ALL 12 SALON SUB-PAGES (82–88px)
 * ───────────────────────────────────────────────────────────────────────────── */
export const MicroGradientRing: React.FC<{
  pct: number;
  tone?: SalonChartTone;
  sizePx?: number;
}> = ({ pct, tone = 'blue', sizePx = 42 }) => {
  const uid = useId().replace(/:/g, '');
  const g = SALON_TONE_GRADIENTS[tone];
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 16;
  const c = 2 * Math.PI * r;
  const dash = (clamped / 100) * c;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center select-none"
      style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
    >
      <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90">
        <defs>
          <linearGradient id={`mgr-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={g.start} />
            <stop offset="100%" stopColor={g.end} />
          </linearGradient>
        </defs>
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="transparent"
          stroke="currentColor"
          className="text-slate-200/80 dark:text-white/10"
          strokeWidth="4.4"
        />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="transparent"
          stroke={`url(#mgr-${uid})`}
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          style={{ transition: 'stroke-dasharray 260ms ease' }}
        />
      </svg>
      <span className="absolute text-[9.5px] font-bold tabular-nums text-slate-800 dark:text-zinc-100">
        {clamped}%
      </span>
    </div>
  );
};

export const MicroCapsuleBars: React.FC<{
  values: number[];
  tone?: SalonChartTone;
  labels?: string[];
}> = ({ values, tone = 'purple', labels }) => {
  const g = SALON_TONE_GRADIENTS[tone];
  const safe = values.length > 0 ? values.slice(0, 6) : [25, 45, 65, 50, 80];
  const max = Math.max(...safe, 1);

  return (
    <div className="flex items-end gap-[3.5px] h-[34px] w-[58px] shrink-0 select-none">
      {safe.map((v, idx) => {
        const hPct = Math.max(18, Math.round((v / max) * 100));
        return (
          <div
            key={idx}
            data-tahoe-tooltip={labels?.[idx] ? `${labels[idx]}: ${v}` : undefined}
            style={{
              height: `${hPct}%`,
              backgroundImage: `linear-gradient(180deg, ${g.start} 0%, ${g.end} 100%)`,
              opacity: idx === safe.length - 1 || v === max ? 1 : 0.72
            }}
            className="flex-1 rounded-full transition-opacity duration-150 hover:opacity-100"
          />
        );
      })}
    </div>
  );
};

export const MicroSmoothSparkline: React.FC<{
  values: number[];
  tone?: SalonChartTone;
}> = ({ values, tone = 'blue' }) => {
  const uid = useId().replace(/:/g, '');
  const g = SALON_TONE_GRADIENTS[tone];
  const safe = values.length >= 2 ? values.slice(0, 8) : [20, 42, 36, 58, 52, 74];
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const span = Math.max(max - min, 1);
  const w = 68;
  const h = 34;
  const pts = safe.map((v, i) => ({
    x: 4 + (i / Math.max(safe.length - 1, 1)) * (w - 8),
    y: 4 + (h - 8) - ((v - min) / span) * (h - 8)
  }));
  const d = buildSmoothBezier(pts);
  const area = `${d} L ${pts[pts.length - 1].x} ${h - 2} L ${pts[0].x} ${h - 2} Z`;
  const last = pts[pts.length - 1];

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible select-none">
      <defs>
        <linearGradient id={`msl-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={g.start} />
          <stop offset="100%" stopColor={g.end} />
        </linearGradient>
        <linearGradient id={`msa-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={g.solid} stopOpacity="0.24" />
          <stop offset="100%" stopColor={g.solid} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#msa-${uid})`} />
      <path d={d} fill="none" stroke={`url(#msl-${uid})`} strokeWidth="2.1" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="2.8" fill={g.solid} />
    </svg>
  );
};

export const MicroStepDots: React.FC<{
  filled: number;
  total?: number;
  tone?: SalonChartTone;
}> = ({ filled, total = 5, tone = 'purple' }) => {
  const g = SALON_TONE_GRADIENTS[tone];
  const clamped = Math.max(0, Math.min(total, filled));
  return (
    <div className="flex items-center gap-1 shrink-0 select-none">
      {Array.from({ length: total }).map((_, idx) => {
        const on = idx < clamped;
        return (
          <span
            key={idx}
            style={{
              backgroundImage: on ? `linear-gradient(135deg, ${g.start} 0%, ${g.end} 100%)` : undefined
            }}
            className={`w-[9px] h-[9px] rounded-full ${on ? '' : 'bg-slate-200/80 dark:bg-white/[0.1]'}`}
          />
        );
      })}
    </div>
  );
};

export const MicroProportionalTrack: React.FC<{
  segments: Array<{ pct: number; tone: SalonChartTone; label?: string }>;
}> = ({ segments }) => {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.pct), 0) || 100;
  return (
    <div className="w-full h-[6px] rounded-full bg-slate-200/75 dark:bg-white/[0.09] overflow-hidden flex gap-[2px]">
      {segments.map((seg, idx) => {
        const w = Math.max(seg.pct > 0 ? 5 : 0, (Math.max(0, seg.pct) / total) * 100);
        if (w <= 0) return null;
        const g = SALON_TONE_GRADIENTS[seg.tone];
        return (
          <div
            key={`${seg.label || idx}`}
            data-tahoe-tooltip={seg.label ? `${seg.label}: ${Math.round(seg.pct)}%` : undefined}
            style={{
              width: `${w}%`,
              backgroundImage: `linear-gradient(90deg, ${g.start} 0%, ${g.end} 100%)`
            }}
            className="h-full rounded-full"
          />
        );
      })}
    </div>
  );
};

/* Legacy aliases kept for seamless compilation across any untouched callers */
export const MicroSegmentedBar: React.FC<{
  segments: Array<{ pct: number; color: string; label?: string }>;
  hatched?: boolean;
}> = ({ segments }) => {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.pct), 0) || 100;
  return (
    <div className="w-full h-[6px] rounded-full bg-slate-200/75 dark:bg-white/[0.09] overflow-hidden flex gap-[2px]">
      {segments.map((seg, idx) => {
        const w = Math.max(seg.pct > 0 ? 4 : 0, (Math.max(0, seg.pct) / total) * 100);
        if (w <= 0) return null;
        return (
          <div
            key={`${seg.label || idx}`}
            data-tahoe-tooltip={seg.label ? `${seg.label}: ${Math.round(seg.pct)}%` : undefined}
            style={{ width: `${w}%`, backgroundColor: seg.color }}
            className="h-full rounded-full"
          />
        );
      })}
    </div>
  );
};

export const MicroComplianceRing: React.FC<{
  pct: number;
  color?: string;
  sizePx?: number;
}> = ({ pct, color = '#0D9488', sizePx = 38 }) => (
  <MicroGradientRing
    pct={pct}
    sizePx={sizePx}
    tone={
      color === '#6366f1'
        ? 'purple'
        : color === '#0ea5e9'
        ? 'sky'
        : color === '#f43f5e'
        ? 'coral'
        : color === '#f59e0b'
        ? 'amber'
        : 'teal'
    }
  />
);
