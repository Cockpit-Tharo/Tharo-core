'use client';

import React, { memo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hotel,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Utensils
} from 'lucide-react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import type { WidgetInteractionHandlers } from './WidgetCardContent';
import weddingBentoStyles from './WeddingBento.module.css';
import {
  DonutSliceDatum,
  HeroMultiSegmentRing,
  ProportionalPillTrack,
  ProportionalSegment,
  SalonChartTone,
  SegmentedSpeedometerGauge,
  SpotlightChartPoint,
  SpotlightInteractiveBars
} from './SalonBentoCharts';

const WEDDING_TONE_GRADIENTS: Record<
  SalonChartTone,
  { solid: string; start: string; end: string }
> = {
  charcoal: { solid: '#334155', start: '#64748b', end: '#1e293b' },
  mint: { solid: '#10b981', start: '#6ee7b7', end: '#059669' },
  lavender: { solid: '#8b5cf6', start: '#c4b5fd', end: '#6d28d9' },
  emerald: { solid: '#059669', start: '#34d399', end: '#047857' },
  neutral: { solid: '#94a3b8', start: '#cbd5e1', end: '#64748b' },
  pink: { solid: '#ec4899', start: '#f472b6', end: '#db2777' },
  indigo: { solid: '#6366f1', start: '#818cf8', end: '#4f46e5' },
  terracotta: { solid: '#ea580c', start: '#fb923c', end: '#c2410c' },
  teal: { solid: '#0d9488', start: '#2dd4bf', end: '#0f766e' },
  blue: { solid: '#2563eb', start: '#60a5fa', end: '#1d4ed8' },
  purple: { solid: '#7c3aed', start: '#a78bfa', end: '#6d28d9' },
  amber: { solid: '#d97706', start: '#fbbf24', end: '#b45309' },
  coral: { solid: '#e11d48', start: '#fb7185', end: '#be123c' },
  sky: { solid: '#0284c7', start: '#38bdf8', end: '#0369a1' },
  slate: { solid: '#64748b', start: '#94a3b8', end: '#475569' },
};

