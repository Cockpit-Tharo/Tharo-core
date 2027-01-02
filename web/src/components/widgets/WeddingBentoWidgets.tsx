'use client';

import React, { memo, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Link2,
  MessageCircle,
  MessageSquareText,
  Mic,
  RefreshCw,
  Search,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import type { WidgetInteractionHandlers } from './WidgetCardContent';
import weddingBentoStyles from './WeddingBento.module.css';
import {
  WeddingGuestIssuesBentoWidget,
  type BentoIssueItem,
} from '@/components/weds/planner/WeddingGuestIssuesBentoWidget';

/* ==========================================================================
   Strict Cool Palette — BOTH Light Mode & Dark Mode
   Blue · Cool Green / Emerald-Teal · Purple / Indigo-Violet
   ZERO warm colors, ZERO backdrop-blur lag, ZERO circular pills,
   ZERO legacy Bento plain-card styling.
   ========================================================================== */

export const AURA_COOL = {
  emerald: { deep: '#059669', base: '#10B981', light: '#34D399' },
  blue: { deep: '#2563EB', base: '#3B82F6', light: '#60A5FA' },
  purple: { deep: '#6366F1', base: '#7C3AED', light: '#A78BFA' },
  cyan: { deep: '#0D9488', base: '#14B8A6', light: '#38BDF8' },
} as const;

type CoolAccent = 'emerald' | 'blue' | 'purple' | 'cyan';

interface AuraDualGradientSpec {
  darkBg: string;
  darkBase: string;
  lightBg: string;
}

/* Exact 1:1 Light ↔ Dark AURA gradient parity map (shared #06070A base, mask, and angle):
   - Dark Mode: Cool theme (Emerald, Cobalt, Royal Purple, Sky Cyan, Teal, Indigo, Violet, Ocean Blue, Deep Indigo, Cool Green)
   - Light Mode: Monochrome warm theme (Orange, Red-Coral, Warm Taupe, Yellow-Gold, Terracotta, Amber, Crimson, Burnt Orange, Deep Amber, Gold) */
const AURA_CARD_GRADIENTS: Record<string, AuraDualGradientSpec> = {
  // 1. RSVP Overview — Top-Right Black -> Bottom-Left (225deg)
  wedding_confirmed_guests: {
    darkBase: '#06070A',
    darkBg:
      'radial-gradient(ellipse 72% 68% at 86% 14%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(225deg, #06070A 0%, #059669 52%, #34D399 100%)',
    lightBg:
      'radial-gradient(ellipse 72% 68% at 86% 14%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(225deg, #06070A 0%, #C2410C 52%, #FF964F 100%)',
  },
  // 2. Rooms & Hampers — Left-Edge Black -> Right-Edge (90deg)
  wedding_room_readiness: {
    darkBase: '#06070A',
    darkBg:
      'linear-gradient(90deg, #06070A 0%, #06070A 28%, #1D4ED8 68%, #60A5FA 100%)',
    lightBg:
      'linear-gradient(90deg, #06070A 0%, #06070A 28%, #991B1B 68%, #FF746C 100%)',
  },
  // 3. Happening Now / Next Ceremony — Right-Edge Black -> Left-Edge (270deg)
  wedding_ceremony_pulse: {
    darkBase: '#06070A',
    darkBg:
      'linear-gradient(270deg, #06070A 0%, #06070A 28%, #5B21B6 66%, #8B5CF6 100%)',
    lightBg:
      'linear-gradient(270deg, #06070A 0%, #06070A 28%, #5C4738 66%, #836953 100%)',
  },
  // 4. Arrivals & Pickups — Top-Edge Black -> Bottom-Edge (180deg)
  wedding_pickup_batches: {
    darkBase: '#06070A',
    darkBg:
      'linear-gradient(180deg, #06070A 0%, #06070A 30%, #0E7490 72%, #38BDF8 100%)',
    lightBg:
      'linear-gradient(180deg, #06070A 0%, #06070A 30%, #A16207 72%, #FFEE8C 100%)',
  },
  // 5. Catering & Plates — Off-Center Radial Black -> Outer Rim (135deg)
  wedding_catering_dietary: {
    darkBase: '#06070A',
    darkBg:
      'radial-gradient(ellipse 76% 70% at 32% 36%, #06070A 0%, rgba(6,7,10,0.94) 42%, rgba(6,7,10,0.45) 75%, rgba(6,7,10,0) 100%), linear-gradient(135deg, #0F766E 0%, #2DD4BF 100%)',
    lightBg:
      'radial-gradient(ellipse 76% 70% at 32% 36%, #06070A 0%, rgba(6,7,10,0.94) 42%, rgba(6,7,10,0.45) 75%, rgba(6,7,10,0) 100%), linear-gradient(135deg, #9A3412 0%, #E2725B 100%)',
  },
  // 6. WhatsApp Inbox — Bottom-Edge Black -> Top-Edge (0deg)
  wedding_reply_triage: {
    darkBase: '#06070A',
    darkBg:
      'linear-gradient(0deg, #06070A 0%, #06070A 32%, #3730A3 74%, #818CF8 100%)',
    lightBg:
      'linear-gradient(0deg, #06070A 0%, #06070A 32%, #B45309 74%, #FBBF24 100%)',
  },
  // 8. ID Proofs & Tickets — Top-Left Black -> Bottom-Right (135deg)
  wedding_id_and_tickets_tracker: {
    darkBase: '#06070A',
    darkBg:
      'radial-gradient(ellipse 72% 68% at 14% 14%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(135deg, #06070A 0%, #0369A1 54%, #38BDF8 100%)',
    lightBg:
      'radial-gradient(ellipse 72% 68% at 14% 14%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(135deg, #06070A 0%, #9A3412 54%, #FB923C 100%)',
  },
  // 9. Host Approvals — Center Radial Black -> Top/Bottom Halo (180deg)
  wedding_host_approvals: {
    darkBase: '#06070A',
    darkBg:
      'radial-gradient(ellipse 74% 68% at 50% 48%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(180deg, #06070A 0%, #4338CA 55%, #6366F1 100%)',
    lightBg:
      'radial-gradient(ellipse 74% 68% at 50% 48%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(180deg, #06070A 0%, #78350F 55%, #F59E0B 100%)',
  },
  // 10. WhatsApp Health — Bottom-Right Black -> Top-Left (315deg)
  wedding_whatsapp_delivery_health: {
    darkBase: '#06070A',
    darkBg:
      'radial-gradient(ellipse 72% 68% at 86% 86%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(315deg, #06070A 0%, #047857 54%, #10B981 100%)',
    lightBg:
      'radial-gradient(ellipse 72% 68% at 86% 86%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(315deg, #06070A 0%, #B45309 54%, #FBBF24 100%)',
  },
};

export function allocateMecePercentages(counts: number[]): number[] {
  const safe = counts.map((c) => (Number.isFinite(c) && c > 0 ? Math.floor(c) : 0));
  const total = safe.reduce((acc, v) => acc + v, 0);
  if (total <= 0) return safe.map(() => 0);

  const exact = safe.map((v) => (v / total) * 100);
  const floors = exact.map((e) => Math.floor(e));
  let remainder = 100 - floors.reduce((acc, v) => acc + v, 0);
  const order = exact
    .map((e, idx) => ({ idx, frac: e - floors[idx], val: safe[idx] }))
    .sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : b.val - a.val));

  for (let i = 0; i < order.length && remainder > 0; i++) {
    if (order[i].val > 0) {
      floors[order[i].idx] += 1;
      remainder -= 1;
    }
  }
  return floors;
}

function safePct(part: number, whole: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

function plural(n: number, one: string, many?: string): string {
  return n === 1 ? one : many || `${one}s`;
}

function classifyDietaryAccent(label: string, idx: number): CoolAccent {
  const lower = String(label || '').toLowerCase();
  if (lower.includes('jain') || lower.includes('chauvihar') || lower.includes('swaminarayan')) {
    return 'emerald';
  }
  if (lower.includes('veg') && !lower.includes('non')) {
    return 'blue';
  }
  if (
    lower.includes('non') ||
    lower.includes('special') ||
    lower.includes('kid') ||
    lower.includes('gluten') ||
    lower.includes('vegan') ||
    lower.includes('other')
  ) {
    return 'purple';
  }
  const cycle: CoolAccent[] = ['blue', 'emerald', 'purple'];
  return cycle[idx % cycle.length];
}

function shortCeremonyTitle(title: string, phaseKey?: string): string {
  const phaseMap: Record<string, string> = {
    haldi: 'Haldi',
    mehendi: 'Mehendi',
    sangeet: 'Sangeet',
    pheras: 'Pheras',
    reception: 'Reception',
    nikah: 'Nikah',
    anand_karaj: 'Anand Karaj',
    roka: 'Roka',
  };
  if (phaseKey && phaseMap[phaseKey]) return phaseMap[phaseKey];
  return String(title || 'Ceremony').trim();
}

function formatInTimezone(iso: string | undefined, venueTimezone: string, mode: 'time' | 'date'): string {
  if (!iso) return mode === 'time' ? 'Time TBD' : '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return mode === 'time' ? 'Time TBD' : '';
  try {
    if (mode === 'time') {
      return dt.toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: venueTimezone || 'Asia/Kolkata',
      });
    }
    return dt.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: venueTimezone || 'Asia/Kolkata',
    });
  } catch {
    return mode === 'time' ? 'Time TBD' : '';
  }
}

