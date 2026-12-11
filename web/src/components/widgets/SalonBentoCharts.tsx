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
                  className={`text-[9.5px] tabular-nums ${activeIdx === i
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
            className={`pointer-events-none absolute -translate-x-1/2 z-20 px-2.5 py-[3px] rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap flex items-center gap-1.5 ${isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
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
            className={`${isLarge ? 'text-[22px]' : isSmall ? 'text-[13px]' : 'text-[16px]'
              } font-bold tabular-nums tracking-[-0.02em] text-slate-950 dark:text-white leading-none truncate max-w-full`}
          >
            {hovered ? `${hovered.pctRevenue}%` : centerPrimary}
          </span>
          {(hovered?.name || centerSub) && (
            <span
              className={`${isLarge ? 'text-[11px] mt-1' : 'text-[9px] mt-0.5'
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
      className={`${showLeaderLines
        ? 'w-full h-full flex-row items-center justify-between'
        : 'w-auto shrink-0 justify-center'
        } flex items-center gap-3 min-w-0 select-none overflow-hidden`}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {showLeaderLines && (
        <div className="flex flex-col justify-center gap-2 min-w-0 flex-1">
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
                  className={`text-[10.5px] truncate transition-colors ${isAct ? 'font-semibold text-slate-950 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
                    }`}
                >
                  {ring.label}
                </span>
                <span className="flex-1 h-[1px] bg-slate-200/80 dark:bg-white/[0.1] min-w-[8px]" />
                <span className="text-[10.5px] font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                  {ring.pct}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div
        className={`relative shrink-0 flex items-center justify-center overflow-hidden ${bentoStyles.bentoRingBox}`}
        style={{
          '--bento-ring-size': `${showLeaderLines ? Math.min(sizePx, 114) : sizePx}px`
        } as React.CSSProperties}
      >
        <svg viewBox="0 0 148 148" className="w-full h-full">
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
              const pctVal = Math.max(0, Math.min(100, Number(ring.pct || 0)));
              const fillLen = pctVal > 0 ? Math.max(4, (pctVal / 100) * trackLen) : 0;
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
                  {fillLen > 0 && (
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
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {hoveredIdx !== null && safe[hoveredIdx] && (
          <div
            className={`pointer-events-none absolute top-0.5 right-0.5 z-20 px-2 py-0.5 rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap ${isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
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
          className={`pointer-events-none absolute -top-2 z-20 px-2 py-0.5 rounded-full text-[9.5px] font-semibold whitespace-nowrap ${isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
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
  empty?: boolean;
}

function computeNiceAxisMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const norm = rawMax / pow;
  let step = 10;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 4) step = 4;
  else if (norm <= 5) step = 5;
  else if (norm <= 8) step = 8;
  return step * pow;
}

function formatAxisTick(val: number, unit: 'count' | 'percent' | 'currency'): string {
  if (unit === 'percent') return `${Math.round(val)}%`;
  if (unit === 'currency') {
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
    if (val >= 1000) return `₹${Math.round(val / 1000)}k`;
    return `₹${Math.round(val)}`;
  }
  return Number.isInteger(val) ? `${val}` : val.toFixed(1);
}

const FocusedCapsuleBarChartInner: React.FC<{
  data: CapsuleBarDatum[];
  primaryLabel?: string;
  secondaryLabel?: string;
  primaryTone?: SalonChartTone;
  secondaryTone?: SalonChartTone;
  valueUnit?: 'count' | 'percent' | 'currency';
  yAxisMax?: number;
  stacked?: boolean;
  benchmarkValue?: number;
  /** @deprecated use benchmarkValue in the exact Y-axis unit */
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
  valueUnit = 'count',
  yAxisMax,
  stacked = false,
  benchmarkValue,
  benchmarkPct,
  benchmarkLabel,
  insightText,
  compact = false,
  isDarkMode = false
}) => {
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const rawBenchmark = benchmarkValue !== undefined ? benchmarkValue : benchmarkPct;

    const { safe, hasSec, isAllZero, scaleMax, peakIdx } = useMemo(() => {
      const s = data.slice(0, compact ? 6 : 8);
      const sec = s.some((d) => typeof d.secondary === 'number');
      const barTotals = s.map((d) => {
        const p = Math.max(0, Number(d.primary || 0));
        const sc = sec ? Math.max(0, Number(d.secondary || 0)) : 0;
        return stacked ? p + sc : Math.max(p, sc);
      });
      const rawMx = Math.max(...barTotals, 0);
      const zero = rawMx <= 0;
      const bench = typeof rawBenchmark === 'number' && Number.isFinite(rawBenchmark) ? Math.max(0, rawBenchmark) : 0;
      const computedMax =
        typeof yAxisMax === 'number' && yAxisMax > 0
          ? yAxisMax
          : valueUnit === 'percent'
            ? 100
            : zero
              ? 10
              : computeNiceAxisMax(Math.max(rawMx, bench));
      const pk = s.reduce((best, item, idx) => {
        const curr = stacked ? Number(item.primary || 0) + Number(item.secondary || 0) : Number(item.primary || 0);
        const bestVal = stacked ? Number(s[best]?.primary || 0) + Number(s[best]?.secondary || 0) : Number(s[best]?.primary || 0);
        return curr > bestVal ? idx : best;
      }, 0);
      return { safe: s, hasSec: sec, isAllZero: zero, scaleMax: computedMax, peakIdx: pk };
    }, [data, compact, stacked, yAxisMax, valueUnit, rawBenchmark]);

    const activeIdx = hoveredIdx !== null ? hoveredIdx : !isAllZero ? peakIdx : -1;
    const activeItem = activeIdx >= 0 ? safe[activeIdx] : safe[0];
    const pSolid = resolveAdaptiveToneColor(primaryTone, isDarkMode);
    const sSolid = resolveAdaptiveToneColor(secondaryTone, isDarkMode);

    const safeBadgeText = (d: CapsuleBarDatum): string => {
      if (d.badge && !d.badge.includes('undefined') && !d.badge.includes('NaN')) return d.badge;
      if (d.primaryText && !d.primaryText.includes('undefined') && !d.primaryText.includes('NaN')) return d.primaryText;
      return formatAxisTick(Number(d.primary || 0), valueUnit);
    };

    const benchmarkBottomPct =
      typeof rawBenchmark === 'number' && Number.isFinite(rawBenchmark) && rawBenchmark > 0 && !isAllZero
        ? Math.max(0, Math.min(100, (rawBenchmark / scaleMax) * 100))
        : null;

    return (
      <div
        className="flex flex-col flex-1 min-h-0 justify-between gap-2 select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <div className={`relative flex-1 ${compact ? 'min-h-[76px]' : 'min-h-[144px]'} flex items-stretch gap-1.5 pt-6 pb-1`}>
          {/* Exact Tabular Y-Axis Ticks (non-compact mode) */}
          {!compact && (
            <div className="w-8 shrink-0 flex flex-col justify-between items-end pr-1 text-[9px] tabular-nums text-[#9CA3AF] dark:text-zinc-500 pb-5">
              <span>{formatAxisTick(scaleMax, valueUnit)}</span>
              <span>{formatAxisTick(scaleMax / 2, valueUnit)}</span>
              <span>{formatAxisTick(0, valueUnit)}</span>
            </div>
          )}

          {/* Plot Canvas with Exact Proportional Coordinates */}
          <div className="relative flex-1 flex items-end justify-between gap-1 min-w-0">
            {/* Horizontal Reference Gridlines (50% & 100%) */}
            {!compact && (
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 z-0">
                <div className={`absolute inset-x-0 top-0 border-t border-dashed ${isDarkMode ? 'border-white/[0.08]' : 'border-[#141514]/15'}`} />
                <div className={`absolute inset-x-0 top-1/2 border-t border-dashed ${isDarkMode ? 'border-white/[0.08]' : 'border-[#141514]/15'}`} />
                <div className={`absolute inset-x-0 bottom-0 border-t ${isDarkMode ? 'border-white/[0.12]' : 'border-[#141514]/65'}`} />

                {/* Exact Mathematical Benchmark Line (same unit as Y-axis, zero clamping!) */}
                {benchmarkBottomPct !== null && (
                  <div
                    style={{ bottom: `${benchmarkBottomPct}%` }}
                    className={`absolute inset-x-0 border-t border-dashed z-20 ${isDarkMode ? 'border-white/30' : 'border-[#141514]/45'}`}
                  >
                    {benchmarkLabel && !benchmarkLabel.includes('undefined') && !benchmarkLabel.includes('NaN') && (
                      <span
                        className={`absolute -top-3 right-0 px-2 py-[1px] rounded-full text-[9px] font-semibold tabular-nums border shadow-2xs ${isDarkMode
                          ? 'bg-[#25272B] text-zinc-100 border-white/15'
                          : 'bg-[#FFFFFF] text-[#141514] border-[#141514]/70'
                          }`}
                      >
                        {benchmarkLabel}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {isAllZero && !compact && (
              <div className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 z-20">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-[#F5F6F3] dark:bg-[#202226] text-[#6B7280] dark:text-zinc-400 border border-[#E6E8E4] dark:border-[#2E3036]">
                  No activity in this period
                </span>
              </div>
            )}

            {safe.map((d, idx) => {
              const pVal = Math.max(0, Number(d.primary || 0));
              const sVal = hasSec ? Math.max(0, Number(d.secondary || 0)) : 0;
              const totalBarVal = stacked ? pVal + sVal : Math.max(pVal, sVal);
              const isZeroBar = Boolean(d.empty) || totalBarVal <= 0;
              const pH = isAllZero || pVal <= 0 ? 0 : Math.max(3, (pVal / scaleMax) * 100);
              const sH = hasSec && !isAllZero && sVal > 0 ? Math.max(3, (sVal / scaleMax) * 100) : 0;
              const isFocus = activeIdx === idx;

              return (
                <div
                  key={`${d.label}-${idx}`}
                  onMouseEnter={() => !isAllZero && setHoveredIdx(idx)}
                  className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end gap-1.5 rounded-[10px] px-0.5 pb-0.5 transition-colors duration-150 ${isAllZero
                    ? 'cursor-default'
                    : isFocus
                      ? isDarkMode
                        ? 'bg-white/[0.05] ring-1 ring-white/15 cursor-pointer'
                        : 'bg-[#141514]/[0.04] ring-1 ring-[#141514]/55 cursor-pointer'
                      : isDarkMode
                        ? 'hover:bg-white/[0.03] cursor-pointer'
                        : 'hover:bg-[#141514]/[0.03] cursor-pointer'
                    }`}
                >
                  {isFocus && !isAllZero && !isZeroBar && (
                    <div
                      className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 z-30 px-2 py-[1.5px] rounded-full text-[9px] font-semibold tabular-nums whitespace-nowrap ${isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
                        }`}
                    >
                      {safeBadgeText(d)}
                    </div>
                  )}

                  <div className="w-full flex-1 flex items-end justify-center gap-1 min-h-[42px]">
                    {isZeroBar ? (
                      <div
                        className={`w-[56%] max-w-[24px] h-[2px] rounded-full ${isDarkMode ? 'bg-white/15' : 'bg-[#141514]/35'
                          }`}
                      />
                    ) : stacked && hasSec ? (
                      <div className="w-[56%] max-w-[24px] h-full flex flex-col-reverse items-stretch justify-start gap-[2px]">
                        {pH > 0 && (
                          <div
                            style={{
                              height: `${pH}%`,
                              backgroundColor: pSolid,
                              transition: 'height 240ms ease-out, opacity 150ms ease-out'
                            }}
                            className={`w-full rounded-[6px] ${!isDarkMode ? 'border border-[#141514]/45' : ''} ${hoveredIdx !== null && !isFocus ? 'opacity-45' : 'opacity-100'}`}
                          />
                        )}
                        {sH > 0 && (
                          <div
                            style={{
                              height: `${sH}%`,
                              backgroundColor: sSolid,
                              transition: 'height 240ms ease-out, opacity 150ms ease-out'
                            }}
                            className={`w-full rounded-[6px] ${!isDarkMode ? 'border border-[#141514]/55' : ''} ${hoveredIdx !== null && !isFocus ? 'opacity-40' : 'opacity-95'}`}
                          />
                        )}
                      </div>
                    ) : (
                      <>
                        <div
                          style={{
                            height: `${pH}%`,
                            backgroundColor: pVal > 0 ? pSolid : 'transparent',
                            transition: 'height 240ms ease-out, opacity 150ms ease-out'
                          }}
                          className={`${hasSec ? 'w-[42%] max-w-[16px]' : 'w-[56%] max-w-[24px]'
                            } rounded-t-[7px] rounded-b-[3px] ${!isDarkMode && pVal > 0 ? 'border border-[#141514]/50' : ''} ${hoveredIdx !== null && !isFocus ? 'opacity-45' : 'opacity-100'}`}
                        />
                        {hasSec && sH > 0 && (
                          <div
                            style={{
                              height: `${sH}%`,
                              backgroundColor: sSolid,
                              transition: 'height 240ms ease-out, opacity 150ms ease-out'
                            }}
                            className={`w-[42%] max-w-[16px] rounded-t-[7px] rounded-b-[3px] ${!isDarkMode ? 'border border-[#141514]/55' : ''} ${hoveredIdx !== null && !isFocus ? 'opacity-40' : 'opacity-95'
                              }`}
                          />
                        )}
                      </>
                    )}
                  </div>

                  <span
                    className={`text-[9.5px] tabular-nums truncate max-w-full leading-none ${isFocus
                      ? isDarkMode ? 'font-semibold text-white' : 'font-semibold text-[#141514]'
                      : isDarkMode ? 'text-zinc-400' : 'text-[#6B7280]'
                      }`}
                  >
                    {d.label.slice(0, 5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {(insightText || (activeItem && !compact)) && (
          <div
            className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-2 text-[10px] min-w-0 ${isDarkMode ? bentoStyles.innerTileDark : bentoStyles.innerTileLight
              }`}
          >
            {hoveredIdx !== null && activeItem ? (
              <span className={`truncate tabular-nums ${isDarkMode ? 'text-zinc-200' : 'text-slate-700'}`}>
                <strong className={isDarkMode ? 'text-white' : 'text-slate-950'}>{activeItem.label}</strong>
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
              <span className={`truncate ${isDarkMode ? 'text-zinc-200' : 'text-slate-600'}`}>{insightText}</span>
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
                className={`text-[9.5px] font-medium truncate transition-colors ${isAct ? 'text-slate-950 dark:text-white font-semibold' : 'text-slate-400 dark:text-zinc-500'
                  }`}
              >
                {st.label}
              </div>
              <div
                className={`text-[13px] sm:text-[14px] font-bold tabular-nums leading-tight mt-0.5 truncate ${isAct ? 'text-slate-950 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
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
            className={`pointer-events-none absolute top-0 right-0 z-20 px-2.5 py-[3px] rounded-full text-[9.5px] font-semibold tabular-nums flex items-center gap-1.5 ${isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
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
                className={`h-[3px] rounded-full mb-1 transition-all ${isAct ? 'bg-[#7C3AED] w-8' : 'bg-purple-300/60 dark:bg-purple-400/30 w-6'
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
          className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-10 px-2 py-[2px] rounded-full text-[9.5px] font-semibold tabular-nums whitespace-nowrap ${isDarkMode ? bentoStyles.floatingCalloutDark : bentoStyles.floatingCalloutLight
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
                className={`text-[8.5px] tabular-nums mt-0.5 ${isAct ? 'font-semibold text-[#141514] dark:text-white' : 'text-[#6B7280] dark:text-zinc-500'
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
  legendColumns?: 1 | 2;
  isDarkMode?: boolean;
}> = ({ segments, showLegendRows = true, compact = false, legendColumns = 1, isDarkMode = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const rawTotal = useMemo(
    () => segments.reduce((s, seg) => s + Math.max(0, Number(seg.pct || 0)), 0),
    [segments]
  );
  const total = rawTotal > 0 ? rawTotal : 100;

  return (
    <div className="space-y-2 w-full min-w-0 select-none" onMouseLeave={() => setHoveredIdx(null)}>
      <div
        className={`w-full ${compact ? 'h-[10px]' : 'h-[12px]'} rounded-full p-[1.5px] flex gap-[3px] ${isDarkMode ? 'bg-white/[0.08]' : 'bg-[#141514]/[0.05] border border-[#141514]/45'
          }`}
      >
        {rawTotal <= 0 ? (
          <div className={`w-full h-full rounded-full ${isDarkMode ? 'bg-white/[0.07]' : 'bg-[#141514]/[0.12]'}`} />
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
        <div className={legendColumns === 2 ? 'grid grid-cols-1 @[280px]:grid-cols-2 gap-x-3 gap-y-1' : 'space-y-1.5'}>
          {segments.map((seg, idx) => {
            const dotColor = resolveAdaptiveToneColor(seg.tone, isDarkMode);
            const isAct = hoveredIdx === idx;
            return (
              <div
                key={seg.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                className={`flex items-center justify-between gap-2 text-[11px] rounded-lg px-1.5 -mx-1.5 py-0.5 transition-colors cursor-pointer min-w-0 ${isAct ? (isDarkMode ? 'bg-white/[0.06]' : 'bg-[#F5F6F3]') : ''
                  }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                  <span className={`font-medium truncate ${isDarkMode ? 'text-zinc-300' : 'text-[#4B5563]'}`}>{seg.label}</span>
                </span>
                <span className={`font-semibold tabular-nums shrink-0 ${isDarkMode ? 'text-white' : 'text-[#141514]'}`}>
                  {seg.valueLabel}
                  <span className={`text-[9.5px] font-normal ml-1 ${isDarkMode ? 'text-zinc-500' : 'text-[#6B7280]'}`}>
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
  onLightSurface?: boolean;
}> = ({ title, series, onLightSurface = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { safe, maxVal } = useMemo(() => {
    const s = series.slice(0, 6);
    return { safe: s, maxVal: Math.max(...s.map((pt) => pt.value), 1) };
  }, [series]);
  const active = hoveredIdx !== null ? safe[hoveredIdx] : safe[0];

  return (
    <div
      className={`w-full rounded-[14px] px-2.5 py-2 border space-y-1.5 select-none ${onLightSurface
        ? 'bg-[#141514]/[0.04] border-[#141514]/40'
        : 'bg-white/[0.11] border-white/20'
        }`}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="flex items-center justify-between gap-2 text-[9.5px] min-h-[14px]">
        <span className={`truncate ${onLightSurface ? 'text-[#5A5E5A]' : 'text-white/75'}`}>{title}</span>
        {active && (
          <span className={`font-semibold tabular-nums shrink-0 truncate max-w-[55%] ${onLightSurface ? 'text-[#141514]' : 'text-white'}`}>
            {hoveredIdx !== null ? active.valueLabel : `${active.label}: ${active.valueLabel}`}
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-2 h-[48px] pt-1">
        {safe.map((pt, idx) => {
          const isZero = pt.value <= 0;
          const hPct = isZero ? 8 : Math.max(18, Math.round((pt.value / maxVal) * 100));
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
                  className={`w-full max-w-[20px] rounded-full ${onLightSurface
                    ? isZero
                      ? 'bg-[#141514]/15'
                      : isHov
                        ? 'bg-[#141514] shadow-xs'
                        : 'bg-[#141514]/75 hover:bg-[#141514]'
                    : isZero
                      ? 'bg-white/25'
                      : isHov
                        ? 'bg-white shadow-xs'
                        : 'bg-white/70 hover:bg-white/90'
                    }`}
                />
              </div>
              <span
                className={`text-[8.5px] leading-none truncate max-w-full ${onLightSurface
                  ? isHov
                    ? 'text-[#141514] font-semibold'
                    : 'text-[#5A5E5A]'
                  : isHov
                    ? 'text-white font-semibold'
                    : 'text-white/70'
                  }`}
              >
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
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const displayPct = Math.round(clamped);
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
      <span
        className={`absolute font-bold tabular-nums leading-none text-slate-800 dark:text-zinc-100 ${
          displayPct >= 100 ? 'text-[8.5px]' : 'text-[9.5px]'
        }`}
      >
        {displayPct}%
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
  invertedLight?: boolean;
}> = ({ stages, invertedLight = false }) => {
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
      className="relative w-full max-w-[460px] ml-auto h-full flex flex-col justify-end min-w-0 select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="min-h-[22px] mb-1 flex items-center justify-end">
        {activeStage && (
          <div
            className={`pointer-events-none px-2.5 py-[2px] rounded-full text-[10px] font-semibold tabular-nums whitespace-nowrap flex items-center gap-1.5 border ${invertedLight
              ? 'bg-[#141514] text-white border-[#141514]'
              : 'bg-[#2C2E2C] text-white border-white/15'
              }`}
          >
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
      </div>

      <div className="grid grid-cols-5 gap-2 sm:gap-2.5 items-end flex-1 min-h-[136px]">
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
              className={`h-full flex flex-col justify-end gap-1.5 min-w-0 cursor-pointer transition-opacity duration-150 ${isDim ? 'opacity-55' : 'opacity-100'
                }`}
            >
              {/* Count + Rupee Value Above Column */}
              <div className="text-center min-w-0 leading-tight">
                <div className={`text-[11.5px] font-bold tabular-nums truncate ${invertedLight ? 'text-[#141514]' : 'text-white'}`}>
                  {cnt}
                </div>
                <div className={`text-[9px] tabular-nums truncate ${invertedLight ? 'text-[#141514]/60' : 'text-white/55'}`}>
                  {fmtCompactInr(Number(st.value || 0))}
                </div>
              </div>

              {/* Full-Height 14px-Radius 45° Diagonal Hatched SVG Track */}
              <div
                className={`relative w-full max-w-[64px] mx-auto flex-1 min-h-[96px] rounded-[14px] overflow-hidden border ${invertedLight
                  ? 'border-[1.4px] border-[#141514]/75 bg-transparent'
                  : 'border-white/[0.1] bg-white/[0.02]'
                  }`}
              >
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
                        stroke={invertedLight ? 'rgba(20,21,20,0.28)' : 'rgba(255,255,255,0.14)'}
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
                      className={`w-full h-[10px] rounded-[10px] transition-all duration-200 ${invertedLight ? 'border border-[#141514]/55' : ''
                        }`}
                      style={{
                        backgroundColor: isEarlyStage
                          ? invertedLight ? 'rgba(167, 153, 255, 0.5)' : 'rgba(167, 153, 255, 0.42)'
                          : invertedLight ? 'rgba(149, 242, 155, 0.55)' : 'rgba(149, 242, 155, 0.36)'
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        height: `${totalHeightPct}%`,
                        transition: 'height 260ms ease-out'
                      }}
                      className={`w-full flex flex-col justify-end rounded-[11px] overflow-hidden bg-[#95F29B] ${invertedLight ? 'border border-[#141514]/65' : ''
                        }`}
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
                className={`text-center text-[9.5px] font-medium truncate transition-colors ${isHov
                  ? invertedLight ? 'text-[#059669]' : 'text-[#95F29B]'
                  : invertedLight ? 'text-[#141514]/65' : 'text-white/65'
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
  tone?: 'positive' | 'negative' | 'neutral';
}> = ({ pct, heroValue, heroCaption, tone = 'neutral' }) => {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const arcStroke = tone === 'negative' ? '#DC2626' : '#1E1F1E';
  const hatchStroke = tone === 'negative' ? '#B91C1C' : '#1E1F1E';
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

  const showSolid = clamped >= 5;
  const showDotOnly = clamped > 0 && clamped < 5;
  const showHatch = clamped < 98;
  const effectiveSolidEnd = Math.max(startDeg + 8, solidEnd);
  const effectiveHatchStart = Math.max(effectiveSolidEnd + gapDeg, hatchStart);
  const solidPath = showSolid
    ? describeArcPath(cx, cy, r, startDeg, clamped >= 98 ? endDeg : effectiveSolidEnd)
    : '';
  const hatchPath = showHatch
    ? buildThickArcOutline(showSolid ? Math.min(endDeg - 4, effectiveHatchStart) : clamped <= 0 ? startDeg : startDeg + 14, endDeg)
    : '';

  return (
    <div className="relative w-full max-w-[260px] aspect-[260/132] mx-auto select-none">
      <svg viewBox="0 0 260 132" preserveAspectRatio="xMidYMid meet" className="w-full h-full block overflow-visible">
        <defs>
          <pattern
            id={`semi-hatch-${uid}`}
            width="5.5"
            height="5.5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="5.5" stroke={hatchStroke} strokeWidth="1.2" strokeOpacity="0.65" />
          </pattern>
        </defs>

        {showHatch && (
          <path
            d={hatchPath}
            fill={`url(#semi-hatch-${uid})`}
            stroke={hatchStroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        )}

        {showSolid && (
          <path
            d={solidPath}
            fill="none"
            stroke={arcStroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
        )}

        {showDotOnly && (
          <circle
            cx={cx - r}
            cy={cy}
            r={sw / 2 - 1}
            fill={arcStroke}
          />
        )}
      </svg>

      {/* Large Hero Figure Centered Beneath Arch */}
      <div className="absolute inset-x-0 bottom-0.5 flex flex-col items-center text-center pointer-events-none px-2">
        <span
          className={`text-[24px] sm:text-[27px] font-bold tabular-nums tracking-[-0.03em] leading-none ${tone === 'negative' ? 'text-[#B91C1C]' : 'text-[#141514]'
            }`}
        >
          {heroValue}
        </span>
        {heroCaption && (
          <span
            className={`text-[10px] font-medium mt-1 truncate max-w-full ${tone === 'negative' ? 'text-[#991B1B]/85' : 'text-[#141514]/75'
              }`}
          >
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
  const lineX = 1 + (clamped / 100) * 218;
  const linePct = (lineX / 220) * 100;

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
            x1={lineX}
            y1="1"
            x2={lineX}
            y2="21"
            stroke="#141514"
            strokeWidth="1.15"
          />
        </g>
      </svg>

      {/* 12px Lavender Marker Dot Centered on Top Track Edge */}
      <span
        style={{ left: `${linePct}%` }}
        className="pointer-events-none absolute -top-[5px] -translate-x-1/2 w-[12px] h-[12px] rounded-full bg-[#A799FF] border-[1.5px] border-[#141514]"
      />
    </div>
  );
};

export const TactileHatchedProgressPill = memo(TactileHatchedProgressPillInner);

export interface SparklinePoint {
  label: string;
  value: number;
  valueLabel?: string;
}

/**
 * 12D. Slide-Aware Interactive Trend Sparkline Over Vertical Bands
 * Plots actual slide-specific data (Revenue, Leakage, Occupancy, Readiness)
 * with semantic Green (positive) / Red (negative) markers and interactive band hover.
 * (Hero Card #4 — Bottom Lavender Card)
 */
const TactileMiniSparklineInner: React.FC<{
  values?: number[];
  items?: SparklinePoint[];
  tone?: 'positive' | 'negative' | 'neutral';
}> = ({ values = [], items, tone = 'neutral' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { ref, w, h } = useContainerSize(240, 54);

  const { isEmpty, pts, pathD, areaD, defaultFocusIdx, bandCount } = useMemo(() => {
    const normalized: SparklinePoint[] =
      Array.isArray(items) && items.length >= 2
        ? items.slice(0, 8).map((it, idx) => ({
          label: String(it.label || `Slot ${idx + 1}`),
          value: Number(it.value || 0),
          valueLabel: it.valueLabel
        }))
        : values.length >= 2
          ? values.slice(0, 8).map((v, idx) => ({
            label: `B${idx + 1}`,
            value: Number(v || 0)
          }))
          : [];

    const allZero = normalized.length < 2 || normalized.every((p) => p.value === 0);
    const cols = Math.max(normalized.length, 6);
    if (allZero) {
      return {
        isEmpty: true,
        pts: normalized.map((p, i) => ({
          ...p,
          x: 6 + (i / Math.max(normalized.length - 1, 1)) * (w - 12),
          y: h - 11
        })),
        pathD: `M 6 ${h - 11} L ${w - 6} ${h - 11}`,
        areaD: '',
        defaultFocusIdx: -1,
        bandCount: cols
      };
    }

    const rawVals = normalized.map((p) => p.value);
    const mx = Math.max(...rawVals, 1);
    const mn = Math.min(...rawVals, 0);
    const sp = Math.max(mx - mn, 1);
    const mappedPts = normalized.map((p, i) => ({
      ...p,
      x: 6 + (i / Math.max(normalized.length - 1, 1)) * (w - 12),
      y: 14 + (h - 24) - ((p.value - mn) / sp) * (h - 24)
    }));

    const d = buildSmoothBezier(mappedPts, { minY: 10, maxY: h - 10 });
    const a = `${d} L ${mappedPts[mappedPts.length - 1].x} ${h - 2} L ${mappedPts[0].x} ${h - 2} Z`;

    // Focus the actual peak / highest magnitude active data point (never a random index on 0)
    let bestIdx = mappedPts.length - 1;
    let bestMag = -1;
    mappedPts.forEach((p, idx) => {
      const mag = Math.abs(p.value);
      if (mag > bestMag) {
        bestMag = mag;
        bestIdx = idx;
      }
    });

    return {
      isEmpty: false,
      pts: mappedPts,
      pathD: d,
      areaD: a,
      defaultFocusIdx: bestIdx,
      bandCount: normalized.length
    };
  }, [items, values, w, h]);

  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < pts.length
      ? hoveredIdx
      : defaultFocusIdx;
  const activePt = !isEmpty && activeIdx >= 0 ? pts[activeIdx] : null;
  const dotFill =
    tone === 'positive' ? '#10B981' : tone === 'negative' ? '#EF4444' : '#FFFFFF';
  const areaFill =
    tone === 'positive'
      ? 'rgba(16, 185, 129, 0.16)'
      : tone === 'negative'
        ? 'rgba(239, 68, 68, 0.16)'
        : 'rgba(20, 21, 20, 0.08)';
  const gap = 4;
  const bandW = Math.max(8, (w - gap * (bandCount - 1)) / bandCount);

  return (
    <div
      className="relative w-full select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {activePt && (
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tabular-nums mb-1 px-0.5 text-[#141514]">
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            <span
              className="w-[6px] h-[6px] rounded-full shrink-0 border border-[#141514]/40"
              style={{ backgroundColor: dotFill }}
            />
            <span className="truncate">{activePt.label}</span>
          </span>
          <span className="px-1.5 py-[1px] rounded-full bg-[#141514] text-white shrink-0 leading-tight">
            {activePt.valueLabel || fmtCompactInr(activePt.value)}
          </span>
        </div>
      )}

      <div ref={ref} className="w-full h-[54px]">
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-full block overflow-visible"
        >
          {Array.from({ length: bandCount }).map((_, idx) => {
            const isActive = idx === activeIdx;
            const bx = idx * (bandW + gap);
            return (
              <g key={idx}>
                <rect
                  x={bx}
                  y={0}
                  width={bandW}
                  height={h}
                  rx={4}
                  fill={
                    isActive
                      ? 'rgba(20,21,20,0.12)'
                      : idx % 2 === 0
                        ? 'rgba(20,21,20,0.065)'
                        : 'rgba(20,21,20,0.03)'
                  }
                />
                {!isEmpty && idx < pts.length && (
                  <rect
                    x={bx}
                    y={0}
                    width={bandW}
                    height={h}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                  />
                )}
              </g>
            );
          })}

          {!isEmpty && areaD && <path d={areaD} fill={areaFill} className="pointer-events-none" />}
          <path
            d={pathD}
            fill="none"
            stroke="#141514"
            strokeWidth={isEmpty ? '1.25' : '1.85'}
            strokeDasharray={isEmpty ? '4 4' : undefined}
            strokeOpacity={isEmpty ? 0.35 : 1}
            strokeLinecap="round"
            className="pointer-events-none"
          />
          {!isEmpty && activePt && (
            <g className="pointer-events-none">
              <line
                x1={activePt.x}
                y1={activePt.y}
                x2={activePt.x}
                y2={h - 2}
                stroke="#141514"
                strokeWidth="1"
                strokeOpacity="0.28"
                strokeDasharray="2 2"
              />
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r="4.75"
                fill={dotFill}
                stroke="#141514"
                strokeWidth="1.75"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};

export const TactileMiniSparkline = memo(TactileMiniSparklineInner);

/**
 * 12D-bis. Tactile Interactive Period Line Chart (Hero Card #2 — Financial Slides)
 * Smooth Bézier trend line with subtle area fill, interactive bucket hover,
 * and clean 1:1 circular focus node (positive Emerald vs negative Crimson).
 */
export interface FinanceLinePoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

const TactileMiniLineChartInner: React.FC<{
  points: FinanceLinePoint[];
  isNegative?: boolean;
}> = ({ points, isNegative = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { ref, w, h } = useContainerSize(420, 146);

  const padL = 38;
  const padR = 12;
  const padT = 12;
  const padB = 22;

  const { pts, pathD, areaD, isEmpty, zeroY, defaultFocusIdx, yTicks } = useMemo(() => {
    const safe = (points.length >= 2
      ? points
      : [
        { label: '9 AM', value: 0 },
        { label: '12 PM', value: 0 },
        { label: '3 PM', value: 0 },
        { label: '6 PM', value: 0 }
      ]
    ).slice(0, 8);

    const vals = safe.map((p) => Number(p.value || 0));
    const allZero = vals.every((v) => v === 0);
    const rawMax = Math.max(...vals, 0);
    const rawMin = Math.min(...vals, 0);
    const niceTop = allZero ? 1000 : computeNiceAxisDomain(Math.max(rawMax, Math.abs(rawMin)), true).maxVal;
    const mn = rawMin < 0 ? -niceTop : 0;
    const mx = rawMax <= 0 && rawMin < 0 ? 0 : niceTop;
    const sp = Math.max(mx - mn, 1);

    const pW = Math.max(40, w - padL - padR);
    const pH = Math.max(24, h - padT - padB);
    const valToY = (v: number) =>
      allZero ? padT + pH - 2 : padT + pH - ((v - mn) / sp) * pH;

    const mapped = safe.map((p, idx) => ({
      ...p,
      x: padL + (idx / Math.max(safe.length - 1, 1)) * pW,
      y: valToY(Number(p.value || 0))
    }));

    const d = allZero
      ? `M ${padL} ${valToY(0)} L ${w - padR} ${valToY(0)}`
      : buildSmoothBezier(mapped, { minY: padT, maxY: padT + pH });
    const a =
      !allZero && mapped.length >= 2
        ? `${d} L ${mapped[mapped.length - 1].x} ${valToY(0)} L ${mapped[0].x} ${valToY(0)} Z`
        : '';

    let bestIdx = mapped.length - 1;
    let bestMag = -1;
    mapped.forEach((p, idx) => {
      if (Math.abs(p.value) > bestMag) {
        bestMag = Math.abs(p.value);
        bestIdx = idx;
      }
    });

    const tickVals = mn < 0 ? [mn, 0, mx] : [0, mx / 2, mx];
    return {
      pts: mapped,
      pathD: d,
      areaD: a,
      isEmpty: allZero,
      zeroY: valToY(0),
      defaultFocusIdx: bestIdx,
      yTicks: tickVals.map((v) => ({ val: v, y: valToY(v) }))
    };
  }, [points, w, h]);

  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < pts.length
      ? hoveredIdx
      : defaultFocusIdx;
  const activePt = !isEmpty && activeIdx >= 0 ? pts[activeIdx] : null;
  const lineStroke = isNegative ? '#991B1B' : '#141514';
  const dotFill = isNegative ? '#DC2626' : '#059669';
  const areaFill = isNegative ? 'rgba(220, 38, 38, 0.16)' : 'rgba(5, 150, 105, 0.18)';
  const slotW = Math.max(18, (w - padL - padR) / Math.max(pts.length, 1));

  return (
    <div
      className="relative w-full flex-1 min-h-[136px] flex flex-col justify-end select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {activePt && (
        <div className="pointer-events-none absolute top-0 right-0 z-10 px-2.5 py-0.5 rounded-full bg-[#141514] text-white text-[10px] font-semibold tabular-nums whitespace-nowrap">
          {activePt.label} · {fmtCompactInr(activePt.value)}
        </div>
      )}

      <div ref={ref} className="w-full flex-1 min-h-[132px]">
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="w-full h-full block overflow-visible">
          {yTicks.map((tk, i) => (
            <g key={i}>
              <line
                x1={padL}
                y1={tk.y}
                x2={w - padR}
                y2={tk.y}
                stroke={tk.val === 0 ? 'rgba(20, 21, 20, 0.22)' : 'rgba(20, 21, 20, 0.09)'}
                strokeDasharray={tk.val === 0 && isEmpty ? '4 4' : tk.val === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 6}
                y={tk.y + 3}
                textAnchor="end"
                fill="rgba(20, 21, 20, 0.58)"
                fontSize="9"
                fontWeight="500"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {fmtCompactInr(tk.val)}
              </text>
            </g>
          ))}

          {!isEmpty && areaD && <path d={areaD} fill={areaFill} className="pointer-events-none" />}

          <path
            d={pathD}
            fill="none"
            stroke={lineStroke}
            strokeWidth={isEmpty ? 1.25 : 2.1}
            strokeDasharray={isEmpty ? '4 4' : undefined}
            strokeOpacity={isEmpty ? 0.35 : 0.94}
            strokeLinecap="round"
            className="pointer-events-none"
          />

          {!isEmpty && activePt && (
            <g className="pointer-events-none">
              <line
                x1={activePt.x}
                y1={activePt.y}
                x2={activePt.x}
                y2={zeroY}
                stroke={lineStroke}
                strokeWidth="1"
                strokeOpacity="0.28"
                strokeDasharray="2 2"
              />
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r="4.75"
                fill={dotFill}
                stroke="#FFFFFF"
                strokeWidth="1.75"
              />
            </g>
          )}

          {pts.map((p, idx) => {
            const isHov = idx === activeIdx;
            return (
              <g
                key={`${p.label}-${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={p.x - slotW / 2}
                  y={0}
                  width={slotW}
                  height={h}
                  fill="transparent"
                />
                <text
                  x={p.x}
                  y={h - 4}
                  textAnchor="middle"
                  fill={isHov ? '#141514' : 'rgba(20, 21, 20, 0.65)'}
                  fontSize="9.5"
                  fontWeight={isHov ? '700' : '500'}
                >
                  {p.label.slice(0, 6)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const TactileMiniLineChart = memo(TactileMiniLineChartInner);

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
                    className={`w-6 h-6 rounded-full text-[9.5px] font-bold flex items-center justify-center shrink-0 ${idx === 0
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

/**
 * 13A. Precision Segmented Cash Split Meter (Unbilled Visits vs Pending Dues / Payroll Disbursement)
 * Distinct Stripe/Linear-grade horizontal split meter with hover callout & honest zero-baseline empty track.
 */
export interface CashSplitSegment {
  id: string;
  label: string;
  amount: number;
  amountLabel: string;
  countLabel?: string;
  color: string;
  striped?: boolean;
}

const SegmentedCashSplitBarInner: React.FC<{
  segments: CashSplitSegment[];
  emptyLabel?: string;
  showScaleTicks?: boolean;
  isDarkMode?: boolean;
  onPastel?: boolean;
}> = ({ segments, emptyLabel = '₹0 pending — all clear', showScaleTicks = false, isDarkMode = false, onPastel = false }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = useMemo(
    () => segments.reduce((sum, s) => sum + Math.max(0, Number(s.amount || 0)), 0),
    [segments]
  );
  const activeSeg = segments.find((s) => s.id === hoveredId) || null;

  if (total <= 0) {
    return (
      <div className="space-y-1.5 select-none">
        <div
          className={`relative overflow-hidden w-full h-[14px] rounded-full border flex items-center justify-center ${onPastel
            ? 'border-[1.4px] border-[#141514]/75 bg-transparent'
            : isDarkMode
              ? 'border-white/15 bg-white/[0.04]'
              : 'border-[1.4px] border-[#141514]/60 bg-transparent'
            }`}
        >
          {(onPastel || !isDarkMode) && (
            <div className={`absolute inset-0 opacity-65 ${bentoStyles.hatchedBarOverlay}`} />
          )}
        </div>
        <div
          className={`flex items-center justify-between text-[10.5px] tabular-nums font-medium ${onPastel
            ? 'text-[#141514]/80'
            : isDarkMode
              ? 'text-zinc-400'
              : 'text-[#6B7280]'
            }`}
        >
          <span>{emptyLabel}</span>
          <span className="font-semibold">0%</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 select-none" onMouseLeave={() => setHoveredId(null)}>
      <div
        className={`w-full h-[12px] rounded-full p-[1.5px] flex items-center gap-[2px] overflow-hidden ${onPastel
          ? 'bg-[#141514]/[0.09] border border-[#141514]/45'
          : isDarkMode
            ? 'bg-white/[0.08]'
            : 'bg-[#141514]/[0.05] border border-[#141514]/45'
          }`}
      >
        {segments
          .filter((s) => Number(s.amount || 0) > 0)
          .map((seg) => {
            const pct = Math.max(8, Math.round((seg.amount / total) * 100));
            const isHov = hoveredId === seg.id;
            const isDim = hoveredId !== null && !isHov;
            return (
              <div
                key={seg.id}
                onMouseEnter={() => setHoveredId(seg.id)}
                style={{
                  width: `${pct}%`,
                  backgroundColor: seg.color,
                  transition: 'width 240ms ease-out, opacity 150ms ease-out'
                }}
                className={`h-full rounded-full relative overflow-hidden cursor-pointer ${isDim ? 'opacity-40' : 'opacity-100'
                  }`}
              >
                {seg.striped && (
                  <div className={`absolute inset-0 ${bentoStyles.hatchedBarOverlay}`} />
                )}
              </div>
            );
          })}
      </div>

      {showScaleTicks && (
        <div className={`flex items-center justify-between text-[9px] tabular-nums ${onPastel ? 'text-[#141514]/65' : isDarkMode ? 'text-zinc-500' : 'text-[#9CA3AF]'}`}>
          <span>₹0</span>
          <span>{formatAxisTick(total / 2, 'currency')}</span>
          <span>{formatAxisTick(total, 'currency')}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10.5px] tabular-nums">
        {activeSeg ? (
          <div className={`flex items-center gap-1.5 font-medium ${onPastel ? 'text-[#141514]' : isDarkMode ? 'text-white' : 'text-[#141514]'}`}>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: activeSeg.color }} />
            <span>{activeSeg.label}:</span>
            <strong>{activeSeg.amountLabel}</strong>
            {activeSeg.countLabel && (
              <span className={onPastel ? 'text-[#141514]/70' : isDarkMode ? 'text-zinc-400' : 'text-[#6B7280]'}>({activeSeg.countLabel})</span>
            )}
          </div>
        ) : (
          segments.map((seg) => (
            <div
              key={seg.id}
              onMouseEnter={() => setHoveredId(seg.id)}
              className={`inline-flex items-center gap-1.5 cursor-pointer ${onPastel ? 'text-[#141514]/80' : isDarkMode ? 'text-zinc-300' : 'text-[#4B5563]'}`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span>{seg.label}</span>
              <strong className={onPastel ? 'text-[#141514]' : isDarkMode ? 'text-white' : 'text-[#141514]'}>{seg.amountLabel}</strong>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const SegmentedCashSplitBar = memo(SegmentedCashSplitBarInner);

/**
 * 13B. Interactive 4-Pillar Vertical Health Chart (Inventory Stockouts, Low, Expiring <=30d, Overdue POs)
 */
export interface HealthPillarDatum {
  id: string;
  label: string;
  count: number;
  color: string;
  hint: string;
}

const VerticalHealthPillarChartInner: React.FC<{
  pillars: HealthPillarDatum[];
  isDarkMode?: boolean;
}> = ({ pillars, isDarkMode = false }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const maxCount = useMemo(() => Math.max(...pillars.map((p) => Number(p.count || 0)), 0), [pillars]);
  const allZero = maxCount <= 0;
  const active = pillars.find((p) => p.id === hoveredId) || null;

  return (
    <div className="flex flex-col justify-between gap-1.5 select-none" onMouseLeave={() => setHoveredId(null)}>
      <div className="grid grid-cols-4 gap-2 items-end h-[74px] pt-2">
        {pillars.map((p) => {
          const val = Number(p.count || 0);
          const heightPct = allZero ? 0 : val > 0 ? Math.max(22, Math.round((val / maxCount) * 100)) : 0;
          const isHov = hoveredId === p.id;
          return (
            <div
              key={p.id}
              onMouseEnter={() => setHoveredId(p.id)}
              className="h-full flex flex-col items-center justify-end gap-1 cursor-pointer group"
            >
              <span
                className={`text-[11px] font-bold tabular-nums leading-none transition-colors ${val > 0
                  ? 'text-[#141514] dark:text-white'
                  : 'text-[#9CA3AF] dark:text-zinc-500'
                  }`}
              >
                {val}
              </span>
              <div
                className={`w-full max-w-[30px] flex-1 flex items-end justify-center rounded-[8px] p-[2px] transition-colors ${isHov
                  ? isDarkMode
                    ? 'bg-white/[0.08]'
                    : 'bg-[#E9ECE6]'
                  : isDarkMode
                    ? 'bg-white/[0.03]'
                    : 'bg-[#ECEEE9]/70'
                  }`}
              >
                {val > 0 ? (
                  <div
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor: p.color,
                      transition: 'height 220ms ease-out'
                    }}
                    className="w-full rounded-[6px]"
                  />
                ) : (
                  <div
                    className={`w-full h-[2px] rounded-full ${isDarkMode ? 'bg-white/15' : 'bg-[#D1D5DB]'
                      }`}
                  />
                )}
              </div>
              <span className="text-[9.5px] font-medium text-[#6B7280] dark:text-zinc-400 leading-none text-center">
                {p.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="text-[10px] text-[#6B7280] dark:text-zinc-400 tabular-nums min-h-[14px]">
        {active ? (
          <span>
            <strong className="text-[#141514] dark:text-white">{active.label}:</strong> {active.hint}
          </span>
        ) : allZero ? (
          <span>Zero stockouts, expiring batches, or overdue POs</span>
        ) : (
          <span>Hover any pillar to inspect inventory risk breakdown</span>
        )}
      </div>
    </div>
  );
};

export const VerticalHealthPillarChart = memo(VerticalHealthPillarChartInner);

/**
 * 13C. Precision Dual SVG Ring Gauge (Consent Waivers Signed % + 48h Bookings Confirmed %)
 */
export interface DualRingMetric {
  id: string;
  label: string;
  pct: number;
  total: number;
  subtext: string;
  color: string;
}

const PrecisionDualRingGaugeInner: React.FC<{
  left: DualRingMetric;
  right: DualRingMetric;
  isDarkMode?: boolean;
}> = ({ left, right, isDarkMode = false }) => {
  const renderRing = (m: DualRingMetric) => {
    const size = 56;
    const stroke = 5;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const hasData = m.total > 0;
    const clamped = hasData ? Math.max(0, Math.min(100, Math.round(m.pct))) : 0;
    const dashOffset = circ - (clamped / 100) * circ;

    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative w-[56px] h-[56px] shrink-0">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 block">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={isDarkMode ? 'rgba(255,255,255,0.1)' : '#E5E7EB'}
              strokeWidth={stroke}
              strokeDasharray={hasData ? undefined : '3 3'}
            />
            {hasData && clamped > 0 && (
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={m.color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 320ms ease-out' }}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[12px] font-bold tabular-nums text-[#141514] dark:text-white">
              {hasData ? `${clamped}%` : '0%'}
            </span>
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[11.5px] font-semibold text-[#141514] dark:text-zinc-100 leading-tight">
            {m.label}
          </div>
          <div className="text-[10px] text-[#6B7280] dark:text-zinc-400 tabular-nums mt-0.5 leading-snug">
            {m.subtext}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-2 gap-3 items-center select-none">
      {renderRing(left)}
      {renderRing(right)}
    </div>
  );
};

export const PrecisionDualRingGauge = memo(PrecisionDualRingGaugeInner);

/**
 * 13D. 3-Tier Urgency Runway Chart (Prepaid Package Expiry <=3d / <=7d / <=15d)
 */
const UrgencyRunwayChartInner: React.FC<{
  urgent3d: number;
  soon7d: number;
  upcoming15d: number;
  isDarkMode?: boolean;
}> = ({ urgent3d, soon7d, upcoming15d, isDarkMode = false }) => {
  const total = urgent3d + soon7d + upcoming15d;
  const tiers = [
    { id: 'u3', label: '≤ 3 days', count: urgent3d, color: '#EF4444' },
    { id: 'u7', label: '4–7 days', count: soon7d, color: '#F59E0B' },
    { id: 'u15', label: '8–15 days', count: upcoming15d, color: '#6366F1' }
  ];

  return (
    <div className="grid grid-cols-3 gap-1 @[220px]:gap-2 select-none">
      {tiers.map((t) => {
        const pct = total > 0 ? Math.round((t.count / total) * 100) : 0;
        return (
          <div
            key={t.id}
            className={`px-1.5 @[220px]:px-2.5 py-1.5 @[220px]:py-2 rounded-[10px] @[220px]:rounded-[12px] border flex flex-col gap-1 @[220px]:gap-1.5 min-w-0 ${isDarkMode
              ? 'bg-white/[0.03] border-white/[0.08]'
              : 'bg-[#F8F9F7] border-[#E6E8E4]'
              }`}
          >
            <div className="flex flex-col @[220px]:flex-row @[220px]:items-center @[220px]:justify-between gap-0.5 text-[9px] @[220px]:text-[10px] tabular-nums min-w-0">
              <span className="text-[#6B7280] dark:text-zinc-400 font-medium leading-tight">{t.label.replace(' days', 'd')}</span>
              <span
                className="font-bold text-[11px] @[220px]:text-[12px] leading-tight shrink-0"
                style={{ color: t.count > 0 ? t.color : isDarkMode ? '#71717A' : '#9CA3AF' }}
              >
                {t.count}
              </span>
            </div>
            <div className="w-full h-[5px] rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] overflow-hidden">
              {t.count > 0 ? (
                <div
                  style={{ width: `${Math.max(16, pct)}%`, backgroundColor: t.color }}
                  className="h-full rounded-full transition-all duration-200"
                />
              ) : (
                <div className="w-full h-full border-t border-dashed border-[#D1D5DB] dark:border-white/15" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const UrgencyRunwayChart = memo(UrgencyRunwayChartInner);

/**
 * 13E. Monetary P&L Waterfall Chart (Running Cumulative Accounting Bridge)
 * Strictly enforces Green = positive inflows/surpluses, Red = negative deductions/deficits.
 */
export interface WaterfallStep {
  id: string;
  label: string;
  delta: number;
  kind: 'subtotal' | 'positive' | 'negative' | 'net';
  hint?: string;
}

const FinancialWaterfallChartInner: React.FC<{
  steps: WaterfallStep[];
  isDarkMode?: boolean;
  heightPx?: number;
}> = ({ steps, isDarkMode = false, heightPx = 148 }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { ref, w, h } = useContainerSize(320, heightPx);

  const padL = 44;
  const padR = 10;
  const padT = 22;
  const padB = 22;

  const {
    bars,
    isAllZero,
    yTicks,
    zeroY,
    plotW
  } = useMemo(() => {
    const safe = steps.length > 0 ? steps : [];
    const rawBars: Array<WaterfallStep & { startVal: number; endVal: number; displayDelta: number }> = [];
    let running = 0;
    for (const step of safe) {
      if (step.kind === 'subtotal' || step.kind === 'net') {
        const val = Number(step.delta || 0);
        running = val;
        rawBars.push({
          ...step,
          startVal: 0,
          endVal: val,
          displayDelta: val
        });
      } else {
        const delta = Number(step.delta || 0);
        const startVal = running;
        const endVal = running + delta;
        running = endVal;
        rawBars.push({
          ...step,
          startVal,
          endVal,
          displayDelta: delta
        });
      }
    }

    const extrema = rawBars.flatMap((b) => [b.startVal, b.endVal, 0]);
    const rawMax = Math.max(...extrema, 0);
    const rawMin = Math.min(...extrema, 0);
    const zeroState = rawMax === 0 && rawMin === 0;
    const maxMag = Math.max(Math.abs(rawMax), Math.abs(rawMin), zeroState ? 1000 : 100);
    const { maxVal: nicePos } = computeNiceAxisDomain(Math.max(rawMax, zeroState ? 1000 : maxMag * 0.25), true);
    const niceNeg = rawMin < 0 ? -computeNiceAxisDomain(Math.abs(rawMin), true).maxVal : 0;
    const topDomain = Math.max(nicePos, 100);
    const bottomDomain = Math.min(niceNeg, 0);
    const span = Math.max(topDomain - bottomDomain, 1);

    const pW = Math.max(40, w - padL - padR);
    const pH = Math.max(24, h - padT - padB);
    const valToY = (val: number) => padT + ((topDomain - val) / span) * pH;
    const zY = valToY(0);

    const slotW = pW / Math.max(rawBars.length, 1);
    const barW = Math.min(34, Math.max(14, slotW * 0.56));

    const positioned = rawBars.map((b, idx) => {
      const y1 = valToY(b.startVal);
      const y2 = valToY(b.endVal);
      const topY = Math.min(y1, y2);
      const barH = Math.max(zeroState ? 2 : 3, Math.abs(y2 - y1));
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const isPositive = b.kind === 'net' ? b.endVal >= 0 : b.kind === 'subtotal' ? true : b.displayDelta >= 0;
      return {
        ...b,
        x,
        barW,
        topY,
        barH,
        endY: y2,
        isPositive
      };
    });

    const ticks = bottomDomain < 0 ? [bottomDomain, 0, topDomain] : [0, topDomain / 2, topDomain];
    return {
      bars: positioned,
      isAllZero: zeroState,
      yTicks: ticks.map((v) => ({ val: v, y: valToY(v) })),
      zeroY: zY,
      plotW: pW
    };
  }, [steps, w, h, padL, padR, padT, padB]);

  const activeBar = hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < bars.length ? bars[hoveredIdx] : null;
  const posFill = isDarkMode ? '#34D399' : '#10B981';
  const negFill = isDarkMode ? '#F87171' : '#EF4444';
  const subtotalFill = isDarkMode ? 'rgba(148, 163, 184, 0.34)' : 'rgba(100, 116, 139, 0.24)';

  return (
    <div ref={ref} style={{ height: heightPx }} className="relative w-full select-none" onMouseLeave={() => setHoveredIdx(null)}>
      {activeBar && !isAllZero && (
        <div
          className={`pointer-events-none absolute top-0 right-0 z-10 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums border ${isDarkMode
            ? 'bg-[#181A1F] border-white/15 text-white'
            : 'bg-[#141514] border-[#141514] text-white'
            }`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: activeBar.isPositive ? posFill : negFill }}
          />
          <span>
            {activeBar.label}:{' '}
            {activeBar.kind === 'negative' && activeBar.displayDelta < 0
              ? fmtCompactInr(activeBar.displayDelta)
              : activeBar.kind === 'positive' && activeBar.displayDelta > 0
                ? `+${fmtCompactInr(activeBar.displayDelta)}`
                : fmtCompactInr(activeBar.endVal)}
          </span>
        </div>
      )}

      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block overflow-visible">
        {yTicks.map((tk, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={tk.y}
              x2={padL + plotW}
              y2={tk.y}
              stroke={tk.val === 0 ? (isDarkMode ? 'rgba(255,255,255,0.2)' : 'rgba(20,21,20,0.2)') : isDarkMode ? 'rgba(255,255,255,0.07)' : 'rgba(20,21,20,0.07)'}
              strokeDasharray={tk.val === 0 && isAllZero ? '4 4' : tk.val === 0 ? undefined : '3 3'}
            />
            <text
              x={padL - 6}
              y={tk.y + 3}
              textAnchor="end"
              fill={isDarkMode ? '#A1A1AA' : '#6B7280'}
              fontSize="9"
              fontWeight="500"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {fmtCompactInr(tk.val)}
            </text>
          </g>
        ))}

        {/* Running balance waterfall connectors */}
        {!isAllZero &&
          bars.map((b, idx) => {
            if (idx >= bars.length - 1) return null;
            const next = bars[idx + 1];
            return (
              <line
                key={`conn-${b.id}`}
                x1={b.x + b.barW}
                y1={b.endY}
                x2={next.x}
                y2={b.endY}
                stroke={isDarkMode ? 'rgba(255,255,255,0.22)' : 'rgba(20,21,20,0.22)'}
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            );
          })}

        {bars.map((b, idx) => {
          const isHovered = hoveredIdx === idx;
          const barColor =
            b.kind === 'subtotal'
              ? subtotalFill
              : b.isPositive
                ? posFill
                : negFill;

          return (
            <g
              key={b.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              className="cursor-pointer"
            >
              {isAllZero ? (
                <rect
                  x={b.x}
                  y={zeroY - 2}
                  width={b.barW}
                  height={2}
                  rx={1}
                  fill={isDarkMode ? 'rgba(255,255,255,0.16)' : 'rgba(20,21,20,0.16)'}
                />
              ) : (
                <>
                  <rect
                    x={b.x}
                    y={b.topY}
                    width={b.barW}
                    height={b.barH}
                    rx={4}
                    fill={barColor}
                    fillOpacity={hoveredIdx !== null && !isHovered ? 0.65 : 1}
                    stroke={isHovered ? (isDarkMode ? '#FFFFFF' : '#141514') : 'none'}
                    strokeWidth={isHovered ? 1.25 : 0}
                  />
                  <text
                    x={b.x + b.barW / 2}
                    y={Math.max(10, b.topY - 5)}
                    textAnchor="middle"
                    fill={
                      b.kind === 'subtotal'
                        ? isDarkMode
                          ? '#D4D4D8'
                          : '#374151'
                        : b.isPositive
                          ? isDarkMode
                            ? '#34D399'
                            : '#047857'
                          : isDarkMode
                            ? '#F87171'
                            : '#DC2626'
                    }
                    fontSize="9"
                    fontWeight="700"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {b.kind === 'negative' && b.displayDelta < 0
                      ? fmtCompactInr(b.displayDelta)
                      : fmtCompactInr(b.kind === 'subtotal' || b.kind === 'net' ? b.endVal : b.displayDelta)}
                  </text>
                </>
              )}
              <text
                x={b.x + b.barW / 2}
                y={h - 5}
                textAnchor="middle"
                fill={isHovered ? (isDarkMode ? '#FFFFFF' : '#141514') : isDarkMode ? '#A1A1AA' : '#6B7280'}
                fontSize="9"
                fontWeight={isHovered ? '700' : '500'}
              >
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const FinancialWaterfallChart = memo(FinancialWaterfallChartInner);
