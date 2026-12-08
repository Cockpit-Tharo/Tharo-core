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
  Users,
  Utensils
} from 'lucide-react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import type { WidgetInteractionHandlers } from './WidgetCardContent';
import bentoStyles from './SalonBento.module.css';
import {
  CapsuleBarDatum,
  ConcentricRadialRings,
  ConcentricRingItem,
  DonutSliceDatum,
  FocusedCapsuleBarChart,
  HeroMultiSegmentRing,
  ProportionalPillTrack,
  ProportionalSegment,
  SALON_TONE_GRADIENTS,
  SalonChartTone,
  SegmentedSpeedometerGauge,
  SpotlightChartPoint,
  SpotlightInteractiveBars
} from './SalonBentoCharts';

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
      return bentoStyles.spotlightRose;
    case 'purple':
      return bentoStyles.spotlightPurple;
    case 'teal':
    case 'emerald':
      return bentoStyles.spotlightTeal;
    default:
      return bentoStyles.spotlightBlue;
  }
}

function resolveWeddingBentoTintClass(widgetId: string): string {
  switch (widgetId) {
    case 'wedding_confirmed_guests':
    case 'wedding_catering_dietary':
      return bentoStyles.bentoTintTeal;
    case 'wedding_room_readiness':
      return bentoStyles.bentoTintBlue;
    case 'wedding_ceremony_pulse':
      return bentoStyles.bentoTintIndigo;
    case 'wedding_reply_triage':
    case 'wedding_host_approvals':
      return bentoStyles.bentoTintAmber;
    case 'wedding_pickup_batches':
      return bentoStyles.bentoTintSky;
    default:
      return bentoStyles.bentoTintNeutral;
  }
}

