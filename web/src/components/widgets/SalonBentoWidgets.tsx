'use client';

import React, { memo, useState } from 'react';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Copy, Settings } from 'lucide-react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import type { WidgetInteractionHandlers } from './WidgetCardContent';
import {
  CalendarDayDatum,
  CalendarIntensityHeatmap,
  CapsuleBarDatum,
  CircularStepProgress,
  ConcentricRadialRings,
  ContributionDotMatrix,
  DonutSliceDatum,
  DotBucketDatum,
  DualCurveBenchmarkSpline,
  FocusedCapsuleBarChart,
  FunnelStageDatum,
  HatchedWaterfallFunnel,
  HeroMultiSegmentRing,
  LinearSentimentScale,
  ProportionalPillTrack,
  SALON_TONE_GRADIENTS,
  SalonChartTone,
  SegmentedSpeedometerGauge,
  SpotlightChartPoint,
  SpotlightInteractiveBars
} from './SalonBentoCharts';
import bentoStyles from './SalonBento.module.css';

interface SalonBentoProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  data: unknown;
  handlers?: WidgetInteractionHandlers;
  isDarkMode?: boolean;
  isPreview?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

function fmtCompactInr(val: number): string {
  const n = Number(val || 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 10000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

function getInitials(name?: string): string {
  if (!name) return 'CL';
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function resolveSpotlightThemeClass(theme?: string): string {
  if (theme === 'rose' || theme === 'terracotta') return bentoStyles.spotlightRose;
  if (theme === 'purple') return bentoStyles.spotlightPurple;
  if (theme === 'teal' || theme === 'emerald') return bentoStyles.spotlightTeal;
  return bentoStyles.spotlightBlue;
}

function resolveBentoTintClass(widgetId: string): string {
  switch (widgetId) {
    case 'salon_revenue_today':
    case 'salon_payment_methods':
    case 'salon_revenue_vs_expenses':
      return bentoStyles.bentoTintBlue;
    case 'salon_staff_leaderboard':
    case 'salon_payroll_pulse':
    case 'salon_top_treatments':
    case 'salon_retail_mix':
      return bentoStyles.bentoTintTeal;
    case 'salon_booking_flow':
    case 'salon_chair_utilization':
    case 'salon_live_queue':
      return bentoStyles.bentoTintIndigo;
    case 'salon_net_profit':
    case 'salon_operating_expenses':
    case 'salon_expenses_pulse':
    case 'salon_waitlist_count':
    case 'salon_inventory_low':
      return bentoStyles.bentoTintAmber;
    case 'salon_rebook_retention_prompt':
      return bentoStyles.bentoTintRose;
    case 'salon_forms_compliance':
    case 'salon_avg_waiting_time':
    case 'salon_lounge_sla':
    case 'salon_google_reviews':
    case 'salon_loyalty_packages':
      return bentoStyles.bentoTintSky;
    default:
      return bentoStyles.bentoTintNeutral;
  }
}

/**
 * Resolves the 60fps Tahoe Liquid Glass + subtle Bento tonal gradient surface class for Salon OS widgets.
 * CRITICAL: overflow:visible preserves the unclipped 3-dots corner trigger.
 */
export function getSalonWidgetSurfaceClass(
  widgetId: string,
  _size: WidgetSize,
  data: unknown,
  isDarkMode: boolean
): string {
  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;

  if (widgetId === 'salon_operational_spotlight') {
    const slides = Array.isArray(d.slides) ? d.slides : [];
    const firstTheme = slides[0]?.theme || 'blue';
    return `${bentoStyles.salonBentoSurface} ${resolveSpotlightThemeClass(firstTheme)}`;
  }

  return `${bentoStyles.salonBentoSurface} ${isDarkMode ? bentoStyles.matteDark : bentoStyles.matteLight} ${resolveBentoTintClass(widgetId)}`;
}

/* ── Shared Clean Editorial Primitives (Calm Monochrome Pills + Subtle Domain Dot) ── */
const PillToggle: React.FC<{
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
  isDarkMode?: boolean;
}> = ({ options, value, onChange, isDarkMode = false }) => (
  <div
    onClick={(e) => e.stopPropagation()}
    className={`inline-flex items-center p-[2px] rounded-full text-[10px] font-medium shrink-0 ${
      isDarkMode
        ? 'bg-white/[0.08] border border-white/10'
        : 'bg-slate-900/[0.05] border border-slate-900/[0.06]'
    }`}
  >
    {options.map((opt) => {
      const active = opt.id === value;
      return (
        <button
          key={opt.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange(opt.id);
          }}
          className={`px-2 py-[2px] rounded-full transition-colors cursor-pointer whitespace-nowrap ${
            active
              ? 'bg-white text-slate-950 font-semibold shadow-2xs'
              : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);

const DeltaChip: React.FC<{
  text: string;
  dotTone?: SalonChartTone;
}> = ({ text, dotTone = 'slate' }) => {
  const dotColor = SALON_TONE_GRADIENTS[dotTone].solid;
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-[2px] rounded-full text-[10px] font-semibold tabular-nums whitespace-nowrap shrink-0 bg-slate-900/[0.055] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200">
      <span className="w-[5px] h-[5px] rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
      <span>{text}</span>
    </span>
  );
};

const BentoHeader: React.FC<{
  title: string;
  right?: React.ReactNode;
}> = ({ title, right }) => (
  <div className="relative z-10 flex items-center justify-between gap-2 min-w-0 shrink-0 pr-2">
    <h4 className="text-[12.5px] sm:text-[13px] font-semibold tracking-[-0.01em] text-slate-800 dark:text-zinc-100 leading-tight truncate">
      {title}
    </h4>
    {right && <div className="shrink-0 flex items-center gap-1.5">{right}</div>}
  </div>
);

const SalonBentoCardContentInner: React.FC<SalonBentoProps> = ({
  definition,
  size,
  data,
  handlers,
  isDarkMode = false,
  isPreview = false
}) => {
  const [mode, setMode] = useState<string>('primary');
  const [spotlightIdx, setSpotlightIdx] = useState<number>(0);
  const [queueFilter, setQueueFilter] = useState<string>('all');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const innerTile = isDarkMode ? bentoStyles.innerTileDark : bentoStyles.innerTileLight;
  const isSm = size === 'sm';
  const isMd = size === 'md';
  const isXl = size === 'xl';

  // ───────────────────────────────────────────────────────────────────────────
  // 1. OPERATIONAL SPOTLIGHT (4 Live MongoDB Slides — Real Per-Slide Charts!)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_operational_spotlight') {
    const slides: Array<{
      id: string;
      theme?: string;
      tag: string;
      heroValue: string;
      headline: string;
      detail: string;
      chartTitle?: string;
      chartSeries?: SpotlightChartPoint[];
      kpis?: Array<{ label: string; value: string }>;
      ctaLabel?: string;
      targetSubTab?: string;
    }> = Array.isArray(d.slides) && d.slides.length > 0
      ? d.slides
      : [
          {
            id: 'default',
            theme: 'blue',
            tag: 'Operational Pulse',
            heroValue: String(d.formatted || 'Live'),
            headline: 'Real-time Salon OS telemetry synchronized across bookings, billing & inventory.',
            detail: 'Click any widget to drill directly into the workspace.',
            chartTitle: 'Operational overview',
            chartSeries: [
              { label: 'Bills', value: 100, valueLabel: '₹0 pending' },
              { label: 'Passes', value: 100, valueLabel: 'Active' }
            ],
            kpis: [
              { label: 'Pending Bills', value: '₹0' },
              { label: 'Expiring Passes', value: '₹0' }
            ],
            ctaLabel: 'Open Schedule',
            targetSubTab: 'schedule'
          }
        ];

    const safeIdx = spotlightIdx % slides.length;
    const slide = slides[safeIdx];
    const themeOverlay = resolveSpotlightThemeClass(slide.theme);
    const series = Array.isArray(slide.chartSeries) && slide.chartSeries.length > 0 ? slide.chartSeries : [];

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between text-white min-w-0">
        {safeIdx > 0 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute ${
              isPreview ? '-inset-3 rounded-[18px]' : '-inset-4 rounded-[22px]'
            } z-0 ${themeOverlay}`}
          />
        )}

        {/* Top Row: Slide Tag + Switcher Arrows */}
        <div className="relative z-10 flex items-center justify-between gap-2 pr-3">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-white/18 border border-white/25">
            {slide.tag}
          </span>
          {slides.length > 1 && !isPreview && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSpotlightIdx((p) => (p - 1 + slides.length) % slides.length)}
                className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Previous insight"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSpotlightIdx((p) => (p + 1) % slides.length)}
                className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Next insight"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Middle: Hero Figure + Real Dynamic Per-Slide Interactive Chart */}
        <div className="relative z-10 my-auto space-y-2.5">
          <div className="min-w-0">
            <div className="text-[28px] sm:text-[31px] font-bold tabular-nums tracking-[-0.03em] leading-none">
              {slide.heroValue}
            </div>
            <p className="text-[12px] font-semibold leading-snug text-white/95 mt-1.5 line-clamp-2">
              {slide.headline}
            </p>
          </div>

          {!isMd && series.length > 0 && (
            <SpotlightInteractiveBars
              key={slide.id}
              title={slide.chartTitle || slide.tag}
              series={series}
            />
          )}

          {Array.isArray(slide.kpis) && slide.kpis.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {slide.kpis.slice(0, 2).map((kpi) => (
                <div key={kpi.label} className={`px-2.5 py-2 rounded-[13px] ${bentoStyles.spotlightSubTile}`}>
                  <div className="text-[14px] font-bold tabular-nums leading-tight">{kpi.value}</div>
                  <div className="text-[10px] text-white/75 truncate mt-0.5">{kpi.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer: Jump CTA + Slide Pager */}
        <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
          {!isPreview && handlers?.onNavigateSubTab && slide.targetSubTab ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlers.onNavigateSubTab?.(slide.targetSubTab!);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/18 hover:bg-white/28 border border-white/25 transition-colors cursor-pointer"
            >
              <span>{slide.ctaLabel || 'Inspect'}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          ) : (
            <span className="text-[10px] text-white/75">Live Salon Telemetry</span>
          )}

          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
            {slides.map((sl, i) => (
              <button
                key={sl.id}
                type="button"
                onClick={() => setSpotlightIdx(i)}
                className={`h-[3px] rounded-full transition-all cursor-pointer ${
                  i === safeIdx ? 'w-5 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                }`}
                aria-label={sl.tag}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. GROSS EARNINGS (Sapphire Blue → Sky Domain Family)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_gross_earnings') {
    const amount = Number(d.amount || 0);
    const serviceAmt = Number(d.serviceAmount || 0);
    const retailAmt = Number(d.retailAmount || 0);
    const pkgAmt = Number(d.packageAmount || 0);
    const pendingAmt = Number(d.pendingDuesAmount || 0);
    const pendingCnt = Number(d.pendingDuesCount || 0);
    const totalMix = Math.max(serviceAmt + retailAmt + pkgAmt, 1);
    const points = Array.isArray(d.points) ? d.points : [];
    const splineData = points.map((p: AnyRecord) => ({
      label: String(p.label || ''),
      value: Number(p.revenue || 0)
    }));
    const growthPct = Number(d.growthPct || 0);

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Gross Earnings"
            right={d.change ? <DeltaChip text={String(d.change)} dotTone={growthPct < 0 ? 'coral' : 'blue'} /> : null}
          />
          <div className="mt-1">
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
              {fmtCompactInr(amount)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 truncate tabular-nums">
              {pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} pending (${pendingCnt})` : `Avg ticket ${fmtCompactInr(Number(d.avgTicket || 0))}`}
            </div>
          </div>
          <DualCurveBenchmarkSpline data={splineData} primaryTone="blue" compact isDarkMode={isDarkMode} />
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader
            title="Gross Earnings"
            right={<DeltaChip text={String(d.change || `${fmtCompactInr(Number(d.avgTicket || 0))} avg`)} dotTone={growthPct < 0 ? 'coral' : 'blue'} />}
          />
          <div className={`px-3 py-2.5 rounded-[14px] space-y-2 ${innerTile}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[22px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
                {fmtCompactInr(amount)}
              </span>
              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} unpaid` : `Avg ${fmtCompactInr(Number(d.avgTicket || 0))}`}
              </span>
            </div>
            <ProportionalPillTrack
              compact
              showLegendRows={false}
              isDarkMode={isDarkMode}
              segments={[
                { label: 'Services', valueLabel: fmtCompactInr(serviceAmt), pct: (serviceAmt / totalMix) * 100, tone: 'blue' },
                { label: 'Retail', valueLabel: fmtCompactInr(retailAmt), pct: (retailAmt / totalMix) * 100, tone: 'sky' },
                { label: 'Packages', valueLabel: fmtCompactInr(pkgAmt), pct: (pkgAmt / totalMix) * 100, tone: 'purple' }
              ]}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums px-0.5">
            <span>Services <strong className="text-slate-900 dark:text-white">{fmtCompactInr(serviceAmt)}</strong></span>
            <span>Retail <strong className="text-slate-900 dark:text-white">{fmtCompactInr(retailAmt)}</strong></span>
            <span>Packages <strong className="text-slate-900 dark:text-white">{fmtCompactInr(pkgAmt)}</strong></span>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Gross Earnings"
          right={<DeltaChip text={String(d.change || 'Settled')} dotTone={growthPct < 0 ? 'coral' : 'blue'} />}
        />
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
            {fmtCompactInr(amount)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
            Avg {fmtCompactInr(Number(d.avgTicket || 0))} · {pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} due` : 'All settled'}
          </div>
        </div>
        <DualCurveBenchmarkSpline data={splineData} primaryLabel="Gross" primaryTone="blue" isDarkMode={isDarkMode} />
        <ProportionalPillTrack
          compact
          showLegendRows={false}
          isDarkMode={isDarkMode}
          segments={[
            { label: 'Services', valueLabel: fmtCompactInr(serviceAmt), pct: (serviceAmt / totalMix) * 100, tone: 'blue' },
            { label: 'Retail', valueLabel: fmtCompactInr(retailAmt), pct: (retailAmt / totalMix) * 100, tone: 'sky' },
            { label: 'Packages', valueLabel: fmtCompactInr(pkgAmt), pct: (pkgAmt / totalMix) * 100, tone: 'purple' }
          ]}
        />
        <div className="grid grid-cols-3 gap-2 text-[10.5px] tabular-nums">
          <div className={`px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
            <div className="text-slate-500 dark:text-zinc-400 text-[9.5px]">Services</div>
            <div className="font-bold text-slate-900 dark:text-white">{fmtCompactInr(serviceAmt)}</div>
          </div>
          <div className={`px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
            <div className="text-slate-500 dark:text-zinc-400 text-[9.5px]">Retail</div>
            <div className="font-bold text-slate-900 dark:text-white">{fmtCompactInr(retailAmt)}</div>
          </div>
          <div className={`px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
            <div className="text-slate-500 dark:text-zinc-400 text-[9.5px]">Packages</div>
            <div className="font-bold text-slate-900 dark:text-white">{fmtCompactInr(pkgAmt)}</div>
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 3. NET PROFIT & LEAKAGE (Speedometer Gauge — Blue→Purple Profit / Coral Deficit)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_net_profit') {
    const netAmt = Number(d.amount || 0);
    const isDeficit = Boolean(d.isDeficit || netAmt < 0);
    const healthScore = Number(d.healthScore ?? d.percentage ?? (isDeficit ? 22 : 76));
    const marginText = String(d.margin || (isDeficit ? 'Net deficit' : `${Number(d.marginNum || 0)}% margin`));
    const totalLeakage = Number(d.totalLeakage || 0);
    const leakageItems: Array<{ id: string; label: string; amount: number; count: number; pct: number }> =
      Array.isArray(d.leakageItems) ? d.leakageItems : [];
    const leakTones: SalonChartTone[] = ['amber', 'indigo', 'sky', 'slate'];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Net Margin"
            right={<DeltaChip text={marginText} dotTone={isDeficit ? 'coral' : 'blue'} />}
          />
          <div className="flex items-end justify-between gap-2 my-auto">
            <div className="min-w-0">
              <div className="text-[22px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none truncate">
                {fmtCompactInr(netAmt)}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
                {totalLeakage > 0 ? `${fmtCompactInr(totalLeakage)} leaked` : 'Zero leakage'}
              </div>
            </div>
            <SegmentedSpeedometerGauge score={healthScore} sizePx={96} isDarkMode={isDarkMode} />
          </div>
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Net Profit & Health"
            right={<DeltaChip text={marginText} dotTone={isDeficit ? 'coral' : 'blue'} />}
          />
          <div className="flex items-center justify-between gap-4 my-auto">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[26px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                {fmtCompactInr(netAmt)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                {totalLeakage > 0
                  ? `${fmtCompactInr(totalLeakage)} silent leakage (${Number(d.leakagePct || 0)}%)`
                  : 'Healthy margin with zero leakage'}
              </div>
              <div className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums">
                Health Index: <strong className="text-slate-900 dark:text-white">{healthScore}/100</strong>
              </div>
            </div>
            <SegmentedSpeedometerGauge
              score={healthScore}
              label={isDeficit ? 'Expense Cover' : 'Margin Index'}
              sizePx={148}
              isDarkMode={isDarkMode}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Profitability & Leakage Audit"
          right={<DeltaChip text={marginText} dotTone={isDeficit ? 'coral' : 'blue'} />}
        />
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {fmtCompactInr(netAmt)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              {totalLeakage > 0
                ? `${fmtCompactInr(totalLeakage)} leaked across cancels, discounts & dues`
                : 'No revenue leakage recorded'}
            </div>
          </div>
          <SegmentedSpeedometerGauge
            score={healthScore}
            label={`Score ${healthScore}/100`}
            sizePx={164}
            isDarkMode={isDarkMode}
          />
        </div>

        <div className={`p-3 rounded-[15px] ${innerTile}`}>
          <ProportionalPillTrack
            isDarkMode={isDarkMode}
            segments={
              leakageItems.length > 0
                ? leakageItems.slice(0, 4).map((it, idx) => ({
                    label: it.label,
                    valueLabel: fmtCompactInr(it.amount),
                    pct: it.pct || 25,
                    tone: leakTones[idx % leakTones.length]
                  }))
                : [{ label: 'Clean Billing', valueLabel: '₹0 leaked', pct: 100, tone: 'blue' }]
            }
          />
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 4. OPERATING EXPENSES (Soft Coral → Warm Amber → Slate)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_operating_expenses') {
    const expAmt = Number(d.amount || 0);
    const cats: Array<{ label: string; amount: number }> = Array.isArray(d.categories) ? d.categories : [];
    const catSum = Math.max(cats.reduce((s, c) => s + Number(c.amount || 0), 0), 1);
    const tones: SalonChartTone[] = ['amber', 'indigo', 'sky', 'slate'];
    const pendingAmt = Number(d.pendingExpensesAmount || 0);

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Operating Spend"
            right={<DeltaChip text={`${d.backbarBurnPct ?? 0}% backbar`} dotTone="amber" />}
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
              {fmtCompactInr(expAmt)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
              {pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} unpaid payables` : 'All vendor bills settled'}
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={cats.slice(0, 4).map((c, idx) => ({
              label: c.label,
              valueLabel: fmtCompactInr(c.amount),
              pct: (Number(c.amount || 0) / catSum) * 100,
              tone: tones[idx % tones.length]
            }))}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Operating Expense Mix"
          right={
            <DeltaChip
              text={pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} unpaid` : `${d.backbarBurnPct ?? 0}% backbar`}
              dotTone={pendingAmt > 0 ? 'coral' : 'amber'}
            />
          }
        />
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[22px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
            {fmtCompactInr(expAmt)}
          </div>
          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
            {cats.length} cost categories
          </span>
        </div>
        <ProportionalPillTrack
          compact
          showLegendRows
          isDarkMode={isDarkMode}
          segments={cats.slice(0, 3).map((c, idx) => ({
            label: c.label,
            valueLabel: fmtCompactInr(c.amount),
            pct: (Number(c.amount || 0) / catSum) * 100,
            tone: tones[idx % tones.length]
          }))}
        />
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 5. PAYMENT TENDER (Sapphire Blue → Purple → Sky → Slate)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_payment_tender') {
    const totalAmt = Number(d.totalAmount || 0);
    const gstAmt = Number(d.gstCollected || 0);
    const pendingLinks = Number(d.pendingLinksAmount || 0);
    const tenders: Array<{ label: string; amount: string; amountNum?: number; pct: number }> =
      Array.isArray(d.tenders) ? d.tenders : [];
    const tones: SalonChartTone[] = ['blue', 'purple', 'sky', 'slate'];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Payment Tender"
            right={tenders[0] ? <DeltaChip text={`${tenders[0].pct}% ${tenders[0].label.split(' ')[0]}`} dotTone="blue" /> : null}
          />
          <div>
            <div className="text-[23px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
              {fmtCompactInr(totalAmt)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 tabular-nums">
              GST {fmtCompactInr(gstAmt)}
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={tenders.slice(0, 4).map((t, idx) => ({
              label: t.label,
              valueLabel: t.amount,
              pct: t.pct,
              tone: tones[idx % tones.length]
            }))}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Settlement & Tender Mix"
          right={<DeltaChip text={`GST ${fmtCompactInr(gstAmt)}`} dotTone="blue" />}
        />
        <div className={`px-3 py-2.5 rounded-[14px] space-y-2 ${innerTile}`}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
              {fmtCompactInr(totalAmt)}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
              {pendingLinks > 0 ? `${fmtCompactInr(pendingLinks)} links open` : 'All links cleared'}
            </span>
          </div>
          <ProportionalPillTrack
            compact={isMd}
            showLegendRows={!isMd}
            isDarkMode={isDarkMode}
            segments={tenders.slice(0, 4).map((t, idx) => ({
              label: t.label,
              valueLabel: t.amount,
              pct: t.pct,
              tone: tones[idx % tones.length]
            }))}
          />
        </div>
        {isMd && (
          <div className="grid grid-cols-4 gap-1.5 text-[10px] tabular-nums">
            {tenders.slice(0, 4).map((t) => (
              <div key={t.label} className="min-w-0">
                <div className="text-slate-400 dark:text-zinc-500 truncate">{t.label.split(' ')[0]}</div>
                <div className="font-semibold text-slate-900 dark:text-white">{t.pct}%</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 6. BOOKING FLOW FUNNEL (Royal Purple → Violet + 28-Day Purple Intensity Calendar in XL)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_total_bookings') {
    const total = Number(d.total || 0);
    const unbilled = Number(d.unbilledCompletedCount || 0);
    const lostVal = Number(d.lostCancelValue || 0);
    const stages: FunnelStageDatum[] = Array.isArray(d.funnelStages) ? d.funnelStages : [];
    const dailyIntensity: CalendarDayDatum[] = Array.isArray(d.dailyIntensity) ? d.dailyIntensity : [];
    const breakdown = (d.breakdown || {}) as AnyRecord;

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Bookings Flow"
            right={
              <DeltaChip
                text={unbilled > 0 ? `${unbilled} unbilled` : `${d.conversionPct ?? 0}% billed`}
                dotTone={unbilled > 0 ? 'amber' : 'purple'}
              />
            }
          />
          <div>
            <div className="text-[26px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {total}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
              {String(d.onTimeRate || `${breakdown.done || 0} completed`)}
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={[
              { label: 'Completed', valueLabel: `${breakdown.done || 0}`, pct: Number(breakdown.done || 0), tone: 'purple' },
              { label: 'In Chair', valueLabel: `${breakdown.inChair || 0}`, pct: Number(breakdown.inChair || 0), tone: 'blue' },
              { label: 'Upcoming', valueLabel: `${breakdown.pending || 0}`, pct: Number(breakdown.pending || 0), tone: 'sky' },
              { label: 'Cancelled', valueLabel: `${breakdown.cancelled || 0}`, pct: Number(breakdown.cancelled || 0), tone: 'coral' }
            ]}
          />
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader
            title="Booking Conversion"
            right={
              <DeltaChip
                text={lostVal > 0 ? `${fmtCompactInr(lostVal)} lost` : `${d.conversionPct ?? 0}% billed`}
                dotTone={lostVal > 0 ? 'coral' : 'purple'}
              />
            }
          />
          <div className="grid grid-cols-4 gap-2 my-auto">
            {[
              { lbl: 'Scheduled', val: total },
              { lbl: 'In Chair', val: Number(breakdown.inChair || 0) },
              { lbl: 'Done', val: Number(breakdown.done || 0) },
              { lbl: 'Unbilled', val: unbilled }
            ].map((cell) => (
              <div key={cell.lbl} className={`px-2.5 py-2 rounded-[12px] ${innerTile}`}>
                <div className="text-[16px] font-bold tabular-nums text-slate-950 dark:text-white leading-none">
                  {cell.val}
                </div>
                <div className="text-[9.5px] text-slate-500 dark:text-zinc-400 mt-1 truncate">{cell.lbl}</div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400">
            <span>WhatsApp confirmed: <strong className="text-slate-900 dark:text-white">{Number(d.whatsappConfirmedCount || 0)}</strong></span>
            <span>{String(d.onTimeRate || '')}</span>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Booking-to-Bill Conversion"
          right={
            <DeltaChip
              text={unbilled > 0 ? `${unbilled} unbilled` : `${d.conversionPct ?? 0}% billed`}
              dotTone={unbilled > 0 ? 'amber' : 'purple'}
            />
          }
        />

        <div className={`flex-1 min-h-0 ${isXl ? 'grid grid-cols-12 gap-4' : 'flex flex-col'}`}>
          <div className={isXl ? 'col-span-7 flex flex-col min-h-0' : 'flex-1 flex flex-col min-h-0'}>
            <HatchedWaterfallFunnel stages={stages} isDarkMode={isDarkMode} />
          </div>
          {isXl && (
            <div className={`col-span-5 p-3 rounded-[16px] flex flex-col min-h-0 ${innerTile}`}>
              <CalendarIntensityHeatmap days={dailyIntensity} tone="purple" isDarkMode={isDarkMode} />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums pt-0.5">
          <span>WhatsApp: <strong className="text-slate-900 dark:text-white">{Number(d.whatsappConfirmedCount || 0)}</strong></span>
          <span>Online: <strong className="text-slate-900 dark:text-white">{Number(d.onlineBookedCount || 0)}</strong></span>
          <span className={lostVal > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''}>
            Cancel loss: {fmtCompactInr(lostVal)}
          </span>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 7. LOUNGE WAITING TIME (Sky Blue On SLA / Soft Coral Breach)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_avg_waiting_time') {
    const mins = Number(d.avgMinutes || 0);
    const waiting = Number(d.currentlyWaiting || 0);
    const breaches = Number(d.slaBreachCount || 0);
    const dotBuckets: DotBucketDatum[] = Array.isArray(d.dotBuckets) ? d.dotBuckets : [];
    const activeTone: SalonChartTone = breaches > 0 ? 'amber' : 'sky';

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Lounge Wait"
            right={<DeltaChip text={breaches > 0 ? `${breaches} >15m` : 'On SLA'} dotTone={activeTone} />}
          />
          <div>
            <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {mins}m
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              {waiting} guest{waiting === 1 ? '' : 's'} waiting · 15m SLA
            </div>
          </div>
          <CircularStepProgress
            filled={Math.min(6, Math.max(1, Math.round((mins / 20) * 6)))}
            total={6}
            tone={activeTone}
            sizePx={14}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Lounge Turnaround & Wait SLA"
          right={<DeltaChip text={breaches > 0 ? `${breaches} SLA breach` : 'Within 15m SLA'} dotTone={activeTone} />}
        />
        <div className="flex items-end justify-between gap-3 my-auto min-w-0">
          <div className="shrink-0 space-y-1">
            <div className="text-[30px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {mins}m
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              {waiting} waiting in lounge
            </div>
          </div>

          <ContributionDotMatrix
            buckets={dotBuckets}
            tone={activeTone}
            peakBadge={`Peak: ${String(d.peakSlotLabel || '5 PM')}`}
            isDarkMode={isDarkMode}
          />

          <div className="shrink-0 text-right hidden sm:block">
            <div className="text-[9.5px] text-slate-400 dark:text-zinc-500">vs last period</div>
            <div className="text-[14px] font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {String(d.vsPrevDelta || '+0')}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 8. STATION & CHAIR UTILIZATION (Royal Purple → Violet → Sapphire Blue Concentric Rings)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_chair_utilization') {
    const occPct = Number(d.occupancyPct || 0);
    const peakLoadPct = Number(d.peakLoadPct ?? Math.min(100, occPct + 14));
    const staffCovPct = Number(d.staffCoveragePct ?? 82);
    const stations: Array<{ station: string; stylist: string; service: string; remaining: string; status: string }> =
      Array.isArray(d.stations) ? d.stations : [];

    const rings = [
      { label: 'Occupied Now', pct: occPct, tone: 'purple' as SalonChartTone },
      { label: 'Peak Window', pct: peakLoadPct, tone: 'blue' as SalonChartTone },
      { label: 'Staff Coverage', pct: staffCovPct, tone: 'sky' as SalonChartTone }
    ];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Chair Load" right={<DeltaChip text={String(d.formatted || '0/6')} dotTone="purple" />} />
          <div className="flex items-center justify-between gap-2 my-auto">
            <div>
              <div className="text-[26px] font-bold tabular-nums text-slate-950 dark:text-white leading-none">
                {occPct}%
              </div>
              <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1">
                Peak {peakLoadPct}%
              </div>
            </div>
            <ConcentricRadialRings rings={rings} sizePx={92} showLeaderLines={false} isDarkMode={isDarkMode} />
          </div>
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1">
          <BentoHeader
            title="Station Utilization"
            right={
              <PillToggle
                value={mode}
                onChange={setMode}
                isDarkMode={isDarkMode}
                options={[
                  { id: 'primary', label: 'Rings' },
                  { id: 'chairs', label: 'Chairs' }
                ]}
              />
            }
          />
          {mode === 'chairs' ? (
            <div className="grid grid-cols-2 gap-1.5 my-auto">
              {stations.slice(0, 4).map((st) => (
                <div key={st.station} className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-1.5 text-[10.5px] min-w-0 ${innerTile}`}>
                  <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">{st.station} · {st.stylist.split(' ')[0]}</span>
                  <span className={`font-semibold tabular-nums shrink-0 ${st.status === 'busy' ? 'text-purple-600 dark:text-purple-300' : 'text-teal-600 dark:text-teal-400'}`}>
                    {st.remaining}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex items-center">
              <ConcentricRadialRings rings={rings} sizePx={124} showLeaderLines isDarkMode={isDarkMode} />
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Station Load & Capacity"
          right={<DeltaChip text={`${String(d.formatted || '0/6')} busy`} dotTone="purple" />}
        />

        <div className="flex items-center justify-between gap-3 flex-1 min-h-0">
          <div className="flex flex-col justify-between h-full min-w-0 flex-1 py-1">
            <div>
              <div className="text-[32px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                {occPct}%
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                Peak: <strong className="text-slate-800 dark:text-zinc-200">{String(d.peakWindowLabel || '5–7 PM')}</strong>
              </div>
              <div className="text-[10.5px] text-purple-600 dark:text-purple-300 mt-0.5 truncate">
                Open: {String(d.idleWindowLabel || '1–3 PM')}
              </div>
            </div>
            <div className="space-y-1.5 pt-2">
              {rings.map((r) => (
                <div key={r.label} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 dark:text-zinc-400 truncate">{r.label}</span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white">{r.pct}%</span>
                </div>
              ))}
            </div>
          </div>
          <ConcentricRadialRings rings={rings} sizePx={178} showLeaderLines={false} isDarkMode={isDarkMode} />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {stations.slice(0, 4).map((st) => (
            <div key={st.station} className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-1.5 text-[10.5px] min-w-0 ${innerTile}`}>
              <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                {st.station} · {st.stylist}
              </span>
              <span className={`font-semibold tabular-nums shrink-0 ${st.status === 'busy' ? 'text-purple-600 dark:text-purple-300' : 'text-teal-600 dark:text-teal-400'}`}>
                {st.remaining}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 9. TOP TREATMENTS & CHAIR YIELD (60fps Non-Overlapping Pink → Purple → Blue → Sky Ring!)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_top_treatments') {
    const rawSlices: Array<{ id: string; name: string; pctRevenue: number; revenue?: number; cases?: number }> =
      Array.isArray(d.slices) ? d.slices : [];
    const servicesList: Array<{ name: string; category: string; count: number; revenue: string; revenueNum?: number; pct: number; revenuePerMin?: number }> =
      Array.isArray(d.services) ? d.services : [];
    const totalRev = Number(d.totalRev || 0);
    const toneOrder: SalonChartTone[] = ['teal', 'blue', 'indigo', 'sky', 'amber'];
    const slices: DonutSliceDatum[] = rawSlices.map((sl, idx) => ({
      id: sl.id,
      name: sl.name,
      pctRevenue: sl.pctRevenue,
      cases: sl.cases,
      tone: toneOrder[idx % toneOrder.length]
    }));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Treatment Mix" />
          <div className="flex items-center justify-between gap-2 my-auto">
            <HeroMultiSegmentRing
              slices={slices}
              centerPrimary={slices[0] ? `${slices[0].pctRevenue}%` : '—'}
              centerSub={slices[0]?.name.split(' ')[0] || 'Menu'}
              sizePx={88}
              strokeWidth={12}
              isDarkMode={isDarkMode}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                {servicesList[0]?.name || 'No bookings'}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {servicesList[0]?.revenuePerMin ? `₹${servicesList[0].revenuePerMin}/min yield` : fmtCompactInr(totalRev)}
              </div>
            </div>
          </div>
        </div>
      );
    }

    const ringSize = isMd ? 128 : 188;
    const strokeW = isMd ? 14 : 16;
    const rowLimit = isMd ? 3 : 5;

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Treatment Mix & Chair Yield"
          right={
            <PillToggle
              value={mode}
              onChange={setMode}
              isDarkMode={isDarkMode}
              options={[
                { id: 'primary', label: 'Revenue' },
                { id: 'yield', label: '₹ / Min' }
              ]}
            />
          }
        />

        <div className="flex items-center gap-4 flex-1 min-h-0 my-auto">
          <HeroMultiSegmentRing
            slices={slices}
            centerPrimary={totalRev > 0 ? fmtCompactInr(totalRev) : `${slices[0]?.pctRevenue || 0}%`}
            centerSub={d.basis === 'appointments' ? 'Booked mix' : 'Settled mix'}
            sizePx={ringSize}
            strokeWidth={strokeW}
            isDarkMode={isDarkMode}
          />

          <div className="flex-1 min-w-0 space-y-2">
            {servicesList.slice(0, rowLimit).map((srv, idx) => {
              const t = toneOrder[idx % toneOrder.length];
              const dotColor = SALON_TONE_GRADIENTS[t].solid;
              return (
                <div key={`${srv.name}-${idx}`} className="flex items-center justify-between gap-2 text-[11.5px] min-w-0">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                    <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">{srv.name}</span>
                  </span>
                  <span className="font-bold tabular-nums text-slate-950 dark:text-white shrink-0">
                    {mode === 'yield' ? `₹${srv.revenuePerMin || 0}/m` : srv.revenue}
                  </span>
                </div>
              );
            })}
            {servicesList.length === 0 && (
              <p className="text-[11px] text-slate-400 dark:text-zinc-500">No treatment volume yet in this period.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 10. REVENUE VS EXPENSE TRENDS (Sapphire Blue vs Soft Coral)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_revenue_expense_trend') {
    const points = Array.isArray(d.points) ? d.points : [];
    const totalRev = Number(d.totalBilled || 0);
    const totalExp = Number(d.totalCollected || 0);
    const splineData = points.map((p: AnyRecord) => ({
      label: String(p.label || ''),
      value: Number(p.revenue || 0),
      secondaryValue: Number(p.expenses || 0)
    }));
    const capsuleData: CapsuleBarDatum[] = points.map((p: AnyRecord) => ({
      label: String(p.label || ''),
      primary: Number(p.revenue || 0),
      secondary: Number(p.expenses || 0),
      primaryText: fmtCompactInr(Number(p.revenue || 0)),
      secondaryText: fmtCompactInr(Number(p.expenses || 0)),
      badge: fmtCompactInr(Number(p.revenue || 0))
    }));

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1">
          <BentoHeader
            title="Revenue vs Expenses"
            right={<DeltaChip text={fmtCompactInr(totalRev)} dotTone="blue" />}
          />
          <DualCurveBenchmarkSpline data={splineData} primaryTone="blue" secondaryTone="amber" compact isDarkMode={isDarkMode} />
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
            <span>Rev <strong className="text-slate-900 dark:text-white">{fmtCompactInr(totalRev)}</strong></span>
            <span>Exp <strong className="text-amber-600 dark:text-amber-400">{fmtCompactInr(totalExp)}</strong></span>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Revenue vs Expense Velocity"
          right={
            !isXl ? (
              <PillToggle
                value={mode}
                onChange={setMode}
                isDarkMode={isDarkMode}
                options={[
                  { id: 'primary', label: 'Curves' },
                  { id: 'bars', label: 'Columns' }
                ]}
              />
            ) : (
              <DeltaChip text={`Peak: ${String(d.peakLabel || 'Active')}`} dotTone="blue" />
            )
          }
        />

        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
              Revenue <strong className="text-slate-950 dark:text-white">{fmtCompactInr(totalRev)}</strong>
            </span>
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
              Expenses <strong className="text-slate-950 dark:text-white">{fmtCompactInr(totalExp)}</strong>
            </span>
          </div>
        </div>

        {isXl ? (
          <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
            <div className="col-span-7 flex flex-col min-h-0">
              <DualCurveBenchmarkSpline
                data={splineData}
                primaryLabel="Revenue"
                secondaryLabel="Expenses"
                primaryTone="blue"
                secondaryTone="amber"
                isDarkMode={isDarkMode}
              />
            </div>
            <div className="col-span-5 flex flex-col min-h-0">
              <FocusedCapsuleBarChart
                data={capsuleData}
                primaryLabel="Revenue"
                secondaryLabel="Expenses"
                primaryTone="blue"
                secondaryTone="amber"
                insightText={`Net: ${fmtCompactInr(totalRev - totalExp)} across period`}
                isDarkMode={isDarkMode}
              />
            </div>
          </div>
        ) : mode === 'bars' ? (
          <FocusedCapsuleBarChart
            data={capsuleData}
            primaryLabel="Revenue"
            secondaryLabel="Expenses"
            primaryTone="blue"
            secondaryTone="amber"
            insightText={`Peak interval: ${String(d.peakLabel || 'Active')}`}
            isDarkMode={isDarkMode}
          />
        ) : (
          <DualCurveBenchmarkSpline
            data={splineData}
            primaryLabel="Revenue"
            secondaryLabel="Expenses"
            primaryTone="blue"
            secondaryTone="amber"
            isDarkMode={isDarkMode}
          />
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 11. RETENTION & CHURN RADAR (Rose Pink Repeat vs Royal Purple New)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_rebook_retention_prompt') {
    const repeatPct = Number(d.recallPct || 0);
    const atRiskCount = Number(d.atRiskCount || 0);
    const atRiskSpend = Number(d.atRiskSpendTotal || 0);
    const seg = (d.segmentCounts || {}) as AnyRecord;
    const series: Array<{ label: string; repeatPct: number; repeatCount: number; newCount: number }> =
      Array.isArray(d.retentionSeries) ? d.retentionSeries : [];
    const atRiskClients: Array<{ name: string; phone?: string; daysSince: number; totalSpent: number; segment: string }> =
      Array.isArray(d.atRiskClients) ? d.atRiskClients : [];

    const barData: CapsuleBarDatum[] = series.map((s) => ({
      label: s.label,
      primary: s.repeatCount,
      secondary: s.newCount,
      primaryText: `${s.repeatCount} repeat`,
      secondaryText: `${s.newCount} new`,
      badge: `${s.repeatPct}%`
    }));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Retention"
            right={<DeltaChip text={atRiskCount > 0 ? `${atRiskCount} at-risk` : 'Healthy'} dotTone={atRiskCount > 0 ? 'coral' : 'pink'} />}
          />
          <div>
            <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {repeatPct}%
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              {fmtCompactInr(atRiskSpend)} overdue 45d+
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={[
              { label: 'VIP', valueLabel: `${seg.VIP || 0}`, pct: Number(seg.VIP || 0), tone: 'pink' },
              { label: 'Regular', valueLabel: `${seg.Regular || 0}`, pct: Number(seg.Regular || 0), tone: 'purple' },
              { label: 'New', valueLabel: `${seg.New || 0}`, pct: Number(seg.New || 0), tone: 'sky' },
              { label: 'At-Risk', valueLabel: `${seg.AtRisk || 0}`, pct: Number(seg.AtRisk || 0), tone: 'coral' }
            ]}
          />
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader
            title="Retention & At-Risk VIPs"
            right={<DeltaChip text={`${atRiskCount} overdue 45d+`} dotTone={atRiskCount > 0 ? 'coral' : 'pink'} />}
          />
          <div className="flex items-center justify-between gap-4 my-auto">
            <div className="shrink-0">
              <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                {repeatPct}%
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
                {fmtCompactInr(atRiskSpend)} at stake
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <FocusedCapsuleBarChart
                data={barData}
                primaryLabel="Repeat"
                secondaryLabel="New"
                primaryTone="pink"
                secondaryTone="purple"
                compact
                isDarkMode={isDarkMode}
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Retention & At-Risk VIPs"
          right={
            <PillToggle
              value={mode}
              onChange={setMode}
              isDarkMode={isDarkMode}
              options={[
                { id: 'primary', label: 'Cohorts' },
                { id: 'risk', label: `At-Risk (${atRiskCount})` }
              ]}
            />
          }
        />

        {mode === 'risk' ? (
          <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto [scrollbar-width:none]">
            {atRiskClients.slice(0, 5).map((cl) => (
              <div key={cl.name} className={`px-2.5 py-2 rounded-[12px] flex items-center justify-between gap-2 text-[11px] ${innerTile}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-slate-900/8 dark:bg-white/10 text-[10px] font-bold flex items-center justify-center shrink-0">
                    {getInitials(cl.name)}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{cl.name}</div>
                    <div className="text-[9.5px] text-slate-500 dark:text-zinc-400">{cl.daysSince}d since last visit</div>
                  </div>
                </div>
                <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">{fmtCompactInr(cl.totalSpent)}</span>
              </div>
            ))}
            {atRiskClients.length === 0 && (
              <p className="text-[11px] text-slate-400 py-8 text-center">No overdue VIP clients right now.</p>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                  {repeatPct}%
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">repeat clients</span>
              </div>
              <DeltaChip text={`${atRiskCount} at-risk`} dotTone={atRiskCount > 0 ? 'coral' : 'pink'} />
            </div>

            <FocusedCapsuleBarChart
              data={barData}
              primaryLabel="Repeat"
              secondaryLabel="New"
              primaryTone="pink"
              secondaryTone="purple"
              benchmarkPct={Math.min(84, Math.max(28, repeatPct))}
              benchmarkLabel={`${repeatPct}% avg`}
              insightText={
                atRiskCount > 0
                  ? `${atRiskCount} guests (${fmtCompactInr(atRiskSpend)} LTV) overdue 45+ days — switch to At-Risk to recover.`
                  : 'Retention pace holding strong across all active client segments.'
              }
              isDarkMode={isDarkMode}
            />
          </>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 12. STYLIST CHAIR YIELD (Emerald Teal → Mint Domain Family)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_stylist_leaderboard') {
    const stylists: Array<{
      name: string;
      station: string;
      revenue: string;
      revenueNum?: number;
      revPerHour?: number;
      commissionEarned?: number;
      servicesDone: number;
      status: string;
    }> = Array.isArray(d.stylists) ? d.stylists : [];

    const barData: CapsuleBarDatum[] = stylists.slice(0, 6).map((st) => ({
      label: st.name.split(' ')[0],
      primary: mode === 'yield' ? Number(st.revPerHour || 0) : Number(st.revenueNum || 0),
      primaryText: mode === 'yield' ? `₹${st.revPerHour || 0}/hr` : st.revenue,
      badge: mode === 'yield' ? `₹${st.revPerHour || 0}/h` : fmtCompactInr(Number(st.revenueNum || 0))
    }));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Top Stylist" right={<DeltaChip text={`${stylists.length} active`} dotTone="teal" />} />
          <div>
            <div className="text-[18px] font-bold text-slate-950 dark:text-white truncate leading-tight">
              {stylists[0]?.name || 'No staff'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-1">
              {stylists[0] ? `${stylists[0].revenue} · ₹${stylists[0].revPerHour || 0}/hr` : 'Assign staff'}
            </div>
          </div>
          <div className="text-[10px] text-slate-400 dark:text-zinc-500">
            {stylists[0] ? `${stylists[0].servicesDone} treatments completed` : ''}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Stylist Chair Yield"
          right={
            <PillToggle
              value={mode}
              onChange={setMode}
              isDarkMode={isDarkMode}
              options={[
                { id: 'primary', label: 'Revenue' },
                { id: 'yield', label: '₹ / Hr' },
                ...(!isMd ? [{ id: 'roster', label: 'Roster' }] : [])
              ]}
            />
          }
        />

        {mode === 'roster' ? (
          <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto [scrollbar-width:none]">
            {stylists.slice(0, 5).map((st) => (
              <div key={st.name} className={`px-2.5 py-2 rounded-[12px] flex items-center justify-between gap-2 text-[11px] ${innerTile}`}>
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{st.name}</div>
                  <div className="text-[9.5px] text-slate-500 dark:text-zinc-400">
                    {st.station} · {st.servicesDone} done · Comm {fmtCompactInr(Number(st.commissionEarned || 0))}
                  </div>
                </div>
                <span className="font-bold tabular-nums text-slate-950 dark:text-white shrink-0">{st.revenue}</span>
              </div>
            ))}
          </div>
        ) : (
          <FocusedCapsuleBarChart
            data={barData}
            primaryLabel={mode === 'yield' ? 'Chair Yield' : 'Revenue'}
            primaryTone="teal"
            compact={isMd}
            benchmarkPct={55}
            insightText={`Total commissions due: ${fmtCompactInr(Number(d.totalCommissionsDue || 0))} across ${stylists.length} stylists`}
            isDarkMode={isDarkMode}
          />
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 13. PAYROLL & STATUTORY PULSE (Emerald Teal → Sapphire Blue + 28-Day Teal Calendar)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_payroll_statutory_pulse') {
    const netPool = Number(d.totalNetPool || 0);
    const unpaid = Number(d.unpaidAmount || 0);
    const disbursedPct = Number(d.disbursedPct || 0);
    const fixedBase = Number(d.fixedBase || 0);
    const comms = Number(d.commissionsTotal || 0);
    const otPay = Number(d.overtimePay || 0);
    const stat = Number(d.statutoryBurden || 0);
    const poolDenom = Math.max(fixedBase + comms + otPay + stat, 1);
    const kycPending = Number(d.kycPendingCount || 0);
    const otHrs = Number(d.totalOvertimeHours || 0);
    const dailyIntensity: CalendarDayDatum[] = Array.isArray(d.dailyIntensity) ? d.dailyIntensity : [];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Payroll Pool"
            right={<DeltaChip text={`${disbursedPct}% paid`} dotTone={unpaid > 0 ? 'amber' : 'teal'} />}
          />
          <div>
            <div className="text-[23px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
              {fmtCompactInr(netPool)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
              {unpaid > 0 ? `${fmtCompactInr(unpaid)} pending payout` : 'All salaries settled'}
            </div>
          </div>
          <CircularStepProgress
            filled={Math.round((disbursedPct / 100) * 6)}
            total={6}
            tone={unpaid > 0 ? 'amber' : 'teal'}
            sizePx={14}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Payroll & Statutory Pulse"
          right={
            <DeltaChip
              text={otHrs > 0 ? `${otHrs}h OT · ${kycPending} KYC` : `${disbursedPct}% disbursed`}
              dotTone={otHrs > 0 || kycPending > 0 ? 'amber' : 'teal'}
            />
          }
        />

        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[24px] font-bold tabular-nums tracking-[-0.025em] text-slate-950 dark:text-white leading-none">
            {fmtCompactInr(netPool)}
          </span>
          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
            {unpaid > 0 ? `${fmtCompactInr(unpaid)} due` : '100% paid'}
          </span>
        </div>

        <ProportionalPillTrack
          compact={isMd}
          showLegendRows={!isMd}
          isDarkMode={isDarkMode}
          segments={[
            { label: 'Fixed Base (50% Basic)', valueLabel: fmtCompactInr(fixedBase), pct: (fixedBase / poolDenom) * 100, tone: 'teal' },
            { label: 'Commissions', valueLabel: fmtCompactInr(comms), pct: (comms / poolDenom) * 100, tone: 'blue' },
            { label: 'Overtime Pay', valueLabel: fmtCompactInr(otPay), pct: (otPay / poolDenom) * 100, tone: 'purple' },
            { label: 'Statutory (EPF/ESIC/PT)', valueLabel: fmtCompactInr(stat), pct: (stat / poolDenom) * 100, tone: 'coral' }
          ]}
        />

        {isMd ? (
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
            <span>KYC verified: <strong className="text-slate-900 dark:text-white">{Number(d.kycVerifiedCount || 0)}/{Number(d.totalStaff || 0)}</strong></span>
            <span>Overtime: <strong className="text-slate-900 dark:text-white">{otHrs}h</strong></span>
          </div>
        ) : (
          <div className={`p-2.5 rounded-[14px] flex-1 min-h-0 flex flex-col ${innerTile}`}>
            <CalendarIntensityHeatmap days={dailyIntensity} tone="teal" isDarkMode={isDarkMode} />
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 14. LIVE FLOOR QUEUE (Royal Purple Accents + Clean Action Feed)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_live_floor_queue') {
    const items: Array<{
      id: string;
      clientName: string;
      service: string;
      stylist: string;
      station: string;
      price: number;
      time: string;
      status: string;
      isUnbilled?: boolean;
    }> = Array.isArray(d.items) ? d.items : [];
    const filtered = queueFilter === 'all' ? items : items.filter((it) => it.status === queueFilter);
    const limit = isMd ? 2 : isXl ? 6 : 5;

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Live Floor & POS Queue"
          right={
            !isMd ? (
              <PillToggle
                value={queueFilter}
                onChange={setQueueFilter}
                isDarkMode={isDarkMode}
                options={[
                  { id: 'all', label: 'All' },
                  { id: 'in_chair', label: 'Chair' },
                  { id: 'checked_in', label: 'Lobby' }
                ]}
              />
            ) : (
              <DeltaChip text={String(d.formatted || '0 In Chair')} dotTone="purple" />
            )
          }
        />

        <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto [scrollbar-width:none]">
          {filtered.slice(0, limit).map((it) => (
            <div key={it.id} className={`px-2.5 py-2 rounded-[13px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full bg-slate-900/[0.07] dark:bg-white/[0.1] text-[10px] font-bold text-slate-800 dark:text-zinc-100 flex items-center justify-center shrink-0">
                  {getInitials(it.clientName)}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                    <span className="truncate">{it.clientName}</span>
                    {it.isUnbilled && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] text-slate-700 dark:text-zinc-200 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        Unbilled
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                    {it.service} · {it.stylist} · {it.time}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                  {fmtCompactInr(it.price)}
                </span>
                {!isPreview && (it.status === 'in_chair' || it.isUnbilled) && handlers?.onNavigateSubTab && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlers.onNavigateSubTab?.('pos');
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                  >
                    POS
                  </button>
                )}
                {!isPreview && (it.status === 'checked_in' || it.status === 'confirmed') && handlers?.onUpdateSalonApptStatus && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlers.onUpdateSalonApptStatus?.(it.id, 'in_chair');
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-950 transition-colors cursor-pointer"
                  >
                    Seat
                  </button>
                )}
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-[11px] text-slate-400 dark:text-zinc-500">
              No active floor entries match this filter.
            </div>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 15. WALK-IN LOBBY WAITLIST
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_walkin_waitlist') {
    const items: Array<{ id: string; clientName: string; service: string; waitMins?: number; waitTime?: string }> =
      Array.isArray(d.items) ? d.items : [];
    const aging = (d.aging || { safe: 0, watch: 0, risk: 0 }) as { safe: number; watch: number; risk: number };
    const standbyVal = Number(d.standbyValue || 0);
    const fillRate = Number(d.fillRatePct || 0);

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Lobby Waitlist" right={<DeltaChip text={`${fillRate}% fill`} dotTone="sky" />} />
          <div>
            <div className="text-[26px] font-bold tabular-nums text-slate-950 dark:text-white leading-none">
              {Number(d.currentlyWaiting || items.length)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              {fmtCompactInr(standbyVal)} standby value
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={[
              { label: '<10m', valueLabel: `${aging.safe}`, pct: aging.safe, tone: 'teal' },
              { label: '10–20m', valueLabel: `${aging.watch}`, pct: aging.watch, tone: 'amber' },
              { label: '>20m', valueLabel: `${aging.risk}`, pct: aging.risk, tone: 'coral' }
            ]}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Walk-In Lobby Queue"
          right={<DeltaChip text={`${fillRate}% fill · ${fmtCompactInr(standbyVal)}`} dotTone="sky" />}
        />
        <ProportionalPillTrack
          compact
          showLegendRows={false}
          isDarkMode={isDarkMode}
          segments={[
            { label: '<10m Safe', valueLabel: `${aging.safe}`, pct: aging.safe || 1, tone: 'teal' },
            { label: '10–20m Watch', valueLabel: `${aging.watch}`, pct: aging.watch, tone: 'amber' },
            { label: '>20m Risk', valueLabel: `${aging.risk}`, pct: aging.risk, tone: 'coral' }
          ]}
        />
        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto [scrollbar-width:none]">
          {items.slice(0, isMd ? 2 : 5).map((w) => (
            <div key={w.id} className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white truncate">{w.clientName}</div>
                <div className="text-[9.5px] text-slate-500 dark:text-zinc-400 truncate">{w.service}</div>
              </div>
              <span className={`font-semibold tabular-nums shrink-0 ${(w.waitMins || 0) > 20 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-zinc-300'}`}>
                {w.waitMins !== undefined ? `${w.waitMins}m` : w.waitTime || 'Now'}
              </span>
            </div>
          ))}
          {items.length === 0 && (
            <p className="text-[11px] text-slate-400 text-center py-4">Lounge queue is completely clear.</p>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 16. RETAIL & BACKBAR STOCK DEPLETION
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_retail_product_depletion') {
    const lowCount = Number(d.lowStockCount || 0);
    const outCount = Number(d.outOfStockCount || 0);
    const backbarLow = Number(d.backbarLowCount || 0);
    const retailLow = Number(d.retailLowCount || 0);
    const items: Array<{ name: string; category?: string; inStock?: number; threshold?: number }> =
      Array.isArray(d.items) ? d.items : [];
    const statusTone: SalonChartTone = outCount > 0 ? 'coral' : lowCount > 0 ? 'amber' : 'teal';

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Stock Alerts"
            right={<DeltaChip text={outCount > 0 ? `${outCount} out` : lowCount > 0 ? `${lowCount} low` : 'Healthy'} dotTone={statusTone} />}
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums text-slate-950 dark:text-white leading-none">
              {lowCount === 0 ? 'All Clear' : `${lowCount} SKUs`}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              {backbarLow} backbar · {retailLow} retail
            </div>
          </div>
          <CircularStepProgress
            filled={lowCount === 0 ? 6 : Math.max(1, 6 - Math.min(5, lowCount))}
            total={6}
            tone={statusTone}
            sizePx={14}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Backbar & Retail Stock"
          right={<DeltaChip text={`${backbarLow} backbar · ${retailLow} retail`} dotTone={statusTone} />}
        />
        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto [scrollbar-width:none]">
          {items.slice(0, isMd ? 2 : 5).map((it, idx) => (
            <div key={`${it.name}-${idx}`} className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white truncate">{it.name}</div>
                <div className="text-[9.5px] text-slate-500 dark:text-zinc-400 truncate">{it.category || 'Supply'}</div>
              </div>
              <span className={`font-bold tabular-nums shrink-0 ${(it.inStock || 0) === 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {it.inStock ?? 0} left
              </span>
            </div>
          ))}
          {items.length === 0 && (
            <p className="text-[11px] text-slate-400 text-center py-4">Every SKU is above reorder threshold.</p>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 17. EXPIRING PREPAID PACKAGES (Rose Pink → Berry Step Dots)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_loyalty_expiries') {
    const expCount = Number(d.expiringCount || 0);
    const totalRem = Number(d.remainingSessions || 0);
    const totalSess = Math.max(Number(d.totalSessions || 1), 1);
    const usedRatio = Math.max(0, Math.min(1, (totalSess - totalRem) / totalSess));
    const items: Array<{ client: string; package: string; remaining: string; expires: string }> =
      Array.isArray(d.items) ? d.items : [];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Expiring Passes"
            right={<DeltaChip text={expCount > 0 ? `${expCount} due` : 'Safe'} dotTone={expCount > 0 ? 'pink' : 'teal'} />}
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums text-slate-950 dark:text-white leading-none">
              {String(d.totalBalanceAtRisk || '₹0')}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              {totalRem} unused sessions
            </div>
          </div>
          <CircularStepProgress filled={Math.max(1, Math.round(usedRatio * 6))} total={6} tone="pink" sizePx={15} />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Prepaid Package Renewals"
          right={<DeltaChip text={`${expCount} expiring · ${String(d.totalBalanceAtRisk || '₹0')}`} dotTone="pink" />}
        />
        <div className="space-y-1.5 my-auto">
          {items.slice(0, 2).map((it, idx) => (
            <div key={`${it.client}-${idx}`} className={`px-2.5 py-2 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white truncate">{it.client}</div>
                <div className="text-[9.5px] text-slate-500 dark:text-zinc-400 truncate">{it.package} · {it.remaining}</div>
              </div>
              <span className="font-semibold tabular-nums text-pink-600 dark:text-pink-400 shrink-0">{it.expires}</span>
            </div>
          ))}
          {items.length === 0 && (
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">Session utilization</span>
              <CircularStepProgress filled={Math.max(1, Math.round(usedRatio * 6))} total={6} tone="pink" sizePx={18} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 18. PATCH TEST & CONSENT ALERTS (Royal Purple Signed / Soft Coral Allergies)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_consultation_alerts') {
    const pendingCount = Number(d.pendingCount || 0);
    const allergyCount = Number(d.allergyCount || 0);
    const compliancePct = Number(d.compliancePct ?? 100);
    const items: Array<{ client: string; alert: string; time: string }> = Array.isArray(d.items) ? d.items : [];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Consent & Safety"
            right={<DeltaChip text={`${compliancePct}%`} dotTone={allergyCount > 0 ? 'coral' : 'purple'} />}
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums text-slate-950 dark:text-white leading-none">
              {pendingCount} Pending
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              {allergyCount} allergy flag{allergyCount === 1 ? '' : 's'}
            </div>
          </div>
          <CircularStepProgress
            filled={Math.round((compliancePct / 100) * 6)}
            total={6}
            tone={allergyCount > 0 ? 'coral' : 'purple'}
            sizePx={15}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Pre-Chemical Consent & Allergies"
          right={<DeltaChip text={`${compliancePct}% signed · ${allergyCount} flags`} dotTone={allergyCount > 0 ? 'coral' : 'purple'} />}
        />
        <div className="space-y-1.5 my-auto">
          {items.slice(0, 2).map((it, idx) => (
            <div key={`${it.client}-${idx}`} className={`px-2.5 py-2 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white truncate">{it.client}</div>
                <div className="text-[9.5px] text-rose-600 dark:text-rose-400 truncate">{it.alert}</div>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-zinc-400 shrink-0">{it.time}</span>
            </div>
          ))}
          {items.length === 0 && (
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">All upcoming waivers cleared</span>
              <CircularStepProgress filled={6} total={6} tone="purple" sizePx={18} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 19. GOOGLE REVIEW INTERCEPTOR (Linear 5-Star Sentiment Scale)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_google_reputation') {
    const ratingNum = parseFloat(String(d.rating || '0')) || 0;
    const reviewCount = Number(d.reviewCount || 0);
    const direct5 = Number(d.directFiveStar || 0);
    const intercepted = String(d.interceptedCount || '0');

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Google Reputation"
          right={
            !isPreview && !isSm ? (
              <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
                {handlers?.onCopyReviewLink && (
                  <button
                    type="button"
                    onClick={() => {
                      handlers.onCopyReviewLink?.();
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.1] hover:bg-slate-900/[0.12] dark:hover:bg-white/[0.16] transition-colors cursor-pointer"
                  >
                    {copiedLink || handlers.copiedReviewLink ? (
                      <Check className="w-3 h-3 text-teal-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedLink || handlers.copiedReviewLink ? 'Copied' : 'Link'}</span>
                  </button>
                )}
                {handlers?.onOpenGoogleConfig && (
                  <button
                    type="button"
                    onClick={() => handlers.onOpenGoogleConfig?.()}
                    className="w-6 h-6 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.1] hover:bg-slate-900/[0.12] flex items-center justify-center cursor-pointer"
                    aria-label="Configure Google profile"
                  >
                    <Settings className="w-3 h-3" />
                  </button>
                )}
              </div>
            ) : (
              <DeltaChip text={`${reviewCount} reviews`} dotTone="teal" />
            )
          }
        />

        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {ratingNum.toFixed(1)}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-zinc-500">/ 5.0</span>
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
            {direct5} direct 5★ · {intercepted} recovered
          </div>
        </div>

        <LinearSentimentScale rating={ratingNum} isDarkMode={isDarkMode} />
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 20. CROSS-BRANCH SALON FOOTFALL (Sapphire Blue Comparative Bars)
  // ───────────────────────────────────────────────────────────────────────────
  const outlets: Array<{ name: string; bookings?: number; occupancy?: string; revenue?: number }> =
    Array.isArray(d.outlets) ? d.outlets : [];
  const outletBars: CapsuleBarDatum[] = outlets.map((o) => ({
    label: o.name.split(' ')[0],
    primary: Number(o.revenue || 0),
    primaryText: fmtCompactInr(Number(o.revenue || 0)),
    badge: o.occupancy || `${o.bookings || 0}`
  }));

  return (
    <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
      <BentoHeader
        title="Multi-Branch Yield Benchmark"
        right={<DeltaChip text={`${outlets.length || 1} outlets`} dotTone="blue" />}
      />
      <FocusedCapsuleBarChart
        data={outletBars}
        primaryLabel="Branch Revenue"
        primaryTone="blue"
        compact={isMd}
        insightText={`Total cross-branch bookings: ${Number(d.totalBookings || 0)}`}
        isDarkMode={isDarkMode}
      />
    </div>
  );
};

export const SalonBentoCardContent = memo(SalonBentoCardContentInner);
