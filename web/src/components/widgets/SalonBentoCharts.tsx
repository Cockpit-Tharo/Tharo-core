'use client';

import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import bentoStyles from './SalonBento.module.css';

/* ─────────────────────────────────────────────────────────────────────────────
 * TACTILE FINTECH STUDIO OPAQUE PALETTE + SEMANTIC STATUS ACCENTS
 * Unified tokens (#1E1F1E Charcoal, #95F29B Mint, #A799FF Lavender, #10B981 Emerald,
 * #F59E0B Amber, #EF4444 Coral) with full backward compatibility for sub-page tones.
 * ───────────────────────────────────────────────────────────────────────────── */
export type SalonChartTone =
  | 'charcoal'
  | 'mint'
  | 'lavender'
  | 'emerald'
  | 'neutral'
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
  charcoal: { start: '#1E1F1E', end: '#1E1F1E', solid: '#1E1F1E', softBg: 'rgba(30, 31, 30, 0.10)' },
  mint: { start: '#95F29B', end: '#95F29B', solid: '#95F29B', softBg: 'rgba(149, 242, 155, 0.22)' },
  lavender: { start: '#A799FF', end: '#A799FF', solid: '#A799FF', softBg: 'rgba(167, 153, 255, 0.22)' },
  emerald: { start: '#10B981', end: '#10B981', solid: '#10B981', softBg: 'rgba(16, 185, 129, 0.14)' },
  neutral: { start: '#CBD5E1', end: '#CBD5E1', solid: '#CBD5E1', softBg: 'rgba(203, 213, 225, 0.22)' },
  blue: { start: '#1E1F1E', end: '#1E1F1E', solid: '#1E1F1E', softBg: 'rgba(30, 31, 30, 0.12)' },
  purple: { start: '#A799FF', end: '#A799FF', solid: '#A799FF', softBg: 'rgba(167, 153, 255, 0.18)' },
  pink: { start: '#A799FF', end: '#A799FF', solid: '#A799FF', softBg: 'rgba(167, 153, 255, 0.18)' },
  teal: { start: '#10B981', end: '#10B981', solid: '#10B981', softBg: 'rgba(16, 185, 129, 0.14)' },
  sky: { start: '#94A3B8', end: '#94A3B8', solid: '#94A3B8', softBg: 'rgba(148, 163, 184, 0.16)' },
  coral: { start: '#EF4444', end: '#EF4444', solid: '#EF4444', softBg: 'rgba(239, 68, 68, 0.14)' },
  amber: { start: '#F59E0B', end: '#F59E0B', solid: '#F59E0B', softBg: 'rgba(245, 158, 11, 0.14)' },
  indigo: { start: '#A799FF', end: '#A799FF', solid: '#A799FF', softBg: 'rgba(167, 153, 255, 0.18)' },
  terracotta: { start: '#F59E0B', end: '#F59E0B', solid: '#F59E0B', softBg: 'rgba(245, 158, 11, 0.14)' },
  slate: { start: '#94A3B8', end: '#94A3B8', solid: '#94A3B8', softBg: 'rgba(148, 163, 184, 0.16)' }
};

/** Adapts deep Charcoal marks to crisp Alabaster on dark Obsidian cards (>15:1 contrast). */
export function resolveAdaptiveToneColor(tone: SalonChartTone, isDarkMode: boolean): string {
  if (isDarkMode && (tone === 'charcoal' || tone === 'blue')) return '#E8EAE6';
  if (isDarkMode && tone === 'mint') return '#82E489';
  if (isDarkMode && (tone === 'lavender' || tone === 'purple' || tone === 'indigo' || tone === 'pink')) return '#9D8FFF';
  if (isDarkMode && tone === 'neutral') return '#525866';
  return SALON_TONE_GRADIENTS[tone].solid;
}

/**
 * Computes nice rounded Y-axis tick intervals (e.g., ₹0, ₹500, ₹1k minimum when all values are ₹0)
 * eliminating duplicate rounded ticks like ₹0 / ₹1 / ₹1.
 */
function computeNiceAxisDomain(maxRaw: number, isCurrency: boolean): { maxVal: number; ticks: [number, number, number] } {
  if (!Number.isFinite(maxRaw) || maxRaw <= 0) {
    const floor = isCurrency ? 1000 : 10;
    return { maxVal: floor, ticks: [0, floor / 2, floor] };
  }
  const exp = Math.floor(Math.log10(maxRaw));
  const pow = Math.pow(10, exp);
  const norm = maxRaw / pow;
  let niceNorm = 1;
  if (norm <= 1) niceNorm = 1;
  else if (norm <= 2) niceNorm = 2;
  else if (norm <= 4) niceNorm = 4;
  else if (norm <= 5) niceNorm = 5;
  else if (norm <= 8) niceNorm = 8;
  else niceNorm = 10;

  let niceMax = niceNorm * pow;
  if (niceMax < (isCurrency ? 100 : 2)) {
    niceMax = isCurrency ? 100 : 2;
  }
  // Ensure midpoint is an exact integer so ticks are always distinct
  if (niceMax % 2 !== 0) {
    niceMax += 1;
  }
  return { maxVal: niceMax, ticks: [0, niceMax / 2, niceMax] };
}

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

function buildSmoothBezier(
  pts: Array<{ x: number; y: number }>,
  clampBounds?: { minY: number; maxY: number }
): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  const clampY = (y: number) =>
    clampBounds ? Math.max(clampBounds.minY, Math.min(clampBounds.maxY, y)) : y;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    let cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    let cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    // Keep flat zero-to-zero segments strictly flat on baseline (zero Catmull-Rom undershoot)
    if (Math.abs(p1.y - p2.y) < 0.5) {
      cp1y = p1.y;
      cp2y = p2.y;
    }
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