/* Builds strictly unique compact X-axis labels for pickup batches (never duplicates two "9:30 am" ticks!) */
function buildUniqueBatchAxisLabels(
  slots: Array<{ vehicleLabel?: string; label?: string; timeLabel?: string; direction?: string }>
): string[] {
  const raw = slots.map((s, idx) => {
    const src = String(s.vehicleLabel || s.label || `Run ${idx + 1}`).trim();
    const numMatch = src.match(/#\s*(\d+)/) || src.match(/(\d+)\s*$/);
    const num = numMatch ? `#${numMatch[1]}` : `${idx + 1}`;
    const lower = src.toLowerCase();
    if (lower.includes('tempo') || lower.includes('traveller')) return `TT ${num}`;
    if (lower.includes('innova') || lower.includes('crysta')) return `Inn ${num}`;
    if (lower.includes('bus') || lower.includes('coach')) return `Bus ${num}`;
    if (lower.includes('sedan') || lower.includes('dzire') || lower.includes('etios')) return `Car ${num}`;
    if (lower.includes('suv') || lower.includes('ertiga') || lower.includes('fortuner')) return `SUV ${num}`;
    if (s.direction === 'departure') return `Drop ${num}`;
    return src.split(/\s+/)[0].slice(0, 5) + (numMatch ? ` ${num}` : '');
  });
  const seen = new Map<string, number>();
  return raw.map((lbl) => {
    const prev = seen.get(lbl) || 0;
    seen.set(lbl, prev + 1);
    return prev === 0 ? lbl : `${lbl}·${prev + 1}`;
  });
}

/* Unified crisp ink & surface helpers:
   - Dark Mode: 100% locked cool obsidian tokens (byte-for-byte unchanged)
   - Light Mode: monochromatic warm family per widget (zero green/blue/purple!) */
const LIGHT_MONO_TOKENS: Record<
  string,
  {
    pill: string;
    link: string;
  }
> = {
  wedding_confirmed_guests: {
    pill: 'bg-[#FED7AA]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_room_readiness: {
    pill: 'bg-[#FFE4E6]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_pickup_batches: {
    pill: 'bg-[#FEF9C3]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_ceremony_pulse: {
    pill: 'bg-[#F5E6D3]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_reply_triage: {
    pill: 'bg-[#FDE68A]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_catering_dietary: {
    pill: 'bg-[#FFEDD5]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_id_and_tickets_tracker: {
    pill: 'bg-[#FED7AA]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_whatsapp_delivery_health: {
    pill: 'bg-[#FEF9C3]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
  wedding_host_approvals: {
    pill: 'bg-[#FDE68A]/22 text-white',
    link: 'text-white/[0.94] hover:text-white',
  },
};

function makeCoolUi(isDarkMode: boolean, cardKey = 'wedding_ceremony_pulse') {
  if (isDarkMode) {
    return {
      heading: 'text-[#FFFFFF]',
      body: 'text-white/[0.92]',
      muted: 'text-white/[0.74]',
      tile: 'bg-white/[0.08] hover:bg-white/[0.13]',
      track: 'bg-white/[0.14]',
      divider: 'bg-white/[0.12]',
      pill: 'bg-white/[0.16] text-white',
      pillEmerald: 'bg-[#A7F3D0]/22 text-white',
      pillBlue: 'bg-[#BAE6FD]/22 text-white',
      pillPurple: 'bg-[#EDE9FE]/22 text-white',
      tabBar: 'bg-white/[0.09]',
      tabActive: 'bg-[#FFFFFF] text-[#0F0F12]',
      tabIdle: 'text-white/[0.76] hover:text-white',
      cta: 'bg-[#FFFFFF] text-[#0F0F12] hover:bg-white/[0.92]',
      readout: 'bg-white/[0.09] text-white/[0.90]',
      link: 'text-white/[0.94] hover:text-white',
      dropdown: 'bg-[#121216] text-white shadow-2xl',
    };
  }
  const m = LIGHT_MONO_TOKENS[cardKey] || LIGHT_MONO_TOKENS.wedding_ceremony_pulse;
  return {
    heading: 'text-[#FFFFFF]',
    body: 'text-white/[0.92]',
    muted: 'text-white/[0.74]',
    tile: 'bg-white/[0.08] hover:bg-white/[0.13]',
    track: 'bg-white/[0.14]',
    divider: 'bg-white/[0.12]',
    pill: m.pill,
    pillEmerald: m.pill,
    pillBlue: m.pill,
    pillPurple: m.pill,
    tabBar: 'bg-white/[0.09]',
    tabActive: 'bg-[#FFFFFF] text-[#0F0F12]',
    tabIdle: 'text-white/[0.76] hover:text-white',
    cta: 'bg-[#FFFFFF] text-[#0F0F12] hover:bg-white/[0.92]',
    readout: 'bg-white/[0.09] text-white/[0.90]',
    link: m.link,
    dropdown: 'bg-[#121010] text-white shadow-2xl',
  };
}

/* ── Dedicated clipped background layer (`z-0`, `pointer-events-none`, zero edge lining!) ── */
const AuraCardBackdrop: React.FC<{
  cardKey: string;
  isDarkMode: boolean;
  isPreview?: boolean;
}> = ({ cardKey, isDarkMode, isPreview = false }) => {
  const spec = AURA_CARD_GRADIENTS[cardKey] || AURA_CARD_GRADIENTS.wedding_confirmed_guests;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${isPreview ? '-inset-3.5' : '-inset-4'} z-0 rounded-[24px] overflow-hidden border-0 shadow-[0_10px_28px_-14px_rgba(0,0,0,0.52)]`}
      style={{
        backgroundColor: '#06070A',
        backgroundImage: isDarkMode ? spec.darkBg : spec.lightBg,
      }}
    />
  );
};

/* Surface resolver keeps outer WeddingWidgetWrapper `overflow-visible` & free of legacy Bento tint overrides */
export function getWeddingWidgetSurfaceClass(
  _widgetId: string,
  _size: WidgetSize,
  _data: unknown,
  _isDarkMode: boolean
): string {
  return weddingBentoStyles.weddingBentoSurface;
}

/* Curved-cornered rectangular badge (ZERO circular pills) */
const RectBadge: React.FC<{ label: string; className: string }> = ({ label, className }) => (
  <span
    className={`inline-flex items-center rounded-[7px] px-2 py-[3px] text-[10px] font-semibold leading-none tabular-nums whitespace-nowrap shrink-0 ${className}`}
  >
    {label}
  </span>
);

/* Flush-left title, flush-right controls (ZERO pr-7!) */
const AuraHeader: React.FC<{
  title: string;
  headingCls: string;
  right?: React.ReactNode;
}> = ({ title, headingCls, right }) => (
  <div className="relative z-10 min-h-[28px] flex items-center justify-between gap-2 min-w-0 shrink-0">
    <h4 className={`text-[14px] font-semibold tracking-[-0.015em] leading-tight min-w-0 truncate ${headingCls}`}>
      {title}
    </h4>
    {right && <div className="flex items-center gap-1.5 shrink-0">{right}</div>}
  </div>
);

/* ==========================================================================
   Distinct Cool Donut Ring (`strokeLinecap="butt"` + explicit angular gap)
   ========================================================================== */
type RsvpMode = 'status' | 'side' | 'geo';

interface DonutSegment {
  id: string;
  label: string;
  count: number;
  pct: number;
  accent: 'emerald' | 'blue' | 'purple';
  lightColor?: string;
  darkColor?: string;
}

const AuraDonutRing: React.FC<{
  segments: DonutSegment[];
  sizePx: number;
  strokeWidth: number;
  centerLabel: string;
  centerValue: string;
  centerSub?: string;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  isDarkMode: boolean;
  headingCls: string;
  mutedCls: string;
  lightTrackColor?: string;
}> = ({
  segments,
  sizePx,
  strokeWidth,
  centerLabel,
  centerValue,
  centerSub,
  hoveredId,
  onHover,
  isDarkMode,
  headingCls,
  mutedCls,
  lightTrackColor = 'rgba(255,255,255,0.16)',
}) => {
    const uid = useId().replace(/:/g, '');
    const cx = sizePx / 2;
    const cy = sizePx / 2;
    const r = (sizePx - strokeWidth - 4) / 2;
    const circ = 2 * Math.PI * r;
    const positive = segments.filter((s) => s.count > 0 && s.pct > 0);
    const gapPx = positive.length > 1 ? Math.max(5, strokeWidth * 0.3) : 0;

    let offsetCursor = 0;
    const arcs = positive.map((seg) => {
      const rawLen = (seg.pct / 100) * circ;
      const drawLen = Math.max(2, rawLen - gapPx);
      const startOffset = -(offsetCursor + gapPx / 2);
      offsetCursor += rawLen;
      return { ...seg, drawLen, startOffset };
    });
    const hovered = hoveredId ? positive.find((s) => s.id === hoveredId) || null : null;

    return (
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: sizePx, height: sizePx }}
        onMouseLeave={() => onHover(null)}
      >
        <svg width={sizePx} height={sizePx} viewBox={`0 0 ${sizePx} ${sizePx}`} className="overflow-visible" role="img" aria-label={`${centerLabel}: ${centerValue}`}>
          <defs>
            <linearGradient id={`${uid}-em`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={AURA_COOL.emerald.light} />
              <stop offset="100%" stopColor={AURA_COOL.emerald.deep} />
            </linearGradient>
            <linearGradient id={`${uid}-bl`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={AURA_COOL.blue.light} />
              <stop offset="100%" stopColor={AURA_COOL.blue.deep} />
            </linearGradient>
            <linearGradient id={`${uid}-pu`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={AURA_COOL.purple.light} />
              <stop offset="100%" stopColor={AURA_COOL.purple.deep} />
            </linearGradient>
          </defs>
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={isDarkMode ? 'rgba(255,255,255,0.14)' : lightTrackColor}
            strokeWidth={strokeWidth}
          />
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            {arcs.map((arc) => {
              const dim = hoveredId !== null && hoveredId !== arc.id;
              const strokeUrl = arc.accent === 'emerald' ? `url(#${uid}-em)` : arc.accent === 'blue' ? `url(#${uid}-bl)` : `url(#${uid}-pu)`;
              return (
                <circle
                  key={arc.id}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={isDarkMode ? arc.darkColor || strokeUrl : arc.lightColor || '#FFFFFF'}
                  strokeWidth={strokeWidth}
                  strokeLinecap="butt"
                  strokeDasharray={`${arc.drawLen} ${circ}`}
                  strokeDashoffset={arc.startOffset}
                  opacity={dim ? 0.35 : 1}
                  className="cursor-pointer transition-opacity duration-100"
                  onMouseEnter={() => onHover(arc.id)}
                >
                  <title>{`${arc.label}: ${arc.count} ${plural(arc.count, 'family', 'families')} (${arc.pct}%)`}</title>
                </circle>
              );
            })}
          </g>
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <div
            className="flex flex-col items-center justify-center px-1 min-w-0"
            style={{ maxWidth: Math.max(52, Math.round((sizePx - strokeWidth * 2 - 10) * 0.88)) }}
          >
            <span className={`max-w-full truncate text-[9px] font-semibold uppercase tracking-[0.05em] leading-tight ${mutedCls}`}>
              {hovered ? hovered.label : centerLabel}
            </span>
            <span className={`font-bold tabular-nums tracking-[-0.03em] leading-none mt-0.5 ${headingCls} ${sizePx >= 170 ? 'text-[30px]' : sizePx >= 145 ? 'text-[24px]' : sizePx >= 112 ? 'text-[21px]' : 'text-[18px]'}`}>
              {hovered ? `${hovered.pct}%` : centerValue}
            </span>
            {(hovered || centerSub) && (
              <span className={`max-w-full truncate text-[9.5px] font-semibold tabular-nums mt-0.5 ${mutedCls}`}>
                {hovered ? `${hovered.count} fam` : centerSub}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

/* ==========================================================================
   Main Wedding AURA Widgets Renderer
   ========================================================================== */

type AnyRecord = Record<string, any>;

export interface WeddingBentoProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  data: unknown;
  handlers?: WidgetInteractionHandlers;
  isDarkMode?: boolean;
  isPreview?: boolean;
}

const WeddingBentoCardContentInner: React.FC<WeddingBentoProps> = ({
  definition,
  size,
  data,
  handlers,
  isDarkMode = false,
  isPreview = false,
}) => {
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [rsvpMode, setRsvpMode] = useState<RsvpMode>('status');
  const [hoveredRsvpId, setHoveredRsvpId] = useState<string | null>(null);
  const [hoveredRoomSeg, setHoveredRoomSeg] = useState<string | null>(null);
  const [hoveredPickupIdx, setHoveredPickupIdx] = useState<number | null>(null);
  const [ceremonyFilter, setCeremonyFilter] = useState<'today' | 'all'>('today');
  const [inboxQuery, setInboxQuery] = useState('');
  const [selectedCeremonyMealId, setSelectedCeremonyMealId] = useState<string>('all');
  const [mealMenuOpen, setMealMenuOpen] = useState(false);
  const [hoveredMealKey, setHoveredMealKey] = useState<string | null>(null);
  const mealMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mealMenuOpen) return;
    const onOutside = (ev: MouseEvent) => {
      if (mealMenuRef.current && !mealMenuRef.current.contains(ev.target as Node)) {
        setMealMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [mealMenuOpen]);

  const d = (data && typeof data === 'object' ? data : {}) as AnyRecord;
  const isSm = size === 'sm';
  const isMd = size === 'md';
  const isLg = size === 'lg' || size === 'xl';
  const ui = makeCoolUi(isDarkMode, definition.id);

  const items: Array<{ name?: string; category?: string; status?: string; time?: string }> =
    Array.isArray(d.items) ? d.items : [];

  const jumpTo = (subTab: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!isPreview) handlers?.onNavigateSubTab?.(subTab);
  };

  /* ── 0. GUEST ISSUES (`Widget / Large / 3` — Deep Violet & Electric Blue) ── */
  if (definition.id === 'wedding_guest_issues') {
    return (
      <WeddingGuestIssuesBentoWidget
        size={size}
        weddingId={typeof d.weddingId === 'string' ? d.weddingId : undefined}
        issues={Array.isArray(d.issues) ? (d.issues as BentoIssueItem[]) : []}
        isReadOnly={Boolean(d.isReadOnly)}
        isPreview={isPreview}
        isDarkMode={isDarkMode}
        innerTileClass={ui.tile}
      />
    );
  }

  /* ── 1. RSVP OVERVIEW (`Widget / Large / 10` — Emerald-Teal & Cobalt Blue) ── */
  if (definition.id === 'wedding_confirmed_guests') {
    const confirmedHh = Math.max(0, Number(d.confirmedHh ?? 0));
    const pendingHh = Math.max(0, Number(d.pendingHh ?? 0));
    const declinedHh = Math.max(0, Number(d.declinedHh ?? 0));
    const optOutCount = Math.max(0, Number(d.optOutCount ?? 0));
    const confirmedPax = Math.max(0, Number(d.confirmedPax ?? (parseInt(String(d.formatted || '0'), 10) || 0)));
    const totalHh = confirmedHh + pendingHh + declinedHh;
    const rsvpPct = safePct(confirmedHh, totalHh);
    const sideData = d.sideBreakdown || {};
    const originData = d.originBreakdown || {};

    const rawSegments: Array<{ id: string; label: string; count: number; accent: 'emerald' | 'blue' | 'purple' }> =
      rsvpMode === 'side'
        ? [
          { id: 'bride', label: 'Bride Side', count: Math.max(0, Number(sideData?.bride?.total ?? 0)), accent: 'purple' },
          { id: 'groom', label: 'Groom Side', count: Math.max(0, Number(sideData?.groom?.total ?? 0)), accent: 'blue' },
          { id: 'both', label: 'Both Sides', count: Math.max(0, Number(sideData?.both?.total ?? 0)), accent: 'emerald' },
        ]
        : rsvpMode === 'geo'
          ? [
            { id: 'native', label: 'Native', count: Math.max(0, Number(originData?.native?.total ?? 0)), accent: 'emerald' },
            { id: 'domestic', label: 'Domestic', count: Math.max(0, Number(originData?.domestic?.total ?? 0)), accent: 'blue' },
            { id: 'nri', label: 'NRI', count: Math.max(0, Number(originData?.nri?.total ?? 0)), accent: 'purple' },
          ]
          : [
            { id: 'confirmed', label: 'Confirmed', count: confirmedHh, accent: 'emerald' },
            { id: 'pending', label: 'Pending', count: pendingHh, accent: 'blue' },
            { id: 'declined', label: 'Declined', count: declinedHh, accent: 'purple' },
          ];

    const lightRsvpSwatches = ['#FFFFFF', '#FED7AA', '#FDBA74'];
    const darkRsvpSwatches = ['#FFFFFF', '#A7F3D0', '#6EE7B7'];
    const pcts = allocateMecePercentages(rawSegments.map((s) => s.count));
    const segments: DonutSegment[] = rawSegments.map((seg, i) => ({
      ...seg,
      pct: pcts[i] ?? 0,
      lightColor: lightRsvpSwatches[i] || '#FDBA74',
      darkColor: darkRsvpSwatches[i] || '#6EE7B7',
    }));
    const segmentTotal = rawSegments.reduce((s, r) => s + r.count, 0);

    const sideCounts = [
      { id: 'bride', label: 'Bride', count: Math.max(0, Number(sideData?.bride?.total ?? 0)) },
      { id: 'groom', label: 'Groom', count: Math.max(0, Number(sideData?.groom?.total ?? 0)) },
      { id: 'both', label: 'Both', count: Math.max(0, Number(sideData?.both?.total ?? 0)) },
    ];
    const geoCounts = [
      { id: 'native', label: 'Native', count: Math.max(0, Number(originData?.native?.total ?? 0)) },
      { id: 'domestic', label: 'Domestic', count: Math.max(0, Number(originData?.domestic?.total ?? 0)) },
      { id: 'nri', label: 'NRI', count: Math.max(0, Number(originData?.nri?.total ?? 0)) },
    ];

    const renderRsvpSwitcher = () => (
      <div onClick={(e) => e.stopPropagation()} className={`inline-flex items-center gap-0.5 p-0.5 rounded-[8px] ${ui.tabBar}`} role="tablist" aria-label="RSVP breakdown view">
        {(['status', 'side', 'geo'] as RsvpMode[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={rsvpMode === tab}
            onClick={() => { setHoveredRsvpId(null); setRsvpMode(tab); }}
            className={`${isSm ? 'px-1.5' : 'px-2'} py-[3px] rounded-[6px] text-[10px] font-semibold capitalize cursor-pointer ${rsvpMode === tab ? ui.tabActive : ui.tabIdle}`}
          >
            {tab === 'geo' ? 'Geo' : tab}
          </button>
        ))}
      </div>
    );

    const renderRsvpLegendRows = () => (
      <div className="flex-1 min-w-0 overflow-hidden flex flex-col justify-center gap-1.5">
        {segments.map((seg) => (
          <button
            key={seg.id}
            type="button"
            onMouseEnter={() => setHoveredRsvpId(seg.id)}
            onMouseLeave={() => setHoveredRsvpId(null)}
            className={`w-full min-w-0 flex flex-col gap-1 ${isSm ? 'px-2 py-1' : 'px-2.5 py-2'} rounded-[9px] text-left cursor-pointer transition-opacity duration-100 ${ui.tile} ${hoveredRsvpId && hoveredRsvpId !== seg.id ? 'opacity-45' : 'opacity-100'}`}
          >
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                <span
                  className="w-2 h-2 rounded-[3px] shrink-0"
                  style={{ backgroundColor: isDarkMode ? seg.darkColor || '#FFFFFF' : seg.lightColor || '#FFFFFF' }}
                />
                <span className={`text-[10.5px] font-semibold truncate ${ui.body}`}>{seg.label}</span>
              </span>
              <span className={`text-[10.5px] font-bold tabular-nums whitespace-nowrap shrink-0 ${ui.heading}`}>
                {seg.count} {!isSm && <span className={`font-medium ${ui.muted}`}>({seg.pct}%)</span>}
              </span>
            </div>
            {!isSm && (
              <div className={`w-full h-1.5 rounded-[4px] overflow-hidden ${ui.track}`}>
                <div
                  className="h-full rounded-[4px]"
                  style={{
                    width: `${seg.pct > 0 ? Math.max(4, seg.pct) : 0}%`,
                    backgroundColor: isDarkMode ? seg.darkColor || '#FFFFFF' : seg.lightColor || '#FFFFFF',
                  }}
                />
              </div>
            )}
          </button>
        ))}
      </div>
    );

    const rsvpFooter = (
      <div className={`shrink-0 pt-1.5 mt-auto flex items-center justify-between gap-2 min-w-0 text-[10.5px] font-medium ${ui.muted}`}>
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          <span className="tabular-nums inline-flex items-center gap-1 min-w-0 truncate">
            <Users className="w-3 h-3 shrink-0 text-white/[0.85]" />
            <span className="truncate">{confirmedHh}/{totalHh} {plural(totalHh, 'family', 'families')}</span>
          </span>
          {optOutCount > 0 && !isSm && <RectBadge label={`DND: ${optOutCount}`} className={ui.pill} />}
        </div>
        {!isPreview && handlers?.onNavigateSubTab && (
          <button type="button" onClick={(e) => jumpTo('households', e)} className={`font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}>
            <span>Households</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        )}
      </div>
    );

    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_confirmed_guests" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-3">
          <AuraHeader title="RSVP Overview" headingCls={ui.heading} right={renderRsvpSwitcher()} />

          <div className={`flex-1 min-h-0 min-w-0 flex flex-row items-center ${isSm ? 'gap-4 pl-0.5' : isMd ? 'gap-5' : 'gap-4'} overflow-hidden`}>
            <div className={`shrink-0 flex items-center justify-center ${isLg ? 'md:w-[25%]' : isMd ? 'md:w-[36%]' : ''}`}>
              <AuraDonutRing
                segments={segments}
                sizePx={isSm ? 122 : isMd ? 154 : 158}
                strokeWidth={isSm ? 12 : 15}
                centerLabel={rsvpMode === 'status' ? 'Guests' : rsvpMode === 'side' ? 'By Side' : 'Geography'}
                centerValue={rsvpMode === 'status' ? `${confirmedPax}` : `${segmentTotal}`}
                centerSub={rsvpMode === 'status' ? `${rsvpPct}% · ${confirmedHh}/${totalHh}` : `${segmentTotal} fam`}
                hoveredId={hoveredRsvpId}
                onHover={setHoveredRsvpId}
                isDarkMode={isDarkMode}
                headingCls={ui.heading}
                mutedCls={ui.muted}
              />
            </div>

            {renderRsvpLegendRows()}

            {isLg && (
              <div className="hidden md:flex flex-col justify-center gap-2 w-[32%] shrink-0 min-w-0 overflow-hidden border-l border-white/[0.12] pl-3.5 h-full">
                <div className="min-w-0">
                  <div className={`text-[10px] font-semibold uppercase tracking-[0.04em] mb-1 truncate ${ui.muted}`}>By Side</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {sideCounts.map((s) => (
                      <div key={s.id} className={`px-2 py-1.5 rounded-[8px] text-center min-w-0 overflow-hidden ${ui.tile}`}>
                        <div className={`text-[14px] font-bold tabular-nums leading-tight ${ui.heading}`}>{s.count}</div>
                        <div className={`text-[9.5px] font-medium truncate ${ui.muted}`}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className={`text-[10px] font-semibold uppercase tracking-[0.04em] mb-1 truncate ${ui.muted}`}>Geography</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {geoCounts.map((g) => (
                      <div key={g.id} className={`px-2 py-1.5 rounded-[8px] text-center min-w-0 overflow-hidden ${ui.tile}`}>
                        <div className={`text-[14px] font-bold tabular-nums leading-tight ${ui.heading}`}>{g.count}</div>
                        <div className={`text-[9.5px] font-medium truncate ${ui.muted}`}>{g.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {rsvpFooter}
        </div>
      </div>
    );
  }

  /* ── 2. ROOMS & HAMPERS (`Widget / Medium / 12` — Cobalt Blue & Indigo-Violet) ── */
  if (definition.id === 'wedding_room_readiness') {
    const maintenance = Math.max(0, Number(d.maintenanceRooms ?? 0));
    const totalActiveRooms =
      typeof d.totalActiveRooms === 'number'
        ? Math.max(0, Number(d.totalActiveRooms))
        : Math.max(0, Number(d.totalRooms ?? 0) - maintenance);
    const checkedInCount = Math.min(totalActiveRooms, Math.max(0, Number(d.checkedInCount ?? d.keyHandedOverCount ?? 0)));
    const rawAssigned = Math.max(0, Number(d.assignedRooms ?? 0));
    const assignedAwaitingKeyCount =
      typeof d.assignedAwaitingKeyCount === 'number'
        ? Math.min(Math.max(0, totalActiveRooms - checkedInCount), Math.max(0, Number(d.assignedAwaitingKeyCount)))
        : Math.min(Math.max(0, totalActiveRooms - checkedInCount), Math.max(0, rawAssigned - checkedInCount));
    const allottedActive = checkedInCount + assignedAwaitingKeyCount;
    const availableOpenCount = Math.max(0, totalActiveRooms - allottedActive);
    const hamperCount = Math.max(0, Number(d.hamperPlacedAssignedCount ?? d.hamperDeliveredCount ?? 0));
    const needsRoomPending = Math.max(0, Number(d.needsRoomPendingCount ?? 0));

    const roomPcts = allocateMecePercentages([checkedInCount, assignedAwaitingKeyCount, availableOpenCount]);
    const roomSegs = [
      { id: 'checked_in', label: 'Checked-In', count: checkedInCount, pct: roomPcts[0] ?? 0, color: '#FFFFFF' },
      { id: 'assigned', label: 'Assigned', count: assignedAwaitingKeyCount, pct: roomPcts[1] ?? 0, color: isDarkMode ? '#BAE6FD' : '#FECACA' },
      { id: 'available', label: 'Open', count: availableOpenCount, pct: roomPcts[2] ?? 0, color: 'rgba(255,255,255,0.22)' },
    ];
    const hoveredSeg = hoveredRoomSeg ? roomSegs.find((s) => s.id === hoveredRoomSeg) || null : null;

    const roomSummaryPane = (
      <div className={`flex flex-col justify-between gap-2 min-w-0 overflow-hidden ${isSm ? 'flex-1 min-h-0' : `${isLg ? 'md:w-[40%]' : 'md:w-[48%]'} h-full md:border-r md:border-white/[0.12] md:pr-4 shrink-0`}`}>
        <div className="shrink-0 flex flex-col gap-2 min-w-0">
          <div className={`flex w-full items-center gap-1.5 rounded-[8px] p-[3px] h-7 ${ui.track}`} role="group" aria-label="Active rooms breakdown" onMouseLeave={() => setHoveredRoomSeg(null)}>
            {totalActiveRooms > 0 ? roomSegs.map((seg) => {
              if (seg.count <= 0) return null;
              const dim = hoveredRoomSeg !== null && hoveredRoomSeg !== seg.id;
              return (
                <div
                  key={seg.id}
                  role="img"
                  aria-label={`${seg.label}: ${seg.count} (${seg.pct}%)`}
                  onMouseEnter={() => setHoveredRoomSeg(seg.id)}
                  style={{ flexGrow: seg.count, backgroundColor: seg.color, opacity: dim ? 0.38 : 1 }}
                  className="h-full rounded-[5px] transition-opacity duration-100 cursor-pointer"
                />
              );
            }) : <div className={`h-full w-full rounded-[5px] ${isDarkMode ? 'bg-white/15' : 'bg-white/[0.16]'}`} />}
          </div>

          <div className={`h-[22px] px-2.5 rounded-[7px] flex items-center justify-between gap-2 text-[10px] font-semibold tabular-nums min-w-0 overflow-hidden ${ui.readout}`}>
            {hoveredSeg ? (
              <>
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ backgroundColor: hoveredSeg.color }} />
                  <span className="truncate">{hoveredSeg.label}</span>
                </span>
                <span className="shrink-0">{hoveredSeg.count}/{totalActiveRooms} ({hoveredSeg.pct}%)</span>
              </>
            ) : (
              <>
                <span className="truncate min-w-0">{checkedInCount} Checked-In · {assignedAwaitingKeyCount} Assigned · {availableOpenCount} Open</span>
                <span className="shrink-0">{safePct(allottedActive, totalActiveRooms)}% full</span>
              </>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5 min-w-0">
            {[
              { label: 'Allotted', val: `${allottedActive}/${totalActiveRooms}`, color: '#FFFFFF' },
              { label: 'Keys Given', val: `${checkedInCount}/${allottedActive}`, color: isDarkMode ? '#BAE6FD' : '#FECACA' },
              { label: 'Hampers', val: `${hamperCount}/${allottedActive}`, color: isDarkMode ? '#93C5FD' : '#FDA4AF' },
            ].map((col) => (
              <div key={col.label} className={`px-2 py-2 rounded-[9px] min-w-0 overflow-hidden ${ui.tile}`}>
                <div className="flex items-center gap-1 min-w-0">
                  <span className="w-2 h-2 rounded-[3px] shrink-0" style={{ backgroundColor: col.color }} />
                  <span className={`text-[9.5px] font-semibold truncate ${ui.muted}`}>{col.label}</span>
                </div>
                <div className={`text-[13.5px] xl:text-[15px] font-bold tabular-nums leading-tight mt-0.5 truncate ${ui.heading}`}>{col.val}</div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => jumpTo('rooms', e)}
          disabled={isPreview || !handlers?.onNavigateSubTab}
          className={`shrink-0 w-full h-8 px-2 rounded-[9px] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 min-w-0 cursor-pointer transition-colors disabled:opacity-75 ${ui.cta}`}
        >
          <span className="truncate">Open Rooms &amp; Keys</span>
          {maintenance > 0 && <span className="opacity-70 text-[10px] tabular-nums shrink-0">({maintenance}m)</span>}
        </button>
      </div>
    );

    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_room_readiness" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2.5">
          <AuraHeader
            title="Rooms & Hampers"
            headingCls={ui.heading}
            right={<RectBadge label={needsRoomPending > 0 ? `${needsRoomPending} need room` : `${totalActiveRooms} active`} className={needsRoomPending > 0 ? ui.pillPurple : ui.pillEmerald} />}
          />

          <div className="flex-1 min-h-0 min-w-0 flex flex-col md:flex-row gap-4 overflow-hidden">
            {roomSummaryPane}
            {!isSm && (
              <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col gap-1.5">
                <div className={`shrink-0 flex items-center justify-between gap-2 text-[10.5px] font-semibold min-w-0 ${ui.muted}`}>
                  <span className="truncate">Recent Assignments</span>
                  <span className="tabular-nums shrink-0">{items.length} rooms</span>
                </div>
                <div className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] ${isLg ? 'grid grid-cols-1 xl:grid-cols-2 gap-1.5 content-start' : 'space-y-1.5'}`}>
                  {items.length > 0 ? items.map((rm, idx) => (
                    <div key={`${rm.name}-${idx}`} className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] min-w-0 ${ui.tile}`}>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className={`text-[12px] font-semibold truncate ${ui.heading}`}>{rm.name}</div>
                        <div className={`text-[10px] truncate ${ui.muted}`}>{rm.time} · {rm.category}</div>
                      </div>
                      <RectBadge label={String(rm.status || 'Open')} className={ui.pillBlue} />
                    </div>
                  )) : (
                    <div className={`rounded-[9px] px-3 py-4 text-center text-[11px] font-medium ${ui.tile} ${ui.muted}`}>No room assignments yet.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ── 3. HAPPENING NOW / NEXT CEREMONY (`Widget / Medium / 16` — Royal Purple & Indigo) ── */
  if (definition.id === 'wedding_ceremony_pulse') {
    const venueTz = String(d.venueTimezone || 'Asia/Kolkata');
    const ceremonyRows: Array<{
      id: string;
      title: string;
      phaseKey?: string;
      state: string;
      isToday?: boolean;
      startTimeIso?: string;
      timeLabel?: string;
      dateLabel?: string;
      venueName?: string;
      usingBackupVenue?: boolean;
      activeNoticeReason?: string;
      delayMinutes?: number;
      confirmedCount?: number;
      totalInvited?: number;
      servesFood?: boolean;
    }> = Array.isArray(d.ceremonyRows) ? d.ceremonyRows : [];

    const filteredRows = ceremonyFilter === 'today' ? ceremonyRows.filter((r) => r.isToday || String(r.state || '').toLowerCase() === 'live') : ceremonyRows;
    const displayRows = filteredRows.length > 0 ? filteredRows : ceremonyRows;
    const spotlight = displayRows[0] || null;
    const upcomingRest = displayRows.slice(1);
    const spState = String(spotlight?.state || 'scheduled').toLowerCase();
    const isLive = spState === 'live';
    const isDelayed = spState === 'delayed' || Number(spotlight?.delayMinutes || 0) > 0;
    const stateLabel = isLive ? 'Live Now' : isDelayed ? `+${Number(spotlight?.delayMinutes || 0)}m` : spState === 'completed' || spState === 'ended' ? 'Done' : 'Upcoming';
    const statePillCls = isLive ? ui.pillEmerald : isDelayed ? ui.pillPurple : ui.pillBlue;

    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_ceremony_pulse" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2.5">
          <AuraHeader
            title={isLive ? 'Happening Now' : 'Next Ceremony'}
            headingCls={ui.heading}
            right={
              <div onClick={(e) => e.stopPropagation()} className={`inline-flex items-center gap-0.5 p-0.5 rounded-[8px] ${ui.tabBar}`}>
                {(['today', 'all'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCeremonyFilter(tab)}
                    className={`px-2 py-[3px] rounded-[6px] text-[10px] font-semibold capitalize cursor-pointer ${ceremonyFilter === tab ? ui.tabActive : ui.tabIdle}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            }
          />

          {spotlight ? (
            <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'flex-col gap-2' : 'flex-col md:flex-row gap-3.5'} overflow-hidden`}>
              <div
                role={!isPreview && handlers?.onNavigateSubTab ? 'button' : undefined}
                tabIndex={!isPreview && handlers?.onNavigateSubTab ? 0 : undefined}
                onClick={(e) => jumpTo('ceremonies', e)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpTo('ceremonies'); } }}
                className={`rounded-[11px] p-2.5 cursor-pointer flex flex-col justify-between min-w-0 overflow-hidden ${ui.tile} ${isSm ? 'shrink-0' : `${isLg ? 'md:w-[36%]' : 'md:w-[46%]'} shrink-0`}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-[9px] shrink-0 flex items-center justify-center bg-white/[0.16] text-white">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 overflow-hidden">
                    <div className={`text-[13px] font-bold leading-tight truncate ${ui.heading}`}>{spotlight.title}</div>
                    <div className={`text-[11px] mt-0.5 truncate ${ui.muted}`}>
                      {spotlight.usingBackupVenue ? `${spotlight.activeNoticeReason || 'Backup'}: ${spotlight.venueName}` : spotlight.venueName || 'Venue TBD'}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <div className={`text-[12px] font-bold tabular-nums whitespace-nowrap ${ui.heading}`}>
                      {spotlight.timeLabel || formatInTimezone(spotlight.startTimeIso, venueTz, 'time')}
                    </div>
                    <RectBadge label={stateLabel} className={statePillCls} />
                  </div>
                </div>
                <div className={`flex items-center justify-between gap-2 mt-2 pt-1.5 border-t text-[10px] font-medium tabular-nums min-w-0 ${isDarkMode ? 'border-white/[0.08]' : 'border-white/[0.12]'} ${ui.muted}`}>
                  <span className="truncate">Conf: <strong className={ui.heading}>{Number(spotlight.confirmedCount ?? 0)}</strong>{Number(spotlight.totalInvited ?? 0) > 0 ? `/${spotlight.totalInvited}` : ''}</span>
                  <span className="truncate">{spotlight.dateLabel || formatInTimezone(spotlight.startTimeIso, venueTz, 'date')}</span>
                  <span className="shrink-0">{spotlight.servesFood === false ? 'Ritual' : 'Meal'}</span>
                </div>
              </div>

              <div className={`flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] ${isLg ? 'grid grid-cols-1 xl:grid-cols-2 gap-1.5 content-start' : 'space-y-1'}`}>
                {upcomingRest.length > 0 ? upcomingRest.map((row) => (
                  <div key={row.id} className={`flex items-center justify-between gap-2 px-2.5 ${isSm ? 'py-1.5' : 'py-2'} rounded-[8px] min-w-0 ${ui.tile}`}>
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold min-w-0 flex-1 overflow-hidden ${ui.body}`}>
                      <Clock className={`w-3 h-3 shrink-0 ${isDarkMode ? 'text-[#DDD6FE]' : 'text-[#F5E6D3]'}`} />
                      <span className="truncate">{shortCeremonyTitle(row.title, row.phaseKey)}</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isSm && Number(row.confirmedCount ?? 0) > 0 && (
                        <span className={`text-[9.5px] font-semibold tabular-nums ${ui.muted}`}>{row.confirmedCount} pax</span>
                      )}
                      <span className={`text-[10.5px] font-semibold tabular-nums ${ui.muted}`}>
                        {row.timeLabel || formatInTimezone(row.startTimeIso, venueTz, 'time')}
                      </span>
                    </div>
                  </div>
                )) : (
                  <div className={`text-[10.5px] px-1 ${ui.muted}`}>No additional ceremonies scheduled.</div>
                )}
              </div>
            </div>
          ) : (
            <div className={`flex-1 rounded-[11px] px-3 py-3 flex flex-col items-center justify-center text-center gap-1 ${ui.tile}`}>
              <Calendar className={`w-4 h-4 ${ui.heading}`} />
              <p className={`text-[11.5px] font-semibold ${ui.body}`}>No ceremonies scheduled yet</p>
            </div>
          )}

          <div className={`shrink-0 flex items-center justify-between gap-2 min-w-0 text-[10.5px] font-medium ${ui.muted}`}>
            <span className="tabular-nums truncate min-w-0">{ceremonyRows.length} {plural(ceremonyRows.length, 'ceremony', 'ceremonies')} · {venueTz.split('/').pop()?.replace(/_/g, ' ')}</span>
            {!isPreview && handlers?.onNavigateSubTab && (
              <button type="button" onClick={(e) => jumpTo('ceremonies', e)} className={`font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}>
                <span>Ceremonies</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ── 4. ARRIVALS & PICKUPS (`Widget / Medium / 6` — Cool Emerald & Cyan-Teal) ── */
  if (definition.id === 'wedding_pickup_batches') {
    const venueTz = String(d.venueTimezone || 'Asia/Kolkata');
    const batchesCount = Math.max(0, Number(d.batchesCount ?? 0));
    const pickedUpFamilies = Math.max(0, Number(d.pickedUpCount ?? 0));
    const driverAssignedFamilies = Math.max(0, Number(d.driverAssignedCount ?? 0));
    const awaitingDriverFamilies = Math.max(0, Number(d.awaitingDriverCount ?? 0));
    const detailsPendingFamilies = Math.max(0, Number(d.detailsPendingCount ?? 0));

    const rawSlots: Array<{
      id: string;
      label: string;
      direction?: string;
      timeLabel?: string;
      vehicleLabel?: string;
      driverName?: string;
      completedCount: number;
      scheduledCount: number;
      totalStops: number;
    }> = Array.isArray(d.slots) ? d.slots : [];

    const slots = rawSlots.slice(0, 7);
    const axisLabels = buildUniqueBatchAxisLabels(slots);
    const hasRealSlots = slots.length > 0;
    const totalBatchCompleted = slots.reduce((s, x) => s + Math.max(0, Number(x.completedCount || 0)), 0);
    const totalBatchScheduled = slots.reduce((s, x) => s + Math.max(0, Number(x.scheduledCount || 0)), 0);
    const maxSlotTotal = Math.max(1, ...slots.map((s) => Math.max(0, Number(s.completedCount || 0)) + Math.max(0, Number(s.scheduledCount || 0))));
    const kpiPicked = hasRealSlots ? totalBatchCompleted : pickedUpFamilies;
    const kpiScheduled = hasRealSlots ? totalBatchScheduled : driverAssignedFamilies + awaitingDriverFamilies;
    const unitTag = hasRealSlots ? String(d.slotUnitLabel || 'pax') : 'fam';

    const hoveredSlot = hoveredPickupIdx !== null && slots[hoveredPickupIdx] ? slots[hoveredPickupIdx] : null;
    const headerBadge = awaitingDriverFamilies > 0 ? `${awaitingDriverFamilies} awaiting` : detailsPendingFamilies > 0 ? `${detailsPendingFamilies} timing due` : `${batchesCount} ${plural(batchesCount, 'vehicle')}`;

    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_pickup_batches" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2">
          <AuraHeader title="Arrivals & Pickups" headingCls={ui.heading} right={<RectBadge label={headerBadge} className={awaitingDriverFamilies > 0 ? ui.pillPurple : ui.pillEmerald} />} />

          <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'flex-col gap-2' : 'flex-col md:flex-row gap-3.5'} overflow-hidden`}>
            {/* Explicit shrink-0 KPI + fixed-height stacked vertical bar chart — bars can NEVER collapse! */}
            <div className={`flex min-w-0 overflow-hidden ${isSm ? 'items-end gap-2.5 shrink-0' : `flex-col justify-between gap-2 ${isLg ? 'md:w-[44%]' : 'md:w-[48%]'} shrink-0 md:border-r md:border-white/[0.12] md:pr-3.5`}`}>
              <div className={`flex ${isSm ? 'flex-col gap-1.5 shrink-0 min-w-[78px]' : 'flex-row items-center gap-5 shrink-0'}`}>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-[3px] shrink-0" style={{ backgroundColor: '#FFFFFF' }} />
                    <span className={`text-[10px] font-semibold ${ui.muted}`}>Picked Up</span>
                  </div>
                  <div className={`text-[18px] xl:text-[20px] font-bold tabular-nums leading-tight ${ui.heading}`}>
                    {kpiPicked}<span className={`text-[10px] font-medium ml-1 ${ui.muted}`}>{unitTag}</span>
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-[3px] shrink-0" style={{ backgroundColor: isDarkMode ? '#BAE6FD' : '#FEF9C3' }} />
                    <span className={`text-[10px] font-semibold ${ui.muted}`}>Scheduled</span>
                  </div>
                  <div className={`text-[18px] xl:text-[20px] font-bold tabular-nums leading-tight ${ui.heading}`}>
                    {kpiScheduled}<span className={`text-[10px] font-medium ml-1 ${ui.muted}`}>{unitTag}</span>
                  </div>
                </div>
              </div>

              <div className={`${isSm ? 'flex-1 min-w-0 h-[82px]' : 'w-full min-w-0 h-[108px]'} shrink-0 flex flex-col justify-end overflow-hidden`}>
                {hasRealSlots ? (
                  <div className={`h-full flex items-end justify-between ${isSm ? 'gap-1' : 'gap-1.5'} min-w-0`} onMouseLeave={() => setHoveredPickupIdx(null)}>
                    {slots.map((slot, idx) => {
                      const comp = Math.max(0, Number(slot.completedCount || 0));
                      const sched = Math.max(0, Number(slot.scheduledCount || 0));
                      const barBudget = isSm ? 56 : 80;
                      let compPx = comp > 0 ? Math.max(6, Math.round((comp / maxSlotTotal) * barBudget)) : 0;
                      let schedPx = sched > 0 ? Math.max(6, Math.round((sched / maxSlotTotal) * barBudget)) : 0;
                      const maxStackPx = comp > 0 && sched > 0 ? barBudget : barBudget + 2;
                      if (compPx + schedPx > maxStackPx) {
                        if (schedPx >= compPx) schedPx = Math.max(6, maxStackPx - compPx);
                        else compPx = Math.max(6, maxStackPx - schedPx);
                      }
                      const dim = hoveredPickupIdx !== null && hoveredPickupIdx !== idx;
                      return (
                        <div
                          key={slot.id}
                          onMouseEnter={() => setHoveredPickupIdx(idx)}
                          className={`h-full flex-1 flex flex-col items-center justify-end gap-1 min-w-0 overflow-hidden cursor-pointer transition-opacity duration-100 ${dim ? 'opacity-40' : 'opacity-100'}`}
                          title={`${slot.vehicleLabel || slot.label} (${slot.direction === 'departure' ? 'Departure' : 'Arrival'} · ${slot.timeLabel || 'TBD'} ${venueTz}): ${comp} picked / ${sched} scheduled ${unitTag}`}
                        >
                          <div className={`w-full ${isSm ? 'max-w-[16px] h-[64px]' : 'max-w-[26px] h-[88px]'} rounded-[5px] p-[2px] flex flex-col justify-end gap-[2px] ${ui.track}`}>
                            {sched > 0 && <div style={{ height: `${schedPx}px`, backgroundColor: isDarkMode ? '#BAE6FD' : '#FEF9C3' }} className="w-full rounded-[3.5px] shrink-0" />}
                            {comp > 0 && <div style={{ height: `${compPx}px`, backgroundColor: '#FFFFFF' }} className="w-full rounded-[3.5px] shrink-0" />}
                          </div>
                          <span className={`w-full text-center text-[8px] xl:text-[8.5px] font-semibold tabular-nums truncate ${ui.muted}`}>{axisLabels[idx]}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className={`h-full rounded-[9px] flex items-center justify-center gap-1.5 text-[11px] font-medium ${ui.tile} ${ui.muted}`}>
                    <Car className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">No shuttle batches yet</span>
                  </div>
                )}
              </div>
            </div>

            {/* Scrollable batch list — extra vehicles scroll smoothly without touching footer! */}
            <div className={`flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] ${isLg ? 'grid grid-cols-1 xl:grid-cols-2 gap-1.5 content-start' : 'space-y-1'}`}>
              {slots.map((s) => (
                <div key={`row-${s.id}`} className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] min-w-0 ${ui.tile}`}>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <div className={`text-[11px] font-semibold truncate ${ui.heading}`}>
                      {s.vehicleLabel || s.label}
                    </div>
                    <div className={`text-[9.5px] truncate ${ui.muted}`}>
                      {s.driverName || 'Driver unassigned'} · {s.totalStops} {plural(s.totalStops, 'stop')}
                    </div>
                  </div>
                  <RectBadge label={s.timeLabel || 'TBD'} className={ui.pillBlue} />
                </div>
              ))}
            </div>
          </div>

          <div className={`shrink-0 h-[22px] px-2 rounded-[7px] flex items-center justify-between gap-2 min-w-0 overflow-hidden text-[10px] font-semibold tabular-nums ${ui.readout}`}>
            <span className="truncate min-w-0">
              {hoveredSlot
                ? `${hoveredSlot.vehicleLabel || hoveredSlot.label}: ${hoveredSlot.completedCount} picked / ${hoveredSlot.scheduledCount} sched (${hoveredSlot.timeLabel || 'TBD'})`
                : String(d.nextArrivalLabel || `Fam: ${pickedUpFamilies} done · ${driverAssignedFamilies} assigned`)}
            </span>
            {!isPreview && handlers?.onNavigateSubTab && (
              <button type="button" onClick={(e) => jumpTo('pickups', e)} className={`inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}>
                <span>Pickups</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ── 5. CATERING & PLATES (`Widget / Medium / 8` — Teal-Emerald & Sky Blue) ── */
  if (definition.id === 'wedding_catering_dietary') {
    const perCeremony: Array<{ ceremonyId: string; title: string; totalPlates: number; kidsCount?: number; chauviharCount?: number; foodBreakdown: Array<{ label: string; count: number }> }> =
      Array.isArray(d.perCeremony) ? d.perCeremony : [];
    const activeCeremony = selectedCeremonyMealId !== 'all' ? perCeremony.find((c) => c.ceremonyId === selectedCeremonyMealId) || null : null;

    const rawEntries: Array<{ label: string; count: number }> = activeCeremony
      ? activeCeremony.foodBreakdown
      : Array.isArray(d.allEventsFoodBreakdown) && d.allEventsFoodBreakdown.length > 0
        ? d.allEventsFoodBreakdown
        : Array.isArray(d.dietaryEntries) && d.dietaryEntries.length > 0
          ? d.dietaryEntries
          : [
            { label: 'Vegetarian', count: Number(d.vegPlates ?? 0) },
            { label: 'Jain', count: Number(d.jainPlates ?? 0) },
            { label: 'Non-Vegetarian', count: Number(d.nonVegPlates ?? 0) },
          ];

    const sortedEntries = rawEntries
      .map((e) => ({ label: String(e.label || 'Meal'), count: Math.max(0, Number(e.count || 0)) }))
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count);

    const totalPlates = sortedEntries.reduce((sum, e) => sum + e.count, 0);
    const mealPcts = allocateMecePercentages(sortedEntries.map((e) => e.count));
    const maxPlates = Math.max(1, ...sortedEntries.map((e) => e.count));
    const kidsCount = Math.max(0, Number(activeCeremony ? activeCeremony.kidsCount ?? 0 : d.kidsCount ?? 0));
    const elderCount = Math.max(0, Number(d.elderCount ?? 0));
    const chauviharCount = Math.max(0, Number(activeCeremony ? activeCeremony.chauviharCount ?? 0 : d.chauviharCount ?? 0));
    const hoveredIdx = hoveredMealKey ? sortedEntries.findIndex((r) => r.label === hoveredMealKey) : -1;
    const hoveredRow = hoveredIdx >= 0 ? sortedEntries[hoveredIdx] : null;

    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_catering_dietary" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 justify-between gap-2.5">
          <div className="relative z-40 shrink-0 min-w-0">
            <AuraHeader
              title="Catering & Plates"
              headingCls={ui.heading}
              right={
                <div ref={mealMenuRef} className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setMealMenuOpen((v) => !v)}
                    aria-expanded={mealMenuOpen}
                    aria-haspopup="listbox"
                    className={`inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${ui.pill}`}
                  >
                    <span>{activeCeremony ? shortCeremonyTitle(activeCeremony.title) : 'All Food Events'}</span>
                    <ChevronDown className="w-3 h-3 shrink-0" />
                  </button>
                  {mealMenuOpen && (
                    <div role="listbox" className={`absolute right-0 mt-1 w-48 max-h-44 overflow-y-auto rounded-[10px] p-1 shadow-xl z-50 ${ui.dropdown}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedCeremonyMealId === 'all'}
                        onClick={() => { setSelectedCeremonyMealId('all'); setMealMenuOpen(false); }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-[11px] font-medium cursor-pointer ${selectedCeremonyMealId === 'all'
                          ? 'bg-white/[0.18] text-white font-semibold'
                          : 'hover:bg-white/[0.10]'
                          }`}
                      >
                        All Food Events
                      </button>
                      {perCeremony.map((cer) => (
                        <button
                          key={cer.ceremonyId}
                          type="button"
                          role="option"
                          aria-selected={selectedCeremonyMealId === cer.ceremonyId}
                          onClick={() => { setSelectedCeremonyMealId(cer.ceremonyId); setMealMenuOpen(false); }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-[11px] font-medium flex items-center justify-between gap-2 cursor-pointer ${selectedCeremonyMealId === cer.ceremonyId
                            ? 'bg-white/[0.18] text-white font-semibold'
                            : 'hover:bg-white/[0.10]'
                            }`}
                        >
                          <span>{shortCeremonyTitle(cer.title)}</span>
                          <span className="tabular-nums opacity-70">{cer.totalPlates}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              }
            />
          </div>

          <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'flex-col' : 'flex-col md:flex-row gap-4'} overflow-hidden`}>
            {/* Scrollable stacked dietary bars — ZERO label/bar collision & zero top-clip on overflow! */}
            <div className={`${isSm ? 'flex-1' : `${isLg ? 'md:w-[42%]' : 'md:w-[50%]'} shrink-0 md:border-r md:border-white/[0.12] md:pr-4`} min-w-0 min-h-0 overflow-y-auto overflow-x-hidden pr-1 flex flex-col [scrollbar-width:thin]`} onMouseLeave={() => setHoveredMealKey(null)}>
              <div className="my-auto flex flex-col gap-2.5">
                {sortedEntries.length > 0 ? sortedEntries.map((row, idx) => {
                  const pct = mealPcts[idx] ?? safePct(row.count, totalPlates);
                  const widthPct = Math.max(6, Math.min(100, Math.round((row.count / maxPlates) * 100)));
                  const dim = hoveredMealKey !== null && hoveredMealKey !== row.label;
                  const darkBarShades = [
                    'linear-gradient(90deg, #FFFFFF, #CCFBF1)',
                    'linear-gradient(90deg, #99F6E4, #F0FDFA)',
                    'linear-gradient(90deg, #A7F3D0, #ECFDF5)',
                  ];
                  const lightBarShades = [
                    'linear-gradient(90deg, #FFFFFF, #FFEDD5)',
                    'linear-gradient(90deg, #FED7AA, #FFF7ED)',
                    'linear-gradient(90deg, #FDBA74, #FFEDD5)',
                  ];
                  const grad = isDarkMode
                    ? darkBarShades[Math.min(idx, darkBarShades.length - 1)]
                    : lightBarShades[Math.min(idx, lightBarShades.length - 1)];
                  return (
                    <div
                      key={row.label}
                      onMouseEnter={() => setHoveredMealKey(row.label)}
                      className={`flex flex-col gap-1 shrink-0 transition-opacity duration-100 cursor-pointer ${dim ? 'opacity-40' : 'opacity-100'}`}
                      title={`${row.label}: ${row.count} (${pct}%)`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11.5px] leading-tight">
                        <span className={`font-semibold whitespace-nowrap overflow-hidden text-ellipsis ${ui.body}`}>{row.label}</span>
                        <span className={`font-bold tabular-nums whitespace-nowrap shrink-0 ${ui.heading}`}>
                          {row.count} <span className={`font-medium ${ui.muted}`}>({pct}%)</span>
                        </span>
                      </div>
                      <div className={`w-full h-3 rounded-[6px] p-[2px] ${ui.track}`}>
                        <div className="h-full rounded-[4px]" style={{ width: `${widthPct}%`, background: grad }} />
                      </div>
                    </div>
                  );
                }) : (
                  <div className={`rounded-[10px] px-3 py-4 text-center text-[11px] font-medium ${ui.tile} ${ui.muted}`}>
                    No confirmed plates yet.
                  </div>
                )}
              </div>
            </div>

            {!isSm && (
              <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-1.5">
                <div className={`shrink-0 flex items-center justify-between text-[10.5px] font-semibold ${ui.muted}`}>
                  <span>Per-Ceremony Plates</span>
                  <span className="tabular-nums">{perCeremony.length} events</span>
                </div>
                <div className={`flex-1 min-h-0 overflow-y-auto pr-1 [scrollbar-width:thin] ${isLg ? 'grid grid-cols-1 xl:grid-cols-2 gap-1.5 content-start' : 'space-y-1.5'}`}>
                  {perCeremony.length > 0 ? perCeremony.map((cer) => (
                    <button
                      key={cer.ceremonyId}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setSelectedCeremonyMealId((prev) => prev === cer.ceremonyId ? 'all' : cer.ceremonyId); }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] text-left cursor-pointer ${ui.tile} ${selectedCeremonyMealId === cer.ceremonyId ? 'ring-1 ring-white/40' : ''}`}
                    >
                      <span className={`text-[11.5px] font-semibold whitespace-nowrap overflow-hidden text-ellipsis ${ui.heading}`}>{shortCeremonyTitle(cer.title)}</span>
                      <RectBadge label={`${cer.totalPlates} plates`} className={ui.pill} />
                    </button>
                  )) : (
                    <div className={`rounded-[9px] px-3 py-4 text-center text-[11px] font-medium ${ui.tile} ${ui.muted}`}>No meal ceremonies scheduled.</div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className={`shrink-0 h-[22px] px-2 rounded-[7px] flex items-center justify-between gap-2 text-[10px] font-semibold tabular-nums ${ui.readout}`}>
            <span className="whitespace-nowrap overflow-hidden text-ellipsis">
              {hoveredRow
                ? `${hoveredRow.label}: ${hoveredRow.count} ${plural(hoveredRow.count, 'plate')} (${mealPcts[hoveredIdx] ?? safePct(hoveredRow.count, totalPlates)}%)`
                : `${totalPlates} Plates${chauviharCount > 0 ? ` · ${chauviharCount} Chauvihar` : ''} · ${kidsCount} kids${elderCount > 0 && !activeCeremony ? ` · ${elderCount} elders` : ''}`}
            </span>
            {!isPreview && handlers?.onNavigateSubTab && (
              <button type="button" onClick={(e) => jumpTo('ceremonies', e)} className={`inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}>
                <span>Meals</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ── 6. WHATSAPP INBOX (`Widget / Large / 7` — Indigo-Blue & Violet) ── */
  if (definition.id === 'wedding_reply_triage') {
    const audioReplies = Math.max(0, Number(d.audioReplies ?? 0));
    const textReplies = Math.max(0, Number(d.textReplies ?? 0));
    const followUps = Math.max(0, Number(d.followUps ?? 0));
    const unlinkedNums = Math.max(0, Number(d.unlinkedNums ?? 0));
    const noReplyCount = Math.max(0, Number(d.noReplyCount ?? 0));
    const pendingEligibleCount = Math.max(0, Number(d.pendingEligibleCount ?? 0));
    const totalPending = Math.max(0, Number(d.totalPending ?? audioReplies + textReplies + unlinkedNums));
    const threads: Array<{ id: string; name: string; snippet: string; type: 'audio' | 'text' | 'followup' | 'unlinked'; timeLabel?: string }> =
      Array.isArray(d.threads) ? d.threads : [];

    const trimmedQ = inboxQuery.trim().toLowerCase();
    const matchedThreads = trimmedQ
      ? threads.filter((t) => t.name.toLowerCase().includes(trimmedQ) || t.snippet.toLowerCase().includes(trimmedQ) || t.type.toLowerCase().includes(trimmedQ))
      : [];

    const iconChip = (_acc: CoolAccent, rowId?: string) =>
      isDarkMode
        ? rowId === 'audio'
          ? 'bg-white/[0.16] text-white'
          : rowId === 'text'
            ? 'bg-[#EDE9FE]/22 text-[#EDE9FE]'
            : rowId === 'followup'
              ? 'bg-[#DDD6FE]/20 text-[#DDD6FE]'
              : 'bg-[#C4B5FD]/20 text-[#EDE9FE]'
        : rowId === 'audio'
          ? 'bg-white/[0.16] text-white'
          : rowId === 'text'
            ? 'bg-[#FEF9C3]/22 text-[#FEF9C3]'
            : rowId === 'followup'
              ? 'bg-[#FDE68A]/22 text-[#FDE68A]'
              : 'bg-[#FCD34D]/20 text-[#FEF9C3]';

    const lightCountColor = (rowId: string) =>
      rowId === 'audio'
        ? 'text-white'
        : rowId === 'text'
          ? 'text-[#FEF9C3]'
          : rowId === 'followup'
            ? 'text-[#FDE68A]'
            : 'text-[#FFFFFF]';

    const categoryRows = [
      { id: 'audio', label: 'Voice Notes', sub: String(d.latestAudioSnippet || (audioReplies > 0 ? 'Voice reply awaiting review' : 'Clear')), count: audioReplies, badge: audioReplies > 0 ? 'Review' : 'Clear', acc: 'purple' as CoolAccent, icon: <Mic className="w-3.5 h-3.5" />, target: 'chats' },
      { id: 'text', label: 'Text Replies', sub: String(d.latestTextSnippet || (textReplies > 0 ? 'Guest message awaiting reply' : 'Clear')), count: textReplies, badge: textReplies > 0 ? 'Unread' : 'Clear', acc: 'blue' as CoolAccent, icon: <MessageSquareText className="w-3.5 h-3.5" />, target: 'chats' },
      { id: 'followup', label: 'Follow-Up', sub: String(d.latestFollowUpSnippet || (followUps > 0 ? 'RSVP changed with reply' : unlinkedNums > 0 ? `${unlinkedNums} unlinked` : 'Clear')), count: followUps + unlinkedNums, badge: followUps + unlinkedNums > 0 ? 'Action' : 'Clear', acc: 'purple' as CoolAccent, icon: unlinkedNums > 0 && followUps === 0 ? <Link2 className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />, target: 'chats' },
      { id: 'waiting', label: 'Awaiting RSVP', sub: noReplyCount > 0 ? `${pendingEligibleCount} eligible` : 'All responded', count: noReplyCount, badge: noReplyCount === 0 ? 'Done' : 'Pending', acc: 'emerald' as CoolAccent, icon: <MessageCircle className="w-3.5 h-3.5" />, target: noReplyCount > 0 && pendingEligibleCount > 0 ? 'broadcast_pending' : 'households' },
    ];

    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_reply_triage" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2">
          <AuraHeader title="WhatsApp Inbox" headingCls={ui.heading} right={<RectBadge label={totalPending > 0 ? `${totalPending} unread` : 'Caught up'} className={totalPending > 0 ? ui.pillPurple : ui.pillEmerald} />} />

          <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'flex-col gap-2' : 'flex-col md:flex-row gap-3.5'} overflow-hidden`}>
            <div className={`flex flex-col gap-2 min-w-0 overflow-hidden ${isSm ? 'flex-1 min-h-0' : `${isLg ? 'md:w-[34%]' : 'md:w-[44%]'} shrink-0 md:border-r md:border-white/[0.12] md:pr-3.5`}`}>
              <div onClick={(e) => e.stopPropagation()} className={`shrink-0 flex items-center gap-2 rounded-[9px] px-2.5 h-8 min-w-0 ${ui.tabBar}`}>
                <Search className={`w-3.5 h-3.5 shrink-0 ${ui.muted}`} />
                <input
                  type="text"
                  value={inboxQuery}
                  onChange={(e) => setInboxQuery(e.target.value)}
                  placeholder="Search replies, guests"
                  aria-label="Search WhatsApp inbox threads"
                  className={`w-full min-w-0 bg-transparent text-[11.5px] font-medium focus:outline-none ${ui.heading} ${isDarkMode ? 'placeholder:text-[#94A3B8]/80' : 'placeholder:text-white/[0.58]'}`}
                />
                {inboxQuery && (
                  <button type="button" onClick={() => setInboxQuery('')} aria-label="Clear search" className={`cursor-pointer ${ui.muted}`}>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin]">
                {trimmedQ && isSm ? (
                  <div className="space-y-1.5 min-w-0">
                    {matchedThreads.length > 0 ? matchedThreads.map((th) => (
                      <button key={th.id} type="button" onClick={(e) => jumpTo('chats', e)} className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] text-left min-w-0 cursor-pointer ${ui.tile}`}>
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <div className={`text-[12px] font-bold truncate ${ui.heading}`}>{th.name}</div>
                          <div className={`text-[10.5px] truncate ${ui.muted}`}>{th.snippet}</div>
                        </div>
                        {th.timeLabel && <RectBadge label={th.timeLabel} className={ui.pillBlue} />}
                      </button>
                    )) : (
                      <div className={`py-6 text-center text-[11px] font-medium ${ui.muted}`}>No replies matching &ldquo;{inboxQuery}&rdquo;</div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5 min-w-0">
                    {categoryRows.map((row) => (
                      <button key={row.id} type="button" onClick={(e) => jumpTo(row.target, e)} className={`flex items-center ${isSm ? 'gap-1.5 px-2 py-1.5' : 'gap-2 px-2.5 py-2'} rounded-[9px] text-left min-w-0 overflow-hidden cursor-pointer ${ui.tile}`}>
                        <div className={`${isSm ? 'w-7 h-7' : 'w-8 h-8'} rounded-[7px] flex items-center justify-center shrink-0 ${iconChip(row.acc, row.id)}`}>
                          {row.icon}
                        </div>
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <div className={`text-[14px] xl:text-[15px] font-bold tabular-nums leading-none ${isDarkMode ? ui.heading : lightCountColor(row.id)}`}>{row.count}</div>
                          <div className={`text-[9.5px] font-semibold leading-tight mt-0.5 truncate ${ui.muted}`}>{row.label}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {!isSm && (
              <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col gap-1.5">
                <div className={`shrink-0 flex items-center justify-between gap-2 text-[10.5px] font-semibold min-w-0 ${ui.muted}`}>
                  <span className="truncate">{trimmedQ ? `Matches for "${inboxQuery}"` : 'Recent Guest Replies'}</span>
                  <span className="tabular-nums shrink-0">{(trimmedQ ? matchedThreads : threads).length}</span>
                </div>
                <div className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] ${isLg ? 'grid grid-cols-1 xl:grid-cols-2 gap-1.5 content-start' : 'space-y-1.5'}`}>
                  {(trimmedQ ? matchedThreads : threads).length > 0 ? (trimmedQ ? matchedThreads : threads).map((th) => (
                    <button key={th.id} type="button" onClick={(e) => jumpTo('chats', e)} className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] text-left min-w-0 cursor-pointer ${ui.tile}`}>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className={`text-[12px] font-bold truncate ${ui.heading}`}>{th.name}</div>
                        <div className={`text-[10.5px] truncate ${ui.muted}`}>{th.snippet}</div>
                      </div>
                      {th.timeLabel && <RectBadge label={th.timeLabel} className={ui.pillBlue} />}
                    </button>
                  )) : (
                    <div className={`py-6 text-center text-[11px] font-medium ${ui.muted}`}>No recent replies yet.</div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0 flex items-center justify-between gap-2 min-w-0">
            {!isPreview && handlers?.onNavigateSubTab && pendingEligibleCount > 0 ? (
              <button type="button" onClick={(e) => jumpTo('broadcast_pending', e)} className={`h-7 px-2.5 rounded-[8px] text-[10.5px] font-semibold cursor-pointer truncate ${ui.cta}`}>
                Nudge Pending ({pendingEligibleCount})
              </button>
            ) : (
              <span className={`text-[10.5px] font-medium tabular-nums truncate min-w-0 ${ui.muted}`}>{noReplyCount} awaiting RSVP</span>
            )}
            {!isPreview && handlers?.onNavigateSubTab && (
              <button type="button" onClick={(e) => jumpTo('chats', e)} className={`text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}>
                <span>Open Chats</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ── OPTIONAL GALLERY WIDGETS (Strictly Cool Theme, Both Modes) ── */
  if (definition.id === 'wedding_readiness_radar') {
    const blockersCount = Math.max(0, Number(d.blockersCount ?? 0));
    const slides = Array.isArray(d.slides) && d.slides.length > 0 ? d.slides : [{ id: 'readiness', tag: 'Event Readiness', heroValue: String(d.formatted || `${blockersCount} Blockers`), headline: 'Action summary across rooms, guest messages & host sign-off.', ctaLabel: 'Open Rooms', targetSubTab: 'rooms' }];
    const safeIdx = spotlightIdx % slides.length;
    const slide = slides[safeIdx];
    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_ceremony_pulse" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <RectBadge label={slide.tag} className={ui.pillPurple} />
            {slides.length > 1 && !isPreview && (
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => setSpotlightIdx((p) => (p - 1 + slides.length) % slides.length)} className={`w-6 h-6 rounded-[7px] flex items-center justify-center cursor-pointer ${ui.tile}`}><ChevronLeft className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => setSpotlightIdx((p) => (p + 1) % slides.length)} className={`w-6 h-6 rounded-[7px] flex items-center justify-center cursor-pointer ${ui.tile}`}><ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
            )}
          </div>
          <div className="my-auto space-y-1.5">
            <div className={`text-[28px] font-bold tabular-nums leading-none ${ui.heading}`}>{slide.heroValue}</div>
            <p className={`text-[11.5px] ${ui.muted}`}>{slide.headline}</p>
          </div>
          {!isPreview && handlers?.onNavigateSubTab && slide.targetSubTab && (
            <button type="button" onClick={(e) => jumpTo(slide.targetSubTab, e)} className={`self-start inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-[11px] font-semibold cursor-pointer ${ui.cta}`}>
              <span>{slide.ctaLabel || 'Open'}</span><ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (definition.id === 'wedding_id_and_tickets_tracker') {
    const idUploaded = Math.max(0, Number(d.idUploaded ?? 0));
    const idMissing = Math.max(0, Number(d.idMissing ?? 0));
    const eligibleMembers = Math.max(0, Number(d.outstationMembers ?? 0));
    const ticketsUploaded = Math.max(0, Number(d.ticketsUploaded ?? 0));
    const ticketsPending = Math.max(0, Number(d.ticketsPending ?? 0));
    const idPct = eligibleMembers > 0 ? safePct(idUploaded, eligibleMembers) : 100;
    const totalTix = ticketsUploaded + ticketsPending;
    const tixPct = totalTix > 0 ? safePct(ticketsUploaded, totalTix) : 100;
    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_id_and_tickets_tracker" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2">
          <AuraHeader title="ID Proofs & Tickets" headingCls={ui.heading} right={<RectBadge label={`${idPct}% verified`} className={ui.pillBlue} />} />
          <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'flex-col justify-center' : 'flex-col md:flex-row items-stretch gap-3.5'} overflow-hidden`}>
            <div className={`grid grid-cols-2 gap-2 min-w-0 ${isSm ? '' : isLg ? 'md:w-[62%] shrink-0' : 'md:w-[54%] shrink-0'}`}>
              <div className={`px-2.5 py-2.5 rounded-[10px] flex flex-col justify-between min-w-0 overflow-hidden ${ui.tile}`}>
                <div className={`text-[10px] font-semibold truncate ${ui.muted}`}>Guest ID Proofs</div>
                <div className={`text-[21px] xl:text-[24px] font-bold tabular-nums leading-tight mt-0.5 truncate ${ui.heading}`}>{idUploaded}/{eligibleMembers}</div>
                <div className={`w-full h-1.5 rounded-[4px] overflow-hidden my-1.5 ${ui.track}`}>
                  <div className="h-full rounded-[4px]" style={{ width: `${idPct}%`, backgroundColor: '#FFFFFF' }} />
                </div>
                <div className={`text-[9.5px] tabular-nums truncate ${ui.muted}`}>{idMissing} Domestic/NRI due</div>
              </div>
              <div className={`px-2.5 py-2.5 rounded-[10px] flex flex-col justify-between min-w-0 overflow-hidden ${ui.tile}`}>
                <div className={`text-[10px] font-semibold truncate ${ui.muted}`}>Travel Tickets</div>
                <div className={`text-[21px] xl:text-[24px] font-bold tabular-nums leading-tight mt-0.5 truncate ${ui.heading}`}>{ticketsUploaded}</div>
                <div className={`w-full h-1.5 rounded-[4px] overflow-hidden my-1.5 ${ui.track}`}>
                  <div className="h-full rounded-[4px]" style={{ width: `${tixPct}%`, backgroundColor: isDarkMode ? '#BAE6FD' : '#FED7AA' }} />
                </div>
                <div className={`text-[9.5px] tabular-nums truncate ${ui.muted}`}>{ticketsPending} {plural(ticketsPending, 'family', 'families')} due</div>
              </div>
            </div>
            {!isSm && (
              <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col gap-1.5 md:border-l md:border-white/[0.12] md:pl-3.5">
                <span className={`text-[10.5px] font-semibold shrink-0 truncate ${ui.muted}`}>Vault Checklist</span>
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 space-y-1.5 [scrollbar-width:thin]">
                  {items.map((row, idx) => (
                    <div key={`${row.name}-${idx}`} className={`px-2.5 py-2 rounded-[9px] flex items-center justify-between gap-2 min-w-0 ${ui.tile}`}>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className={`text-[11.5px] font-semibold truncate ${ui.heading}`}>{row.name}</div>
                        <div className={`text-[10px] truncate ${ui.muted}`}>{row.category}</div>
                      </div>
                      <RectBadge label={String(row.status || '0')} className={ui.pill} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className={`shrink-0 flex items-center justify-between gap-2 min-w-0 text-[10.5px] font-medium ${ui.muted}`}>
            <span className="inline-flex items-center gap-1 min-w-0 truncate"><Ticket className="w-3 h-3 shrink-0" /><span className="truncate">Auto-purged after wedding</span></span>
            {!isPreview && handlers?.onNavigateSubTab && (
              <button type="button" onClick={(e) => jumpTo('households', e)} className={`font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}><span>Vault</span><ArrowUpRight className="w-3 h-3" /></button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (definition.id === 'wedding_whatsapp_delivery_health') {
    const sentToday = Math.max(0, Number(d.sentToday ?? 0));
    const scheduled24h = Math.max(0, Number(d.scheduled24h ?? 0));
    const failedCount = Math.max(0, Number(d.failedCount ?? 0));
    const optOutCount = Math.max(0, Number(d.optOutCount ?? 0));
    const approvedTemplates = Math.max(0, Number(d.approvedTemplatesCount ?? 0));
    const stats = isLg
      ? [
        { label: 'Sent 24h', val: sentToday },
        { label: 'Scheduled', val: scheduled24h },
        { label: 'Failed / DND', val: failedCount + optOutCount },
        { label: 'Templates', val: approvedTemplates },
      ]
      : [
        { label: 'Sent 24h', val: sentToday },
        { label: 'Scheduled', val: scheduled24h },
        { label: 'Failed / DND', val: failedCount + optOutCount },
      ];
    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        <AuraCardBackdrop cardKey="wedding_whatsapp_delivery_health" isDarkMode={isDarkMode} isPreview={isPreview} />
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2">
          <AuraHeader title="WhatsApp Health" headingCls={ui.heading} right={<RectBadge label={failedCount > 0 ? `${failedCount} failed` : 'Healthy'} className={failedCount > 0 ? ui.pillPurple : ui.pillEmerald} />} />
          <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'flex-col justify-center' : 'flex-col md:flex-row items-stretch gap-3.5'} overflow-hidden`}>
            <div className={`grid min-w-0 ${isLg ? 'grid-cols-2 md:grid-cols-4 md:w-[66%] shrink-0 gap-2' : isMd ? 'grid-cols-3 md:w-[54%] shrink-0 gap-2' : 'grid-cols-3 gap-1.5'}`}>
              {stats.map((stat) => (
                <div key={stat.label} className={`${isSm ? 'px-1.5 py-2' : 'px-2.5 py-2.5'} rounded-[10px] flex flex-col items-center justify-center text-center min-w-0 overflow-hidden ${ui.tile}`}>
                  <div className={`text-[20px] xl:text-[22px] font-bold tabular-nums leading-tight ${ui.heading}`}>{stat.val}</div>
                  <div className={`w-full text-[9.5px] font-semibold mt-0.5 truncate ${ui.muted}`}>{stat.label}</div>
                </div>
              ))}
            </div>
            {!isSm && (
              <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col gap-1.5 md:border-l md:border-white/[0.12] md:pl-3.5">
                <span className={`text-[10.5px] font-semibold shrink-0 truncate ${ui.muted}`}>Delivery Notes</span>
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 space-y-1.5 [scrollbar-width:thin]">
                  {items.map((row, idx) => (
                    <div key={`${row.name}-${idx}`} className={`px-2.5 py-2 rounded-[9px] flex items-center justify-between gap-2 min-w-0 ${ui.tile}`}>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className={`text-[11.5px] font-semibold truncate ${ui.heading}`}>{row.name}</div>
                        <div className={`text-[10px] truncate ${ui.muted}`}>{row.category}</div>
                      </div>
                      <RectBadge label={String(row.status || '0')} className={ui.pill} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className={`shrink-0 flex items-center justify-between gap-2 min-w-0 text-[10.5px] font-medium ${ui.muted}`}>
            <span className="truncate min-w-0">{optOutCount} DND protected · {approvedTemplates} templates</span>
            {!isPreview && handlers?.onNavigateSubTab && (
              <button type="button" onClick={(e) => jumpTo('broadcast', e)} className={`font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}><span>Broadcasts</span><ArrowUpRight className="w-3 h-3" /></button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ── Host Approvals (S / M / L) ── */
  const pendingCount = Math.max(0, Number(d.pendingCount ?? items.length ?? 0));
  const totalGates = Math.max(1, Number(d.totalGates ?? 3));
  const approvalPct = safePct(totalGates - pendingCount, totalGates);

  return (
    <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
      <AuraCardBackdrop cardKey="wedding_host_approvals" isDarkMode={isDarkMode} isPreview={isPreview} />
      <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-x-hidden justify-between gap-2">
        <AuraHeader title="Host Approvals" headingCls={ui.heading} right={<RectBadge label={pendingCount === 0 ? 'Clear' : `${pendingCount} pending`} className={pendingCount === 0 ? ui.pillEmerald : ui.pillPurple} />} />
        <div className={`flex-1 min-h-0 min-w-0 flex ${isSm ? 'items-center gap-2' : 'flex-col md:flex-row items-stretch gap-3.5'} overflow-hidden`}>
          <div className={`${isSm ? 'px-2.5 py-2' : 'px-3 py-2.5'} rounded-[10px] flex flex-col items-center justify-center text-center shrink-0 ${ui.tile} ${isLg ? 'md:w-[24%]' : isMd ? 'md:w-[30%]' : ''}`}>
            <div className={`${isSm ? 'text-[22px]' : 'text-[26px]'} font-bold tabular-nums leading-none ${ui.heading}`}>{approvalPct}%</div>
            <div className={`text-[9.5px] font-semibold mt-1 whitespace-nowrap ${ui.muted}`}>{totalGates - pendingCount}/{totalGates} Signed</div>
            {!isSm && (
              <div className={`w-full h-1.5 rounded-[4px] overflow-hidden mt-2 ${ui.track}`}>
                <div className="h-full rounded-[4px]" style={{ width: `${approvalPct}%`, backgroundColor: isDarkMode ? '#DDD6FE' : '#FEF9C3' }} />
              </div>
            )}
          </div>
          <div className={`flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] ${isLg ? 'grid grid-cols-1 xl:grid-cols-3 gap-2 content-stretch' : 'space-y-1.5'}`}>
            {items.slice(0, 3).map((row, idx) => (
              <div key={`${row.name}-${idx}`} className={`px-2 ${isLg ? 'py-3 flex-col items-start justify-between' : 'py-1.5 items-center justify-between'} rounded-[9px] flex gap-1.5 min-w-0 ${ui.tile}`}>
                <div className="min-w-0 flex-1 overflow-hidden">
                  <div className={`text-[11px] font-semibold truncate ${ui.heading}`}>{row.name}</div>
                  {!isSm && <div className={`text-[10px] truncate mt-0.5 ${ui.muted}`}>{row.category}</div>}
                </div>
                <span className={`text-[9.5px] font-semibold inline-flex items-center gap-1 shrink-0 ${ui.body}`}>
                  {pendingCount === 0 ? (
                    <CheckCircle2 className="w-3 h-3 text-white shrink-0" />
                  ) : (
                    <ShieldCheck className={`w-3 h-3 shrink-0 ${isDarkMode ? 'text-[#DDD6FE]' : 'text-[#FEF9C3]'}`} />
                  )}{row.status}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className={`shrink-0 flex items-center justify-between gap-2 min-w-0 text-[10.5px] font-medium ${ui.muted}`}>
          <span className="truncate min-w-0">Theme &amp; Schedule Lock</span>
          {!isPreview && handlers?.onNavigateSubTab && (
            <button type="button" onClick={(e) => jumpTo('theme_design', e)} className={`font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 hover:underline ${ui.link}`}><span>Design Studio</span><ArrowUpRight className="w-3 h-3" /></button>
          )}
        </div>
      </div>
    </div>
  );
};

export const WeddingBentoCardContent = memo(WeddingBentoCardContentInner);