const WeddingConcentricRings: React.FC<{
  rings: Array<{ label: string; count: number; pct: number; tone: SalonChartTone }>;
  sizePx: number;
  compact?: boolean;
  isDarkMode?: boolean;
}> = ({ rings, sizePx, compact = false, isDarkMode = false }) => {
  const strokeW = compact ? 6 : 8;
  const gap = compact ? 3 : 4;
  const center = sizePx / 2;
  const outerR = center - strokeW / 2 - 2;
  const trackStroke = isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';

  return (
    <div className="flex items-center gap-3 w-full min-w-0">
      <svg
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${sizePx} ${sizePx}`}
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        {rings.map((ring, idx) => {
          const r = Math.max(8, outerR - idx * (strokeW + gap));
          const circ = 2 * Math.PI * r;
          const clampedPct = Math.max(0, Math.min(100, ring.pct));
          const dashLen = (clampedPct / 100) * circ;
          const color = WEDDING_TONE_GRADIENTS[ring.tone].solid;
          return (
            <g key={ring.label}>
              <circle
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke={trackStroke}
                strokeWidth={strokeW}
              />
              {clampedPct > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={r}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  strokeDasharray={`${dashLen} ${circ}`}
                  transform={`rotate(-90 ${center} ${center})`}
                />
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex-1 min-w-0 space-y-1.5">
        {rings.map((ring) => (
          <div key={ring.label} className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: WEDDING_TONE_GRADIENTS[ring.tone].solid }}
              />
              <span className="text-slate-700 dark:text-zinc-200 font-medium truncate">
                {ring.label}
              </span>
            </span>
            <span className="font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
              {ring.count} ({ring.pct}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface WeddingBarDatum {
  label: string;
  value: number;
  valueLabel: string;
  tone?: SalonChartTone;
  badge?: string;
}

const WeddingCompactBarChart: React.FC<{
  bars: WeddingBarDatum[];
  defaultTone: SalonChartTone;
  insightText?: string;
  compact?: boolean;
  isDarkMode?: boolean;
}> = ({ bars, defaultTone, insightText, compact = false, isDarkMode = false }) => {
  const maxVal = Math.max(1, ...bars.map((b) => b.value));
  const barAreaH = compact ? 54 : 84;

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 w-full">
      <div className="grid gap-1.5 items-end w-full pt-1" style={{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }}>
        {bars.map((bar) => {
          const tone = bar.tone || defaultTone;
          const tonePalette = WEDDING_TONE_GRADIENTS[tone];
          const heightPx = bar.value <= 0 ? 4 : Math.max(10, Math.round((bar.value / maxVal) * barAreaH));
          return (
            <div key={bar.label} className="flex flex-col items-center gap-1 min-w-0">
              <span className="text-[10.5px] font-bold tabular-nums text-slate-700 dark:text-zinc-200 leading-none truncate max-w-full">
                {bar.badge || bar.valueLabel}
              </span>
              <div
                className="w-full flex items-end justify-center rounded-lg px-0.5"
                style={{
                  height: `${barAreaH}px`,
                  backgroundColor: isDarkMode ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.035)',
                }}
              >
                <div
                  className="w-full max-w-[26px] rounded-t-md rounded-b-sm transition-all duration-300"
                  style={{
                    height: `${heightPx}px`,
                    background:
                      bar.value <= 0
                        ? isDarkMode
                          ? 'rgba(255,255,255,0.16)'
                          : 'rgba(148,163,184,0.35)'
                        : `linear-gradient(180deg, ${tonePalette.start} 0%, ${tonePalette.end} 100%)`,
                  }}
                />
              </div>
              <span
                className="text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 leading-tight text-center truncate w-full"
                title={bar.label}
              >
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>
      {insightText && (
        <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate leading-tight">
          {insightText}
        </p>
      )}
    </div>
  );
};

function shortCeremonyLabel(title: string, phaseKey?: string): string {
  const phaseMap: Record<string, string> = {
    haldi: 'Haldi',
    mehendi: 'Mehendi',
    sangeet: 'Sangeet',
    pheras: 'Pheras',
    reception: 'Reception',
    nikah: 'Nikah',
    anand_karaj: 'Anand',
    roka: 'Roka',
  };
  if (phaseKey && phaseMap[phaseKey]) return phaseMap[phaseKey];
  const cleaned = String(title || 'Event').replace(/[,&]+/g, ' ').trim();
  const keywords = ['Pithi', 'Haldi', 'Mehendi', 'Sangeet', 'Baraat', 'Pheras', 'Reception', 'Nikah', 'Cocktail', 'Brunch'];
  const hit = keywords.find((kw) => cleaned.toLowerCase().includes(kw.toLowerCase()));
  if (hit) return hit;
  return cleaned.split(/\s+/)[0].slice(0, 9);
}

type AnyRecord = Record<string, any>;

export interface WeddingBentoProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  data: unknown;
  handlers?: WidgetInteractionHandlers;
  isDarkMode?: boolean;
  isPreview?: boolean;
}

function resolveWeddingSpotlightThemeClass(theme?: string): string {
  switch (theme) {
    case 'rose':
      return weddingBentoStyles.spotlightRose;
    case 'purple':
      return weddingBentoStyles.spotlightPurple;
    case 'teal':
    case 'emerald':
      return weddingBentoStyles.spotlightTeal;
    default:
      return weddingBentoStyles.spotlightBlue;
  }
}

function resolveWeddingBentoTintClass(widgetId: string): string {
  switch (widgetId) {
    case 'wedding_confirmed_guests':
    case 'wedding_catering_dietary':
    case 'wedding_whatsapp_delivery_health':
      return weddingBentoStyles.bentoTintTeal;
    case 'wedding_room_readiness':
    case 'wedding_id_and_tickets_tracker':
      return weddingBentoStyles.bentoTintBlue;
    case 'wedding_ceremony_pulse':
      return weddingBentoStyles.bentoTintIndigo;
    case 'wedding_reply_triage':
    case 'wedding_host_approvals':
    case 'wedding_moments_and_table_qr':
      return weddingBentoStyles.bentoTintAmber;
    case 'wedding_pickup_batches':
    case 'wedding_ground_crew_roster':
      return weddingBentoStyles.bentoTintSky;
    default:
      return weddingBentoStyles.bentoTintNeutral;
  }
}

/**
 * Resolves the isolated 60fps macOS 26 Tahoe Liquid Glass + Bento tonal wash surface class for Wedding OS widgets.
 */
export function getWeddingWidgetSurfaceClass(
  widgetId: string,
  _size: WidgetSize,
  data: unknown,
  isDarkMode: boolean
): string {
  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;

  if (widgetId === 'wedding_readiness_radar') {
    const slides = Array.isArray(d.slides) ? d.slides : [];
    const firstTheme = slides[0]?.theme || 'teal';
    return `${weddingBentoStyles.weddingBentoSurface} ${resolveWeddingSpotlightThemeClass(firstTheme)}`;
  }

  return `${weddingBentoStyles.weddingBentoSurface} ${isDarkMode ? weddingBentoStyles.matteDark : weddingBentoStyles.matteLight} ${resolveWeddingBentoTintClass(widgetId)}`;
}

const DeltaChip: React.FC<{
  text: string;
  dotTone?: SalonChartTone;
}> = ({ text, dotTone = 'slate' }) => {
  const dotColor = WEDDING_TONE_GRADIENTS[dotTone].solid;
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

const WeddingBentoCardContentInner: React.FC<WeddingBentoProps> = ({
  definition,
  size,
  data,
  handlers,
  isDarkMode = false,
  isPreview = false
}) => {
  const [spotlightIdx, setSpotlightIdx] = useState<number>(0);
  const [hoveredRsvpSlice, setHoveredRsvpSlice] = useState<DonutSliceDatum | null>(null);

  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const innerTile = isDarkMode ? weddingBentoStyles.innerTileDark : weddingBentoStyles.innerTileLight;
  const isSm = size === 'sm';
  const isMd = size === 'md';
  const isLgOrXl = size === 'lg' || size === 'xl';

  const items: Array<{ name?: string; category?: string; status?: string; time?: string }> =
    Array.isArray(d.items) ? d.items : [];

  const jumpTo = (subTab: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!isPreview) {
      handlers?.onNavigateSubTab?.(subTab);
    }
  };

  // 1. READINESS RADAR SPOTLIGHT (Hero Multi-Slide Bento Card matching Salon Operational Spotlight)
  if (definition.id === 'wedding_readiness_radar') {
    const blockersCount = Number(d.blockersCount ?? items.length ?? 0);
    const defaultSlides: Array<{
      id: string;
      theme?: string;
      tag: string;
      heroValue: string;
      headline: string;
      detail: string;
      chartTitle?: string;
      chartSeries?: SpotlightChartPoint[];
      kpis?: Array<{ label: string; value: string; targetSubTab?: string }>;
      ctaLabel?: string;
      targetSubTab?: string;
    }> =
      Array.isArray(d.slides) && d.slides.length > 0
        ? d.slides
        : [
            {
              id: 'readiness',
              theme: blockersCount > 0 ? 'blue' : 'teal',
              tag: 'Event Readiness',
              heroValue: String(d.formatted || `${blockersCount} Blockers`),
              headline:
                blockersCount > 0
                  ? 'Action summary across rooms, guest messages & host sign-off.'
                  : 'All wedding hospitality items are ready across RSVPs, rooms, and transport.',
              detail: 'Switch slides or click below to open any operational queue.',
              chartTitle: 'Operational Queue Mix',
              chartSeries: [
                {
                  label: 'Need Rooms',
                  value: Number(d.unassignedConfirmed ?? d.unassignedRooms ?? 0),
                  valueLabel: `${Number(d.unassignedConfirmed ?? d.unassignedRooms ?? 0)} fam`
                },
                {
                  label: 'Messages',
                  value: Number(d.pendingTriage ?? 0),
                  valueLabel: `${Number(d.pendingTriage ?? 0)} due`
                },
                {
                  label: 'No RSVP',
                  value: Number(d.unansweredHouseholds ?? 0),
                  valueLabel: `${Number(d.unansweredHouseholds ?? 0)} fam`
                },
                {
                  label: 'Host Sign',
                  value: Number(d.pendingApprovals ?? 0),
                  valueLabel: `${Number(d.pendingApprovals ?? 0)} open`
                }
              ],
              kpis: [
                {
                  label: 'Need Rooms',
                  value: `${Number(d.unassignedConfirmed ?? d.unassignedRooms ?? 0)} (${Number(d.availableRooms ?? 0)} open)`,
                  targetSubTab: 'rooms',
                },
                {
                  label: 'WhatsApp Inbox',
                  value: `${Number(d.pendingTriage ?? 0)} unread`,
                  targetSubTab: 'chats',
                },
                {
                  label: 'Host Sign-Off',
                  value: Number(d.pendingApprovals ?? 0) > 0 ? `${Number(d.pendingApprovals ?? 0)} pending` : 'Clear',
                  targetSubTab: 'theme_design',
                },
              ],
              ctaLabel:
                Number(d.unassignedConfirmed ?? d.unassignedRooms ?? 0) > 0
                  ? 'Assign Rooms'
                  : Number(d.pendingTriage ?? 0) > 0
                  ? 'Open WhatsApp Chats'
                  : Number(d.pendingApprovals ?? 0) > 0
                  ? 'Review Approvals'
                  : 'Open Live Control',
              targetSubTab:
                Number(d.unassignedConfirmed ?? d.unassignedRooms ?? 0) > 0
                  ? 'rooms'
                  : Number(d.pendingTriage ?? 0) > 0
                  ? 'chats'
                  : Number(d.pendingApprovals ?? 0) > 0
                  ? 'theme_design'
                  : 'live_control'
            },
            {
              id: 'hospitality',
              theme: 'purple',
              tag: 'Hospitality Split',
              heroValue: `${Number(d.confirmedPax ?? 0)} ${Number(d.confirmedPax ?? 0) === 1 ? 'Guest' : 'Guests'}`,
              headline: 'Confirmed guest headcount, room allotment progress & crew shuttle dispatches.',
              detail: 'Rooms remain Hidden from Guests until you make them Visible to Guests.',
              chartTitle: 'Guest & Room Progress',
              chartSeries: [
                {
                  label: 'Confirmed',
                  value: Number(d.confirmedHh ?? 0),
                  valueLabel: `${Number(d.confirmedHh ?? 0)} fam`
                },
                {
                  label: 'Pending',
                  value: Number(d.pendingHh ?? 0),
                  valueLabel: `${Number(d.pendingHh ?? 0)} fam`
                },
                {
                  label: 'Published',
                  value: Number(d.publishedRooms ?? 0),
                  valueLabel: `${Number(d.publishedRooms ?? 0)} rms`
                },
                {
                  label: 'Shuttles',
                  value: Number(d.pickupBatchesCount ?? 0),
                  valueLabel: `${Number(d.pickupBatchesCount ?? 0)} runs`
                }
              ],
              kpis: [
                { label: 'Confirmed Families', value: String(d.confirmedHh ?? 0), targetSubTab: 'households' },
                { label: 'Published Rooms', value: String(d.publishedRooms ?? 0), targetSubTab: 'rooms' }
              ],
              ctaLabel: 'Manage Rooms',
              targetSubTab: 'rooms'
            }
          ];

    const safeIdx = spotlightIdx % defaultSlides.length;
    const slide = defaultSlides[safeIdx];
    const themeOverlay = resolveWeddingSpotlightThemeClass(slide.theme);
    const series = Array.isArray(slide.chartSeries) ? slide.chartSeries : [];

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between text-white min-w-0">
        {safeIdx > 0 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[18px] z-0 ${themeOverlay}`}
          />
        )}

        <div className="relative z-10 flex items-center justify-between gap-2 pr-3">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-white/18 border border-white/25">
            {slide.tag}
          </span>
          {defaultSlides.length > 1 && !isPreview && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSpotlightIdx((p) => (p - 1 + defaultSlides.length) % defaultSlides.length)}
                className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Previous wedding insight"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSpotlightIdx((p) => (p + 1) % defaultSlides.length)}
                className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Next wedding insight"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="relative z-10 my-auto space-y-2.5">
          <div className="min-w-0">
            <div className="text-[26px] sm:text-[30px] font-bold tabular-nums tracking-[-0.03em] leading-none">
              {slide.heroValue}
            </div>
            <p className="text-[11.5px] font-semibold leading-snug text-white/95 mt-1.5 line-clamp-2">
              {slide.headline}
            </p>
          </div>

          {!isMd && !isSm && series.length > 0 && (
            <SpotlightInteractiveBars key={slide.id} title={slide.chartTitle || slide.tag} series={series} />
          )}

          {Array.isArray(slide.kpis) && slide.kpis.length > 0 && (
            <div className={slide.kpis.length >= 3 ? 'grid grid-cols-2 min-[380px]:grid-cols-3 gap-1.5 sm:gap-2' : 'grid grid-cols-2 gap-2'}>
              {slide.kpis.slice(0, 3).map((kpi) => (
                <button
                  key={kpi.label}
                  type="button"
                  onClick={(e) => {
                    if (kpi.targetSubTab) jumpTo(kpi.targetSubTab, e);
                  }}
                  className={`min-w-0 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-[13px] text-left transition-colors ${
                    kpi.targetSubTab ? 'cursor-pointer hover:bg-white/22' : ''
                  } ${weddingBentoStyles.spotlightSubTile}`}
                >
                  <div className="text-[11.5px] sm:text-[13.5px] font-bold tabular-nums leading-tight truncate">{kpi.value}</div>
                  <div className="text-[10.5px] text-white/80 truncate mt-0.5">{kpi.label}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
          {!isPreview && handlers?.onNavigateSubTab && slide.targetSubTab ? (
            <button
              type="button"
              onClick={(e) => jumpTo(slide.targetSubTab!, e)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/18 hover:bg-white/28 border border-white/25 transition-colors cursor-pointer"
            >
              <span>{slide.ctaLabel || 'Inspect'}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          ) : (
            <span className="text-[10px] text-white/75">Wedding Overview</span>
          )}

          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
            {defaultSlides.map((sl, i) => (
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

  // 2. CONFIRMED GUESTS & RSVP RING (Hero Multi-Segment Ring matching Salon Service Mix)
  if (definition.id === 'wedding_confirmed_guests') {
    const rsvpPct = Number(d.percentage ?? 0);
    const confirmedHh = Number(d.confirmedHh ?? 0);
    const partialHh = Number(d.partialHh ?? 0);
    const maybeHh = Number(d.maybeHh ?? 0);
    const pendingHh = Number(d.pendingHh ?? 0);
    const declinedHh = Number(d.declinedHh ?? 0);
    const rawTotalHh = confirmedHh + partialHh + maybeHh + pendingHh + declinedHh;

    const allCohortRows: Array<{ id: string; name: string; count: number; tone: SalonChartTone }> = [
      { id: 'confirmed', name: 'Confirmed', count: confirmedHh, tone: 'teal' },
      { id: 'partial', name: 'Partial', count: partialHh, tone: 'blue' },
      { id: 'maybe', name: 'Maybe', count: maybeHh, tone: 'sky' },
      { id: 'pending', name: 'Pending RSVP', count: pendingHh, tone: 'amber' },
      { id: 'declined', name: 'Declined', count: declinedHh, tone: 'coral' },
    ];
    const cohortRows = allCohortRows.filter((row) => row.count > 0);

    let assignedPct = 0;
    const slices: DonutSliceDatum[] =
      rawTotalHh > 0
        ? cohortRows.map((row, idx) => {
            const pct =
              idx === cohortRows.length - 1
                ? Math.max(1, 100 - assignedPct)
                : Math.max(1, Math.round((row.count / rawTotalHh) * 100));
            assignedPct += pct;
            return {
              id: row.id,
              name: row.name,
              pctRevenue: pct,
              tone: row.tone,
              valueLabel: `${row.count} ${row.count === 1 ? 'family' : 'families'}`,
            };
          })
        : [];

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('households', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('households');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="Confirmed Guests" right={<DeltaChip text={String(d.change || `${rsvpPct}%`)} dotTone="teal" />} />
          <div className="flex items-center justify-between gap-2 my-auto">
            <div className="min-w-0">
              <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                {String(d.formatted || '0 Guests')}
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1.5">
                {rawTotalHh > 0
                  ? `${confirmedHh + partialHh} of ${rawTotalHh} ${rawTotalHh === 1 ? 'household' : 'households'} attending`
                  : 'No households added yet'}
              </p>
            </div>
            <HeroMultiSegmentRing
              slices={slices}
              centerPrimary={`${rsvpPct}%`}
              sizePx={72}
              strokeWidth={8}
              isDarkMode={isDarkMode}
            />
          </div>
          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">{String(d.status || 'RSVP Sync')}</span>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Confirmed Guests & RSVP Pulse"
          right={<DeltaChip text={String(d.change || `${rsvpPct}% confirmed`)} dotTone="teal" />}
        />

        <div className={`flex ${isLgOrXl ? 'flex-col sm:flex-row' : 'flex-row'} items-center gap-2.5 sm:gap-3 flex-1 min-h-0`}>
          <HeroMultiSegmentRing
            slices={slices}
            centerPrimary={hoveredRsvpSlice ? `${hoveredRsvpSlice.pctRevenue}%` : String(d.formatted || '0 Guests')}
            centerSub={hoveredRsvpSlice ? hoveredRsvpSlice.name : `${rsvpPct}% RSVP`}
            sizePx={isMd ? 92 : 128}
            strokeWidth={isMd ? 10 : 12}
            isDarkMode={isDarkMode}
            onHoverSlice={setHoveredRsvpSlice}
          />

          <div className="flex-1 w-full min-w-0 space-y-1.5">
            {slices.length > 0 ? (
              slices.map((sl) => (
                <div
                  key={sl.id}
                  onMouseEnter={() => setHoveredRsvpSlice(sl)}
                  onMouseLeave={() => setHoveredRsvpSlice(null)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[11px] cursor-pointer transition-colors ${innerTile}`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: WEDDING_TONE_GRADIENTS[sl.tone || 'teal'].solid }}
                    />
                    <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-200 truncate">
                      {sl.name}
                    </span>
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-slate-950 dark:text-white shrink-0">
                    {sl.valueLabel}
                  </span>
                </div>
              ))
            ) : (
              <div className={`px-3 py-2 rounded-[11px] text-[11px] text-slate-500 dark:text-zinc-400 ${innerTile}`}>
                Import or add households to start tracking live RSVPs.
              </div>
            )}

            {isLgOrXl && items.length > 0 && (
              <div className="pt-1 space-y-1">
                {items.slice(0, 2).map((row, idx) => (
                  <div
                    key={`${row.name}-${idx}`}
                    className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-zinc-400 px-1"
                  >
                    <span className="truncate font-medium text-slate-700 dark:text-zinc-300">{row.name}</span>
                    <span className="tabular-nums shrink-0">{row.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Users className="w-3 h-3" />
            <span>
              {rawTotalHh} total invited {rawTotalHh === 1 ? 'household' : 'households'}
            </span>
          </span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('households', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Households</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. HOTEL ROOMS & VISIBILITY (Wedding-native unclipped Concentric Radial Rings)
  if (definition.id === 'wedding_room_readiness') {
    const published = Number(d.publishedRooms ?? 0);
    const draftLocked = Number(d.draftRooms ?? 0);
    const available = Number(d.availableRooms ?? 0);
    const maintenance = Number(d.maintenanceRooms ?? 0);
    const rawTotalRooms =
      typeof d.totalRooms === 'number'
        ? Number(d.totalRooms)
        : published + draftLocked + available + maintenance;
    const roomPct =
      rawTotalRooms > 0
        ? Number(d.percentage ?? Math.round(((published + draftLocked) / rawTotalRooms) * 100))
        : 0;

    const rings = [
      {
        label: 'Visible to Guests',
        count: published,
        pct: rawTotalRooms > 0 ? Math.round((published / rawTotalRooms) * 100) : 0,
        tone: 'teal' as SalonChartTone,
      },
      {
        label: 'Hidden from Guests',
        count: draftLocked,
        pct: rawTotalRooms > 0 ? Math.round((draftLocked / rawTotalRooms) * 100) : 0,
        tone: 'blue' as SalonChartTone,
      },
      {
        label: 'Open Rooms',
        count: available,
        pct: rawTotalRooms > 0 ? Math.round((available / rawTotalRooms) * 100) : 0,
        tone: 'amber' as SalonChartTone,
      },
    ];

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('rooms', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('rooms');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="Room Readiness" right={<DeltaChip text={`${roomPct}%`} dotTone="blue" />} />
          <div className="my-auto flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                {String(d.formatted || `${published + draftLocked}/${rawTotalRooms}`)}
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
                {rawTotalRooms > 0
                  ? `${published} visible · ${draftLocked} hidden · ${available} open`
                  : 'No hotel rooms added yet'}
              </p>
            </div>
            <svg width={58} height={58} viewBox="0 0 58 58" className="shrink-0" aria-hidden="true">
              {rings.map((ring, idx) => {
                const r = 24 - idx * 7;
                const circ = 2 * Math.PI * r;
                const dash = (Math.max(0, Math.min(100, ring.pct)) / 100) * circ;
                return (
                  <g key={ring.label}>
                    <circle
                      cx={29}
                      cy={29}
                      r={r}
                      fill="none"
                      stroke={isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}
                      strokeWidth={5}
                    />
                    {ring.pct > 0 && (
                      <circle
                        cx={29}
                        cy={29}
                        r={r}
                        fill="none"
                        stroke={WEDDING_TONE_GRADIENTS[ring.tone].solid}
                        strokeWidth={5}
                        strokeLinecap="round"
                        strokeDasharray={`${dash} ${circ}`}
                        transform="rotate(-90 29 29)"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {rawTotalRooms > 0
              ? `${available} open ${available === 1 ? 'room' : 'rooms'} ready to assign`
              : 'Add rooms in Room Matrix'}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Rooms & Keys"
          right={<DeltaChip text={String(d.formatted || `${roomPct}% allotted`)} dotTone="blue" />}
        />
        <div className="flex-1 min-h-0 flex items-center">
          <WeddingConcentricRings
            rings={rings}
            sizePx={isMd ? 88 : 124}
            compact={isMd}
            isDarkMode={isDarkMode}
          />
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="truncate">
            {published} visible · {draftLocked} hidden · {available} open
            {maintenance > 0 ? ` · ${maintenance} maintenance` : ''}
          </span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('rooms', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>Room Matrix</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4. WHATSAPP INBOX (Unclipped Wedding Bar Chart — deduplicated unread count)
  if (definition.id === 'wedding_reply_triage') {
    const audio = Number(d.audioReplies ?? 0);
    const text = Number(d.textReplies ?? 0);
    const followUp = Number(d.followUps ?? 0);
    const unlinked = Number(d.unlinkedNums ?? 0);
    const noReply = Number(d.noReplyCount ?? 0);
    const totalPending =
      typeof d.totalPending === 'number'
        ? Number(d.totalPending)
        : audio + text + unlinked;

    const bars: WeddingBarDatum[] = [
      { label: 'Text', value: text, valueLabel: `${text}`, tone: 'amber' },
      { label: 'Voice', value: audio, valueLabel: `${audio}`, tone: 'purple' },
      { label: 'Follow', value: followUp, valueLabel: `${followUp}`, tone: 'blue' },
      { label: 'Unlinked', value: unlinked, valueLabel: `${unlinked}`, tone: 'coral' },
      { label: 'Waiting', value: noReply, valueLabel: `${noReply}`, tone: 'slate' }
    ];

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('chats', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('chats');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="WhatsApp Inbox" right={<DeltaChip text="Chats" dotTone="amber" />} />
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {totalPending > 0 ? `${totalPending} Unread` : 'All Caught Up'}
            </span>
            <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
              {audio > 0 ? `${audio} voice` : `${text} text`}
            </span>
          </div>
          {items.length > 0 ? (
            <div className="space-y-1 min-w-0">
              {items.slice(0, 2).map((msg, idx) => (
                <div key={`${msg.name}-${idx}`} className={`px-2 py-1 rounded-lg flex items-center justify-between gap-2 ${innerTile}`}>
                  <span className="text-[10.5px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                    {msg.name}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 truncate shrink-0 max-w-[96px]">
                    {msg.status === 'Voice' ? 'Voice note' : msg.category}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
              {text} text · {audio} voice{unlinked > 0 ? ` · ${unlinked} unlinked` : ''} · {noReply} awaiting RSVP
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="WhatsApp Inbox"
          right={<DeltaChip text={totalPending > 0 ? `${totalPending} unread` : 'Caught up'} dotTone={totalPending > 0 ? 'amber' : 'teal'} />}
        />
        <WeddingCompactBarChart
          bars={bars}
          defaultTone="amber"
          compact={isMd}
          insightText={`Open Chats to review voice & text replies · ${noReply} ${noReply === 1 ? 'family' : 'families'} awaiting RSVP`}
          isDarkMode={isDarkMode}
        />
        {!isPreview && handlers?.onNavigateSubTab && (
          <div className="flex justify-end text-[10.5px]">
            <button
              type="button"
              onClick={(e) => jumpTo('chats', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Open WhatsApp Chats</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // 5. CEREMONY PULSE (Unclipped Timeline + Accurate Real State Mapping)
  if (definition.id === 'wedding_ceremony_pulse') {
    const ceremonyBars: WeddingBarDatum[] = items.slice(0, 5).map((c: any, idx: number) => {
      const st = String(c.status || 'scheduled').toLowerCase();
      const isLive = st === 'live';
      const isDelayed = st === 'delayed';
      const isDone = st === 'completed' || st === 'ended';
      const isPre = st === 'pre_event';
      return {
        label: shortCeremonyLabel(String(c.name || `Event ${idx + 1}`), c.phaseKey),
        value: isLive ? 100 : isDelayed ? 82 : isPre ? 74 : isDone ? 45 : 62,
        valueLabel: isLive ? 'LIVE' : isDelayed ? String(c.time || 'Delay') : String(c.time || 'Time TBD'),
        badge: isLive ? 'LIVE' : isDelayed ? String(c.time || 'Delay') : undefined,
        tone: isLive ? 'teal' : isDelayed ? 'amber' : isDone ? 'slate' : 'purple',
      };
    });

    if (isSm) {
      const nextTime = String(d.nextTime || items[0]?.time || '');
      const isLiveNow = Boolean(d.isLiveNow);
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('ceremonies', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('ceremonies');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader
            title="Ceremony Pulse"
            right={
              <DeltaChip
                text={isLiveNow ? 'Live' : String(d.status || `${items.length} ${items.length === 1 ? 'ceremony' : 'ceremonies'}`)}
                dotTone={isLiveNow ? 'teal' : 'purple'}
              />
            }
          />
          <div className="my-auto space-y-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[17px] font-bold tracking-[-0.02em] text-slate-950 dark:text-white leading-snug line-clamp-2">
                {items.length > 0 ? String(d.formatted || `${items.length} Events`) : 'No Ceremonies Yet'}
              </span>
              <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            </div>
            {items.length > 0 && nextTime && (
              <div className="text-[11px] font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                {isLiveNow ? 'Happening now' : `Next · ${nextTime}`}
              </div>
            )}
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {items.length > 0
              ? String(d.upcomingNext || items[0]?.name || 'Manage run of show')
              : 'Add ceremonies in Ceremonies & Timetable'}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Ceremony & Venue Pulse"
          right={
            <DeltaChip
              text={String(d.status || `${items.length} ${items.length === 1 ? 'ceremony' : 'ceremonies'}`)}
              dotTone="purple"
            />
          }
        />
        {ceremonyBars.length > 0 ? (
          <WeddingCompactBarChart
            bars={ceremonyBars}
            defaultTone="purple"
            compact={isMd}
            insightText={`Next up: ${String(d.formatted || items[0]?.name || 'All ceremonies synced')}${d.upcomingNext ? ` · ${String(d.upcomingNext)}` : ''}`}
            isDarkMode={isDarkMode}
          />
        ) : (
          <div className={`flex-1 flex flex-col items-center justify-center text-center px-3 py-3 rounded-xl gap-1.5 ${innerTile}`}>
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">No ceremonies scheduled yet</p>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              Add your wedding run-of-show to track live timing &amp; backup venues.
            </p>
            {!isPreview && handlers?.onNavigateSubTab && (
              <button
                type="button"
                onClick={(e) => jumpTo('ceremonies', e)}
                className="mt-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>Add Ceremony</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // 6. CATERING & DIETARY PLATES (Dynamic Proportional Pill Track matching Salon Tender Split)
  if (definition.id === 'wedding_catering_dietary') {
    const dynamicEntries: Array<{ label: string; count: number }> =
      Array.isArray(d.dietaryEntries) && d.dietaryEntries.length > 0
        ? d.dietaryEntries
        : [
            { label: 'Vegetarian', count: Number(d.vegPlates ?? 0) },
            { label: 'Jain', count: Number(d.jainPlates ?? 0) },
            { label: 'Non-Vegetarian', count: Number(d.nonVegPlates ?? 0) },
          ].filter((row) => row.count > 0);

    const rawTotalPlates = dynamicEntries.reduce((sum, e) => sum + Number(e.count || 0), 0);
    const toneCycle: SalonChartTone[] = ['teal', 'amber', 'blue', 'purple', 'sky'];
    const displayEntries =
      dynamicEntries.length > 4
        ? [
            ...dynamicEntries.slice(0, 3),
            {
              label: 'Other',
              count: dynamicEntries.slice(3).reduce((s, e) => s + Number(e.count || 0), 0),
            },
          ]
        : dynamicEntries;

    const segments: ProportionalSegment[] =
      rawTotalPlates > 0
        ? displayEntries.map((entry, idx) => ({
            label: entry.label,
            valueLabel: `${entry.count} ${entry.count === 1 ? 'plate' : 'plates'}`,
            pct: Math.round((entry.count / rawTotalPlates) * 100),
            tone: toneCycle[idx % toneCycle.length],
          }))
        : [];

    const chauviharCount = Number(d.chauviharCount ?? 0);
    const maybePax = Number(d.maybePax ?? 0);
    const kidsCount = Number(d.kidsCount ?? 0);
    const formattedPlates = String(
      d.formatted || `${rawTotalPlates} ${rawTotalPlates === 1 ? 'Plate' : 'Plates'}`
    );

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('ceremonies', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('ceremonies');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="Catering Counts" right={<DeltaChip text="Kitchen" dotTone="teal" />} />
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {formattedPlates}
            </span>
            <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="space-y-1.5 min-w-0">
            {segments.length > 0 ? (
              <ProportionalPillTrack segments={segments} showLegendRows={false} compact isDarkMode={isDarkMode} />
            ) : (
              <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10" />
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 tabular-nums">
              {dynamicEntries.length > 0 ? (
                dynamicEntries.slice(0, 3).map((e) => (
                  <span key={e.label} className="whitespace-nowrap">
                    <strong className="text-slate-900 dark:text-white">{e.count}</strong> {e.label.split(' ')[0]}
                  </span>
                ))
              ) : (
                <span className="text-slate-500 dark:text-zinc-400">Awaiting confirmed RSVPs</span>
              )}
              {(kidsCount > 0 || maybePax > 0) && (
                <span className="text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                  · {kidsCount} kids{maybePax > 0 ? ` · ${maybePax} maybe` : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Catering & Dietary Plates"
          right={<DeltaChip text={formattedPlates} dotTone="teal" />}
        />
        <div className="my-auto">
          {segments.length > 0 ? (
            <ProportionalPillTrack segments={segments} showLegendRows compact={isMd} isDarkMode={isDarkMode} />
          ) : (
            <div className={`px-3 py-2.5 rounded-[11px] space-y-1.5 ${innerTile}`}>
              <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10" />
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                No confirmed plates yet — dietary shares update live as guests RSVP.
              </p>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="truncate tabular-nums">
            {[
              chauviharCount > 0 ? `${chauviharCount} Chauvihar` : null,
              kidsCount > 0 ? `${kidsCount} kids` : null,
              maybePax > 0 ? `${maybePax} maybe` : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Synced to planner dietary configuration'}
          </span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('households', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Export Kitchen</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 7. PICKUP BATCHES & CREW DISPATCH
  if (definition.id === 'wedding_pickup_batches') {
    const activePasses = Number(d.activePasses ?? 0);
    const batchesCount = Number(d.batchesCount ?? items.length ?? 0);
    const completedBatches = Number(d.completedBatches ?? 0);
    const dispatchScore =
      batchesCount > 0 ? Math.round((completedBatches / batchesCount) * 100) : 0;

    if (isSm) {
      const readyQueue = Number(d.readyToClusterCount ?? 0);
      const nextArrivalLabel = String(d.nextArrivalLabel || '');
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('pickups', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('pickups');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader
            title="Pickup Dispatch"
            right={
              <DeltaChip
                text={readyQueue > 0 ? `${readyQueue} waiting` : `${activePasses} crew`}
                dotTone={readyQueue > 0 ? 'amber' : 'sky'}
              />
            }
          />
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${batchesCount} ${batchesCount === 1 ? 'Vehicle' : 'Vehicles'}`)}
            </span>
            <Car className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 truncate tabular-nums">
              {nextArrivalLabel
                ? `Next · ${nextArrivalLabel}`
                : items[0]?.name || 'No airport runs scheduled'}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
              {completedBatches}/{batchesCount} completed · {activePasses} crew {activePasses === 1 ? 'pass' : 'passes'}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Airport Pickups & Crew PWA"
          right={<DeltaChip text={`${activePasses} active ${activePasses === 1 ? 'pass' : 'passes'}`} dotTone="sky" />}
        />

        <div className="flex items-center justify-between gap-2.5 sm:gap-3 flex-1 min-h-0">
          <SegmentedSpeedometerGauge
            score={dispatchScore}
            label={`${batchesCount} Fleet ${batchesCount === 1 ? 'Run' : 'Runs'}`}
            sizePx={isMd ? 104 : 136}
            isDarkMode={isDarkMode}
          />
          <div className="flex-1 min-w-0 space-y-1.5">
            {items.length > 0 ? (
              items.slice(0, isLgOrXl ? 3 : 2).map((b, idx) => (
                <div key={`${b.name}-${idx}`} className={`px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                      {b.name}
                    </span>
                    <span className="text-[10px] font-medium tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
                      {b.status}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                    {b.category} {b.time ? `· ${b.time}` : ''}
                  </div>
                </div>
              ))
            ) : (
              <div className={`px-3 py-2.5 rounded-[11px] text-[11px] text-slate-500 dark:text-zinc-400 ${innerTile}`}>
                Create batches and issue 72h PIN passes for airport &amp; railway greeters.
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span>Synced with Crew PWA live status</span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('pickups', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Open Dispatch</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 8. GUEST ID PROOFS & TRAVEL TICKETS TRACKER
  if (definition.id === 'wedding_id_and_tickets_tracker') {
    const idUploaded = Number(d.idUploaded ?? 0);
    const idMissing = Number(d.idMissing ?? 0);
    const outstationMembers = Number(d.outstationMembers ?? 0);
    const ticketsUploaded = Number(d.ticketsUploaded ?? 0);
    const ticketsPending = Number(d.ticketsPending ?? 0);
    const idPct = outstationMembers > 0 ? Math.round((idUploaded / outstationMembers) * 100) : 100;

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('households', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('households');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="ID Proofs & Tickets" right={<DeltaChip text={`${idPct}%`} dotTone={idMissing > 0 ? 'amber' : 'teal'} />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${idUploaded} / ${outstationMembers} IDs`)}
            </span>
            <Ticket className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {ticketsUploaded} ticket{ticketsUploaded === 1 ? '' : 's'} uploaded · {idMissing} ID{idMissing === 1 ? '' : 's'} pending
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Guest ID Proof & Ticket Vault"
          right={<DeltaChip text={idMissing > 0 ? `${idMissing} IDs due` : 'All IDs Verified'} dotTone={idMissing > 0 ? 'amber' : 'teal'} />}
        />
        <div className="grid grid-cols-2 gap-2 flex-1 min-h-0 items-center">
          <div className={`px-3 py-2.5 rounded-[11px] space-y-1 ${innerTile}`}>
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">Guest ID Proofs</div>
            <div className="text-[20px] font-bold tabular-nums text-slate-950 dark:text-white leading-tight">
              {idUploaded} / {outstationMembers}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
              {idMissing} missing outstation ID{idMissing === 1 ? '' : 's'}
            </div>
          </div>
          <div className={`px-3 py-2.5 rounded-[11px] space-y-1 ${innerTile}`}>
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">Travel Tickets</div>
            <div className="text-[20px] font-bold tabular-nums text-slate-950 dark:text-white leading-tight">
              {ticketsUploaded}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
              {ticketsPending} shuttle famil{ticketsPending === 1 ? 'y' : 'ies'} pending
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="truncate">{String(d.status || 'Auto-purged after wedding')}</span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('households', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>Guest Vault</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 9. GROUND CREW & DESK ROSTER
  if (definition.id === 'wedding_ground_crew_roster') {
    const freeCount = Number(d.freeCount ?? 0);
    const busyCount = Number(d.busyCount ?? 0);
    const breakCount = Number(d.breakCount ?? 0);
    const activeCount = Number(d.activeCount ?? freeCount + busyCount + breakCount);
    const waitingArrivals = Number(d.waitingArrivals ?? 0);

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('pickups', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('pickups');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="Ground Crew" right={<DeltaChip text={`${freeCount} free`} dotTone={freeCount > 0 ? 'teal' : 'amber'} />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${activeCount} Active`)}
            </span>
            <Users className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {freeCount} Free · {busyCount} Busy · {breakCount} Break
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Ground Crew & Runner Desks"
          right={<DeltaChip text={waitingArrivals > 0 ? `${waitingArrivals} waiting` : `${activeCount} Active`} dotTone={waitingArrivals > 0 ? 'amber' : 'teal'} />}
        />
        <div className="grid grid-cols-3 gap-1.5 my-auto">
          {[
            { label: 'Free', val: freeCount, toneCls: 'text-teal-700 dark:text-teal-300' },
            { label: 'Busy', val: busyCount, toneCls: 'text-amber-700 dark:text-amber-300' },
            { label: 'On Break', val: breakCount, toneCls: 'text-slate-600 dark:text-zinc-300' },
          ].map((stat) => (
            <div key={stat.label} className={`px-2.5 py-2 rounded-[11px] text-center ${innerTile}`}>
              <div className={`text-[18px] font-bold tabular-nums leading-tight ${stat.toneCls}`}>{stat.val}</div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>
        {items.length > 0 && !isMd && (
          <div className="space-y-1">
            {items.slice(0, 2).map((row, idx) => (
              <div key={`${row.name}-${idx}`} className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
                <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">{row.name}</span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 capitalize shrink-0">{String(row.category || '').replace(/_/g, ' ')}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="truncate tabular-nums">{waitingArrivals} unclustered airport arrival{waitingArrivals === 1 ? '' : 's'}</span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('pickups', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>Crew Passes</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 10. MOMENTS & TABLE QR FEED
  if (definition.id === 'wedding_moments_and_table_qr') {
    const pendingCount = Number(d.pendingCount ?? 0);
    const approvedCount = Number(d.approvedCount ?? 0);
    const hiddenCount = Number(d.hiddenCount ?? 0);
    const tableQrEnabled = d.tableQrEnabled !== false;
    const daysToArchiveLock = Number(d.daysToArchiveLock ?? 45);

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('retention_archive', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('retention_archive');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="Table QR & Moments" right={<DeltaChip text={tableQrEnabled ? 'QR On' : 'Paused'} dotTone={tableQrEnabled ? 'teal' : 'amber'} />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${approvedCount} Approved`)}
            </span>
            <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {pendingCount} pending review · {daysToArchiveLock}d archive
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Moments & Table QR Moderation"
          right={<DeltaChip text={pendingCount > 0 ? `${pendingCount} to review` : 'Queue Clear'} dotTone={pendingCount > 0 ? 'amber' : 'teal'} />}
        />
        <div className="grid grid-cols-3 gap-1.5 my-auto">
          {[
            { label: 'Published', val: approvedCount, toneCls: 'text-teal-700 dark:text-teal-300' },
            { label: 'Pending', val: pendingCount, toneCls: 'text-amber-700 dark:text-amber-300' },
            { label: 'Hidden', val: hiddenCount, toneCls: 'text-slate-600 dark:text-zinc-300' },
          ].map((stat) => (
            <div key={stat.label} className={`px-2.5 py-2 rounded-[11px] text-center ${innerTile}`}>
              <div className={`text-[18px] font-bold tabular-nums leading-tight ${stat.toneCls}`}>{stat.val}</div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="truncate tabular-nums">
            Table QR {tableQrEnabled ? 'Live' : 'Paused'} · {daysToArchiveLock}d retention
          </span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('retention_archive', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>Moderate Feed</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 11. WHATSAPP DELIVERY HEALTH
  if (definition.id === 'wedding_whatsapp_delivery_health') {
    const sentToday = Number(d.sentToday ?? 0);
    const scheduled24h = Number(d.scheduled24h ?? 0);
    const failedCount = Number(d.failedCount ?? 0);
    const optOutCount = Number(d.optOutCount ?? 0);
    const approvedTemplatesCount = Number(d.approvedTemplatesCount ?? 0);

    if (isSm) {
      return (
        <div
          role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
          tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
          onClick={(e) => jumpTo('broadcast', e)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpTo('broadcast');
            }
          }}
          className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
        >
          <BentoHeader title="WhatsApp Health" right={<DeltaChip text={failedCount > 0 ? `${failedCount} fail` : 'Healthy'} dotTone={failedCount > 0 ? 'amber' : 'teal'} />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${sentToday} Sent`)}
            </span>
            <MessageCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {scheduled24h} queued · {optOutCount} opt-outs
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="WhatsApp Dispatch & Delivery Health"
          right={<DeltaChip text={failedCount > 0 ? `${failedCount} Failed` : `${approvedTemplatesCount} Templates`} dotTone={failedCount > 0 ? 'amber' : 'teal'} />}
        />
        <div className="grid grid-cols-3 gap-1.5 my-auto">
          {[
            { label: 'Sent 24h', val: sentToday, toneCls: 'text-teal-700 dark:text-teal-300' },
            { label: 'Scheduled', val: scheduled24h, toneCls: 'text-slate-900 dark:text-white' },
            { label: 'Failed / DND', val: failedCount + optOutCount, toneCls: 'text-amber-700 dark:text-amber-300' },
          ].map((stat) => (
            <div key={stat.label} className={`px-2.5 py-2 rounded-[11px] text-center ${innerTile}`}>
              <div className={`text-[18px] font-bold tabular-nums leading-tight ${stat.toneCls}`}>{stat.val}</div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span className="truncate tabular-nums">
            {optOutCount} opted-out famil{optOutCount === 1 ? 'y' : 'ies'} protected automatically
          </span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('broadcast', e)}
              className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>Broadcasts</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 12. HOST APPROVALS & DESIGN OVERRIDES (Real Gate Percentage Gauge)
  const pendingCount = Number(d.pendingCount ?? items.length ?? 0);
  const totalGates = Math.max(1, Number(d.totalGates ?? 3));
  const approvalScore = Math.max(0, Math.min(100, Math.round(((totalGates - pendingCount) / totalGates) * 100)));

  if (isSm) {
    return (
      <div
        role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
        tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
        onClick={(e) => jumpTo('theme_design', e)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            jumpTo('theme_design');
          }
        }}
        className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
      >
        <BentoHeader title="Host Approvals" right={<DeltaChip text={pendingCount === 0 ? 'Clear' : 'Review'} dotTone={pendingCount === 0 ? 'teal' : 'amber'} />} />
        <div className="my-auto flex items-baseline justify-between gap-2">
          <span className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
            {String(d.formatted || `${pendingCount} Pending`)}
          </span>
          {pendingCount === 0 ? (
            <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
        </div>
        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
          {items[0]?.name || 'Host E-Sign & Design Signoff'}
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
      <BentoHeader
        title="Host Approvals & Design Signoff"
        right={
          <DeltaChip
            text={String(d.formatted || `${pendingCount} pending`)}
            dotTone={pendingCount === 0 ? 'teal' : 'amber'}
          />
        }
      />

      <div className="flex items-center justify-between gap-2.5 sm:gap-3 flex-1 min-h-0">
        <SegmentedSpeedometerGauge
          score={approvalScore}
          label={pendingCount === 0 ? 'Signed & Clear' : `${pendingCount} ${pendingCount === 1 ? 'Action' : 'Actions'} Required`}
          sizePx={isMd ? 104 : 136}
          isDarkMode={isDarkMode}
        />
        <div className="flex-1 min-w-0 space-y-1.5">
          {items.length > 0 ? (
            items.map((row, idx) => (
              <div key={`${row.name}-${idx}`} className={`px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">{row.name}</span>
                  <span className="text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                    {row.status}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">{row.category}</div>
              </div>
            ))
          ) : (
            <div className={`px-3 py-2.5 rounded-[11px] text-[11px] text-slate-500 dark:text-zinc-400 ${innerTile}`}>
              No pending Host design requests or E-Sign blockers — stationery is locked and ready.
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
        <span>Governance &amp; Theme Lock</span>
        {!isPreview && handlers?.onNavigateSubTab && (
          <button
            type="button"
            onClick={(e) => jumpTo('theme_design', e)}
            className="font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
          >
            <span>Design Studio</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
};

export const WeddingBentoCardContent = memo(WeddingBentoCardContentInner);
