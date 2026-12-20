'use client';

import React, { memo, useState } from 'react';
import {
  AlertCircle,
  Armchair,
  ArrowUpRight,
  Award,
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Package,
  Receipt,
  Settings,
  ShieldAlert,
  Star,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import type { WidgetInteractionHandlers } from './WidgetCardContent';
import { dispatchSalonDrilldown, SalonDrilldownTarget } from '../salon/shared/salonDrilldown';

function resolveSpotlightSlideDrilldown(slide: {
  id?: string;
  tag?: string;
  ctaLabel?: string;
  targetSubTab?: string;
}): SalonDrilldownTarget {
  const hint = `${slide.id || ''} ${slide.tag || ''} ${slide.ctaLabel || ''}`.toLowerCase();
  if (hint.includes('expir') || hint.includes('pass')) {
    return { tab: 'loyalty', subTab: 'active_packages', passStatus: 'expiring_soon', label: 'Expiring Passes' };
  }
  if (hint.includes('low') || hint.includes('stock') || hint.includes('backbar')) {
    return { tab: 'inventory', subPage: 'catalog', stockFilter: 'low', openWatchlist: true, label: 'Low Stock' };
  }
  if (hint.includes('unbilled')) {
    return { tab: 'schedule', statusFilter: 'unbilled', label: 'Unbilled Visits' };
  }
  if (hint.includes('pending')) {
    return { tab: 'invoices', status: 'pending', label: 'Pending Bills' };
  }
  if (hint.includes('vip') || hint.includes('risk') || hint.includes('rebook')) {
    return { tab: 'clients', segment: 'At-Risk', label: 'At-Risk VIPs' };
  }
  if (hint.includes('allerg') || hint.includes('consent')) {
    return { tab: 'forms', subTab: 'allergies', status: 'flagged', label: 'Allergy Flags' };
  }
  return { tab: (slide.targetSubTab || 'schedule') as 'schedule' };
}
import {
  CalendarDayDatum,
  CalendarIntensityHeatmap,
  CapsuleBarDatum,
  ConcentricRadialRings,
  ContributionDotMatrix,
  DonutSliceDatum,
  DotBucketDatum,
  DualCurveBenchmarkSpline,
  FinancialWaterfallChart,
  FiveStarDistributionBars,
  FocusedCapsuleBarChart,
  FunnelStageDatum,
  HatchedWaterfallFunnel,
  HeroMultiSegmentRing,
  HorizontalRankedBars,
  HorizontalRankedItem,
  PrecisionDualRingGauge,
  ProportionalPillTrack,
  resolveAdaptiveToneColor,
  SalonChartTone,
  SegmentedCashSplitBar,
  SegmentedSpeedometerGauge,
  SpotlightChartPoint,
  SpotlightInteractiveBars,
  StarDistDatum,
  UrgencyRunwayChart,
  VerticalHealthPillarChart,
  WaterfallStep
} from './SalonBentoCharts';
import bentoStyles from './SalonBento.module.css';
import glassStyles from './WidgetGlass.module.css';
import {
  getSalonBentoStatusSurface,
  getSalonBentoToneBadgeClass,
  type SalonBentoStatusToneKey
} from '@/components/salon/shared/SalonStatusTheme';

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

/**
 * Resolves the opaque Tactile Fintech Studio surface class for Salon OS widgets.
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

  if (widgetId === 'salon_google_reputation' || widgetId === 'salon_rebook_retention_prompt') {
    return `${bentoStyles.salonBentoSurface} ${bentoStyles.bentoCharcoalSurface}`;
  }

  // Alabaster tactile surface for high-frequency floor & capacity cards (matches Hero #3)
  if (
    widgetId === 'salon_live_floor_queue' ||
    widgetId === 'salon_walkin_waitlist' ||
    widgetId === 'salon_chair_utilization' ||
    widgetId === 'salon_total_bookings'
  ) {
    return `${bentoStyles.salonBentoSurface} ${isDarkMode ? bentoStyles.bentoAlabasterDark : bentoStyles.bentoAlabasterLight}`;
  }

  if (widgetId === 'salon_payroll_statutory_pulse') {
    return `${bentoStyles.salonBentoSurface} ${bentoStyles.bentoMintSurface}`;
  }

  // Subtle editorial stone surface for actionable blind-spot & audit cards
  if (
    widgetId === 'salon_unbilled_pending_dues' ||
    widgetId === 'salon_retail_product_depletion' ||
    widgetId === 'salon_consultation_alerts' ||
    widgetId === 'salon_loyalty_expiries'
  ) {
    return `${bentoStyles.salonBentoSurface} ${isDarkMode ? bentoStyles.bentoStoneDark : bentoStyles.bentoStoneLight}`;
  }

  return `${bentoStyles.salonBentoSurface} ${isDarkMode ? bentoStyles.matteDark : bentoStyles.matteLight}`;
}

/* ── Shared Clean Editorial Primitives (Toolbar Segmented Tabs + Bento Status Pills) ── */
const PillToggle: React.FC<{
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
  isDarkMode?: boolean;
  disabled?: boolean;
}> = ({ options, value, onChange, isDarkMode = false, disabled = false }) => (
  <div
    onClick={(e) => {
      if (!disabled) e.stopPropagation();
    }}
    className={`inline-flex items-center p-[2.5px] rounded-lg text-[10px] font-medium shrink-0 border ${
      isDarkMode
        ? 'bg-white/[0.08] border-white/12'
        : 'bg-slate-900/[0.05] border-slate-900/[0.08]'
    }`}
  >
    {options.map((opt) => {
      const active = opt.id === value;
      const cls = `tahoe-touch-target relative ${glassStyles.widgetTouchPill} px-2 py-[2px] rounded-[6px] transition-all duration-150 whitespace-nowrap ${
        disabled ? 'cursor-default' : 'cursor-pointer'
      } ${
        active
          ? isDarkMode
            ? 'bg-white/[0.16] text-teal-300 border border-white/15 font-semibold shadow-2xs'
            : 'bg-white text-[#0f766e] border border-slate-200/75 font-semibold shadow-2xs'
          : isDarkMode
            ? 'text-zinc-400 hover:text-white border border-transparent'
            : 'text-[#6B7280] hover:text-[#141514] border border-transparent'
      }`;
      if (disabled) {
        return (
          <span key={opt.id} className={cls}>
            {opt.label}
          </span>
        );
      }
      return (
        <button
          key={opt.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange(opt.id);
          }}
          className={cls}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);

const CHART_TONE_TO_STATUS_KEY: Record<SalonChartTone, SalonBentoStatusToneKey> = {
  charcoal: 'obsidian',
  mint: 'mint',
  lavender: 'lavender',
  emerald: 'sage',
  neutral: 'slate',
  blue: 'obsidian',
  purple: 'lavender',
  pink: 'lavender',
  teal: 'teal',
  sky: 'cerulean',
  coral: 'cancelled',
  amber: 'pastelYellow',
  indigo: 'lavender',
  terracotta: 'pastelYellow',
  slate: 'slate'
};

const DeltaChip: React.FC<{
  text: string;
  dotTone?: SalonChartTone;
  isDarkMode?: boolean;
}> = ({ text, dotTone = 'slate', isDarkMode = false }) => (
  <span
    className={`tabular-nums leading-4 ${getSalonBentoToneBadgeClass(
      dotTone,
      isDarkMode ? 'dark' : 'light'
    )}`}
  >
    {text}
  </span>
);

const BentoHeader: React.FC<{
  title: string;
  right?: React.ReactNode;
  icon?: React.ReactNode;
  iconBgClass?: string;
  titleClassName?: string;
}> = ({ title, right, titleClassName }) => (
  <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5 @[220px]:gap-2 min-w-0 shrink-0 pr-2">
    <div className="flex items-center gap-1.5 @[220px]:gap-2 min-w-0">
      <h4
        className={`text-[12px] @[220px]:text-[13.5px] sm:text-[14px] font-semibold tracking-[-0.02em] leading-snug whitespace-normal break-words ${
          titleClassName || 'text-[#141514] dark:text-zinc-100'
        }`}
      >
        {title}
      </h4>
    </div>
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
  const [inventoryFilter, setInventoryFilter] = useState<string>('all');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const innerTile = isDarkMode ? bentoStyles.innerTileDark : bentoStyles.innerTileLight;
  const isSm = size === 'sm';
  const isMd = size === 'md';
  const isXl = size === 'xl';

  // ───────────────────────────────────────────────────────────────────────────
  // 0. UNBILLED VISITS & PENDING DUES (Revenue Leakage Blind-Spot Radar)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_unbilled_pending_dues') {
    const totalAtRisk = Number(d.totalAtRiskAmount || 0);
    const unbilledCount = Number(d.unbilledCount || 0);
    const unbilledAmt = Number(d.unbilledAmount || 0);
    const pendingInvCount = Number(d.pendingInvoiceCount || 0);
    const pendingInvAmt = Number(d.pendingInvoiceAmount || 0);
    const items: Array<{
      id: string;
      type: 'unbilled_visit' | 'pending_invoice';
      clientName: string;
      detail: string;
      stylistName?: string;
      amount: number;
      dateLabel?: string;
    }> = Array.isArray(d.items) ? d.items : [];
    const totalCount = unbilledCount + pendingInvCount;

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Unbilled & Dues"
            right={
              <DeltaChip
                text={totalCount > 0 ? `${totalCount} open` : 'Clear'}
                dotTone={totalCount > 0 ? 'coral' : 'emerald'}
                isDarkMode={isDarkMode}
              />
            }
          />
          <div>
            <div className="text-[26px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {fmtCompactInr(totalAtRisk)}
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 tabular-nums">
              {unbilledCount} unbilled · {pendingInvCount} pending bill{pendingInvCount === 1 ? '' : 's'}
            </div>
          </div>
          <SegmentedCashSplitBar
            isDarkMode={isDarkMode}
            emptyLabel="Zero unbilled visits or pending dues"
            segments={[
              {
                id: 'unbilled',
                label: 'Unbilled',
                amount: unbilledAmt,
                amountLabel: fmtCompactInr(unbilledAmt),
                countLabel: `${unbilledCount} visits`,
                color: '#EF4444',
                striped: true
              },
              {
                id: 'pending',
                label: 'Pending',
                amount: pendingInvAmt,
                amountLabel: fmtCompactInr(pendingInvAmt),
                countLabel: `${pendingInvCount} bills`,
                color: '#6366F1'
              }
            ]}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Unbilled Visits & Pending Dues"
          icon={<AlertCircle className="w-3.5 h-3.5" />}
          iconBgClass={totalAtRisk > 0 ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171]' : 'bg-[#D1FAE5] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]'}
          right={
            <DeltaChip
              text={totalAtRisk > 0 ? `${fmtCompactInr(totalAtRisk)} at risk` : 'All settled'}
              dotTone={totalAtRisk > 0 ? 'coral' : 'emerald'}
              isDarkMode={isDarkMode}
            />
          }
        />

        <SegmentedCashSplitBar
          isDarkMode={isDarkMode}
          showScaleTicks
          emptyLabel="₹0 leaked · all completed visits billed & paid"
          segments={[
            {
              id: 'unbilled',
              label: 'Unbilled Visits',
              amount: unbilledAmt,
              amountLabel: fmtCompactInr(unbilledAmt),
              countLabel: `${unbilledCount}`,
              color: '#EF4444',
              striped: true
            },
            {
              id: 'pending',
              label: 'Pending Invoices',
              amount: pendingInvAmt,
              amountLabel: fmtCompactInr(pendingInvAmt),
              countLabel: `${pendingInvCount}`,
              color: '#6366F1'
            }
          ]}
        />

        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto [scrollbar-width:none]">
          {items.slice(0, isMd ? 2 : 5).map((it) => (
            <div
              key={`${it.type}-${it.id}`}
              onClick={(e) => {
                if (isPreview) return;
                e.stopPropagation();
                if (it.type === 'unbilled_visit') {
                  dispatchSalonDrilldown(
                    { tab: 'pos', appointmentId: it.id, label: it.clientName },
                    handlers?.onNavigateSubTab,
                    'salon_unbilled_pending_dues'
                  );
                } else {
                  dispatchSalonDrilldown(
                    { tab: 'invoices', status: 'pending', invoiceId: it.id, label: it.clientName },
                    handlers?.onNavigateSubTab,
                    'salon_unbilled_pending_dues'
                  );
                }
              }}
              className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 cursor-pointer transition-colors hover:border-[#D4D8D0] dark:hover:border-white/20 ${innerTile}`}
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#141514] dark:text-white leading-snug break-words">
                  {it.clientName}
                </div>
                <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 leading-snug break-words">
                  {it.type === 'unbilled_visit' ? 'Unbilled Visit' : 'Pending Bill'} · {it.detail}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`font-bold tabular-nums ${
                    it.type === 'unbilled_visit' ? 'text-[#EF4444] dark:text-rose-400' : 'text-[#4F46E5] dark:text-indigo-400'
                  }`}
                >
                  {fmtCompactInr(it.amount)}
                </span>
                <ArrowUpRight className="w-3 h-3 text-[#6B7280] dark:text-zinc-400" />
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#10B981]/10 text-[#047857] dark:text-[#34D399] text-[11px] font-medium">
              <span>Zero unbilled completed visits or unpaid bills</span>
              <span className="tabular-nums font-semibold">₹0</span>
            </div>
          )}
        </div>
      </div>
    );
  }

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
    const spCardDark = !isDarkMode;
    const themeOverlay = resolveSpotlightThemeClass(slide.theme);
    const series = Array.isArray(slide.chartSeries) && slide.chartSeries.length > 0 ? slide.chartSeries : [];
    const spTextMain = spCardDark ? 'text-white' : 'text-[#141514]';
    const spTextMuted = spCardDark ? 'text-white/75' : 'text-[#5A5E5A]';
    const spTagCls = getSalonBentoStatusSurface('slate', spCardDark);
    const spCtaCls = spCardDark
      ? 'bg-white/18 hover:bg-white/28 border-white/25 text-white'
      : 'bg-[#141514] hover:bg-[#2C2E2C] border-[#141514] text-white';

    if (isMd) {
      return (
        <div className={`relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 ${spTextMain}`}>
          {safeIdx > 0 && spCardDark && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute ${
                isPreview ? '-inset-3 rounded-[18px]' : '-inset-4 rounded-[22px]'
              } z-0 ${themeOverlay}`}
            />
          )}

          <div className="relative z-10 flex items-center justify-between gap-2 pr-3">
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide border ${spTagCls}`}>
              {slide.tag}
            </span>
            <div className="flex items-center gap-1.5">
              {slides.length > 1 && !isPreview && (
                <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSpotlightIdx((p) => (p - 1 + slides.length) % slides.length)}
                    className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      spCardDark ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#141514]/8 hover:bg-[#141514]/15 text-[#141514]'
                    }`}
                    aria-label="Previous insight"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpotlightIdx((p) => (p + 1) % slides.length)}
                    className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      spCardDark ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#141514]/8 hover:bg-[#141514]/15 text-[#141514]'
                    }`}
                    aria-label="Next insight"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-12 items-center gap-3 flex-1 min-h-0">
            <div className="col-span-7 min-w-0 space-y-1">
              <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] leading-none">
                {slide.heroValue}
              </div>
              <p className={`text-[11px] font-medium leading-snug line-clamp-2 ${spTextMuted}`}>
                {slide.headline}
              </p>
            </div>

            {Array.isArray(slide.kpis) && slide.kpis.length > 0 && (
              <div className="col-span-5 grid grid-cols-1 gap-1.5 min-w-0">
                {slide.kpis.slice(0, 2).map((kpi) => (
                  <div key={kpi.label} className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-2 ${bentoStyles.spotlightSubTile}`}>
                    <span className={`text-[9.5px] truncate ${spTextMuted}`}>{kpi.label}</span>
                    <span className="text-[11.5px] font-bold tabular-nums shrink-0">{kpi.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="relative z-10 flex items-center justify-between gap-2">
            {!isPreview && handlers?.onNavigateSubTab && slide.targetSubTab ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dispatchSalonDrilldown(
                    resolveSpotlightSlideDrilldown(slide),
                    handlers.onNavigateSubTab,
                    'salon_hero_spotlight'
                  );
                }}
                className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer ${spCtaCls}`}
              >
                <span>{slide.ctaLabel || 'Inspect'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            ) : (
              <span className={`text-[10px] ${spTextMuted}`}>Live Salon Telemetry</span>
            )}

            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
              {slides.map((sl, i) => {
                const bar = (
                  <span
                    className={`block h-[3px] rounded-full transition-all ${
                      i === safeIdx
                        ? spCardDark ? 'w-4 bg-white' : 'w-4 bg-[#141514]'
                        : spCardDark ? 'w-2 bg-white/35' : 'w-2 bg-[#141514]/25'
                    }`}
                  />
                );
                return isPreview ? (
                  <span key={sl.id} className="inline-flex items-center justify-center px-0.5 py-1">
                    {bar}
                  </span>
                ) : (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => setSpotlightIdx(i)}
                    className={`tahoe-touch-target ${glassStyles.stackDotBtn} p-0 flex items-center justify-center cursor-pointer`}
                    aria-label={sl.tag}
                  >
                    {bar}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className={`relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 ${spTextMain}`}>
        {safeIdx > 0 && spCardDark && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute ${
              isPreview ? '-inset-3 rounded-[18px]' : '-inset-4 rounded-[22px]'
            } z-0 ${themeOverlay}`}
          />
        )}

        {/* Top Row: Slide Tag + Switcher Arrows */}
        <div className="relative z-10 flex items-center justify-between gap-2 pr-3">
          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide border ${spTagCls}`}>
            {slide.tag}
          </span>
          {slides.length > 1 && !isPreview && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSpotlightIdx((p) => (p - 1 + slides.length) % slides.length)}
                className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  spCardDark ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#141514]/8 hover:bg-[#141514]/15 text-[#141514]'
                }`}
                aria-label="Previous insight"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSpotlightIdx((p) => (p + 1) % slides.length)}
                className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  spCardDark ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#141514]/8 hover:bg-[#141514]/15 text-[#141514]'
                }`}
                aria-label="Next insight"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Middle: Hero Figure + Real Dynamic Per-Slide Interactive Chart */}
        <div className="relative z-10 my-auto space-y-2 min-h-0">
          <div className="min-w-0">
            <div className="text-[26px] sm:text-[29px] font-bold tabular-nums tracking-[-0.03em] leading-none">
              {slide.heroValue}
            </div>
            <p className={`text-[12px] font-semibold leading-snug mt-1 line-clamp-2 ${spTextMain}`}>
              {slide.headline}
            </p>
          </div>

          {series.length > 0 && (
            <SpotlightInteractiveBars
              key={slide.id}
              title={slide.chartTitle || slide.tag}
              series={series}
              onLightSurface={!spCardDark}
            />
          )}

          {Array.isArray(slide.kpis) && slide.kpis.length > 0 && (
            <div className="grid grid-cols-1 @[260px]:grid-cols-2 gap-2">
              {slide.kpis.slice(0, 2).map((kpi) => (
                <div key={kpi.label} className={`px-2.5 py-2 rounded-[13px] ${bentoStyles.spotlightSubTile}`}>
                  <div className="text-[14px] font-bold tabular-nums leading-tight">{kpi.value}</div>
                  <div className={`text-[10px] truncate mt-0.5 ${spTextMuted}`}>{kpi.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer: Jump CTA + Slide Pager */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {!isPreview && handlers?.onNavigateSubTab && slide.targetSubTab ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dispatchSalonDrilldown(
                  resolveSpotlightSlideDrilldown(slide),
                  handlers.onNavigateSubTab,
                  'salon_hero_spotlight'
                );
              }}
              className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${spCtaCls}`}
            >
              <span>{slide.ctaLabel || 'Inspect'}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          ) : (
            <span className={`text-[10px] ${spTextMuted}`}>Live Salon Telemetry</span>
          )}

          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
            {slides.map((sl, i) => {
              const bar = (
                <span
                  className={`block h-[3px] rounded-full transition-all ${
                    i === safeIdx
                      ? spCardDark ? 'w-5 bg-white' : 'w-5 bg-[#141514]'
                      : spCardDark ? 'w-2 bg-white/35 hover:bg-white/60' : 'w-2 bg-[#141514]/25 hover:bg-[#141514]/50'
                  }`}
                />
              );
              return isPreview ? (
                <span key={sl.id} className="inline-flex items-center justify-center px-0.5 py-1">
                  {bar}
                </span>
              ) : (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => setSpotlightIdx(i)}
                  className={`tahoe-touch-target ${glassStyles.stackDotBtn} p-0 flex items-center justify-center cursor-pointer`}
                  aria-label={sl.tag}
                >
                  {bar}
                </button>
              );
            })}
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
            right={
              d.change ? (
                <DeltaChip
                  text={String(d.change)}
                  dotTone={growthPct < 0 ? 'coral' : 'emerald'}
                  isDarkMode={isDarkMode}
                />
              ) : null
            }
          />
          <div className="mt-1">
            <div
              className={`text-[24px] font-bold tabular-nums tracking-[-0.025em] leading-none ${
                amount > 0 ? 'text-[#047857] dark:text-[#34D399]' : 'text-slate-950 dark:text-white'
              }`}
            >
              {fmtCompactInr(amount)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 truncate tabular-nums">
              {pendingAmt > 0 ? (
                <span className="text-[#DC2626] dark:text-[#F87171] font-medium">
                  {fmtCompactInr(pendingAmt)} pending ({pendingCnt})
                </span>
              ) : (
                `Avg ticket ${fmtCompactInr(Number(d.avgTicket || 0))}`
              )}
            </div>
          </div>
          <DualCurveBenchmarkSpline
            data={splineData}
            primaryTone={amount > 0 ? 'emerald' : 'charcoal'}
            compact
            isDarkMode={isDarkMode}
          />
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader
            title="Gross Earnings"
            right={
              <DeltaChip
                text={String(d.change || `${fmtCompactInr(Number(d.avgTicket || 0))} avg`)}
                dotTone={growthPct < 0 ? 'coral' : 'emerald'}
                isDarkMode={isDarkMode}
              />
            }
          />
          <div className={`px-3 py-2.5 rounded-[14px] space-y-2 ${innerTile}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span
                className={`text-[22px] font-bold tabular-nums tracking-[-0.025em] leading-none ${
                  amount > 0 ? 'text-[#047857] dark:text-[#34D399]' : 'text-slate-950 dark:text-white'
                }`}
              >
                {fmtCompactInr(amount)}
              </span>
              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {pendingAmt > 0 ? (
                  <span className="text-[#DC2626] dark:text-[#F87171] font-medium">
                    {fmtCompactInr(pendingAmt)} unpaid
                  </span>
                ) : (
                  `Avg ${fmtCompactInr(Number(d.avgTicket || 0))}`
                )}
              </span>
            </div>
            <ProportionalPillTrack
              compact
              showLegendRows={false}
              isDarkMode={isDarkMode}
              segments={[
                { label: 'Services', valueLabel: fmtCompactInr(serviceAmt), pct: (serviceAmt / totalMix) * 100, tone: 'emerald' },
                { label: 'Retail', valueLabel: fmtCompactInr(retailAmt), pct: (retailAmt / totalMix) * 100, tone: 'sky' },
                { label: 'Packages', valueLabel: fmtCompactInr(pkgAmt), pct: (pkgAmt / totalMix) * 100, tone: 'purple' }
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums px-0.5">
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
          icon={<TrendingUp className="w-3.5 h-3.5" />}
          iconBgClass="bg-[#95F29B] text-[#141514]"
          right={
            <DeltaChip
              text={String(d.change || 'Settled')}
              dotTone={growthPct < 0 ? 'coral' : 'emerald'}
              isDarkMode={isDarkMode}
            />
          }
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div
            className={`text-[28px] font-bold tabular-nums tracking-[-0.03em] leading-none ${
              amount > 0 ? 'text-[#047857] dark:text-[#34D399]' : 'text-slate-950 dark:text-white'
            }`}
          >
            {fmtCompactInr(amount)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
            Avg {fmtCompactInr(Number(d.avgTicket || 0))} ·{' '}
            {pendingAmt > 0 ? (
              <span className="text-[#DC2626] dark:text-[#F87171] font-medium">
                {fmtCompactInr(pendingAmt)} due
              </span>
            ) : (
              'All settled'
            )}
          </div>
        </div>
        <DualCurveBenchmarkSpline
          data={splineData}
          primaryLabel="Gross"
          primaryTone={amount > 0 ? 'emerald' : 'charcoal'}
          isDarkMode={isDarkMode}
        />
        <ProportionalPillTrack
          compact
          showLegendRows={false}
          isDarkMode={isDarkMode}
          segments={[
            { label: 'Services', valueLabel: fmtCompactInr(serviceAmt), pct: (serviceAmt / totalMix) * 100, tone: 'emerald' },
            { label: 'Retail', valueLabel: fmtCompactInr(retailAmt), pct: (retailAmt / totalMix) * 100, tone: 'sky' },
            { label: 'Packages', valueLabel: fmtCompactInr(pkgAmt), pct: (pkgAmt / totalMix) * 100, tone: 'purple' }
          ]}
        />
        <div className="grid grid-cols-2 @[340px]:grid-cols-3 gap-2 text-[10.5px] tabular-nums">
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
  // 3. NET PROFIT & LEAKAGE (P&L Waterfall Bridge + Health Index — Green Positive / Red Negative)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_net_profit') {
    const netAmt = Number(d.amount || 0);
    const isDeficit = Boolean(d.isDeficit || netAmt < 0);
    const healthScore = Number(d.healthScore ?? d.percentage ?? (isDeficit ? 22 : 76));
    const marginText = String(d.margin || (isDeficit ? 'Net deficit' : `${Number(d.marginNum || 0)}% margin`));
    const totalLeakage = Number(d.totalLeakage || 0);
    const ptsArr = Array.isArray(d.points) ? d.points : [];
    const grossAmt = Number(
      d.grossAmount ??
        (ptsArr.length > 0
          ? ptsArr.reduce((s: number, p: AnyRecord) => s + Number(p.revenue || 0), 0)
          : Math.max(0, netAmt))
    );
    const expensesAmt = Number(
      d.expensesAmount ??
        (ptsArr.length > 0
          ? ptsArr.reduce((s: number, p: AnyRecord) => s + Number(p.expenses || 0), 0)
          : Math.max(0, grossAmt - netAmt))
    );
    const leakageItems: Array<{ id: string; label: string; amount: number; count: number; pct: number }> =
      Array.isArray(d.leakageItems) ? d.leakageItems : [];
    const leakTones: SalonChartTone[] = ['coral', 'amber', 'indigo', 'slate'];

    const waterfallSteps: WaterfallStep[] =
      totalLeakage > 0
        ? [
            { id: 'pipeline', label: 'Booked', delta: grossAmt + totalLeakage, kind: 'subtotal' },
            { id: 'leakage', label: 'Leakage', delta: -totalLeakage, kind: 'negative' },
            { id: 'spend', label: 'Spend', delta: -expensesAmt, kind: 'negative' },
            { id: 'net', label: isDeficit ? 'Deficit' : 'Net', delta: netAmt, kind: 'net' }
          ]
        : [
            { id: 'gross', label: 'Settled', delta: grossAmt, kind: 'positive' },
            { id: 'spend', label: 'Spend', delta: -expensesAmt, kind: 'negative' },
            { id: 'net', label: isDeficit ? 'Deficit' : 'Net', delta: netAmt, kind: 'net' }
          ];

    const netColorCls =
      netAmt > 0
        ? 'text-[#047857] dark:text-[#34D399]'
        : netAmt < 0
        ? 'text-[#DC2626] dark:text-[#F87171]'
        : 'text-slate-950 dark:text-white';
    const netDotTone: SalonChartTone = isDeficit ? 'coral' : netAmt > 0 ? 'emerald' : 'slate';

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Net Margin"
            right={<DeltaChip text={marginText} dotTone={netDotTone} isDarkMode={isDarkMode} />}
          />
          <div className="flex items-end justify-between gap-1.5 my-auto min-w-0">
            <div className="min-w-0 flex-1">
              <div className={`text-[18px] @[175px]:text-[22px] font-bold tabular-nums tracking-[-0.025em] leading-none truncate ${netColorCls}`}>
                {fmtCompactInr(netAmt)}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
                {totalLeakage > 0 ? (
                  <span className="text-[#DC2626] dark:text-[#F87171] font-medium">
                    {fmtCompactInr(totalLeakage)} leaked
                  </span>
                ) : (
                  'Zero leakage'
                )}
              </div>
            </div>
            <div className="shrink-0 scale-[0.76] @[175px]:scale-100 origin-bottom-right -ml-4 @[175px]:ml-0">
              <SegmentedSpeedometerGauge score={healthScore} sizePx={96} isDarkMode={isDarkMode} />
            </div>
          </div>
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1.5">
          <BentoHeader
            title="Net Profit & P&L"
            right={
              <PillToggle
                value={mode}
                onChange={setMode}
                isDarkMode={isDarkMode}
                disabled={isPreview}
                options={[
                  { id: 'primary', label: 'Waterfall' },
                  { id: 'health', label: 'Health' }
                ]}
              />
            }
          />
          {mode === 'health' ? (
            <div className="flex flex-col @[360px]:flex-row @[360px]:items-center justify-between gap-3 @[360px]:gap-4 my-auto">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className={`text-[26px] font-bold tabular-nums tracking-[-0.03em] leading-none ${netColorCls}`}>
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
          ) : (
            <div className="flex flex-col gap-1 flex-1 min-h-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-[20px] font-bold tabular-nums tracking-[-0.025em] leading-none ${netColorCls}`}>
                  {fmtCompactInr(netAmt)}
                </span>
                <DeltaChip text={marginText} dotTone={netDotTone} isDarkMode={isDarkMode} />
              </div>
              <FinancialWaterfallChart steps={waterfallSteps} isDarkMode={isDarkMode} heightPx={110} />
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Profitability & P&L Waterfall"
          icon={<Receipt className="w-3.5 h-3.5" />}
          iconBgClass={isDeficit ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171]' : 'bg-[#D1FAE5] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]'}
          right={
            !isXl ? (
              <PillToggle
                value={mode}
                onChange={setMode}
                isDarkMode={isDarkMode}
                disabled={isPreview}
                options={[
                  { id: 'primary', label: 'Waterfall' },
                  { id: 'health', label: 'Leakage' }
                ]}
              />
            ) : (
              <DeltaChip text={marginText} dotTone={netDotTone} isDarkMode={isDarkMode} />
            )
          }
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className={`text-[28px] font-bold tabular-nums tracking-[-0.03em] leading-none ${netColorCls}`}>
              {fmtCompactInr(netAmt)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              {totalLeakage > 0 ? (
                <>
                  <span className="text-[#DC2626] dark:text-[#F87171] font-medium">
                    {fmtCompactInr(totalLeakage)} leaked
                  </span>{' '}
                  across cancels, discounts & dues
                </>
              ) : (
                'No revenue leakage recorded'
              )}
            </div>
          </div>
          {!isXl && <DeltaChip text={marginText} dotTone={netDotTone} isDarkMode={isDarkMode} />}
        </div>

        {isXl ? (
          <div className="grid grid-cols-1 @[420px]:grid-cols-12 gap-4 items-center flex-1 min-h-0">
            <div className="col-span-1 @[420px]:col-span-8 min-w-0">
              <FinancialWaterfallChart steps={waterfallSteps} isDarkMode={isDarkMode} heightPx={136} />
            </div>
            <div className="col-span-1 @[420px]:col-span-4 flex flex-col items-center justify-center">
              <SegmentedSpeedometerGauge
                score={healthScore}
                label={`Score ${healthScore}/100`}
                sizePx={148}
                isDarkMode={isDarkMode}
              />
            </div>
          </div>
        ) : mode === 'health' ? (
          <div className="flex flex-col @[360px]:flex-row @[360px]:items-center justify-center gap-3 my-auto">
            <SegmentedSpeedometerGauge
              score={healthScore}
              label={`Score ${healthScore}/100`}
              sizePx={148}
              isDarkMode={isDarkMode}
            />
          </div>
        ) : (
          <FinancialWaterfallChart steps={waterfallSteps} isDarkMode={isDarkMode} heightPx={130} />
        )}

        <div className={`p-2.5 rounded-[14px] shrink-0 ${innerTile}`}>
          <ProportionalPillTrack
            compact
            legendColumns={2}
            isDarkMode={isDarkMode}
            segments={
              leakageItems.length > 0
                ? leakageItems.slice(0, 4).map((it, idx) => ({
                    label: it.label,
                    valueLabel: fmtCompactInr(it.amount),
                    pct: it.pct || 25,
                    tone: leakTones[idx % leakTones.length]
                  }))
                : [{ label: 'Clean Billing', valueLabel: '₹0 leaked', pct: 100, tone: 'emerald' }]
            }
          />
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 4. OPERATING EXPENSES (Harmonized Tactile Ratio Bars + Backbar Burn)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_operating_expenses') {
    const expAmt = Number(d.amount || 0);
    const cats: Array<{ label: string; amount: number }> = Array.isArray(d.categories) ? d.categories : [];
    const catSum = cats.reduce((s, c) => s + Number(c.amount || 0), 0);
    const tones: SalonChartTone[] = ['charcoal', 'lavender', 'amber', 'neutral'];
    const pendingAmt = Number(d.pendingExpensesAmount || 0);
    const backbarPct = Math.max(0, Math.min(100, Number(d.backbarBurnPct ?? 0)));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Operating Spend"
            right={<DeltaChip text={`${backbarPct}% backbar`} dotTone={backbarPct > 30 ? 'amber' : 'emerald'} isDarkMode={isDarkMode} />}
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {fmtCompactInr(expAmt)}
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 truncate">
              {pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} unpaid payables` : 'All vendor bills settled'}
            </div>
          </div>
          <div className="space-y-1.5">
            <ProportionalPillTrack
              compact
              showLegendRows={false}
              isDarkMode={isDarkMode}
              segments={
                catSum > 0
                  ? cats.slice(0, 4).map((c, idx) => ({
                      label: c.label,
                      valueLabel: fmtCompactInr(c.amount),
                      pct: (Number(c.amount || 0) / catSum) * 100,
                      tone: tones[idx % tones.length]
                    }))
                  : [{ label: 'Backbar Burn', valueLabel: `${backbarPct}%`, pct: backbarPct, tone: 'charcoal' }]
              }
            />
            <div className="flex items-center justify-between text-[9.5px] text-[#6B7280] dark:text-zinc-400 tabular-nums">
              <span>{backbarPct}% backbar ratio</span>
              <span>{d.percentOfGross || '0%'} of gross</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Operating Expense Mix"
          right={
            <DeltaChip
              text={pendingAmt > 0 ? `${fmtCompactInr(pendingAmt)} unpaid` : `${backbarPct}% backbar`}
              dotTone={pendingAmt > 0 ? 'coral' : 'amber'}
              isDarkMode={isDarkMode}
            />
          }
        />
        <div className={`px-3.5 py-3 rounded-[14px] flex-1 flex flex-col justify-between gap-2.5 min-h-0 ${innerTile}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-[22px] @[360px]:text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {fmtCompactInr(expAmt)}
            </div>
            <span className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 tabular-nums">
              {cats.length} cost categories
            </span>
          </div>
          {!isMd && (
            <div className="grid grid-cols-2 gap-2 text-[10.5px] tabular-nums py-1.5 border-y border-slate-900/[0.06] dark:border-white/[0.07]">
              <div>
                <div className="text-[#6B7280] dark:text-zinc-400">Backbar ratio</div>
                <div className="font-semibold text-[#141514] dark:text-white mt-0.5">{backbarPct}%</div>
              </div>
              <div className="text-right">
                <div className="text-[#6B7280] dark:text-zinc-400">Pending payables</div>
                <div className={`font-semibold mt-0.5 ${pendingAmt > 0 ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#059669] dark:text-[#34D399]'}`}>
                  {pendingAmt > 0 ? fmtCompactInr(pendingAmt) : '₹0'}
                </div>
              </div>
            </div>
          )}
          <ProportionalPillTrack
            compact={isMd}
            showLegendRows
            isDarkMode={isDarkMode}
            segments={cats.slice(0, isMd ? 3 : 4).map((c, idx) => ({
              label: c.label,
              valueLabel: fmtCompactInr(c.amount),
              pct: catSum > 0 ? (Number(c.amount || 0) / catSum) * 100 : 0,
              tone: tones[idx % tones.length]
            }))}
          />
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 5. PAYMENT TENDER (100% Horizontal Stacked Proportion Bar: #1E1F1E, #95F29B, #A799FF, #CBD5E1)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_payment_tender') {
    const totalAmt = Number(d.totalAmount || 0);
    const gstAmt = Number(d.gstCollected || 0);
    const pendingLinks = Number(d.pendingLinksAmount || 0);
    const tenders: Array<{ label: string; amount: string; amountNum?: number; pct: number }> =
      Array.isArray(d.tenders) && d.tenders.length > 0
        ? d.tenders
        : [
            { label: 'UPI', amount: '₹0', pct: 0 },
            { label: 'Card', amount: '₹0', pct: 0 },
            { label: 'Cash', amount: '₹0', pct: 0 },
            { label: 'Wallet', amount: '₹0', pct: 0 }
          ];
    const tones: SalonChartTone[] = ['charcoal', 'mint', 'lavender', 'neutral'];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Payment Tender"
            right={<DeltaChip text={`GST ${fmtCompactInr(gstAmt)}`} dotTone="emerald" isDarkMode={isDarkMode} />}
          />
          <div>
            <div className="text-[23px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {fmtCompactInr(totalAmt)}
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 tabular-nums">
              {pendingLinks > 0 ? `${fmtCompactInr(pendingLinks)} links open` : 'All links cleared'}
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={tenders.slice(0, 4).map((t, idx) => ({
              label: t.label,
              valueLabel: t.amount,
              pct: Number(t.pct || 0),
              tone: tones[idx % tones.length]
            }))}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Settlement & Tender Mix"
          right={<DeltaChip text={`GST ${fmtCompactInr(gstAmt)}`} dotTone="emerald" isDarkMode={isDarkMode} />}
        />
        <div className={`px-3.5 py-3 rounded-[14px] flex-1 flex flex-col justify-between gap-2.5 min-h-0 ${innerTile}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-[24px] @[420px]:text-[28px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
                {fmtCompactInr(totalAmt)}
              </span>
              {!isMd && (
                <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 tabular-nums">
                  Settled tender distribution · {tenders.filter((t) => Number(t.pct || 0) > 0).length} active modes
                </div>
              )}
            </div>
            <span className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 tabular-nums">
              {pendingLinks > 0 ? `${fmtCompactInr(pendingLinks)} links open` : 'All links cleared'}
            </span>
          </div>
          {!isMd && tenders[0] && (
            <div className="grid grid-cols-2 gap-2 text-[10.5px] tabular-nums py-1.5 border-y border-slate-900/[0.06] dark:border-white/[0.07]">
              <div className="min-w-0">
                <div className="text-[#6B7280] dark:text-zinc-400">Primary mode</div>
                <div className="font-semibold text-[#141514] dark:text-white mt-0.5 truncate">
                  {tenders[0].label} ({Number(tenders[0].pct || 0)}%)
                </div>
              </div>
              <div className="text-right min-w-0">
                <div className="text-[#6B7280] dark:text-zinc-400">GST collected</div>
                <div className="font-semibold text-[#059669] dark:text-[#34D399] mt-0.5">
                  {fmtCompactInr(gstAmt)}
                </div>
              </div>
            </div>
          )}
          <ProportionalPillTrack
            compact={isMd}
            showLegendRows={!isMd}
            isDarkMode={isDarkMode}
            segments={tenders.slice(0, 4).map((t, idx) => ({
              label: t.label,
              valueLabel: t.amount,
              pct: Number(t.pct || 0),
              tone: tones[idx % tones.length]
            }))}
          />
        </div>
        {isMd && (
          <div className="grid grid-cols-2 @[340px]:grid-cols-4 gap-2 text-[10px] tabular-nums px-0.5">
            {tenders.slice(0, 4).map((t, idx) => {
              const dotColor = resolveAdaptiveToneColor(tones[idx % tones.length], isDarkMode);
              return (
                <div key={t.label} className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[#6B7280] dark:text-zinc-400 truncate">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                    <span className="truncate">{t.label.split(' ')[0]}</span>
                  </div>
                  <div className="font-semibold text-[#141514] dark:text-white mt-0.5 truncate">
                    {Number(t.pct || 0)}% <span className="font-normal text-[#6B7280] dark:text-zinc-500">· {t.amount}</span>
                  </div>
                </div>
              );
            })}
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
            icon={<CalendarCheck2 className="w-3.5 h-3.5" />}
            iconBgClass="bg-[#1E1F1E] text-white dark:bg-white/12 dark:text-white"
            right={
              <DeltaChip
                text={unbilled > 0 ? `${unbilled} unbilled` : `${d.conversionPct ?? 0}% billed`}
                dotTone={unbilled > 0 ? 'amber' : 'purple'}
                isDarkMode={isDarkMode}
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
                isDarkMode={isDarkMode}
              />
            }
          />
          <div className="grid grid-cols-2 @[400px]:grid-cols-4 gap-2 my-auto">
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
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-zinc-400">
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
              isDarkMode={isDarkMode}
            />
          }
        />

        <div className={`flex-1 min-h-0 ${isXl ? 'grid grid-cols-1 @[400px]:grid-cols-12 gap-4' : 'flex flex-col'}`}>
          <div className={isXl ? 'col-span-1 @[400px]:col-span-7 flex flex-col min-h-0' : 'flex-1 flex flex-col min-h-0'}>
            <HatchedWaterfallFunnel stages={stages} isDarkMode={isDarkMode} />
          </div>
          {isXl && (
            <div className={`col-span-1 @[400px]:col-span-5 p-3 rounded-[16px] flex flex-col min-h-0 ${innerTile}`}>
              <CalendarIntensityHeatmap days={dailyIntensity} tone="purple" isDarkMode={isDarkMode} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums pt-0.5">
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
  // 7. LOUNGE WAITING TIME (2D Hourly Dot-Matrix Heatmap — #E5E7EB / #F59E0B / #EF4444)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_avg_waiting_time') {
    const mins = Number(d.avgMinutes || 0);
    const waiting = Number(d.currentlyWaiting || 0);
    const breaches = Number(d.slaBreachCount || 0);
    const dotBuckets: DotBucketDatum[] = Array.isArray(d.dotBuckets) ? d.dotBuckets : [];
    const activePeakBucket = dotBuckets.find((b) => b.isPeak && b.count > 0);
    const peakSlotLabel = activePeakBucket
      ? `${activePeakBucket.label} (${activePeakBucket.count})`
      : typeof d.peakSlotLabel === 'string' && d.peakSlotLabel.trim() && d.peakSlotLabel !== 'Peak'
      ? String(d.peakSlotLabel)
      : 'None';
    const isSlaBreach = breaches > 0 || mins > 15;
    const activeTone: SalonChartTone = isSlaBreach ? 'coral' : mins > 0 ? 'amber' : 'emerald';

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Lounge Wait"
            right={<DeltaChip text={breaches > 0 ? `${breaches} >15m` : 'On SLA'} dotTone={activeTone} isDarkMode={isDarkMode} />}
          />
          <div>
            <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {mins}m
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1">
              {waiting} guest{waiting === 1 ? '' : 's'} waiting · 15m SLA
            </div>
          </div>
          <div className="w-full h-[7px] rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] overflow-hidden">
            <div
              style={{
                width: `${Math.min(100, Math.max(mins > 0 ? 12 : 0, Math.round((mins / 30) * 100)))}%`,
                backgroundColor: isSlaBreach ? '#EF4444' : mins > 0 ? '#F59E0B' : '#10B981'
              }}
              className="h-full rounded-full transition-all duration-200"
            />
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Lounge Turnaround & Wait SLA"
          right={<DeltaChip text={breaches > 0 ? `${breaches} SLA breach` : 'Within 15m SLA'} dotTone={activeTone} isDarkMode={isDarkMode} />}
        />
        <div className="grid grid-cols-1 @[340px]:grid-cols-12 items-center gap-3 flex-1 min-h-0">
          <div className="@[340px]:col-span-5 flex flex-col justify-between gap-2 min-w-0">
            <div>
              <div className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
                {mins}m
              </div>
              <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 truncate">
                {waiting} waiting in lounge
              </div>
            </div>
            <div className="flex items-center gap-2 text-[10px] tabular-nums text-[#6B7280] dark:text-zinc-400">
              <span>Peak: <strong className="text-[#141514] dark:text-white">{peakSlotLabel}</strong></span>
              <span className="opacity-35">·</span>
              <span>vs prev <strong className="text-[#141514] dark:text-white">{String(d.vsPrevDelta || '+0')}</strong></span>
            </div>
          </div>

          <div className="@[340px]:col-span-7 min-w-0 flex items-end">
            <ContributionDotMatrix
              buckets={dotBuckets}
              tone="amber"
              slaBreach={isSlaBreach}
              peakBadge={`Peak: ${peakSlotLabel}`}
              isDarkMode={isDarkMode}
            />
          </div>
        </div>
        {!isMd && (
          <div
            onClick={(e) => {
              if (isPreview) return;
              e.stopPropagation();
              dispatchSalonDrilldown(
                {
                  tab: 'waitlist',
                  status: 'Waiting',
                  aging: breaches > 0 ? 'risk' : 'all',
                  label: breaches > 0 ? 'Waitlist (>15m SLA)' : 'Waiting Lounge',
                },
                handlers?.onNavigateSubTab,
                'salon_avg_waiting_time'
              );
            }}
            className={`px-3 py-2 rounded-[12px] flex items-center justify-between gap-2 text-[10.5px] tabular-nums cursor-pointer ${innerTile}`}
          >
            <span className="text-[#6B7280] dark:text-zinc-400">
              15m SLA compliance · <strong className="text-[#141514] dark:text-white">{breaches > 0 ? `${breaches} overdue` : 'All within SLA'}</strong>
            </span>
            <span className="font-semibold text-[#141514] dark:text-[#95F29B]">Waitlist →</span>
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 8. STATION & CHAIR UTILIZATION (Concentric Rings + Chairs Grid + 2-Hour Slots!)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_chair_utilization') {
    const occPct = Number(d.occupancyPct || 0);
    const peakLoadPct = Number(d.peakLoadPct ?? Math.min(100, occPct + 14));
    const staffCovPct = Number(d.staffCoveragePct ?? 82);
    const stations: Array<{ station: string; stylist: string; service: string; remaining: string; status: string }> =
      Array.isArray(d.stations) ? d.stations : [];
    const hourlySlots: Array<{ label: string; shortLabel: string; occupancyPct: number; bookedCount: number; idleChairHours: number }> =
      Array.isArray(d.hourlySlots) ? d.hourlySlots : [];

    const rings = [
      { label: 'Staff Coverage', pct: staffCovPct, tone: 'charcoal' as SalonChartTone },
      { label: 'Peak Window', pct: peakLoadPct, tone: 'lavender' as SalonChartTone },
      { label: 'Occupied Now', pct: occPct, tone: 'mint' as SalonChartTone }
    ];

    const hourlyBarData: CapsuleBarDatum[] = hourlySlots.map((sl) => ({
      label: sl.shortLabel || sl.label.slice(0, 4),
      primary: Number(sl.occupancyPct || 0),
      primaryText: `${sl.occupancyPct}% (${sl.bookedCount} booked)`,
      badge: `${sl.occupancyPct}%`
    }));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Chair Load" right={<DeltaChip text={String(d.formatted || '0/6')} dotTone="emerald" isDarkMode={isDarkMode} />} />
          <div className="flex items-center justify-between gap-1.5 my-auto min-w-0">
            <div className="min-w-0">
              <div className="text-[21px] @[175px]:text-[26px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none truncate">
                {occPct}%
              </div>
              <div className="text-[10px] text-[#6B7280] dark:text-zinc-400 mt-1 truncate">
                Peak {peakLoadPct}%
              </div>
            </div>
            <div className="shrink-0 scale-[0.78] @[175px]:scale-100 origin-right -ml-3 @[175px]:ml-0">
              <ConcentricRadialRings rings={rings} sizePx={92} showLeaderLines={false} isDarkMode={isDarkMode} />
            </div>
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
                disabled={isPreview}
                options={[
                  { id: 'primary', label: 'Rings' },
                  { id: 'chairs', label: 'Chairs' },
                  ...(hourlySlots.length > 0 ? [{ id: 'hours', label: 'Hours' }] : [])
                ]}
              />
            }
          />
          {mode === 'chairs' ? (
            <div className="grid grid-cols-1 @[280px]:grid-cols-2 gap-1.5 my-auto">
              {stations.slice(0, 4).map((st) => (
                <div key={st.station} className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-1.5 text-[10.5px] min-w-0 ${innerTile}`}>
                  <span className="flex items-center gap-1.5 font-medium text-[#141514] dark:text-zinc-200 truncate">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        st.status === 'busy' ? 'bg-[#A799FF]' : 'bg-[#10B981]'
                      }`}
                    />
                    <span className="truncate">{st.station} · {st.stylist.split(' ')[0]}</span>
                  </span>
                  <span className={`font-semibold tabular-nums shrink-0 ${st.status === 'busy' ? 'text-[#141514] dark:text-white' : 'text-[#10B981]'}`}>
                    {st.remaining}
                  </span>
                </div>
              ))}
            </div>
          ) : mode === 'hours' ? (
            <div className="flex-1 min-h-0 flex flex-col justify-end">
              <FocusedCapsuleBarChart
                data={hourlyBarData}
                primaryLabel="Occupancy"
                primaryTone="charcoal"
                compact
                isDarkMode={isDarkMode}
              />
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
          icon={<Armchair className="w-3.5 h-3.5" />}
          iconBgClass="bg-[#95F29B] text-[#141514]"
          right={
            <PillToggle
              value={mode}
              onChange={setMode}
              isDarkMode={isDarkMode}
              options={[
                { id: 'primary', label: 'Rings' },
                { id: 'chairs', label: 'Chairs' },
                ...(hourlySlots.length > 0 ? [{ id: 'hours', label: 'Hours' }] : [])
              ]}
            />
          }
        />

        {mode === 'hours' ? (
          <FocusedCapsuleBarChart
            data={hourlyBarData}
            primaryLabel="Occupancy"
            primaryTone="charcoal"
            valueUnit="percent"
            benchmarkValue={occPct > 0 ? occPct : undefined}
            benchmarkLabel={occPct > 0 ? `${occPct}% live` : undefined}
            insightText={`Peak: ${String(d.peakWindowLabel || '5–7 PM')} · Open: ${String(d.idleWindowLabel || '1–3 PM')}`}
            isDarkMode={isDarkMode}
          />
        ) : (
          <>
            <div className="flex flex-col @[380px]:flex-row @[380px]:items-center justify-between gap-3 flex-1 min-h-0">
              <div className="flex flex-col justify-between h-full min-w-0 flex-1 py-1">
                <div>
                  <div className="text-[32px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
                    {occPct}%
                  </div>
                  <div className="text-[11px] text-[#6B7280] dark:text-zinc-400 mt-1">
                    Peak: <strong className="text-[#141514] dark:text-zinc-200">{String(d.peakWindowLabel || '5–7 PM')}</strong>
                  </div>
                  <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-0.5 truncate">
                    Open: {String(d.idleWindowLabel || '1–3 PM')}
                  </div>
                </div>
                <div className="space-y-1.5 pt-2">
                  {rings.map((r) => (
                    <div key={r.label} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#6B7280] dark:text-zinc-400 truncate">{r.label}</span>
                      <span className="font-bold tabular-nums text-[#141514] dark:text-white">{r.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <ConcentricRadialRings rings={rings} sizePx={178} showLeaderLines={false} isDarkMode={isDarkMode} />
            </div>

            <div className="grid grid-cols-1 @[320px]:grid-cols-2 gap-1.5">
              {stations.slice(0, 4).map((st) => (
                <div key={st.station} className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between gap-1.5 text-[10.5px] min-w-0 ${innerTile}`}>
                  <span className="font-medium text-[#141514] dark:text-zinc-200 truncate">
                    {st.station} · {st.stylist}
                  </span>
                  <span className={`font-semibold tabular-nums shrink-0 ${st.status === 'busy' ? 'text-[#141514] dark:text-white' : 'text-[#10B981]'}`}>
                    {st.remaining}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 9. TOP TREATMENTS & CHAIR YIELD (<=5-Slice Donut + Compact Ranked Horizontal Progress Bars)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_top_treatments') {
    const rawSlices: Array<{ id: string; name: string; pctRevenue: number; revenue?: number; cases?: number }> =
      Array.isArray(d.slices) ? d.slices : [];
    const servicesList: Array<{ name: string; category: string; count: number; revenue: string; revenueNum?: number; pct: number; revenuePerMin?: number }> =
      Array.isArray(d.services) ? d.services : [];
    const totalRev = Number(d.totalRev || 0);
    const toneOrder: SalonChartTone[] = ['charcoal', 'mint', 'lavender', 'slate', 'amber'];
    const slices: DonutSliceDatum[] = rawSlices.slice(0, 5).map((sl, idx) => ({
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
          <div className="flex items-center justify-between gap-1.5 my-auto min-w-0">
            <div className="shrink-0 scale-[0.82] @[175px]:scale-100 origin-left -mr-2 @[175px]:mr-0">
              <HeroMultiSegmentRing
                slices={slices}
                centerPrimary={slices[0] ? `${slices[0].pctRevenue}%` : '—'}
                centerSub={slices[0]?.name.split(' ')[0] || 'Menu'}
                sizePx={88}
                strokeWidth={12}
                isDarkMode={isDarkMode}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[12px] font-semibold text-[#141514] dark:text-white truncate">
                {servicesList[0]?.name || 'No bookings'}
              </div>
              <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 tabular-nums truncate">
                {servicesList[0]?.revenuePerMin ? `₹${servicesList[0].revenuePerMin}/min yield` : fmtCompactInr(totalRev)}
              </div>
            </div>
          </div>
        </div>
      );
    }

    const ringSize = isMd ? 116 : 168;
    const strokeW = isMd ? 14 : 16;
    const rowLimit = isMd ? 3 : 5;
    const maxMetric = Math.max(
      ...servicesList.slice(0, rowLimit).map((srv) => (mode === 'yield' ? Number(srv.revenuePerMin || 0) : Number(srv.revenueNum || srv.pct || 0))),
      1
    );

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Treatment Mix & Chair Yield"
          right={
            <PillToggle
              value={mode}
              onChange={setMode}
              isDarkMode={isDarkMode}
              disabled={isPreview}
              options={[
                { id: 'primary', label: 'Revenue' },
                { id: 'yield', label: '₹ / Min' }
              ]}
            />
          }
        />

        <div className="flex flex-col @[360px]:flex-row @[360px]:items-center gap-3 @[360px]:gap-4 flex-1 min-h-0 my-auto overflow-hidden">
          <HeroMultiSegmentRing
            slices={slices}
            centerPrimary={totalRev > 0 ? fmtCompactInr(totalRev) : `${slices[0]?.pctRevenue || 0}%`}
            centerSub={d.basis === 'appointments' ? 'Booked mix' : 'Settled mix'}
            sizePx={ringSize}
            strokeWidth={strokeW}
            isDarkMode={isDarkMode}
          />

          <div className="flex-1 min-w-0 space-y-2 max-h-full overflow-y-auto overscroll-contain [scrollbar-width:none]">
            {servicesList.slice(0, rowLimit).map((srv, idx) => {
              const t = toneOrder[idx % toneOrder.length];
              const fillColor = resolveAdaptiveToneColor(t, isDarkMode);
              const val = mode === 'yield' ? Number(srv.revenuePerMin || 0) : Number(srv.revenueNum || srv.pct || 0);
              const barPct = Math.max(val > 0 ? 8 : 0, Math.round((val / maxMetric) * 100));
              return (
                <div key={`${srv.name}-${idx}`} className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: fillColor }} />
                      <span className="font-medium text-[#141514] dark:text-zinc-200 truncate">{srv.name}</span>
                      <span className="text-[9.5px] text-[#6B7280] dark:text-zinc-500 shrink-0 tabular-nums">({srv.count})</span>
                    </span>
                    <span className="font-bold tabular-nums text-[#141514] dark:text-white shrink-0">
                      {mode === 'yield' ? `₹${srv.revenuePerMin || 0}/m` : srv.revenue}
                    </span>
                  </div>
                  <div className="w-full h-[5px] rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      style={{ width: `${barPct}%`, backgroundColor: fillColor }}
                      className="h-full rounded-full transition-all duration-200"
                    />
                  </div>
                </div>
              );
            })}
            {servicesList.length === 0 && (
              <p className="text-[11px] text-[#6B7280] dark:text-zinc-500">No treatment volume yet in this period.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 10. REVENUE VS EXPENSE VELOCITY (Green Revenue vs Red Expenses — Monetary Clarity)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_revenue_expense_trend') {
    const points = Array.isArray(d.points) ? d.points : [];
    const totalRev = Number(d.totalBilled || 0);
    const totalExp = Number(d.totalCollected || 0);
    const netDiff = totalRev - totalExp;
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
      badge: fmtCompactInr(Number(p.revenue || 0) - Number(p.expenses || 0))
    }));

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1">
          <BentoHeader
            title="Revenue vs Expenses"
            right={
              <DeltaChip
                text={`Net ${fmtCompactInr(netDiff)}`}
                dotTone={netDiff < 0 ? 'coral' : netDiff > 0 ? 'emerald' : 'slate'}
                isDarkMode={isDarkMode}
              />
            }
          />
          <DualCurveBenchmarkSpline
            data={splineData}
            primaryTone="emerald"
            secondaryTone="coral"
            compact
            isDarkMode={isDarkMode}
          />
          <div className="flex items-center justify-between text-[10px] text-[#6B7280] dark:text-zinc-400 tabular-nums">
            <span>
              Rev <strong className="text-[#047857] dark:text-[#34D399]">{fmtCompactInr(totalRev)}</strong>
            </span>
            <span>
              Exp <strong className="text-[#DC2626] dark:text-[#F87171]">{fmtCompactInr(totalExp)}</strong>
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Revenue vs Expense Velocity"
          icon={<CreditCard className="w-3.5 h-3.5" />}
          iconBgClass="bg-[#1E1F1E] text-white dark:bg-white/12 dark:text-white"
          right={
            !isXl ? (
              <PillToggle
                value={mode}
                onChange={setMode}
                isDarkMode={isDarkMode}
                disabled={isPreview}
                options={[
                  { id: 'primary', label: 'Curves' },
                  { id: 'bars', label: 'Columns' }
                ]}
              />
            ) : (
              <DeltaChip
                text={`Net ${fmtCompactInr(netDiff)}`}
                dotTone={netDiff < 0 ? 'coral' : netDiff > 0 ? 'emerald' : 'slate'}
                isDarkMode={isDarkMode}
              />
            )
          }
        />

        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1.5 text-[#4B5563] dark:text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" />
              Revenue <strong className="text-[#047857] dark:text-[#34D399]">{fmtCompactInr(totalRev)}</strong>
            </span>
            <span className="flex items-center gap-1.5 text-[#4B5563] dark:text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
              Expenses <strong className="text-[#DC2626] dark:text-[#F87171]">{fmtCompactInr(totalExp)}</strong>
            </span>
          </div>
        </div>

        {isXl ? (
          <div className="grid grid-cols-1 @[400px]:grid-cols-12 gap-4 flex-1 min-h-0">
            <div className="col-span-1 @[400px]:col-span-7 flex flex-col min-h-0">
              <DualCurveBenchmarkSpline
                data={splineData}
                primaryLabel="Revenue"
                secondaryLabel="Expenses"
                primaryTone="emerald"
                secondaryTone="coral"
                isDarkMode={isDarkMode}
              />
            </div>
            <div className="col-span-1 @[400px]:col-span-5 flex flex-col min-h-0">
              <FocusedCapsuleBarChart
                data={capsuleData}
                primaryLabel="Revenue"
                secondaryLabel="Expenses"
                primaryTone="emerald"
                secondaryTone="coral"
                valueUnit="currency"
                insightText={`Net: ${fmtCompactInr(netDiff)} across period`}
                isDarkMode={isDarkMode}
              />
            </div>
          </div>
        ) : mode === 'bars' ? (
          <FocusedCapsuleBarChart
            data={capsuleData}
            primaryLabel="Revenue"
            secondaryLabel="Expenses"
            primaryTone="emerald"
            secondaryTone="coral"
            valueUnit="currency"
            insightText={`Peak interval: ${String(d.peakLabel || 'Active')}`}
            isDarkMode={isDarkMode}
          />
        ) : (
          <DualCurveBenchmarkSpline
            data={splineData}
            primaryLabel="Revenue"
            secondaryLabel="Expenses"
            primaryTone="emerald"
            secondaryTone="coral"
            isDarkMode={isDarkMode}
          />
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 11. RETENTION & AT-RISK VIPs (Exact Stacked Visit Counts + Weighted Repeat % + VIP Recovery)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_rebook_retention_prompt') {
    const allTimeRepeatPct = Number(d.allTimeRepeatPct ?? d.recallPct ?? 0);
    const scopedTotalVisits = Number(d.scopedTotalVisits || 0);
    const scopedRepeatPct =
      scopedTotalVisits > 0
        ? Number(d.scopedRepeatPct ?? 0)
        : allTimeRepeatPct;
    const headlineRepeatPct = Number.isFinite(scopedRepeatPct) ? scopedRepeatPct : 0;
    const atRiskCount = Number(d.atRiskCount || 0);
    const atRiskSpend = Number(d.atRiskSpendTotal || 0);
    const seg = (d.segmentCounts || {}) as AnyRecord;
    const series: Array<{
      label: string;
      totalCount?: number;
      pct?: number | null;
      repeatPct?: number;
      repeatCount?: number;
      newCount?: number;
    }> = Array.isArray(d.retentionSeries) ? d.retentionSeries : [];
    const atRiskClients: Array<{ name: string; phone?: string; daysSince?: number; daysSinceVisit?: number; totalSpent: number; segment: string }> =
      Array.isArray(d.atRiskClients) ? d.atRiskClients : [];

    // Strict unit separation: Visits chart plots exact integer counts; Rate % plots exact 0-100%
    const visitsBarData: CapsuleBarDatum[] = series.map((s) => {
      const repCnt = Number(s.repeatCount || 0);
      const newCnt = Number(s.newCount || 0);
      const tot = repCnt + newCnt;
      const pctText = tot > 0 ? `${Math.round((repCnt / tot) * 100)}% repeat` : '0 visits';
      return {
        label: String(s.label || '—'),
        primary: repCnt,
        secondary: newCnt,
        empty: tot <= 0,
        primaryText: `${repCnt} repeat (${pctText})`,
        secondaryText: `${newCnt} new`,
        badge: tot > 0 ? `${tot} visit${tot === 1 ? '' : 's'} (${repCnt} rep)` : '0 visits'
      };
    });

    const pctBarData: CapsuleBarDatum[] = series.map((s) => {
      const repCnt = Number(s.repeatCount || 0);
      const newCnt = Number(s.newCount || 0);
      const tot = repCnt + newCnt;
      const slotPct = tot > 0 ? Number(s.pct ?? Math.round((repCnt / tot) * 100)) : 0;
      return {
        label: String(s.label || '—'),
        primary: slotPct,
        empty: tot <= 0,
        primaryText: tot > 0 ? `${slotPct}% (${repCnt}/${tot})` : 'No visits',
        badge: tot > 0 ? `${slotPct}% (${repCnt}/${tot})` : '0%'
      };
    });

    const activeVisitBuckets = visitsBarData.filter((b) => !b.empty);
    const avgVisitsPerActiveSlot =
      activeVisitBuckets.length > 0
        ? Math.round((scopedTotalVisits / activeVisitBuckets.length) * 10) / 10
        : 0;

    const retCardDark = !isDarkMode;
    const retTextMain = retCardDark ? 'text-white' : 'text-[#141514]';
    const retTextMuted = retCardDark ? 'text-white/65' : 'text-[#5A5E5A]';
    const retInnerTile = retCardDark
      ? 'bg-white/[0.07] border border-white/[0.12]'
      : 'bg-[#E6E8E3]/75 border border-[#D4D8D0]';

    if (isSm) {
      return (
        <div className={`relative z-10 h-full w-full flex flex-col justify-between min-w-0 ${retTextMain}`}>
          <BentoHeader
            title="Retention"
            titleClassName={retTextMain}
            right={<DeltaChip text={atRiskCount > 0 ? `${atRiskCount} at-risk` : 'Healthy'} dotTone={atRiskCount > 0 ? 'coral' : 'emerald'} isDarkMode={retCardDark} />}
          />
          <div>
            <div className={`text-[28px] font-bold tabular-nums tracking-[-0.03em] leading-none ${retTextMain}`}>
              {headlineRepeatPct}%
            </div>
            <div className={`text-[10.5px] mt-1 ${retTextMuted}`}>
              {fmtCompactInr(atRiskSpend)} overdue 45d+
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={retCardDark}
            segments={[
              { label: 'VIP', valueLabel: `${seg.VIP || 0}`, pct: Number(seg.VIP || 0), tone: 'charcoal' },
              { label: 'Regular', valueLabel: `${seg.Regular || 0}`, pct: Number(seg.Regular || 0), tone: 'mint' },
              { label: 'New', valueLabel: `${seg.New || 0}`, pct: Number(seg.New || 0), tone: 'lavender' },
              { label: 'At-Risk', valueLabel: `${seg.AtRisk || 0}`, pct: Number(seg.AtRisk || 0), tone: 'coral' }
            ]}
          />
        </div>
      );
    }

    if (isMd) {
      return (
        <div className={`relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 ${retTextMain}`}>
          <BentoHeader
            title="Retention & At-Risk VIPs"
            icon={<Users className="w-3.5 h-3.5" />}
            iconBgClass={atRiskCount > 0 ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#95F29B] text-[#141514]'}
            titleClassName={retTextMain}
            right={<DeltaChip text={`${atRiskCount} overdue 45d+`} dotTone={atRiskCount > 0 ? 'coral' : 'emerald'} isDarkMode={retCardDark} />}
          />
          <div className="flex flex-col @[340px]:flex-row @[340px]:items-center justify-between gap-3 @[340px]:gap-4 flex-1 min-h-0">
            <div className="shrink-0">
              <div className={`text-[28px] font-bold tabular-nums tracking-[-0.03em] leading-none ${retTextMain}`}>
                {headlineRepeatPct}%
              </div>
              <div className={`text-[10.5px] mt-1 ${retTextMuted}`}>
                {scopedTotalVisits > 0 ? `${scopedTotalVisits} visits in window` : `${fmtCompactInr(atRiskSpend)} at stake`}
              </div>
            </div>
            <div className="flex-1 min-w-0 h-full max-h-[112px]">
              <FocusedCapsuleBarChart
                data={visitsBarData}
                primaryLabel="Repeat"
                secondaryLabel="New"
                primaryTone="charcoal"
                secondaryTone="lavender"
                stacked
                valueUnit="count"
                compact
                isDarkMode={retCardDark}
              />
            </div>
          </div>
        </div>
      );
    }

    const retentionMode = mode === 'risk' || mode === 'rate' ? mode : 'primary';

    return (
      <div className={`relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5 ${retTextMain}`}>
        <BentoHeader
          title="Retention & At-Risk VIPs"
          icon={<Users className="w-3.5 h-3.5" />}
          iconBgClass={atRiskCount > 0 ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#95F29B] text-[#141514]'}
          titleClassName={retTextMain}
          right={
            <PillToggle
              value={retentionMode}
              onChange={setMode}
              isDarkMode={retCardDark}
              disabled={isPreview}
              options={[
                { id: 'primary', label: 'Visits' },
                { id: 'rate', label: 'Repeat %' },
                { id: 'risk', label: `At-Risk (${atRiskCount})` }
              ]}
            />
          }
        />

        {retentionMode === 'risk' ? (
          <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto [scrollbar-width:none]">
            {atRiskClients.slice(0, 5).map((cl) => {
              const daysAgo = Number(cl.daysSinceVisit ?? cl.daysSince ?? 0);
              const safeDays = Number.isFinite(daysAgo) ? daysAgo : 0;
              return (
                <div key={cl.name} className={`px-2.5 py-2 rounded-[12px] flex items-center justify-between gap-2 text-[11px] ${retInnerTile}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${retCardDark ? 'bg-[#95F29B] text-[#141514]' : 'bg-[#1E1F1E] text-white'}`}>
                      {getInitials(cl.name)}
                    </span>
                    <div className="min-w-0">
                      <div className={`font-semibold leading-snug break-words ${retTextMain}`}>{cl.name}</div>
                      <div className={`text-[9.5px] tabular-nums ${retTextMuted}`}>
                        {safeDays}d since last visit
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold tabular-nums text-[#EF4444]">
                      {fmtCompactInr(cl.totalSpent)}
                    </span>
                    {!isPreview && handlers?.onNavigateSubTab && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dispatchSalonDrilldown(
                            {
                              tab: 'clients',
                              segment: 'At-Risk',
                              clientId: (cl as { id?: string; _id?: string }).id || (cl as { id?: string; _id?: string })._id,
                              openDossier: true,
                              label: `At-Risk · ${cl.name}`,
                            },
                            handlers.onNavigateSubTab,
                            'salon_rebook_retention_prompt'
                          );
                        }}
                        className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} px-2 py-0.5 rounded-lg text-[9.5px] font-semibold bg-[#95F29B] hover:bg-[#82E489] text-[#141514] transition-colors cursor-pointer`}
                      >
                        Nudge
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {atRiskClients.length === 0 && (
              <p className={`text-[11px] py-8 text-center ${retTextMuted}`}>No overdue VIP clients detected.</p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className={`text-[28px] font-bold tabular-nums tracking-[-0.03em] leading-none ${retTextMain}`}>
                  {headlineRepeatPct}%
                </span>
                <span className={`text-[11px] ${retTextMuted}`}>
                  {scopedTotalVisits > 0
                    ? `period repeat (${allTimeRepeatPct}% CRM)`
                    : 'CRM repeat base'}
                </span>
              </div>
              <DeltaChip text={atRiskCount > 0 ? `${atRiskCount} overdue 45d+` : '0 overdue'} dotTone={atRiskCount > 0 ? 'coral' : 'emerald'} isDarkMode={retCardDark} />
            </div>

            {retentionMode === 'rate' ? (
              <FocusedCapsuleBarChart
                data={pctBarData}
                primaryLabel="Repeat Share"
                primaryTone="charcoal"
                valueUnit="percent"
                benchmarkValue={scopedTotalVisits > 0 ? headlineRepeatPct : undefined}
                benchmarkLabel={scopedTotalVisits > 0 ? `${headlineRepeatPct}% weighted` : undefined}
                insightText={
                  scopedTotalVisits > 0
                    ? `${Number(d.scopedRepeatVisits || 0)} repeat out of ${scopedTotalVisits} active visit(s) in period`
                    : 'No appointments in this window to compute repeat rate'
                }
                isDarkMode={retCardDark}
              />
            ) : (
              <FocusedCapsuleBarChart
                data={visitsBarData}
                primaryLabel="Repeat"
                secondaryLabel="New"
                primaryTone="charcoal"
                secondaryTone="lavender"
                stacked
                valueUnit="count"
                benchmarkValue={avgVisitsPerActiveSlot > 0 ? avgVisitsPerActiveSlot : undefined}
                benchmarkLabel={avgVisitsPerActiveSlot > 0 ? `${avgVisitsPerActiveSlot} avg/slot` : undefined}
                insightText={
                  atRiskCount > 0
                    ? `${atRiskCount} VIPs (${fmtCompactInr(atRiskSpend)} LTV) overdue 45+ days`
                    : scopedTotalVisits > 0
                    ? `${scopedTotalVisits} active visit(s) logged across ${activeVisitBuckets.length} time bucket(s)`
                    : 'No appointments scheduled in this window'
                }
                isDarkMode={retCardDark}
              />
            )}

            {atRiskClients.length > 0 && (
              <div className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[10.5px] ${retInnerTile}`}>
                <div className="min-w-0">
                  <span className={retTextMuted}>Top overdue: </span>
                  <strong className={retTextMain}>{atRiskClients[0].name}</strong>
                  <span className={`tabular-nums ${retTextMuted}`}>
                    {' '}· {Number(atRiskClients[0].daysSinceVisit ?? atRiskClients[0].daysSince ?? 0)}d ago
                  </span>
                </div>
                <span className="font-bold tabular-nums text-[#EF4444] shrink-0">
                  {fmtCompactInr(atRiskClients[0].totalSpent)}
                </span>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 12. STYLIST CHAIR YIELD (Zero-Baseline Horizontal Ranked Bar Leaderboard)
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

    const rankedItems: HorizontalRankedItem[] = stylists.slice(0, isMd ? 3 : 5).map((st, idx) => ({
      id: `${st.name}-${idx}`,
      label: st.name,
      sublabel: `${st.station} · ${st.servicesDone} service${st.servicesDone === 1 ? '' : 's'}`,
      initials: getInitials(st.name),
      value: mode === 'yield' ? Number(st.revPerHour || 0) : Number(st.revenueNum || 0),
      valueText: mode === 'yield' ? `₹${st.revPerHour || 0}/hr` : st.revenue || '₹0',
      tone: idx === 0 ? 'charcoal' : idx === 1 ? 'mint' : idx === 2 ? 'lavender' : 'slate'
    }));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Top Stylist" right={<DeltaChip text={`${stylists.length} active`} dotTone="emerald" isDarkMode={isDarkMode} />} />
          <div>
            <div className="text-[18px] font-bold text-[#141514] dark:text-white truncate leading-tight">
              {stylists[0]?.name || 'No staff'}
            </div>
            <div className="text-[11px] text-[#6B7280] dark:text-zinc-400 tabular-nums mt-1">
              {stylists[0] ? `${stylists[0].revenue} · ₹${stylists[0].revPerHour || 0}/hr` : 'Assign staff'}
            </div>
          </div>
          <div className="text-[10px] text-[#6B7280] dark:text-zinc-500">
            {stylists[0] ? `${stylists[0].servicesDone} treatments completed` : ''}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Stylist Chair Yield"
          icon={<Award className="w-3.5 h-3.5" />}
          iconBgClass="bg-[#95F29B] text-[#141514]"
          right={
            <PillToggle
              value={mode}
              onChange={setMode}
              isDarkMode={isDarkMode}
              disabled={isPreview}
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
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-[#1E1F1E] text-white dark:bg-[#95F29B] dark:text-[#141514] text-[9.5px] font-bold flex items-center justify-center shrink-0">
                    {getInitials(st.name)}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#141514] dark:text-white truncate">{st.name}</div>
                    <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 truncate">
                      {st.station} · {st.servicesDone} done · Comm {fmtCompactInr(Number(st.commissionEarned || 0))}
                    </div>
                  </div>
                </div>
                <span className="font-bold tabular-nums text-[#141514] dark:text-white shrink-0">{st.revenue}</span>
              </div>
            ))}
          </div>
        ) : (
          <>
            <HorizontalRankedBars
              items={rankedItems}
              compact={isMd}
              emptyMessage="Assign stylists to track live chair yield."
              isDarkMode={isDarkMode}
            />
            {!isMd && (
              <div className={`px-2.5 py-1.5 rounded-[11px] flex items-center justify-between text-[10px] tabular-nums ${innerTile}`}>
                <span className="text-[#6B7280] dark:text-zinc-400">Commissions accrued</span>
                <strong className="text-[#141514] dark:text-white">
                  {fmtCompactInr(Number(d.totalCommissionsDue || 0))} · {stylists.length} stylists
                </strong>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 13. PAYROLL, EXPENSES & STAFF GAPS (Segmented Disbursement + 3-Tile Gap Matrix)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_payroll_statutory_pulse') {
    const netPool = Number(d.totalNetPool || 0);
    const paidAmt = Number(d.paidAmount || 0);
    const unpaid = Number(d.unpaidAmount || 0);
    const disbursedPct = Number(d.disbursedPct || 0);
    const kycVerified = Number(d.kycVerifiedCount || 0);
    const totalStaff = Number(d.totalStaff || 0);
    const kycPending = Number(d.kycPendingCount || 0);
    const unmarkedAtt = Number(d.unmarkedAttendanceCount || 0);
    const pendingExpCount = Number(d.pendingExpensesCount || 0);
    const pendingExpAmt = Number(d.pendingExpensesAmount || 0);
    const otHrs = Number(d.totalOvertimeHours || 0);
    const totalGapAlerts = (unpaid > 0 ? 1 : 0) + (kycPending > 0 ? 1 : 0) + (unmarkedAtt > 0 ? 1 : 0) + (pendingExpCount > 0 ? 1 : 0);
    const dailyIntensity: CalendarDayDatum[] = Array.isArray(d.dailyIntensity) ? d.dailyIntensity : [];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 text-[#141514]">
          <BentoHeader
            title="Payroll & Gaps"
            icon={<Wallet className="w-3.5 h-3.5" />}
            iconBgClass="bg-[#1E1F1E] text-white"
            titleClassName="text-[#141514]"
            right={
              <DeltaChip
                text={totalGapAlerts > 0 ? `${totalGapAlerts} ${totalGapAlerts === 1 ? 'gap' : 'gaps'}` : 'Clear'}
                dotTone={totalGapAlerts > 0 ? 'amber' : 'emerald'}
                isDarkMode={false}
              />
            }
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] leading-none">
              {fmtCompactInr(netPool)}
            </div>
            <div className="text-[10.5px] text-[#141514]/75 mt-1 tabular-nums font-medium">
              {unpaid > 0 ? `${fmtCompactInr(unpaid)} unpaid` : `${disbursedPct}% paid`} · {kycPending} KYC due
            </div>
          </div>
          <SegmentedCashSplitBar
            isDarkMode={false}
            onPastel
            emptyLabel="No payroll cycle generated yet"
            segments={[
              { id: 'paid', label: 'Paid', amount: paidAmt, amountLabel: fmtCompactInr(paidAmt), color: '#059669' },
              { id: 'due', label: 'Unpaid', amount: unpaid, amountLabel: fmtCompactInr(unpaid), color: '#DC2626', striped: true }
            ]}
          />
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 text-[#141514]">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 pr-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] leading-none">
                  {fmtCompactInr(netPool)}
                </span>
                <span
                  className={`tabular-nums leading-4 ${getSalonBentoToneBadgeClass(
                    unpaid > 0 || kycPending > 0 || unmarkedAtt > 0 ? 'amber' : 'emerald',
                    'light'
                  )}`}
                >
                  {unpaid > 0 ? `${fmtCompactInr(unpaid)} unpaid` : totalStaff > 0 ? `${disbursedPct}% paid` : '0 staff'}
                </span>
              </div>
              <div className="text-[10px] font-semibold text-[#141514]/75 uppercase tracking-[0.04em] mt-0.5 truncate">
                Payroll, Expenses &amp; Staff Gaps
              </div>
            </div>
          </div>

          <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#141514]/[0.08] border border-[#141514]/12 text-[10.5px] font-semibold text-[#141514] tabular-nums shrink-0">
            {kycVerified}/{totalStaff} KYC · {otHrs}h OT
          </div>
        </div>

        <SegmentedCashSplitBar
          isDarkMode={false}
          onPastel
          emptyLabel={totalStaff > 0 ? '₹0 payroll run this month' : 'No staff or payroll data yet'}
          segments={[
            { id: 'paid', label: 'Disbursed', amount: paidAmt, amountLabel: fmtCompactInr(paidAmt), color: '#1E1F1E' },
            { id: 'unpaid', label: 'Unpaid Pool', amount: unpaid, amountLabel: fmtCompactInr(unpaid), color: '#DC2626', striped: true }
          ]}
        />

        <div className="grid grid-cols-1 @[340px]:grid-cols-3 gap-2">
          <div
            onClick={(e) => {
              if (isPreview) return;
              e.stopPropagation();
              dispatchSalonDrilldown(
                { tab: 'expenses', status: 'pending', label: 'Pending Bills' },
                handlers?.onNavigateSubTab,
                'salon_payroll_statutory_pulse'
              );
            }}
            className="px-2.5 py-2 rounded-[13px] cursor-pointer transition-colors bg-[#141514]/[0.07] hover:bg-[#141514]/[0.12] border border-[#141514]/12 flex flex-col justify-between gap-0.5"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 text-[9.5px] text-[#141514]/80 font-semibold leading-tight">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: pendingExpCount > 0 ? '#D97706' : '#059669' }}
                />
                <span>Pending Bills</span>
              </span>
              <ArrowUpRight className="w-2.5 h-2.5 text-[#141514]/55 shrink-0" />
            </div>
            <div className="text-[14px] font-bold tabular-nums text-[#141514] leading-tight">
              {pendingExpCount > 0 ? fmtCompactInr(pendingExpAmt) : '₹0'}
            </div>
            <div className="text-[9.5px] text-[#141514]/70 tabular-nums">
              {pendingExpCount} expense{pendingExpCount === 1 ? '' : 's'}
            </div>
          </div>

          <div
            onClick={(e) => {
              if (isPreview) return;
              e.stopPropagation();
              dispatchSalonDrilldown(
                { tab: 'staff', subTab: 'roster', kyc: 'pending', label: 'Missing KYC' },
                handlers?.onNavigateSubTab,
                'salon_payroll_statutory_pulse'
              );
            }}
            className="px-2.5 py-2 rounded-[13px] cursor-pointer transition-colors bg-[#141514]/[0.07] hover:bg-[#141514]/[0.12] border border-[#141514]/12 flex flex-col justify-between gap-0.5"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 text-[9.5px] text-[#141514]/80 font-semibold leading-tight">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: kycPending > 0 ? '#D97706' : '#059669' }}
                />
                <span>Missing KYC</span>
              </span>
              <ArrowUpRight className="w-2.5 h-2.5 text-[#141514]/55 shrink-0" />
            </div>
            <div
              className={`text-[14px] font-bold tabular-nums leading-tight ${
                kycPending > 0 ? 'text-[#B45309]' : 'text-[#141514]'
              }`}
            >
              {kycPending}
            </div>
            <div className="text-[9.5px] text-[#141514]/70 tabular-nums">
              {kycVerified}/{totalStaff} verified
            </div>
          </div>

          <div
            onClick={(e) => {
              if (isPreview) return;
              e.stopPropagation();
              dispatchSalonDrilldown(
                { tab: 'staff', subTab: 'attendance', attendanceStatus: 'unmarked', label: 'Unmarked Attendance' },
                handlers?.onNavigateSubTab,
                'salon_payroll_statutory_pulse'
              );
            }}
            className="px-2.5 py-2 rounded-[13px] cursor-pointer transition-colors bg-[#141514]/[0.07] hover:bg-[#141514]/[0.12] border border-[#141514]/12 flex flex-col justify-between gap-0.5"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 text-[9.5px] text-[#141514]/80 font-semibold leading-tight">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: unmarkedAtt > 0 ? '#DC2626' : '#059669' }}
                />
                <span>Unmarked Att.</span>
              </span>
              <ArrowUpRight className="w-2.5 h-2.5 text-[#141514]/55 shrink-0" />
            </div>
            <div
              className={`text-[14px] font-bold tabular-nums leading-tight ${
                unmarkedAtt > 0 ? 'text-[#DC2626]' : 'text-[#141514]'
              }`}
            >
              {unmarkedAtt}
            </div>
            <div className="text-[9.5px] text-[#141514]/70 tabular-nums">
              {otHrs > 0 ? `${otHrs}h OT` : 'Today'}
            </div>
          </div>
        </div>

        {!isMd && (
          <div className="p-2.5 rounded-[14px] flex-1 min-h-0 flex flex-col bg-[#141514]/[0.07] border border-[#141514]/12">
            <CalendarIntensityHeatmap days={dailyIntensity} tone="teal" isDarkMode={false} />
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 14. LIVE FLOOR QUEUE (Harmonized Tactile Monochrome + Mint/Charcoal Actions)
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
    const queueTotalValue = filtered.reduce((sum, it) => sum + Number(it.price || 0), 0);
    const unbilledInQueue = items.filter((it) => it.isUnbilled).length;

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Live Floor & POS Queue"
          icon={<CalendarCheck2 className="w-3.5 h-3.5" />}
          iconBgClass="bg-[#1E1F1E] text-white dark:bg-[#95F29B] dark:text-[#141514]"
          right={
            !isMd ? (
              <PillToggle
                value={queueFilter}
                onChange={setQueueFilter}
                isDarkMode={isDarkMode}
                disabled={isPreview}
                options={[
                  { id: 'all', label: 'All' },
                  { id: 'in_chair', label: 'Chair' },
                  { id: 'checked_in', label: 'Lobby' }
                ]}
              />
            ) : (
              <DeltaChip text={String(d.formatted || '0 In Chair')} dotTone="emerald" isDarkMode={isDarkMode} />
            )
          }
        />

        <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto overscroll-contain [scrollbar-width:none]">
          {filtered.slice(0, limit).map((it, idx) => {
            const avatarCls =
              idx % 3 === 0
                ? 'bg-[#95F29B] text-[#141514]'
                : idx % 3 === 1
                ? 'bg-[#A799FF] text-[#141514]'
                : 'bg-[#1E1F1E] text-white dark:bg-white/15 dark:text-white';
            return (
              <div
                key={it.id}
                className={`px-2.5 py-2 rounded-[13px] flex flex-wrap @[280px]:flex-nowrap items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${avatarCls}`}>
                    {getInitials(it.clientName)}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#141514] dark:text-white leading-snug break-words flex items-center gap-1.5">
                      <span>{it.clientName}</span>
                      {it.isUnbilled && (
                        <span
                          className={`${getSalonBentoToneBadgeClass(
                            'coral',
                            isDarkMode ? 'dark' : 'light'
                          )} !text-[9px] !px-1.5 !py-[1px] leading-tight`}
                        >
                          Unbilled
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#6B7280] dark:text-zinc-400 leading-snug break-words">
                      {it.service} · {it.stylist} · {it.time}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold tabular-nums text-[#141514] dark:text-white">
                    {fmtCompactInr(it.price)}
                  </span>
                  {!isPreview && (it.status === 'in_chair' || it.isUnbilled) && handlers?.onNavigateSubTab && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatchSalonDrilldown(
                          { tab: 'pos', appointmentId: it.id, label: it.clientName },
                          handlers.onNavigateSubTab,
                          'salon_live_floor_queue'
                        );
                      }}
                      className={`tahoe-touch-target relative ${glassStyles.widgetTouchAction} px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-[#1E1F1E] hover:bg-[#323432] dark:bg-[#95F29B] dark:text-[#141514] text-white transition-colors cursor-pointer`}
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
                      className={`tahoe-touch-target relative ${glassStyles.widgetTouchAction} px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-[#95F29B] hover:bg-[#82E489] text-[#141514] transition-colors cursor-pointer`}
                    >
                      Seat
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-[11px] text-[#6B7280] dark:text-zinc-500">
              No active floor entries match this filter.
            </div>
          )}
        </div>

        {!isMd && (
          <div className="pt-2 border-t border-[#E2E4DF] dark:border-white/[0.08] flex items-center justify-between gap-2 text-[10.5px] tabular-nums shrink-0">
            <span className="text-[#5A5E5A] dark:text-zinc-400">
              Queue value <strong className="text-[#141514] dark:text-white">{fmtCompactInr(queueTotalValue)}</strong>
              {unbilledInQueue > 0 ? ` · ${unbilledInQueue} unbilled` : ` · ${filtered.length} active`}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#141514] dark:text-[#95F29B]">
              <span>Schedule</span>
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 15. WALK-IN LOBBY WAITLIST (Capacity Progress Header + SLA Wait-Time Pills)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_walkin_waitlist') {
    const items: Array<{ id: string; clientName: string; clientPhone?: string; service: string; stylist?: string; waitMins?: number; waitTime?: string }> =
      Array.isArray(d.items) ? d.items : [];
    const aging = (d.aging || { safe: 0, watch: 0, risk: 0 }) as { safe: number; watch: number; risk: number };
    const standbyVal = Number(d.standbyValue || 0);
    const fillRate = Math.max(0, Math.min(100, Number(d.fillRatePct || 0)));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader title="Lobby Waitlist" right={<DeltaChip text={`${fillRate}% fill`} dotTone={aging.risk > 0 ? 'coral' : 'emerald'} isDarkMode={isDarkMode} />} />
          <div>
            <div className="text-[26px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {Number(d.currentlyWaiting || items.length)}
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1">
              {fmtCompactInr(standbyVal)} est. standby
            </div>
          </div>
          <ProportionalPillTrack
            compact
            showLegendRows={false}
            isDarkMode={isDarkMode}
            segments={[
              { label: '<10m', valueLabel: `${aging.safe}`, pct: aging.safe, tone: 'emerald' },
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
          right={<DeltaChip text={`${fillRate}% fill · ${fmtCompactInr(standbyVal)} est.`} dotTone={aging.risk > 0 ? 'coral' : 'emerald'} isDarkMode={isDarkMode} />}
        />
        <div className="w-full h-[6px] rounded-full bg-[#ECEEE9] dark:bg-white/[0.08] overflow-hidden shrink-0">
          <div
            style={{
              width: `${fillRate > 0 ? Math.max(8, fillRate) : 0}%`,
              backgroundColor: aging.risk > 0 ? '#EF4444' : isDarkMode ? '#82E489' : '#1E1F1E'
            }}
            className="h-full rounded-full transition-all duration-200"
          />
        </div>
        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto [scrollbar-width:none]">
          {items.slice(0, isMd ? 2 : 5).map((w) => {
            const wMins = Number(w.waitMins ?? 0);
            const isOverSla = wMins > 20;
            const isWatch = wMins >= 10 && wMins <= 20;
            return (
              <div key={w.id} className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
                <div className="min-w-0">
                  <div className="font-semibold text-[#141514] dark:text-white truncate">{w.clientName}</div>
                  <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 truncate">{w.service}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`tabular-nums leading-4 ${getSalonBentoToneBadgeClass(
                      isOverSla ? 'coral' : isWatch ? 'amber' : 'emerald',
                      isDarkMode ? 'dark' : 'light'
                    )}`}
                  >
                    {w.waitMins !== undefined ? `${w.waitMins}m` : w.waitTime || 'Now'}
                  </span>
                  {!isPreview && handlers?.onSeatSalonWaitlist && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlers.onSeatSalonWaitlist?.({
                          id: w.id,
                          clientName: w.clientName,
                          clientPhone: w.clientPhone || '',
                          service: w.service,
                          stylist: w.stylist || 'Any Stylist',
                          waitTime: w.waitTime || `${wMins}m`
                        });
                      }}
                      className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} px-2 py-0.5 rounded-lg text-[9.5px] font-semibold bg-[#1E1F1E] text-white dark:bg-[#95F29B] dark:text-[#141514] cursor-pointer`}
                    >
                      Seat
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {items.length === 0 && (
            <p className="text-[11px] text-[#6B7280] text-center py-4">Lounge queue is completely clear.</p>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 16. INVENTORY, EXPIRY & PO RADAR (4-Pillar Health Chart + Urgent Alerts)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_retail_product_depletion') {
    const lowCount = Number(d.lowStockCount || 0);
    const outCount = Number(d.outOfStockCount || 0);
    const backbarLow = Number(d.backbarLowCount || 0);
    const retailLow = Number(d.retailLowCount || 0);
    const expiringSoon = Number(d.expiringSoonCount || 0);
    const expiredCount = Number(d.expiredCount || 0);
    const expiringTotal = expiringSoon + expiredCount;
    const overduePoCount = Number(d.overduePoCount || 0);
    const openAuditCount = Number(d.openAuditCount || 0);
    const lowOnly = Math.max(0, lowCount - outCount);
    const totalAlerts = outCount + lowOnly + expiringTotal + overduePoCount;
    const items: Array<{ name: string; category?: string; inStock?: number; threshold?: number }> =
      Array.isArray(d.items) ? d.items : [];
    const overduePos: Array<{ id: string; poNumber: string; supplierName: string; totalAmount: number; daysOverdue: number }> =
      Array.isArray(d.overduePos) ? d.overduePos : [];
    const expiringItems: Array<{ name: string; category?: string; inStock?: number; daysLeft: number; status: string }> =
      Array.isArray(d.expiringItems) ? d.expiringItems : [];
    const statusTone: SalonChartTone = outCount > 0 || expiredCount > 0 || overduePoCount > 0 ? 'coral' : totalAlerts > 0 ? 'amber' : 'emerald';

    const pillars = [
      { id: 'out', label: 'Out', count: outCount, color: '#EF4444', hint: `${outCount} SKU(s) at 0 units` },
      { id: 'low', label: 'Low', count: lowOnly, color: '#F59E0B', hint: `${backbarLow} backbar · ${retailLow} retail low` },
      { id: 'exp', label: '≤30d Exp', count: expiringTotal, color: '#8B5CF6', hint: `${expiredCount} expired · ${expiringSoon} expiring soon` },
      { id: 'po', label: 'Late POs', count: overduePoCount, color: '#0EA5E9', hint: `${overduePoCount} overdue PO(s) · ${openAuditCount} open audit` }
    ];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Inventory Radar"
            icon={<Package className="w-3.5 h-3.5" />}
            iconBgClass={outCount > 0 || expiredCount > 0 ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171]' : 'bg-[#FEF3C7] text-[#D97706] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]'}
            right={
              <DeltaChip
                text={totalAlerts > 0 ? `${totalAlerts} alerts` : 'Healthy'}
                dotTone={statusTone}
                isDarkMode={isDarkMode}
              />
            }
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {totalAlerts === 0 ? 'All Clear' : `${totalAlerts} Risks`}
            </div>
            <div className="text-[10px] text-[#6B7280] dark:text-zinc-400 mt-1 tabular-nums">
              {outCount} out · {expiringTotal} exp · {overduePoCount} POs
            </div>
          </div>
          <VerticalHealthPillarChart pillars={pillars} isDarkMode={isDarkMode} />
        </div>
      );
    }

    const urgentRows: Array<{ id: string; kind: 'po' | 'exp' | 'stock'; title: string; subtitle: string; badge: string; badgeClass: string }> = [
      ...overduePos.slice(0, 2).map((po) => ({
        id: `po-${po.id}`,
        kind: 'po' as const,
        title: `${po.poNumber} · ${po.supplierName}`,
        subtitle: `Overdue PO · ${fmtCompactInr(po.totalAmount)}`,
        badge: `${po.daysOverdue}d late`,
        badgeClass: 'text-[#0284C7] dark:text-sky-400'
      })),
      ...expiringItems.slice(0, 2).map((ex, i) => ({
        id: `exp-${i}`,
        kind: 'exp' as const,
        title: ex.name,
        subtitle: `${ex.category || 'Batch'} · ${ex.inStock ?? 0} units`,
        badge: ex.status,
        badgeClass: ex.daysLeft < 0 ? 'text-[#EF4444]' : 'text-[#7C3AED] dark:text-violet-400'
      })),
      ...items.slice(0, 4).map((it, i) => ({
        id: `low-${i}`,
        kind: 'stock' as const,
        title: it.name,
        subtitle: it.category || 'Supply',
        badge: `${it.inStock ?? 0} left`,
        badgeClass: (it.inStock || 0) === 0 ? 'text-[#EF4444]' : 'text-[#D97706]'
      }))
    ];

    const filteredInventoryRows =
      inventoryFilter === 'all'
        ? urgentRows
        : urgentRows.filter((r) => r.kind === inventoryFilter);

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Inventory, Expiry & PO Radar"
          right={
            <PillToggle
              value={inventoryFilter}
              onChange={setInventoryFilter}
              isDarkMode={isDarkMode}
              disabled={isPreview}
              options={[
                { id: 'all', label: `All (${urgentRows.length})` },
                { id: 'stock', label: 'Stock' },
                { id: 'exp', label: 'Exp' },
                { id: 'po', label: 'POs' }
              ]}
            />
          }
        />

        <div className={`grid grid-cols-1 ${isMd ? '@[360px]:grid-cols-12' : ''} gap-3 flex-1 min-h-0 items-center`}>
          <div className={isMd ? '@[360px]:col-span-6 min-w-0' : 'min-w-0'}>
            <VerticalHealthPillarChart pillars={pillars} isDarkMode={isDarkMode} />
          </div>

          <div className={`${isMd ? '@[360px]:col-span-6' : ''} space-y-1.5 min-w-0 overflow-y-auto [scrollbar-width:none] max-h-full`}>
            {filteredInventoryRows.slice(0, isMd ? 2 : 5).map((row) => (
              <div
                key={row.id}
                onClick={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  if (row.kind === 'po') {
                    dispatchSalonDrilldown(
                      {
                        tab: 'inventory',
                        subPage: 'orders',
                        ordersSection: 'purchase_orders',
                        poStatus: 'ordered',
                        orderId: row.id.replace(/^po-/, ''),
                        label: 'Overdue PO',
                      },
                      handlers?.onNavigateSubTab,
                      'salon_retail_product_depletion'
                    );
                  } else if (row.kind === 'exp') {
                    const isExpired = row.badgeClass?.includes('#EF4444');
                    dispatchSalonDrilldown(
                      {
                        tab: 'inventory',
                        subPage: 'catalog',
                        stockFilter: isExpired ? 'expired' : 'expiring_soon',
                        openWatchlist: true,
                        label: isExpired ? 'Expired Stock' : 'Expiring ≤30d',
                      },
                      handlers?.onNavigateSubTab,
                      'salon_retail_product_depletion'
                    );
                  } else {
                    const isOut = row.badge === '0 left';
                    dispatchSalonDrilldown(
                      {
                        tab: 'inventory',
                        subPage: 'catalog',
                        stockFilter: isOut ? 'out' : 'low',
                        openWatchlist: true,
                        label: isOut ? 'Out of Stock' : 'Low Stock',
                      },
                      handlers?.onNavigateSubTab,
                      'salon_retail_product_depletion'
                    );
                  }
                }}
                className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 cursor-pointer ${innerTile}`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#141514] dark:text-white leading-snug break-words">{row.title}</div>
                  <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 leading-snug">{row.subtitle}</div>
                </div>
                <span className={`font-bold tabular-nums shrink-0 text-[10.5px] ${row.badgeClass}`}>
                  {row.badge}
                </span>
              </div>
            ))}
            {filteredInventoryRows.length === 0 && (
              <div className="px-3 py-2.5 rounded-[12px] bg-[#10B981]/10 text-[#047857] dark:text-[#34D399] text-[11px] font-medium">
                {inventoryFilter === 'all'
                  ? 'No low stock, expiring batches, or overdue POs.'
                  : 'Zero alerts in this filter.'}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 17. EXPIRING PREPAID PACKAGES (3-Tier Urgency Runway + Real Package Value)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_loyalty_expiries') {
    const expCount = Number(d.dueCount ?? d.expiringCount ?? 0);
    const buckets = (d.urgencyBuckets || { urgent3d: 0, soon7d: 0, upcoming15d: 0 }) as {
      urgent3d?: number;
      soon7d?: number;
      upcoming15d?: number;
    };
    const u3 = Number(buckets.urgent3d || 0);
    const u7 = Number(buckets.soon7d || 0);
    const u15 = Number(buckets.upcoming15d || 0);
    const walletLiability = Number(d.totalWalletLiability || 0);
    const items: Array<{ client: string; package: string; remaining: string; expires: string; sessionsValue?: number }> =
      Array.isArray(d.items) ? d.items : [];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Expiring Passes"
            right={<DeltaChip text={expCount > 0 ? `${expCount} due` : 'Safe'} dotTone={expCount > 0 ? 'amber' : 'emerald'} isDarkMode={isDarkMode} />}
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {String(d.totalBalanceAtRisk || '₹0')}
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 tabular-nums">
              {expCount > 0 ? `${expCount} expiring ≤15d` : '0 passes expiring'}
            </div>
          </div>
          <UrgencyRunwayChart urgent3d={u3} soon7d={u7} upcoming15d={u15} isDarkMode={isDarkMode} />
        </div>
      );
    }

    if (isMd) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader
            title="Expiring Passes & Credits"
            right={
              <DeltaChip
                text={expCount > 0 ? `${expCount} due` : 'Protected'}
                dotTone={expCount > 0 ? 'amber' : 'emerald'}
                isDarkMode={isDarkMode}
              />
            }
          />
          <div className="grid grid-cols-1 @[340px]:grid-cols-12 gap-2.5 flex-1 min-h-0 items-center">
            <div className="@[340px]:col-span-5 px-3 py-2 rounded-[14px] bg-[#A799FF] text-[#141514] flex flex-col justify-between gap-1 h-full">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.04em] text-[#141514]/75">
                At risk (≤15d)
              </div>
              <div className="text-[20px] font-bold tabular-nums tracking-[-0.025em] leading-none">
                {String(d.totalBalanceAtRisk || '₹0')}
              </div>
              <div className="text-[10px] font-semibold text-[#141514]/80 tabular-nums truncate">
                Wallet {fmtCompactInr(walletLiability)}
              </div>
            </div>
            <div className="@[340px]:col-span-7 flex flex-col justify-between gap-1.5 min-w-0 h-full">
              <UrgencyRunwayChart urgent3d={u3} soon7d={u7} upcoming15d={u15} isDarkMode={isDarkMode} />
              {items[0] ? (
                <div className={`px-2.5 py-1 rounded-[10px] flex items-center justify-between gap-2 text-[10.5px] min-w-0 ${innerTile}`}>
                  <span className="font-semibold text-[#141514] dark:text-white truncate">{items[0].client}</span>
                  <span className="font-semibold tabular-nums text-[#D97706] dark:text-amber-400 shrink-0">{items[0].expires}</span>
                </div>
              ) : (
                <div className="text-[10px] text-[#047857] dark:text-[#34D399] font-medium px-1 truncate">
                  No active passes expiring ≤15d
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Expiring Passes & Credits"
          right={
            <DeltaChip
              text={expCount > 0 ? `${expCount} due` : 'Protected'}
              dotTone={expCount > 0 ? 'amber' : 'emerald'}
              isDarkMode={isDarkMode}
            />
          }
        />

        <div className="px-3 py-2 rounded-[14px] bg-[#A799FF] text-[#141514] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.04em] text-[#141514]/75">
              Prepaid at risk (≤15d)
            </div>
            <div className="text-[18px] font-bold tabular-nums tracking-[-0.025em] leading-tight">
              {String(d.totalBalanceAtRisk || '₹0')}
            </div>
          </div>
          <div className="text-right shrink-0 tabular-nums">
            <div className="text-[9.5px] font-semibold text-[#141514]/75">Wallet liability</div>
            <div className="text-[12px] font-bold">{fmtCompactInr(walletLiability)}</div>
          </div>
        </div>

        <UrgencyRunwayChart urgent3d={u3} soon7d={u7} upcoming15d={u15} isDarkMode={isDarkMode} />

        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto [scrollbar-width:none]">
          {items.slice(0, isMd ? 1 : 4).map((it, idx) => (
            <div key={`${it.client}-${idx}`} className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 ${innerTile}`}>
              <div className="min-w-0">
                <div className="font-semibold text-[#141514] dark:text-white leading-snug break-words">{it.client}</div>
                <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 leading-snug break-words">
                  {it.package} · {it.remaining}
                </div>
              </div>
              <span className="font-semibold tabular-nums text-[#D97706] dark:text-amber-400 shrink-0">{it.expires}</span>
            </div>
          ))}
          {items.length === 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#10B981]/10 text-[#047857] dark:text-[#34D399] text-[11px] font-medium">
              <span>No active passes expiring in next 15 days</span>
              <span className="tabular-nums font-semibold">{fmtCompactInr(walletLiability)} wallet</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 18. CONSENT, ALLERGIES & 48H CONFIRMATIONS (Dual Precision SVG Rings + Alerts)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_consultation_alerts') {
    const pendingCount = Number(d.dueCount ?? d.pendingCount ?? 0);
    const totalForms = Number(d.totalForms || 0);
    const allergyCount = Number(d.allergyCount || 0);
    const compliancePct = Number(d.compliancePct ?? 0);
    const unconfirmedCount = Number(d.unconfirmedCount || 0);
    const upcomingTotal = Number(d.upcomingTotalCount || 0);
    const confirmationPct = Number(d.confirmationPct ?? 0);
    const items: Array<{ client: string; alert: string; service?: string; time?: string; hasAllergies?: boolean }> =
      Array.isArray(d.items) ? d.items : [];
    const unconfirmedItems: Array<{ id: string; client: string; service: string; time: string }> =
      Array.isArray(d.unconfirmedItems) ? d.unconfirmedItems : [];
    const totalRisks = pendingCount + allergyCount + unconfirmedCount;

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0">
          <BentoHeader
            title="Safety & 48h"
            right={
              <DeltaChip
                text={totalRisks > 0 ? `${totalRisks} open` : 'Cleared'}
                dotTone={allergyCount > 0 ? 'coral' : totalRisks > 0 ? 'amber' : 'emerald'}
                isDarkMode={isDarkMode}
              />
            }
          />
          <div>
            <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] dark:text-white leading-none">
              {pendingCount + unconfirmedCount} Due
            </div>
            <div className="text-[10.5px] text-[#6B7280] dark:text-zinc-400 mt-1 tabular-nums">
              {allergyCount} allergy · {unconfirmedCount} unconfirmed
            </div>
          </div>
          <div className="text-[10px] text-[#6B7280] dark:text-zinc-400 tabular-nums">
            Waivers {totalForms > 0 ? `${compliancePct}%` : '0%'} · Confirmed {upcomingTotal > 0 ? `${confirmationPct}%` : '0%'}
          </div>
        </div>
      );
    }

    const combinedAlerts = [
      ...items.slice(0, 2).map((it, idx) => ({
        id: `form-${idx}`,
        client: it.client,
        meta: it.service || 'Consent Waiver',
        tag: it.alert,
        isDanger: Boolean(it.hasAllergies),
        target: 'forms'
      })),
      ...unconfirmedItems.slice(0, 2).map((u) => ({
        id: `unc-${u.id}`,
        client: u.client,
        meta: `${u.service} · ${u.time}`,
        tag: 'Unconfirmed',
        isDanger: false,
        target: 'schedule'
      }))
    ];

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Consent, Allergies & Confirmations"
          icon={<ShieldAlert className="w-3.5 h-3.5" />}
          iconBgClass={allergyCount > 0 ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171]' : 'bg-[#E0E7FF] text-[#4338CA] dark:bg-[#6366F1]/25 dark:text-[#A5B4FC]'}
          right={
            <DeltaChip
              text={allergyCount > 0 ? `${allergyCount} allergy · ${unconfirmedCount} unconf.` : unconfirmedCount > 0 ? `${unconfirmedCount} unconfirmed` : 'Cleared'}
              dotTone={allergyCount > 0 ? 'coral' : unconfirmedCount > 0 || pendingCount > 0 ? 'amber' : 'emerald'}
              isDarkMode={isDarkMode}
            />
          }
        />

        <PrecisionDualRingGauge
          isDarkMode={isDarkMode}
          left={{
            id: 'waivers',
            label: 'Waivers Signed',
            pct: compliancePct,
            total: totalForms,
            subtext: totalForms > 0 ? `${pendingCount} unsigned · ${allergyCount} flags` : 'No forms logged',
            color: allergyCount > 0 ? '#EF4444' : '#0D9488'
          }}
          right={{
            id: 'confirmed',
            label: '48h Confirmed',
            pct: confirmationPct,
            total: upcomingTotal,
            subtext: upcomingTotal > 0 ? `${unconfirmedCount} of ${upcomingTotal} pending` : 'No upcoming slots',
            color: unconfirmedCount > 0 ? '#F59E0B' : '#10B981'
          }}
        />

        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto [scrollbar-width:none]">
          {combinedAlerts.slice(0, isMd ? 1 : 4).map((al) => (
            <div
              key={al.id}
              onClick={(e) => {
                if (isPreview) return;
                e.stopPropagation();
                if (al.target === 'forms') {
                  dispatchSalonDrilldown(
                    {
                      tab: 'forms',
                      subTab: al.isDanger ? 'allergies' : 'submissions',
                      status: al.isDanger ? 'flagged' : 'pending',
                      label: al.isDanger ? 'Allergy Flags' : 'Pending Consent',
                    },
                    handlers?.onNavigateSubTab,
                    'salon_consultation_alerts'
                  );
                } else {
                  dispatchSalonDrilldown(
                    {
                      tab: 'schedule',
                      statusFilter: 'pending',
                      appointmentId: al.id.replace(/^unc-/, ''),
                      label: 'Unconfirmed Slots',
                    },
                    handlers?.onNavigateSubTab,
                    'salon_consultation_alerts'
                  );
                }
              }}
              className={`px-2.5 py-1.5 rounded-[12px] flex items-center justify-between gap-2 text-[11px] min-w-0 cursor-pointer ${innerTile}`}
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#141514] dark:text-white leading-snug break-words">{al.client}</div>
                <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400 leading-snug break-words">{al.meta}</div>
              </div>
              <span
                className={`text-[10px] font-semibold shrink-0 ${
                  al.isDanger ? 'text-[#EF4444]' : 'text-[#D97706] dark:text-amber-400'
                }`}
              >
                {al.tag}
              </span>
            </div>
          ))}
          {combinedAlerts.length === 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#10B981]/10 text-[#047857] dark:text-[#34D399] text-[11px] font-medium">
              <span>No pending waivers or unconfirmed 48h slots</span>
              <span className="tabular-nums font-semibold">Clear</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 19. GOOGLE REPUTATION (5-Star Rating Distribution Mini-Bars — Real starDistribution)
  // ───────────────────────────────────────────────────────────────────────────
  if (definition.id === 'salon_google_reputation') {
    const ratingNum = parseFloat(String(d.rating || '0')) || 0;
    const reviewCount = Number(d.reviewCount || 0);
    const direct5 = Number(d.directFiveStar || 0);
    const intercepted = String(d.interceptedCount || '0');
    const starDist: StarDistDatum[] | undefined = Array.isArray(d.starDistribution) ? d.starDistribution : undefined;

    const repCardDark = !isDarkMode;
    return (
      <div className={`relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 ${repCardDark ? 'text-white' : 'text-[#141514]'}`}>
        <BentoHeader
          title="Google Reputation"
          icon={<Star className="w-3.5 h-3.5 fill-current" />}
          iconBgClass="bg-[#95F29B] text-[#141514]"
          titleClassName={repCardDark ? 'text-white' : 'text-[#141514]'}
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
                    className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                      repCardDark
                        ? 'bg-white/10 text-white hover:bg-white/18'
                        : 'bg-[#141514]/8 text-[#141514] hover:bg-[#141514]/14'
                    }`}
                  >
                    {copiedLink || handlers.copiedReviewLink ? (
                      <Check className="w-3 h-3 text-[#10B981]" />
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
                    className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center cursor-pointer ${
                      repCardDark
                        ? 'bg-white/10 text-white hover:bg-white/18'
                        : 'bg-[#141514]/8 text-[#141514] hover:bg-[#141514]/14'
                    }`}
                    aria-label="Configure Google profile"
                  >
                    <Settings className="w-3 h-3" />
                  </button>
                )}
              </div>
            ) : (
              <DeltaChip text={`${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}`} dotTone="emerald" isDarkMode={repCardDark} />
            )
          }
        />

        <div className="flex flex-col @[250px]:flex-row @[250px]:items-center justify-between gap-2 @[250px]:gap-3 flex-1 min-h-0">
          <div className="shrink-0 flex @[250px]:flex-col items-baseline @[250px]:items-start justify-between gap-2 @[250px]:gap-0 @[250px]:space-y-1.5">
            <div className="flex items-baseline gap-1">
              <span className={`text-[24px] @[250px]:text-[28px] font-bold tabular-nums tracking-[-0.03em] leading-none ${repCardDark ? 'text-white' : 'text-[#141514]'}`}>
                {ratingNum.toFixed(1)}
              </span>
              <span className={`text-[11px] font-semibold ${repCardDark ? 'text-[#95F29B]' : 'text-[#059669]'}`}>/ 5.0</span>
            </div>
            <div className={`flex @[250px]:flex-col gap-2 @[250px]:gap-0.5 text-[10px] tabular-nums leading-snug ${repCardDark ? 'text-white/70' : 'text-[#5A5E5A]'}`}>
              <div><strong className={repCardDark ? 'text-[#95F29B]' : 'text-[#059669]'}>{direct5}</strong> direct 5★</div>
              <div><strong className={repCardDark ? 'text-[#A799FF]' : 'text-[#6D28D9]'}>{intercepted}</strong> recovered</div>
            </div>
          </div>

          <div className="w-full @[250px]:w-auto @[250px]:flex-1 min-w-0">
            <FiveStarDistributionBars
              distribution={starDist}
              rating={ratingNum}
              isDarkMode={repCardDark}
            />
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 20. CROSS-BRANCH SALON FOOTFALL (Zero-Baseline Horizontal Ranked Bars)
  // ───────────────────────────────────────────────────────────────────────────
  const outlets: Array<{ name: string; bookings?: number; occupancy?: string; revenue?: number }> =
    Array.isArray(d.outlets) ? d.outlets : [];
  const outletCountNum = Number(d.outletCount || outlets.length || 1);
  const outletItems: HorizontalRankedItem[] = outlets.slice(0, 5).map((o, idx) => {
    const bCount = Number(o.bookings || 0);
    return {
      id: `${o.name}-${idx}`,
      label: o.name,
      sublabel: `${bCount} ${bCount === 1 ? 'booking' : 'bookings'} · ${o.occupancy || '0%'} occ`,
      initials: getInitials(o.name),
      value: Number(o.revenue || 0),
      valueText: fmtCompactInr(Number(o.revenue || 0)),
      tone: idx === 0 ? 'charcoal' : idx === 1 ? 'mint' : 'lavender'
    };
  });

  return (
    <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
      <BentoHeader
        title="Multi-Branch Yield Benchmark"
        right={
          <DeltaChip
            text={`${outletCountNum} ${outletCountNum === 1 ? 'outlet' : 'outlets'}`}
            dotTone="charcoal"
            isDarkMode={isDarkMode}
          />
        }
      />
      <HorizontalRankedBars
        items={outletItems}
        compact={isMd}
        emptyMessage="No multi-branch telemetry recorded yet."
        isDarkMode={isDarkMode}
      />
    </div>
  );
};

export const SalonBentoCardContent = memo(SalonBentoCardContentInner);