const DualCurveBenchmarkSplineInner: React.FC<{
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

  const padL = compact ? 6 : 42;
  const padR = compact ? 6 : 14;
  const padT = compact ? 8 : 34;
  const padB = compact ? 8 : 24;

  const {
    safe,
    hasSecondary,
    isAllZero,
    maxVal,
    minVal,
    span,
    axisTicks,
    plotW,
    plotH,
    primaryPts,
    secondaryPts,
    primaryPath,
    secondaryPath,
    areaPath,
    secondaryAreaPath,
    peakIdx
  } = useMemo(() => {
    const safeArr =
      data.length >= 2
        ? data
        : [
            { label: '9 AM', value: 0, secondaryValue: 0 },
            { label: '12 PM', value: 0, secondaryValue: 0 },
            { label: '3 PM', value: 0, secondaryValue: 0 },
            { label: '6 PM', value: 0, secondaryValue: 0 }
          ];
    const hasSec = safeArr.some((d) => typeof d.secondaryValue === 'number' && !compact);
    const allVals = safeArr.flatMap((d) => [Number(d.value || 0), ...(hasSec ? [Number(d.secondaryValue || 0)] : [])]);
    const rawMax = Math.max(...allVals, 0);
    const zeroState = rawMax <= 0;
    const { maxVal: niceMax, ticks } = computeNiceAxisDomain(rawMax, isCurrency);
    const mn = 0;
    const sp = Math.max(niceMax - mn, 1);
    const pW = Math.max(20, w - padL - padR);
    const pH = Math.max(16, h - padT - padB);
    const pPts = safeArr.map((d, i) => ({
      x: padL + (i / Math.max(safeArr.length - 1, 1)) * pW,
      y: padT + pH - ((Math.max(0, Number(d.value || 0)) - mn) / sp) * pH
    }));
    const sPts = hasSec
      ? safeArr.map((d, i) => ({
          x: padL + (i / Math.max(safeArr.length - 1, 1)) * pW,
          y: padT + pH - ((Math.max(0, Number(d.secondaryValue || 0)) - mn) / sp) * pH
        }))
      : [];
    const bounds = { minY: padT, maxY: padT + pH };
    const pPath = buildSmoothBezier(pPts, bounds);
    const sPath = hasSec ? buildSmoothBezier(sPts, bounds) : '';
    const aPath =
      !zeroState && pPts.length >= 2
        ? `${pPath} L ${pPts[pPts.length - 1].x} ${padT + pH} L ${pPts[0].x} ${padT + pH} Z`
        : '';
    const sAreaPath =
      !zeroState && hasSec && sPts.length >= 2
        ? `${sPath} L ${sPts[sPts.length - 1].x} ${padT + pH} L ${sPts[0].x} ${padT + pH} Z`
        : '';
    const pkIdx = safeArr.reduce((best, item, idx) => (Number(item.value || 0) > Number(safeArr[best].value || 0) ? idx : best), 0);
    return {
      safe: safeArr,
      hasSecondary: hasSec,
      isAllZero: zeroState,
      maxVal: niceMax,
      minVal: mn,
      span: sp,
      axisTicks: ticks,
      plotW: pW,
      plotH: pH,
      primaryPts: pPts,
      secondaryPts: sPts,
      primaryPath: pPath,
      secondaryPath: sPath,
      areaPath: aPath,
      secondaryAreaPath: sAreaPath,
      peakIdx: pkIdx
    };
  }, [data, compact, isCurrency, w, h, padL, padR, padT, padB]);

  const primaryColor = resolveAdaptiveToneColor(primaryTone, isDarkMode);
  const secondaryColor = resolveAdaptiveToneColor(secondaryTone, isDarkMode);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : !compact && !isAllZero && maxVal > 0 ? peakIdx : null;
  const activeDatum = activeIdx !== null ? safe[activeIdx] : null;
  const activePt = activeIdx !== null ? primaryPts[activeIdx] : null;
  const formatVal = (v: number) => {
    if (!isCurrency) return Math.round(v).toLocaleString('en-IN');
    if (v >= 1000 && v < 10000 && v % 500 === 0) return `₹${v / 1000}k`;
    return fmtCompactInr(v);
  };

  return (
    <div
      ref={ref}
      className={`relative w-full ${compact ? 'h-[54px]' : 'flex-1 min-h-[154px]'} select-none`}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block overflow-visible">
        <defs>
          <linearGradient id={`sp-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity={isDarkMode ? 0.22 : 0.14} />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`sp-sec-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={secondaryColor} stopOpacity={isDarkMode ? 0.22 : 0.16} />
            <stop offset="100%" stopColor={secondaryColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {!compact &&
          axisTicks.map((tickVal, tIdx) => {
            const ratio = span > 0 ? (tickVal - minVal) / span : 0;
            const yPos = padT + plotH * (1 - ratio);
            return (
              <g key={`${tickVal}-${tIdx}`}>
                <line
                  x1={padL}
                  x2={w - padR}
                  y1={yPos}
                  y2={yPos}
                  stroke={isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(20,21,20,0.07)'}
                  strokeDasharray={tIdx === 0 ? (isAllZero ? '4 4' : undefined) : '3 4'}
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={yPos + 3}
                  textAnchor="end"
                  className="fill-[#6B7280] dark:fill-zinc-500 text-[9.5px] tabular-nums"
                >
                  {formatVal(tickVal)}
                </text>
              </g>
            );
          })}

        {secondaryAreaPath && <path d={secondaryAreaPath} fill={`url(#sp-sec-area-${uid})`} />}
        {areaPath && <path d={areaPath} fill={`url(#sp-area-${uid})`} />}

        {activePt && !compact && (
          <line
            x1={activePt.x}
            x2={activePt.x}
            y1={padT}
            y2={padT + plotH}
            stroke={isDarkMode ? 'rgba(255,255,255,0.2)' : 'rgba(20,21,20,0.16)'}
            strokeDasharray="2.5 3"
            strokeWidth="1"
          />
        )}

        {secondaryPath && !isAllZero && (
          <path
            d={secondaryPath}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.95"
          />
        )}

        <path
          d={primaryPath}
          fill="none"
          stroke={primaryColor}
          strokeWidth={compact ? 2 : 2.3}
          strokeLinecap="round"
          strokeDasharray={isAllZero && !compact ? '4 4' : undefined}
          opacity={isAllZero && !compact ? 0.35 : 1}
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
                  fill={isDarkMode ? '#17181B' : '#FFFFFF'}
                  stroke={secondaryColor}
                  strokeWidth="2"
                />
              )}
              {(isAct || (!compact && !isAllZero && safe.length <= 7)) && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isAct ? (compact ? 3.5 : 4.5) : 2.5}
                  fill={isDarkMode ? '#17181B' : '#FFFFFF'}
                  stroke={primaryColor}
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
                    ? 'fill-[#141514] dark:fill-white font-semibold'
                    : 'fill-[#6B7280] dark:fill-zinc-500'
                }`}
              >
                {d.label.slice(0, 5)}
              </text>
            );
          })}
      </svg>

      {isAllZero && !compact && hoveredIdx === null && (
        <div
          style={{ top: `${padT + Math.max(8, plotH * 0.36)}px`, left: `${padL + plotW / 2}px` }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10 px-3 py-1 rounded-full text-[10.5px] font-medium whitespace-nowrap bg-[#F5F6F3] dark:bg-[#202226] text-[#6B7280] dark:text-zinc-400 border border-[#E6E8E4] dark:border-[#2E3036]"
        >
          No transactions logged yet for this period
        </div>
      )}

      {activeDatum && activePt && (
        <div
          style={{
            left: `${Math.max(54, Math.min(w - 58, activePt.x))}px`,
            top: compact ? '0px' : `${Math.max(2, Math.min(padT + plotH - 36, activePt.y - 32))}px`
          }}
          className={`pointer-events-none absolute -translate-x-1/2 z-20 px-2.5 py-[3px] rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap flex items-center gap-1.5 ${
            isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
          }`}
        >
          <span className="opacity-70 font-medium">{activeDatum.label}</span>
          <span>{formatVal(Number(activeDatum.value || 0))}</span>
          {hasSecondary && typeof activeDatum.secondaryValue === 'number' && (
            <>
              <span className="opacity-35">·</span>
              <span style={{ color: isDarkMode ? '#6D5BD0' : '#A799FF' }} title={secondaryLabel}>
                {formatVal(Number(activeDatum.secondaryValue || 0))}
              </span>
            </>
          )}
          <span className="sr-only">{primaryLabel}</span>
        </div>
      )}
    </div>
  );
};

export const DualCurveBenchmarkSpline = memo(DualCurveBenchmarkSplineInner);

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

const SLICE_TONE_ORDER: SalonChartTone[] = ['charcoal', 'mint', 'lavender', 'slate', 'amber'];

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

const HeroMultiSegmentRingInner: React.FC<{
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

  const box = 164;
  const cx = box / 2;
  const cy = box / 2;
  const r = 64;

  const { effectiveSlices, arcs, n } = useMemo(() => {
    const safe = slices.length > 0 ? slices.filter((sl) => sl.pctRevenue > 0) : [];
    const eff =
      safe.length > 0
        ? safe
        : [{ id: 'empty', name: 'No Data', pctRevenue: 100, tone: 'slate' as SalonChartTone }];
    const totalPct = eff.reduce((s, sl) => s + Math.max(sl.pctRevenue, 0), 0) || 100;
    const count = eff.length;
    const capDeg = ((strokeWidth / 2) / r) * (180 / Math.PI);
    const visualGapDeg = (6 / r) * (180 / Math.PI);
    const gapDeg = count > 1 ? Math.min(capDeg * 2 + visualGapDeg, 300 / count) : 0;
    const availableDeg = Math.max(24, 360 - count * gapDeg);
    const minArcDeg = count > 1 ? Math.min(8, availableDeg / (count * 2)) : availableDeg;

    const rawDegs = eff.map((sl) => (Math.max(sl.pctRevenue, 0) / totalPct) * availableDeg);
    const deficit = rawDegs.reduce((sum, deg) => sum + Math.max(0, minArcDeg - deg), 0);
    const surplusPool = rawDegs.reduce((sum, deg) => sum + Math.max(0, deg - minArcDeg), 0);

    const normalizedDegs = rawDegs.map((deg) => {
      if (deg < minArcDeg) return minArcDeg;
      if (deficit > 0 && surplusPool > 0) {
        return deg - ((deg - minArcDeg) / surplusPool) * deficit;
      }
      return deg;
    });

    const computedArcs = normalizedDegs.reduce<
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
      const sl = eff[idx];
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

    return { effectiveSlices: eff, arcs: computedArcs, n: count };
  }, [slices, strokeWidth, uid]);

  const hovered = hoveredId ? effectiveSlices.find((s) => s.id === hoveredId) || null : null;
  const isLarge = sizePx >= 156;
  const isSmall = sizePx <= 96;

  return (
    <div
      className={`relative shrink-0 flex items-center justify-center select-none ${bentoStyles.bentoRingBox}`}
      style={{ '--bento-ring-size': `${sizePx}px` } as React.CSSProperties}
      onMouseLeave={() => {
        setHoveredId(null);
        onHoverSlice?.(null);
      }}
    >
      <svg viewBox={`0 0 ${box} ${box}`} className="w-full h-full overflow-visible">
        <defs>
          {arcs.map(({ gradId, tone }) => {
            const c = resolveAdaptiveToneColor(tone, isDarkMode);
            return (
              <linearGradient key={gradId} id={gradId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={c} />
                <stop offset="100%" stopColor={c} />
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

export const HeroMultiSegmentRing = memo(HeroMultiSegmentRingInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 3. CONCENTRIC MULTI-RING RADIAL ARCS (60fps Pure CSS Transitions)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface ConcentricRingItem {
  label: string;
  pct: number;
  tone: SalonChartTone;
  detail?: string;
}

const ConcentricRadialRingsInner: React.FC<{
  rings: ConcentricRingItem[];
  sizePx?: number;
  showLeaderLines?: boolean;
  isDarkMode?: boolean;
}> = ({ rings, sizePx = 148, showLeaderLines = true, isDarkMode = false }) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = useMemo(() => rings.slice(0, 3), [rings]);
  const radii = [56, 42, 28];
  const strokeW = sizePx >= 150 ? 9.5 : 8.5;
  const cx = 74;
  const cy = 74;
  const arcSpan = 0.72;

  return (
    <div
      className={`${
        showLeaderLines
          ? 'w-full h-full flex-col-reverse @[360px]:flex-row justify-between'
          : 'w-auto shrink-0 justify-center'
      } flex items-center gap-3 min-w-0 select-none`}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {showLeaderLines && (
        <div className="flex flex-col justify-end gap-2.5 self-stretch @[360px]:self-end pb-1 min-w-0 flex-1 w-full @[360px]:w-auto">
          {safe.map((ring, idx) => {
            const dotColor = resolveAdaptiveToneColor(ring.tone, isDarkMode);
            const isAct = hoveredIdx === idx;
            return (
              <div
                key={ring.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="flex items-center gap-2 cursor-pointer group min-w-0"
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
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
        className={`relative shrink-0 flex items-center justify-center ${bentoStyles.bentoRingBox}`}
        style={{ '--bento-ring-size': `${sizePx}px` } as React.CSSProperties}
      >
        <svg viewBox="0 0 148 148" className="w-full h-full overflow-visible">
          <defs>
            {safe.map((ring, idx) => {
              const c = resolveAdaptiveToneColor(ring.tone, isDarkMode);
              return (
                <linearGradient key={idx} id={`cr-${uid}-${idx}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={c} />
                  <stop offset="100%" stopColor={c} />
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

export const ConcentricRadialRings = memo(ConcentricRadialRingsInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 4. SEGMENTED SPEEDOMETER ARCH GAUGE WITH SMOOTH CSS NEEDLE
 * ───────────────────────────────────────────────────────────────────────────── */
const SPEEDOMETER_SEGMENTS = [
  { name: 'Deficit', startDeg: 180, endDeg: 213, color: '#E11D48' },
  { name: 'Watch', startDeg: 216, endDeg: 249, color: '#F59E0B' },
  { name: 'Balanced', startDeg: 252, endDeg: 285, color: '#38BDF8' },
  { name: 'Strong', startDeg: 288, endDeg: 321, color: '#2563EB' },
  { name: 'Optimal', startDeg: 324, endDeg: 358, color: '#7C3AED' }
];

const SegmentedSpeedometerGaugeInner: React.FC<{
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

  const segmentPaths = useMemo(() => {
    const polar = (deg: number, radius: number) => {
      const rad = (deg * Math.PI) / 180;
      return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
    };
    return SPEEDOMETER_SEGMENTS.map((seg) => {
      const p1 = polar(seg.startDeg, r);
      const p2 = polar(seg.endDeg, r);
      return {
        ...seg,
        d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
      };
    });
  }, []);

  const needleAngle = -88 + (clamped / 100) * 176;

  return (
    <div
      className={`relative shrink-0 flex flex-col items-center justify-end select-none ${bentoStyles.bentoGaugeBox}`}
      style={{ '--bento-gauge-size': `${sizePx}px` } as React.CSSProperties}
      onMouseLeave={() => setHoveredSeg(null)}
    >
      <svg viewBox="0 0 200 112" className="w-full h-full overflow-visible">
        {segmentPaths.map((seg, idx) => {
          const isLit = clamped >= idx * 20;
          const isHov = hoveredSeg === idx;
          return (
            <path
              key={seg.name}
              d={seg.d}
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
          {SPEEDOMETER_SEGMENTS[hoveredSeg].name} Zone
        </div>
      ) : label ? (
        <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 leading-none mt-0.5">
          {label}
        </span>
      ) : null}
    </div>
  );
};

export const SegmentedSpeedometerGauge = memo(SegmentedSpeedometerGaugeInner);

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

const FocusedCapsuleBarChartInner: React.FC<{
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
  const { safe, hasSec, isAllZero, maxVal, peakIdx } = useMemo(() => {
    const s = data.slice(0, compact ? 6 : 8);
    const sec = s.some((d) => typeof d.secondary === 'number');
    const allNums = s.flatMap((d) => [Number(d.primary || 0), ...(sec ? [Number(d.secondary || 0)] : [])]);
    const rawMx = Math.max(...allNums, 0);
    const mx = Math.max(rawMx, 1);
    const pk = s.reduce((best, item, idx) => (Number(item.primary || 0) > Number(s[best]?.primary || 0) ? idx : best), 0);
    return { safe: s, hasSec: sec, isAllZero: rawMx <= 0, maxVal: mx, peakIdx: pk };
  }, [data, compact]);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : !isAllZero ? peakIdx : -1;
  const activeItem = activeIdx >= 0 ? safe[activeIdx] : safe[0];
  const pSolid = resolveAdaptiveToneColor(primaryTone, isDarkMode);
  const sSolid = resolveAdaptiveToneColor(secondaryTone, isDarkMode);

  const safeBadgeText = (d: CapsuleBarDatum): string => {
    if (d.badge && !d.badge.includes('undefined') && !d.badge.includes('NaN')) return d.badge;
    if (d.primaryText && !d.primaryText.includes('undefined') && !d.primaryText.includes('NaN')) return d.primaryText;
    return Number(d.primary || 0).toLocaleString('en-IN');
  };

  return (
    <div
      className="flex flex-col flex-1 min-h-0 justify-between gap-2 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className={`relative flex-1 ${compact ? 'min-h-[76px]' : 'min-h-[140px]'} flex items-end justify-between gap-1.5 px-1 pt-7 pb-1`}>
        {typeof benchmarkPct === 'number' && Number.isFinite(benchmarkPct) && !compact && (
          <div
            style={{ bottom: `${Math.max(20, Math.min(76, benchmarkPct * 0.82))}%` }}
            className="pointer-events-none absolute inset-x-1 border-t border-dashed border-[#D4D8D0] dark:border-white/20 z-20"
          >
            {benchmarkLabel && !benchmarkLabel.includes('undefined') && !benchmarkLabel.includes('NaN') && (
              <span
                className="absolute -top-3 right-0 px-2 py-[1px] rounded-full text-[9px] font-semibold tabular-nums bg-[#FFFFFF] dark:bg-[#17181B] text-[#141514] dark:text-zinc-200 border border-[#D4D8D0] dark:border-[#3A3E47] shadow-2xs"
              >
                {benchmarkLabel}
              </span>
            )}
          </div>
        )}

        {safe.map((d, idx) => {
          const pVal = Number(d.primary || 0);
          const sVal = Number(d.secondary || 0);
          const barCap = typeof benchmarkPct === 'number' && !compact ? 84 : 100;
          const pH = isAllZero ? 8 : Math.max(pVal > 0 ? 10 : 6, Math.round((pVal / maxVal) * barCap));
          const sH = hasSec ? (isAllZero ? 6 : Math.max(sVal > 0 ? 8 : 5, Math.round((sVal / maxVal) * barCap))) : 0;
          const isFocus = activeIdx === idx;
          return (
            <div
              key={`${d.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end gap-1.5 rounded-[12px] px-1 pt-1 pb-1 transition-colors duration-150 cursor-pointer ${
                isFocus
                  ? isDarkMode
                    ? 'bg-white/[0.05] ring-1 ring-white/15'
                    : 'bg-[#F5F6F3] ring-1 ring-[#E2E4DF]'
                  : 'hover:bg-[#F5F6F3]/60 dark:hover:bg-white/[0.03]'
              }`}
            >
              {isFocus && (
                <div
                  className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 z-20 px-2 py-[1.5px] rounded-full text-[9px] font-semibold tabular-nums whitespace-nowrap ${
                    isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
                  }`}
                >
                  {safeBadgeText(d)}
                </div>
              )}

              <div className="w-full flex-1 flex items-end justify-center gap-1 min-h-[42px]">
                <div
                  style={{
                    height: `${pH}%`,
                    backgroundColor: pVal > 0 ? pSolid : isDarkMode ? 'rgba(255,255,255,0.12)' : '#E5E7EB',
                    transition: 'height 240ms ease-out, opacity 150ms ease-out'
                  }}
                  className={`${
                    hasSec ? 'w-[42%] max-w-[16px]' : 'w-[56%] max-w-[24px]'
                  } rounded-t-[8px] rounded-b-[4px] ${hoveredIdx !== null && !isFocus ? 'opacity-45' : 'opacity-100'}`}
                />
                {hasSec && (
                  <div
                    style={{
                      height: `${sH}%`,
                      backgroundColor: sVal > 0 ? sSolid : isDarkMode ? 'rgba(255,255,255,0.08)' : '#EEF0EC',
                      transition: 'height 240ms ease-out, opacity 150ms ease-out'
                    }}
                    className={`w-[42%] max-w-[16px] rounded-t-[8px] rounded-b-[4px] ${
                      hoveredIdx !== null && !isFocus ? 'opacity-40' : 'opacity-95'
                    }`}
                  />
                )}
              </div>

              <span
                className={`text-[9.5px] tabular-nums truncate max-w-full leading-none ${
                  isFocus ? 'font-semibold text-[#141514] dark:text-white' : 'text-[#6B7280] dark:text-zinc-500'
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

export const FocusedCapsuleBarChart = memo(FocusedCapsuleBarChartInner);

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

const HatchedWaterfallFunnelInner: React.FC<{
  stages: FunnelStageDatum[];
  isDarkMode?: boolean;
}> = ({ stages, isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { safe, maxCount } = useMemo(() => {
    const s = stages.slice(0, 5);
    return { safe: s, maxCount: Math.max(...s.map((st) => st.count), 1) };
  }, [stages]);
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

export const HatchedWaterfallFunnel = memo(HatchedWaterfallFunnelInner);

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

const CalendarIntensityHeatmapInner: React.FC<{
  days: CalendarDayDatum[];
  tone?: 'purple' | 'teal' | 'blue';
  isDarkMode?: boolean;
}> = ({ days, tone = 'purple', isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safe = useMemo(() => days.slice(-28), [days]);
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
            className={`min-h-[22px] rounded-[8px] flex items-center justify-center text-[10px] tabular-nums cursor-pointer transition-transform duration-150 hover:scale-105 ${getTileClass(d)}`}
          >
            {d.day}
          </div>
        ))}
      </div>
    </div>
  );
};

export const CalendarIntensityHeatmap = memo(CalendarIntensityHeatmapInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 8. CONTRIBUTION DOT MATRIX
 * ───────────────────────────────────────────────────────────────────────────── */
export interface DotBucketDatum {
  label: string;
  count: number;
  level: number;
  isPeak?: boolean;
}

const ContributionDotMatrixInner: React.FC<{
  buckets: DotBucketDatum[];
  tone?: SalonChartTone;
  peakBadge?: string;
  isDarkMode?: boolean;
  slaBreach?: boolean;
}> = ({ buckets, tone = 'amber', peakBadge, isDarkMode = false, slaBreach = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { safe, peakIdx } = useMemo(() => {
    const s = buckets.slice(0, 7);
    return { safe: s, peakIdx: s.findIndex((b) => b.isPeak) };
  }, [buckets]);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIdx >= 0 ? peakIdx : 0;
  const active = safe[activeIdx];
  const baseSolid = resolveAdaptiveToneColor(tone, isDarkMode);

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
          const level = b.count <= 0 ? 0 : Math.max(1, Math.min(5, b.level));
          return (
            <div key={`${b.label}-${idx}`} onMouseEnter={() => setHoveredIdx(idx)} className="flex flex-col items-center gap-[3px] cursor-pointer">
              {[5, 4, 3, 2, 1].map((row) => {
                const filled = row <= level;
                const dotFill = !filled
                  ? isDarkMode
                    ? 'rgba(255,255,255,0.09)'
                    : '#E5E7EB'
                  : slaBreach && (row >= 4 || b.isPeak)
                  ? '#EF4444'
                  : baseSolid;
                const opacity = filled ? (isAct ? 1 : 0.65 + row * 0.07) : 1;
                return (
                  <span
                    key={row}
                    style={{
                      backgroundColor: dotFill,
                      opacity
                    }}
                    className="w-[10px] h-[10px] rounded-[3.5px] transition-opacity duration-150"
                  />
                );
              })}
              <span
                className={`text-[8.5px] tabular-nums mt-0.5 ${
                  isAct ? 'font-semibold text-[#141514] dark:text-white' : 'text-[#6B7280] dark:text-zinc-500'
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

export const ContributionDotMatrix = memo(ContributionDotMatrixInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 9. PROPORTIONAL SEGMENTED PILL TRACK (60fps Pure CSS)
 * ───────────────────────────────────────────────────────────────────────────── */
export interface ProportionalSegment {
  label: string;
  valueLabel: string;
  pct: number;
  tone: SalonChartTone;
}

const ProportionalPillTrackInner: React.FC<{
  segments: ProportionalSegment[];
  showLegendRows?: boolean;
  compact?: boolean;
  isDarkMode?: boolean;
}> = ({ segments, showLegendRows = true, compact = false, isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const rawTotal = useMemo(
    () => segments.reduce((s, seg) => s + Math.max(0, Number(seg.pct || 0)), 0),
    [segments]
  );
  const total = rawTotal > 0 ? rawTotal : 100;

  return (
    <div className="space-y-2 w-full min-w-0 select-none" onMouseLeave={() => setHoveredIdx(null)}>
      <div className={`w-full ${compact ? 'h-[9px]' : 'h-[11px]'} rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] p-[1.5px] flex gap-[3px]`}>
        {rawTotal <= 0 ? (
          <div className="w-full h-full rounded-full bg-[#E2E5DE] dark:bg-white/[0.07]" />
        ) : (
          segments.map((seg, idx) => {
            const pctVal = Math.max(0, Number(seg.pct || 0));
            const widthPct = Math.max(pctVal > 0 ? 6 : 0, (pctVal / total) * 100);
            if (widthPct <= 0) return null;
            const fill = resolveAdaptiveToneColor(seg.tone, isDarkMode);
            const isAct = hoveredIdx === idx;
            return (
              <div
                key={seg.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: fill,
                  transition: 'width 220ms ease-out, opacity 150ms ease-out'
                }}
                className={`h-full rounded-full cursor-pointer ${hoveredIdx !== null && !isAct ? 'opacity-40' : 'opacity-100'}`}
                title={`${seg.label}: ${seg.valueLabel} (${Math.round(pctVal)}%)`}
              />
            );
          })
        )}
      </div>

      {showLegendRows && (
        <div className="space-y-1.5">
          {segments.map((seg, idx) => {
            const dotColor = resolveAdaptiveToneColor(seg.tone, isDarkMode);
            const isAct = hoveredIdx === idx;
            return (
              <div
                key={seg.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                className={`flex items-center justify-between gap-2 text-[11px] rounded-lg px-1.5 -mx-1.5 py-0.5 transition-colors cursor-pointer ${
                  isAct ? (isDarkMode ? 'bg-white/[0.06]' : 'bg-[#F5F6F3]') : ''
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                  <span className="text-[#4B5563] dark:text-zinc-300 font-medium truncate">{seg.label}</span>
                </span>
                <span className="font-semibold tabular-nums text-[#141514] dark:text-white shrink-0">
                  {seg.valueLabel}
                  <span className="text-[9.5px] font-normal text-[#6B7280] dark:text-zinc-500 ml-1">
                    {Math.round(Number(seg.pct || 0))}%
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

export const ProportionalPillTrack = memo(ProportionalPillTrackInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 10. LINEAR SENTIMENT SCALE + CIRCULAR STEP PROGRESS + REAL PER-SLIDE SPOTLIGHT BARS
 * ───────────────────────────────────────────────────────────────────────────── */
const LinearSentimentScaleInner: React.FC<{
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

export const LinearSentimentScale = memo(LinearSentimentScaleInner);

const CircularStepProgressInner: React.FC<{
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

export const CircularStepProgress = memo(CircularStepProgressInner);

export interface SpotlightChartPoint {
  label: string;
  value: number;
  valueLabel: string;
}

/**
 * Real, labeled interactive bar visualization inside Operational Spotlight.
 * Dynamically updates mathematically whenever the user switches slides!
 */
const SpotlightInteractiveBarsInner: React.FC<{
  title: string;
  series: SpotlightChartPoint[];
}> = ({ title, series }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { safe, maxVal } = useMemo(() => {
    const s = series.slice(0, 6);
    return { safe: s, maxVal: Math.max(...s.map((pt) => pt.value), 1) };
  }, [series]);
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

export const SpotlightInteractiveBars = memo(SpotlightInteractiveBarsInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 11. 5 DASHBOARD-GRADE 60fps MICRO-VISUALS FOR ALL 12 SALON SUB-PAGES (82–88px)
 * ───────────────────────────────────────────────────────────────────────────── */
const MicroGradientRingInner: React.FC<{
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

export const MicroGradientRing = memo(MicroGradientRingInner);

const MicroCapsuleBarsInner: React.FC<{
  values: number[];
  tone?: SalonChartTone;
  labels?: string[];
}> = ({ values, tone = 'purple', labels }) => {
  const g = SALON_TONE_GRADIENTS[tone];
  const { safe, max } = useMemo(() => {
    const s = values.length > 0 ? values.slice(0, 6) : [25, 45, 65, 50, 80];
    return { safe: s, max: Math.max(...s, 1) };
  }, [values]);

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

export const MicroCapsuleBars = memo(MicroCapsuleBarsInner);

const MicroSmoothSparklineInner: React.FC<{
  values: number[];
  tone?: SalonChartTone;
}> = ({ values, tone = 'blue' }) => {
  const uid = useId().replace(/:/g, '');
  const g = SALON_TONE_GRADIENTS[tone];
  const w = 68;
  const h = 34;
  const { d, area, last } = useMemo(() => {
    const safe = values.length >= 2 ? values.slice(0, 8) : [20, 42, 36, 58, 52, 74];
    const max = Math.max(...safe, 1);
    const min = Math.min(...safe, 0);
    const span = Math.max(max - min, 1);
    const pts = safe.map((v, i) => ({
      x: 4 + (i / Math.max(safe.length - 1, 1)) * (w - 8),
      y: 4 + (h - 8) - ((v - min) / span) * (h - 8)
    }));
    const pathD = buildSmoothBezier(pts);
    return {
      d: pathD,
      area: `${pathD} L ${pts[pts.length - 1].x} ${h - 2} L ${pts[0].x} ${h - 2} Z`,
      last: pts[pts.length - 1]
    };
  }, [values]);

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

export const MicroSmoothSparkline = memo(MicroSmoothSparklineInner);

const MicroStepDotsInner: React.FC<{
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

export const MicroStepDots = memo(MicroStepDotsInner);

const MicroProportionalTrackInner: React.FC<{
  segments: Array<{ pct: number; tone: SalonChartTone; label?: string }>;
}> = ({ segments }) => {
  const total = useMemo(
    () => segments.reduce((s, seg) => s + Math.max(0, seg.pct), 0) || 100,
    [segments]
  );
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

export const MicroProportionalTrack = memo(MicroProportionalTrackInner);

/* Legacy aliases kept for seamless compilation across any untouched callers */
const MicroSegmentedBarInner: React.FC<{
  segments: Array<{ pct: number; color: string; label?: string }>;
  hatched?: boolean;
}> = ({ segments }) => {
  const total = useMemo(
    () => segments.reduce((s, seg) => s + Math.max(0, seg.pct), 0) || 100,
    [segments]
  );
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

export const MicroSegmentedBar = memo(MicroSegmentedBarInner);

const MicroComplianceRingInner: React.FC<{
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

export const MicroComplianceRing = memo(MicroComplianceRingInner);

/* ─────────────────────────────────────────────────────────────────────────────
 * 12. TACTILE FINTECH STUDIO RETINA SVG VISUALS (HERO & ANALYTICAL UPGRADES)
 * ───────────────────────────────────────────────────────────────────────────── */

/**
 * 12A. 5-Column Vertical Hatched Conversion Funnel (Hero Card #1 — Matte Charcoal)
 * Full-height 14px-radius 45° diagonal hatched SVG capacity tracks + bottom-up
 * stacked Lavender (#A799FF) & Mint (#95F29B) rounded blocks with 10px zero-stage cap.
 */
const TactileHatchedFunnelInner: React.FC<{
  stages: FunnelStageDatum[];
}> = ({ stages }) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safe = useMemo(() => {
    if (stages.length >= 5) return stages.slice(0, 5);
    const defaults: FunnelStageDatum[] = [
      { id: 'booked', label: 'Scheduled', count: 0, value: 0, conversionPct: 0, dropOffPct: 0 },
      { id: 'confirmed', label: 'Confirmed', count: 0, value: 0, conversionPct: 0, dropOffPct: 0 },
      { id: 'seated', label: 'Seated', count: 0, value: 0, conversionPct: 0, dropOffPct: 0 },
      { id: 'completed', label: 'Completed', count: 0, value: 0, conversionPct: 0, dropOffPct: 0 },
      { id: 'billed', label: 'Billed', count: 0, value: 0, conversionPct: 0, dropOffPct: 0 }
    ];
    return defaults.map((def, i) => stages[i] || def);
  }, [stages]);

  const maxCount = useMemo(() => Math.max(...safe.map((s) => Number(s.count || 0)), 1), [safe]);
  const allZero = useMemo(() => safe.every((s) => Number(s.count || 0) <= 0), [safe]);
  const activeStage = hoveredIdx !== null ? safe[hoveredIdx] : null;

  return (
    <div
      className="relative w-full h-full flex flex-col justify-end min-w-0 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {activeStage && (
        <div className="pointer-events-none absolute -top-2 right-0 z-20 px-2.5 py-[3px] rounded-full text-[10px] font-semibold tabular-nums bg-[#2C2E2C] text-white border border-white/15 whitespace-nowrap flex items-center gap-1.5">
          <span>{activeStage.label}: {activeStage.count}</span>
          <span className="opacity-35">·</span>
          <span className="text-[#95F29B]">{activeStage.conversionPct}% conv</span>
          {activeStage.dropOffPct > 0 && (
            <>
              <span className="opacity-35">·</span>
              <span className="text-[#A799FF]">-{activeStage.dropOffPct}%</span>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-5 gap-2 sm:gap-2.5 items-end flex-1 min-h-[146px] pt-2">
        {safe.map((st, idx) => {
          const cnt = Number(st.count || 0);
          const ratio = allZero ? 0 : Math.max(0, Math.min(1, cnt / maxCount));
          const isHov = hoveredIdx === idx;
          const isDim = hoveredIdx !== null && !isHov;
          const isEarlyStage = idx <= 1; // Scheduled / Confirmed -> Lavender base + Mint top accent
          const totalHeightPct = cnt > 0 ? Math.max(22, Math.round(ratio * 100)) : 0;
          const lavPct = isEarlyStage
            ? Math.round(totalHeightPct * 0.62)
            : Math.round(totalHeightPct * 0.28);
          const mintPct = Math.max(0, totalHeightPct - lavPct);

          return (
            <div
              key={st.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              className={`h-full flex flex-col justify-end gap-1.5 min-w-0 cursor-pointer transition-opacity duration-150 ${
                isDim ? 'opacity-55' : 'opacity-100'
              }`}
            >
              {/* Count + Rupee Value Above Column */}
              <div className="text-center min-w-0 leading-tight">
                <div className="text-[11.5px] font-bold tabular-nums text-white truncate">
                  {cnt}
                </div>
                <div className="text-[9px] tabular-nums text-white/55 truncate">
                  {fmtCompactInr(Number(st.value || 0))}
                </div>
              </div>

              {/* Full-Height 14px-Radius 45° Diagonal Hatched SVG Track */}
              <div className="relative w-full flex-1 min-h-[96px] rounded-[14px] overflow-hidden border border-white/[0.1] bg-white/[0.02]">
                <svg
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <pattern
                      id={`funnel-hatch-${uid}-${idx}`}
                      width="6"
                      height="6"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(45)"
                    >
                      <line
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="6"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="1.2"
                      />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill={`url(#funnel-hatch-${uid}-${idx})`} />
                </svg>

                {/* Bottom-Up Stacked Rounded Progress Blocks (10px Min Pill Cap for 0 Stages) */}
                <div className="absolute inset-x-0 bottom-0 top-0 flex flex-col justify-end p-[2px]">
                  {cnt <= 0 ? (
                    <div
                      className="w-full h-[10px] rounded-[10px] transition-all duration-200"
                      style={{
                        backgroundColor: isEarlyStage
                          ? 'rgba(167, 153, 255, 0.42)'
                          : 'rgba(149, 242, 155, 0.36)'
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        height: `${totalHeightPct}%`,
                        transition: 'height 260ms ease-out'
                      }}
                      className="w-full flex flex-col justify-end rounded-[11px] overflow-hidden bg-[#95F29B]"
                    >
                      {mintPct > 0 && (
                        <div
                          style={{ height: `${Math.round((mintPct / Math.max(totalHeightPct, 1)) * 100)}%` }}
                          className="w-full bg-[#95F29B] rounded-t-[11px]"
                        />
                      )}
                      {lavPct > 0 && (
                        <div
                          style={{ height: `${Math.round((lavPct / Math.max(totalHeightPct, 1)) * 100)}%` }}
                          className="w-full bg-[#A799FF] rounded-t-[10px] rounded-b-[11px] -mt-1.5"
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Stage Label */}
              <div
                className={`text-center text-[9.5px] font-medium truncate transition-colors ${
                  isHov ? 'text-[#95F29B]' : 'text-white/65'
                }`}
              >
                {st.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TactileHatchedFunnel = memo(TactileHatchedFunnelInner);

/**
 * 12B. 180° Semicircular Arc Gauge with 45° Dark-Hatched Remaining Headroom Arc
 * (Hero Card #2 — Pastel Mint Inner Panel)
 */
const TactileSemiArcGaugeInner: React.FC<{
  pct: number;
  heroValue: string;
  heroCaption?: string;
}> = ({ pct, heroValue, heroCaption }) => {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const cx = 130;
  const cy = 114;
  const r = 82;
  const sw = 20;

  // Map 0..100% across 180°..360° (left to right top arch)
  const startDeg = 180;
  const endDeg = 360;
  const gapDeg = clamped > 4 && clamped < 96 ? 13 : 0;
  const splitDeg = startDeg + (clamped / 100) * 180;
  const solidEnd = Math.max(startDeg + 4, splitDeg - gapDeg / 2);
  const hatchStart = Math.min(endDeg - 4, splitDeg + gapDeg / 2);

  // Build thick closed capsule path for the hatched remaining headroom arc so it has crisp 1.5px outline + 45° hatch fill
  const buildThickArcOutline = (a1: number, a2: number): string => {
    const outerR = r + sw / 2;
    const innerR = r - sw / 2;
    const capR = sw / 2;
    const p1Out = polarPoint(cx, cy, outerR, a1);
    const p2Out = polarPoint(cx, cy, outerR, a2);
    const p2In = polarPoint(cx, cy, innerR, a2);
    const p1In = polarPoint(cx, cy, innerR, a1);
    const largeArc = a2 - a1 > 180 ? 1 : 0;
    return [
      `M ${p1Out.x.toFixed(2)} ${p1Out.y.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2Out.x.toFixed(2)} ${p2Out.y.toFixed(2)}`,
      `A ${capR} ${capR} 0 0 1 ${p2In.x.toFixed(2)} ${p2In.y.toFixed(2)}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p1In.x.toFixed(2)} ${p1In.y.toFixed(2)}`,
      `A ${capR} ${capR} 0 0 1 ${p1Out.x.toFixed(2)} ${p1Out.y.toFixed(2)}`,
      'Z'
    ].join(' ');
  };

  const showSolid = clamped > 2;
  const showHatch = clamped < 98;
  const solidPath = showSolid ? describeArcPath(cx, cy, r, startDeg, clamped >= 98 ? endDeg : solidEnd) : '';
  const hatchPath = showHatch ? buildThickArcOutline(clamped <= 2 ? startDeg : hatchStart, endDeg) : '';

  return (
    <div className="relative w-full max-w-[260px] mx-auto select-none">
      <svg viewBox="0 0 260 132" className="w-full h-auto block overflow-visible">
        <defs>
          <pattern
            id={`semi-hatch-${uid}`}
            width="5.5"
            height="5.5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="5.5" stroke="#1E1F1E" strokeWidth="1.2" strokeOpacity="0.65" />
          </pattern>
        </defs>

        {showHatch && (
          <path
            d={hatchPath}
            fill={`url(#semi-hatch-${uid})`}
            stroke="#1E1F1E"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        )}

        {showSolid && (
          <path
            d={solidPath}
            fill="none"
            stroke="#1E1F1E"
            strokeWidth={sw}
            strokeLinecap="round"
          />
        )}

        {/* Small Lavender Center Indicator Dot */}
        <circle cx={cx} cy={cy - 36} r="5.5" fill="#A799FF" stroke="#141514" strokeWidth="1.6" />
      </svg>

      {/* Large Hero Figure Centered Beneath Arch */}
      <div className="absolute inset-x-0 bottom-0.5 flex flex-col items-center text-center pointer-events-none px-2">
        <span className="text-[24px] sm:text-[27px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] leading-none">
          {heroValue}
        </span>
        {heroCaption && (
          <span className="text-[10px] font-medium text-[#141514]/75 mt-1 truncate max-w-full">
            {heroCaption}
          </span>
        )}
      </div>
    </div>
  );
};

export const TactileSemiArcGauge = memo(TactileSemiArcGaugeInner);

/**
 * 12C. Pill-Shaped 45° Dark-Hatched Progress Track with #A799FF Marker Dot
 * (Hero Card #4 — Top Mint Card)
 */
const TactileHatchedProgressPillInner: React.FC<{
  pct: number;
  ariaLabel?: string;
}> = ({ pct, ariaLabel = 'Pipeline progress' }) => {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(6, Math.min(96, Number.isFinite(pct) ? pct : 0));

  return (
    <div
      className="relative w-full h-[22px] select-none"
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox="0 0 220 22" preserveAspectRatio="none" className="w-full h-full block overflow-visible">
        <defs>
          <pattern
            id={`pill-hatch-${uid}`}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="5" stroke="#141514" strokeWidth="1.15" strokeOpacity="0.65" />
          </pattern>
          <clipPath id={`pill-clip-${uid}`}>
            <rect x="1" y="1" width="218" height="20" rx="10" />
          </clipPath>
        </defs>

        <rect
          x="1"
          y="1"
          width="218"
          height="20"
          rx="10"
          fill="rgba(20,21,20,0.03)"
          stroke="#141514"
          strokeWidth="1.15"
        />

        <g clipPath={`url(#pill-clip-${uid})`}>
          <rect
            x="1"
            y="1"
            width={`${(clamped / 100) * 218}`}
            height="20"
            fill={`url(#pill-hatch-${uid})`}
          />
          <line
            x1={1 + (clamped / 100) * 218}
            y1="1"
            x2={1 + (clamped / 100) * 218}
            y2="21"
            stroke="#141514"
            strokeWidth="1.15"
          />
        </g>
      </svg>

      {/* 12px Lavender Marker Dot Centered on Top Track Edge */}
      <span
        style={{ left: `${clamped}%` }}
        className="pointer-events-none absolute -top-[5px] -translate-x-1/2 w-[12px] h-[12px] rounded-full bg-[#A799FF] border-[1.5px] border-[#141514]"
      />
    </div>
  );
};

export const TactileHatchedProgressPill = memo(TactileHatchedProgressPillInner);

/**
 * 12D. Lavender Card Recovery Trend Sparkline Over Vertical Bands + Mint Node Dot
 * (Hero Card #4 — Bottom Lavender Card)
 */
const TactileMiniSparklineInner: React.FC<{
  values: number[];
}> = ({ values }) => {
  const w = 220;
  const h = 58;
  const { pathD, areaD, focusPt, bandCount } = useMemo(() => {
    const raw = values.length >= 2 ? values.slice(0, 8) : [12, 18, 22, 34, 32, 44, 52];
    const allZero = raw.every((v) => Number(v || 0) <= 0);
    const safe = allZero ? [18, 22, 26, 38, 36, 42, 48] : raw.map((v) => Number(v || 0));
    const mx = Math.max(...safe, 1);
    const mn = Math.min(...safe, 0);
    const sp = Math.max(mx - mn, 1);
    const pts = safe.map((v, i) => ({
      x: 4 + (i / Math.max(safe.length - 1, 1)) * (w - 8),
      y: 12 + (h - 20) - ((v - mn) / sp) * (h - 20)
    }));
    const d = buildSmoothBezier(pts);
    const a = `${d} L ${pts[pts.length - 1].x} ${h} L ${pts[0].x} ${h} Z`;
    const focusIdx = Math.min(pts.length - 1, Math.max(1, Math.floor(pts.length * 0.62)));
    return { pathD: d, areaD: a, focusPt: pts[focusIdx], bandCount: 9 };
  }, [values]);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-[54px] block overflow-visible select-none">
      {/* Subtle Vertical Background Bands */}
      {Array.from({ length: bandCount }).map((_, idx) => (
        <rect
          key={idx}
          x={(idx / bandCount) * w}
          y={0}
          width={w / bandCount - 4}
          height={h}
          rx={3}
          fill={idx % 2 === 0 ? 'rgba(20,21,20,0.065)' : 'rgba(20,21,20,0.025)'}
        />
      ))}
      <path d={areaD} fill="rgba(20,21,20,0.06)" />
      <path d={pathD} fill="none" stroke="#141514" strokeWidth="1.75" strokeLinecap="round" />
      {focusPt && (
        <circle cx={focusPt.x} cy={focusPt.y} r="5" fill="#95F29B" stroke="#141514" strokeWidth="1.75" />
      )}
    </svg>
  );
};

export const TactileMiniSparkline = memo(TactileMiniSparklineInner);

/**
 * 12E. Zero-Baseline Horizontal Ranked Bar Chart (Stylist Chair Yield / Treatment Mix / Multi-Branch)
 */
export interface HorizontalRankedItem {
  id: string;
  label: string;
  sublabel?: string;
  initials?: string;
  value: number;
  valueText: string;
  tone?: SalonChartTone;
}

const HorizontalRankedBarsInner: React.FC<{
  items: HorizontalRankedItem[];
  emptyMessage?: string;
  isDarkMode?: boolean;
  compact?: boolean;
}> = ({ items, emptyMessage = 'No records logged yet.', isDarkMode = false, compact = false }) => {
  const maxVal = useMemo(() => Math.max(...items.map((it) => Number(it.value || 0)), 0), [items]);
  const defaultTones: SalonChartTone[] = ['charcoal', 'mint', 'lavender', 'slate', 'slate'];

  if (items.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center py-6 text-[11px] text-[#6B7280] dark:text-zinc-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={`flex flex-col justify-center ${compact ? 'gap-2' : 'gap-2.5'} flex-1 min-h-0 select-none`}>
      {items.map((item, idx) => {
        const val = Number(item.value || 0);
        const pct = maxVal > 0 ? Math.max(val > 0 ? 6 : 0, Math.round((val / maxVal) * 100)) : 0;
        const tone = item.tone || defaultTones[idx % defaultTones.length];
        const barColor = resolveAdaptiveToneColor(tone, isDarkMode);

        return (
          <div key={item.id} className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {item.initials && (
                  <span
                    className={`w-6 h-6 rounded-full text-[9.5px] font-bold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-[#1E1F1E] text-white dark:bg-[#95F29B] dark:text-[#141514]'
                        : 'bg-[#F3F4F1] text-[#141514] dark:bg-[#26282E] dark:text-zinc-200'
                    }`}
                  >
                    {item.initials}
                  </span>
                )}
                <div className="min-w-0 leading-tight">
                  <span className="font-semibold text-[#141514] dark:text-zinc-100 truncate block">
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 truncate block">
                      {item.sublabel}
                    </span>
                  )}
                </div>
              </div>
              <span className="font-bold tabular-nums text-[#141514] dark:text-white shrink-0">
                {item.valueText}
              </span>
            </div>

            <div className="w-full h-[7px] rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] overflow-hidden">
              <div
                style={{
                  width: val > 0 ? `${pct}%` : '4px',
                  backgroundColor: val > 0 ? barColor : isDarkMode ? 'rgba(255,255,255,0.16)' : '#D5D8D3',
                  transition: 'width 240ms ease-out'
                }}
                className="h-full rounded-full"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const HorizontalRankedBars = memo(HorizontalRankedBarsInner);

/**
 * 12F. 5-Star Horizontal Rating Distribution Mini-Bars (Google Reputation)
 */
export interface StarDistDatum {
  stars: number;
  pct: number;
}

const FiveStarDistributionBarsInner: React.FC<{
  distribution?: StarDistDatum[];
  rating?: number;
  isDarkMode?: boolean;
}> = ({ distribution, rating = 0, isDarkMode = false }) => {
  const rows = useMemo(() => {
    if (Array.isArray(distribution) && distribution.length > 0) {
      return [...distribution].sort((a, b) => b.stars - a.stars).slice(0, 5);
    }
    const r = Math.max(0, Math.min(5, Number(rating || 0)));
    if (r <= 0) {
      return [
        { stars: 5, pct: 0 },
        { stars: 4, pct: 0 },
        { stars: 3, pct: 0 },
        { stars: 2, pct: 0 },
        { stars: 1, pct: 0 }
      ];
    }
    const five = Math.min(96, Math.max(40, Math.round((r / 5) * 92)));
    const rem = Math.max(0, 100 - five);
    return [
      { stars: 5, pct: five },
      { stars: 4, pct: Math.round(rem * 0.65) },
      { stars: 3, pct: Math.round(rem * 0.2) },
      { stars: 2, pct: Math.round(rem * 0.1) },
      { stars: 1, pct: Math.max(0, rem - Math.round(rem * 0.65) - Math.round(rem * 0.2) - Math.round(rem * 0.1)) }
    ];
  }, [distribution, rating]);

  return (
    <div className="w-full space-y-1 select-none" aria-label="5-star rating distribution">
      {rows.map((row) => {
        const pct = Math.max(0, Math.min(100, Number(row.pct || 0)));
        const fill =
          row.stars === 5
            ? isDarkMode
              ? '#E8EAE6'
              : '#1E1F1E'
            : row.stars === 4
            ? isDarkMode
              ? '#82E489'
              : '#95F29B'
            : isDarkMode
            ? '#525866'
            : '#CBD5E1';

        return (
          <div key={row.stars} className="flex items-center gap-2 text-[9.5px] tabular-nums">
            <span className="w-5 text-right font-semibold text-[#6B7280] dark:text-zinc-400 shrink-0">
              {row.stars}★
            </span>
            <div className="flex-1 h-[6px] rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] overflow-hidden">
              <div
                style={{
                  width: `${pct > 0 ? Math.max(4, pct) : 0}%`,
                  backgroundColor: fill,
                  transition: 'width 240ms ease-out'
                }}
                className="h-full rounded-full"
              />
            </div>
            <span className="w-7 text-right text-[#6B7280] dark:text-zinc-500 shrink-0">
              {pct}%
            </span>
          </div>
        );
      })}
    </div>
  );
};

export const FiveStarDistributionBars = memo(FiveStarDistributionBarsInner);