/**
 * Resolves the 60fps Tahoe Liquid Glass + subtle Bento tonal gradient surface class for Wedding OS widgets.
 * Reuses the exact compositor-only classes in SalonBento.module.css without altering Salon OS.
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
    return `${bentoStyles.salonBentoSurface} ${resolveWeddingSpotlightThemeClass(firstTheme)}`;
  }

  return `${bentoStyles.salonBentoSurface} ${isDarkMode ? bentoStyles.matteDark : bentoStyles.matteLight} ${resolveWeddingBentoTintClass(widgetId)}`;
}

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
  const innerTile = isDarkMode ? bentoStyles.innerTileDark : bentoStyles.innerTileLight;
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
      kpis?: Array<{ label: string; value: string }>;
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
                  ? 'Live blocker matrix synchronized across households, rooms & WhatsApp triage.'
                  : 'All wedding hospitality gates are green across RSVPs, rooms, and transport.',
              detail: 'Switch slides or click below to open any operational queue.',
              chartTitle: 'Operational Queue Mix',
              chartSeries: [
                {
                  label: 'Rooms',
                  value: Math.max(1, Number(d.unassignedRooms ?? 0)),
                  valueLabel: `${Number(d.unassignedRooms ?? 0)} open`
                },
                {
                  label: 'Triage',
                  value: Math.max(1, Number(d.pendingTriage ?? 0)),
                  valueLabel: `${Number(d.pendingTriage ?? 0)} due`
                },
                {
                  label: 'No RSVP',
                  value: Math.max(1, Number(d.unansweredHouseholds ?? 0)),
                  valueLabel: `${Number(d.unansweredHouseholds ?? 0)} hh`
                },
                {
                  label: 'Host',
                  value: Math.max(1, Number(d.pendingApprovals ?? 0)),
                  valueLabel: `${Number(d.pendingApprovals ?? 0)} sign`
                }
              ],
              kpis: [
                { label: 'Rooms Open', value: String(d.unassignedRooms ?? 0) },
                { label: 'Reply Triage', value: String(d.pendingTriage ?? 0) }
              ],
              ctaLabel: 'Open Live Control',
              targetSubTab: 'live_control'
            },
            {
              id: 'hospitality',
              theme: 'purple',
              tag: 'Hospitality Split',
              heroValue: `${Number(d.confirmedPax ?? 0)} Pax`,
              headline: 'Confirmed guest headcount, room allotment progress & crew pickup dispatches.',
              detail: 'Rooms remain hidden from guests until you release the Reveal Lock.',
              chartTitle: 'Guest & Room Progress',
              chartSeries: [
                {
                  label: 'Confirmed',
                  value: Math.max(1, Number(d.confirmedHh ?? 0)),
                  valueLabel: `${Number(d.confirmedHh ?? 0)} hh`
                },
                {
                  label: 'Pending',
                  value: Math.max(1, Number(d.pendingHh ?? 0)),
                  valueLabel: `${Number(d.pendingHh ?? 0)} hh`
                },
                {
                  label: 'Published',
                  value: Math.max(1, Number(d.publishedRooms ?? 0)),
                  valueLabel: `${Number(d.publishedRooms ?? 0)} rms`
                },
                {
                  label: 'Pickups',
                  value: Math.max(1, Number(d.pickupBatchesCount ?? 0)),
                  valueLabel: `${Number(d.pickupBatchesCount ?? 0)} runs`
                }
              ],
              kpis: [
                { label: 'Confirmed HH', value: String(d.confirmedHh ?? 0) },
                { label: 'Published Rooms', value: String(d.publishedRooms ?? 0) }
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
            className={`pointer-events-none absolute ${
              isPreview ? '-inset-3 rounded-[18px]' : '-inset-4 rounded-[22px]'
            } z-0 ${themeOverlay}`}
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
            <span className="text-[10px] text-white/75">Live Wedding Telemetry</span>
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
    const pendingHh = Number(d.pendingHh ?? 0);
    const declinedHh = Number(d.declinedHh ?? 0);
    const totalHh = Math.max(1, confirmedHh + pendingHh + declinedHh);

    const slices: DonutSliceDatum[] = [
      {
        id: 'confirmed',
        name: 'Confirmed HH',
        pctRevenue: Math.round((confirmedHh / totalHh) * 100),
        tone: 'teal' as SalonChartTone,
        valueLabel: `${confirmedHh} families`
      },
      {
        id: 'pending',
        name: 'Pending RSVP',
        pctRevenue: Math.round((pendingHh / totalHh) * 100),
        tone: 'amber' as SalonChartTone,
        valueLabel: `${pendingHh} families`
      },
      ...(declinedHh > 0
        ? [
            {
              id: 'declined',
              name: 'Declined / Regret',
              pctRevenue: Math.max(1, Math.round((declinedHh / totalHh) * 100)),
              tone: 'coral' as SalonChartTone,
              valueLabel: `${declinedHh} families`
            }
          ]
        : [])
    ].filter((s) => s.pctRevenue > 0);

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader title="Confirmed Guests" right={<DeltaChip text={String(d.change || `${rsvpPct}%`)} dotTone="teal" />} />
          <div className="flex items-center justify-between gap-2 my-auto">
            <div className="min-w-0">
              <div className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
                {String(d.formatted || '0 Pax')}
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1.5">
                {confirmedHh} of {confirmedHh + pendingHh + declinedHh} households confirmed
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
          <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate">{String(d.status || 'RSVP Sync')}</span>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Confirmed Guests & RSVP Pulse"
          right={<DeltaChip text={String(d.change || `${rsvpPct}% confirmed`)} dotTone="teal" />}
        />

        <div className={`flex ${isLgOrXl ? 'flex-col sm:flex-row' : 'flex-row'} items-center gap-3 flex-1 min-h-0`}>
          <HeroMultiSegmentRing
            slices={slices}
            centerPrimary={hoveredRsvpSlice ? `${hoveredRsvpSlice.pctRevenue}%` : String(d.formatted || '0 Pax')}
            centerSub={hoveredRsvpSlice ? hoveredRsvpSlice.name : `${rsvpPct}% RSVP`}
            sizePx={isMd ? 104 : 132}
            strokeWidth={isMd ? 11 : 13}
            isDarkMode={isDarkMode}
            onHoverSlice={setHoveredRsvpSlice}
          />

          <div className="flex-1 w-full min-w-0 space-y-1.5">
            {slices.map((sl) => (
              <div
                key={sl.id}
                onMouseEnter={() => setHoveredRsvpSlice(sl)}
                onMouseLeave={() => setHoveredRsvpSlice(null)}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[11px] cursor-pointer transition-colors ${innerTile}`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: SALON_TONE_GRADIENTS[sl.tone || 'teal'].solid }}
                  />
                  <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-200 truncate">
                    {sl.name}
                  </span>
                </span>
                <span className="text-[11px] font-bold tabular-nums text-slate-950 dark:text-white shrink-0">
                  {sl.valueLabel}
                </span>
              </div>
            ))}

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
            <span>{confirmedHh + pendingHh + declinedHh} total invited households</span>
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

  // 3. HOTEL ROOMS & REVEAL LOCK (Concentric Radial Rings matching Salon Capacity/Chair Utilization)
  if (definition.id === 'wedding_room_readiness') {
    const published = Number(d.publishedRooms ?? 0);
    const draftLocked = Number(d.draftRooms ?? 0);
    const available = Number(d.availableRooms ?? 0);
    const totalRooms = Math.max(1, published + draftLocked + available);
    const roomPct = Number(d.percentage ?? Math.round(((published + draftLocked) / totalRooms) * 100));

    const rings: ConcentricRingItem[] = [
      { label: 'Published', pct: Math.round((published / totalRooms) * 100), tone: 'teal' },
      { label: 'Draft Lock', pct: Math.round((draftLocked / totalRooms) * 100), tone: 'blue' },
      { label: 'Open Inventory', pct: Math.round((available / totalRooms) * 100), tone: 'amber' }
    ];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader title="Room Readiness" right={<DeltaChip text={`${roomPct}% allotted`} dotTone="blue" />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${published + draftLocked}/${totalRooms}`)}
            </span>
            <Hotel className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {published} revealed · {draftLocked} gated · {available} free
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Rooms & Reveal Lock"
          right={<DeltaChip text={String(d.formatted || `${roomPct}% allotted`)} dotTone="blue" />}
        />
        <div className="flex-1 min-h-0 flex items-center">
          <ConcentricRadialRings
            rings={rings}
            sizePx={isMd ? 116 : 144}
            showLeaderLines
            isDarkMode={isDarkMode}
          />
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span>
            {published} live to guests · {draftLocked} reveal-gated
          </span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button
              type="button"
              onClick={(e) => jumpTo('rooms', e)}
              className="font-semibold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Room Matrix</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4. WHATSAPP REPLY TRIAGE (Focused Capsule Bar Chart matching Salon Intake & Lead Funnel)
  if (definition.id === 'wedding_reply_triage') {
    const audio = Number(d.audioReplies ?? 0);
    const text = Number(d.textReplies ?? 0);
    const followUp = Number(d.followUps ?? 0);
    const unlinked = Number(d.unlinkedNums ?? 0);
    const noReply = Number(d.noReplyCount ?? 0);
    const totalPending = audio + text + followUp + unlinked;

    const bars: CapsuleBarDatum[] = [
      { label: 'Text', primary: text, primaryText: `${text} msgs`, badge: `${text}` },
      { label: 'Audio', primary: audio, primaryText: `${audio} meta`, badge: `${audio}` },
      { label: 'Follow', primary: followUp, primaryText: `${followUp} due`, badge: `${followUp}` },
      { label: 'Unlinked', primary: unlinked, primaryText: `${unlinked} num`, badge: `${unlinked}` },
      { label: 'Silent', primary: noReply, primaryText: `${noReply} hh`, badge: `${noReply}` }
    ];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader title="Reply Triage" right={<DeltaChip text="0-Audio" dotTone="amber" />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {totalPending} Pending
            </span>
            <MessageCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {text} text · {audio} voice metadata · {noReply} no reply
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="WhatsApp Reply Triage"
          right={<DeltaChip text={`${totalPending} actionable`} dotTone={totalPending > 0 ? 'amber' : 'teal'} />}
        />
        <FocusedCapsuleBarChart
          data={bars}
          primaryLabel="Queue"
          primaryTone="amber"
          compact={isMd}
          insightText={`Zero-Audio Policy active · ${noReply} silent households ready for reminder`}
          isDarkMode={isDarkMode}
        />
      </div>
    );
  }

  // 5. CEREMONY PULSE (Focused Timeline + Status Bars)
  if (definition.id === 'wedding_ceremony_pulse') {
    const ceremonyBars: CapsuleBarDatum[] =
      items.length > 0
        ? items.slice(0, 6).map((c, idx) => ({
            label: String(c.name || `Event ${idx + 1}`).split(' ')[0],
            primary:
              c.status === 'live_now'
                ? 100
                : c.status === 'delayed'
                ? 78
                : c.status === 'rain_swapped'
                ? 65
                : c.status === 'completed'
                ? 45
                : 60,
            primaryText: String(c.time || c.status || 'Scheduled'),
            badge: c.status === 'live_now' ? 'LIVE' : undefined
          }))
        : [
            { label: 'Mehendi', primary: 80, primaryText: 'Day 1' },
            { label: 'Sangeet', primary: 95, primaryText: 'Day 1' },
            { label: 'Haldi', primary: 70, primaryText: 'Day 2' },
            { label: 'Baraat', primary: 100, primaryText: 'Day 2' }
          ];

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader title="Ceremony Pulse" right={<DeltaChip text={String(d.status || 'Scheduled')} dotTone="purple" />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none truncate">
              {String(d.formatted || `${items.length} Events`)}
            </span>
            <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {String(d.upcomingNext || items[0]?.name || 'Manage run of show')}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Ceremony & Venue Pulse"
          right={<DeltaChip text={String(d.formatted || `${items.length} Ceremonies`)} dotTone="purple" />}
        />
        <FocusedCapsuleBarChart
          data={ceremonyBars}
          primaryLabel="Schedule Slot"
          primaryTone="purple"
          compact={isMd}
          insightText={`Next up: ${String(d.upcomingNext || items[0]?.name || 'All ceremonies synced')}`}
          isDarkMode={isDarkMode}
        />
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

    const totalPlates = Math.max(
      1,
      dynamicEntries.reduce((sum, e) => sum + Number(e.count || 0), 0)
    );
    const toneCycle: SalonChartTone[] = ['teal', 'amber', 'blue', 'purple', 'sky'];
    const segments: ProportionalSegment[] =
      dynamicEntries.length > 0
        ? dynamicEntries.slice(0, 4).map((entry, idx) => ({
            label: entry.label,
            valueLabel: `${entry.count} plates`,
            pct: Math.round((entry.count / totalPlates) * 100),
            tone: toneCycle[idx % toneCycle.length],
          }))
        : [
            {
              label: 'Awaiting RSVPs',
              valueLabel: '0 plates',
              pct: 100,
              tone: 'slate' as SalonChartTone,
            },
          ];

    const chauviharCount = Number(d.chauviharCount ?? 0);

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader title="Catering Counts" right={<DeltaChip text="Kitchen" dotTone="teal" />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${totalPlates} Plates`)}
            </span>
            <Utensils className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {dynamicEntries.length > 0
              ? dynamicEntries
                  .slice(0, 3)
                  .map((e) => `${e.count} ${e.label.split(' ')[0]}`)
                  .join(' · ')
              : 'Dynamic dietary profiles'}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <BentoHeader
          title="Catering & Dietary Plates"
          right={<DeltaChip text={String(d.formatted || `${totalPlates} plates`)} dotTone="teal" />}
        />
        <div className="my-auto">
          <ProportionalPillTrack segments={segments} showLegendRows compact={isMd} isDarkMode={isDarkMode} />
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
          <span>
            {chauviharCount > 0
              ? `${chauviharCount} pre-sunset Chauvihar · kitchen synced`
              : 'Synced to planner dietary configuration'}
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
    const dispatchScore = Math.min(100, Math.max(20, batchesCount * 20 + activePasses * 10));

    if (isSm) {
      return (
        <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
          <BentoHeader title="Pickup Dispatch" right={<DeltaChip text={`${activePasses} crew`} dotTone="sky" />} />
          <div className="my-auto flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
              {String(d.formatted || `${batchesCount} Batches`)}
            </span>
            <Car className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
            {items[0]?.name || 'No airport shuttle runs'}
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <BentoHeader
          title="Airport Pickups & Crew PWA"
          right={<DeltaChip text={`${activePasses} active passes`} dotTone="sky" />}
        />

        <div className="flex items-center justify-between gap-3 flex-1 min-h-0">
          <SegmentedSpeedometerGauge
            score={dispatchScore}
            label={`${batchesCount} Fleet Runs`}
            sizePx={isMd ? 124 : 144}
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
                    <span className="text-[10px] font-medium tabular-nums text-sky-700 dark:text-sky-300 shrink-0">
                      {b.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                    {b.category} {b.time ? `· ${b.time}` : ''}
                  </div>
                </div>
              ))
            ) : (
              <div className={`px-3 py-2.5 rounded-[11px] text-[11px] text-slate-500 dark:text-zinc-400 ${innerTile}`}>
                Create batches and issue 72h PIN passes for airport & railway greeters.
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
              className="font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Open Dispatch</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 8. HOST APPROVALS & DESIGN OVERRIDES (Segmented Governance Gauge)
  const pendingCount = Number(d.pendingCount ?? items.length ?? 0);
  const approvalScore = Math.max(15, Math.min(100, 100 - pendingCount * 18));

  if (isSm) {
    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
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

      <div className="flex items-center justify-between gap-3 flex-1 min-h-0">
        <SegmentedSpeedometerGauge
          score={approvalScore}
          label={pendingCount === 0 ? 'Signed & Clear' : `${pendingCount} Action Required`}
          sizePx={isMd ? 124 : 144}
          isDarkMode={isDarkMode}
        />
        <div className="flex-1 min-w-0 space-y-1.5">
          {items.map((row, idx) => (
            <div key={`${row.name}-${idx}`} className={`px-2.5 py-1.5 rounded-[11px] ${innerTile}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">{row.name}</span>
                <span className="text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                  {row.status}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">{row.category}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400">
        <span>Governance & Theme Lock</span>
        {!isPreview && handlers?.onNavigateSubTab && (
          <button
            type="button"
            onClick={(e) => jumpTo('theme_design', e)}
            className="font-semibold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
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
