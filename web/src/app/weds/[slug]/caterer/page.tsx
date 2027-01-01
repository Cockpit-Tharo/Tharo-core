'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Lock,
  Moon,
  Printer,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { CatererPrintModal, type PrintContentMode } from './CatererPrintModal';

interface BreakdownCountItem {
  key: string;
  label: string;
  count: number;
  isNonVeg?: boolean;
}

interface AllergyCountItem {
  key: string;
  label: string;
  count: number;
}

interface StatusCounts {
  confirmed: number;
  pending: number;
  cancelled: number;
  totalInvited: number;
}

interface CatererCeremonyRow {
  ceremonyId: string;
  title: string;
  phaseKey?: string;
  startTime: string;
  endTime?: string;
  dateTimeFormatted?: string;
  delayMinutes: number;
  state: string;
  liveState?: string;
  venueName: string;
  usingBackupVenue: boolean;
  venueSwapped?: boolean;
  servingStyle?: string;
  servesFood?: boolean;
  servesBar?: boolean;
  pureVegOnly?: boolean;
  barDisabled?: boolean;
  counts?: StatusCounts;
  foodBreakdown?: BreakdownCountItem[];
  drinkBreakdown?: BreakdownCountItem[];
  attendingCount: number;
  maybeCount: number;
  pendingCount?: number;
  declinedCount?: number;
  configuredDietaryCounts?: Record<string, number>;
  allergySummary?: AllergyCountItem[];
}

interface CatererPayload {
  agency?: { name: string };
  wedding?: {
    title: string;
    coupleNames?: string | { partner1?: string; partner2?: string };
    city?: string;
    dateRangeLabel?: string;
    venueTimezone?: string;
  };
  rsvpMenuConfig?: {
    foodOptions: Array<{ key: string; label: string; isNonVeg?: boolean }>;
    barEnabled: boolean;
    barLabel: string;
    drinkOptions: Array<{ key: string; label: string }>;
  };
  dashboardAllCeremonies?: StatusCounts;
  mealNotesCount?: number;
  drinkNotesCount?: number;
  perCeremony?: CatererCeremonyRow[];
  weddingTitle?: string;
  coupleNames?: string | { partner1?: string; partner2?: string };
  venueCity?: string;
  venueTimezone?: string;
  generatedAt: string;
  rsvpConfig?: {
    configuredDietaryOptions?: Array<{ key: string; label: string; isNonVeg?: boolean }>;
    barEnabled: boolean;
    barLabel: string;
    drinkOptions?: Array<{ key: string; label: string }>;
  };
  summary?: {
    mealNotesCount?: number;
    drinkNotesCount?: number;
    perCeremony: CatererCeremonyRow[];
  };
}

type CategoryFilter = 'all' | 'food' | 'drinks';

const CATERER_THEME_STORAGE_KEY = 'tharo_caterer_theme_mode';

const SERVING_STYLE_LABELS: Record<string, string> = {
  plated: 'Plated Service',
  thali: 'Sit-Down Thali',
  family_style: 'Family Style',
  sit_down: 'Sit-Down Service',
};

function resolveSafeTimeZone(rawTz?: string): string {
  const candidate = String(rawTz || '').trim() || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

function buildClientWeddingHeading(
  coupleNames?: string | { partner1?: string; partner2?: string },
  weddingTitle?: string
): string {
  let couple = '';
  if (typeof coupleNames === 'string' && coupleNames.trim()) {
    couple = coupleNames.trim();
  } else if (coupleNames && typeof coupleNames === 'object') {
    couple = [coupleNames.partner1, coupleNames.partner2].filter(Boolean).join(' & ').trim();
  }
  if (couple) {
    return /wedding$/i.test(couple) ? couple : `${couple}'s Wedding`;
  }
  const cleanTitle = String(weddingTitle || '').trim();
  return cleanTitle || 'Wedding Celebration';
}

function formatFallbackDateRange(ceremonies: CatererCeremonyRow[], tz: string): string {
  if (!ceremonies || ceremonies.length === 0) return '';
  const timestamps = ceremonies
    .map((c) => new Date(c.startTime).getTime())
    .filter((ms) => !Number.isNaN(ms))
    .sort((a, b) => a - b);
  if (timestamps.length === 0) return '';
  const safeTz = resolveSafeTimeZone(tz);
  try {
    const first = new Date(timestamps[0]);
    const last = new Date(timestamps[timestamps.length - 1]);
    const fmtDay = (d: Date) =>
      new Intl.DateTimeFormat('en-IN', { timeZone: safeTz, day: 'numeric' }).format(d);
    const fmtMon = (d: Date) =>
      new Intl.DateTimeFormat('en-IN', { timeZone: safeTz, month: 'short' }).format(d);
    const fmtYr = (d: Date) =>
      new Intl.DateTimeFormat('en-IN', { timeZone: safeTz, year: 'numeric' }).format(d);
    if (fmtYr(first) === fmtYr(last) && fmtMon(first) === fmtMon(last) && fmtDay(first) === fmtDay(last)) {
      return `${fmtDay(first)} ${fmtMon(first)} ${fmtYr(first)}`;
    }
    if (fmtYr(first) === fmtYr(last) && fmtMon(first) === fmtMon(last)) {
      return `${fmtDay(first)}–${fmtDay(last)} ${fmtMon(first)} ${fmtYr(first)}`;
    }
    return `${fmtDay(first)} ${fmtMon(first)} – ${fmtDay(last)} ${fmtMon(last)} ${fmtYr(last)}`;
  } catch {
    return '';
  }
}

function formatCeremonyTime(iso: string, tz: string, delayMins = 0): string {
  const safeTz = resolveSafeTimeZone(tz);
  try {
    const dt = new Date(new Date(iso).getTime() + Number(delayMins || 0) * 60_000);
    const dayDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: safeTz,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(dt);
    const clock = new Intl.DateTimeFormat('en-IN', {
      timeZone: safeTz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    return `${dayDate} · ${clock}`;
  } catch {
    return '';
  }
}

function formatSyncTime(iso: string, tz: string): string {
  const safeTz = resolveSafeTimeZone(tz);
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: safeTz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatServiceStyleLabel(raw?: string): string | null {
  const k = String(raw || '').trim().toLowerCase();
  if (!k || k === 'buffet') return null;
  return SERVING_STYLE_LABELS[k] || k.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function resolveCeremonyCounts(row: CatererCeremonyRow): StatusCounts {
  if (row.counts) return row.counts;
  const confirmed = Number(row.attendingCount || 0);
  const pending = Number(row.pendingCount || 0) + Number(row.maybeCount || 0);
  const cancelled = Number(row.declinedCount || 0);
  return {
    confirmed,
    pending,
    cancelled,
    totalInvited: confirmed + pending + cancelled,
  };
}

export default function LiveCatererSheetPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = String(params?.slug || '');
  const token = searchParams.get('t') || '';

  const [data, setData] = useState<CatererPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [nightMode, setNightMode] = useState(false);

  const [selectedScope, setSelectedScope] = useState<'all' | string>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [cerMenuOpen, setCerMenuOpen] = useState(false);
  const cerMenuRef = useRef<HTMLDivElement | null>(null);

  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printScope, setPrintScope] = useState<'all' | string>('all');
  const [printContentMode, setPrintContentMode] = useState<PrintContentMode>('all');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(CATERER_THEME_STORAGE_KEY);
      if (saved === 'dark') {
        setNightMode(true);
        return;
      }
      if (saved === 'light') {
        setNightMode(false);
        return;
      }
    } catch {}
    const prefersDark =
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ||
      document.documentElement.classList.contains('dark');
    setNightMode(Boolean(prefersDark));
  }, []);

  // Synchronize top safe-area & theme attribute cleanly with Light / Night Kitchen mode
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const bgHex = nightMode ? '#0a0a0c' : '#f8f9fb';
    const rootEl = document.querySelector<HTMLElement>('.weds-caterer-root');
    if (rootEl) {
      rootEl.setAttribute('data-caterer-theme', nightMode ? 'dark' : 'light');
    }

    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = bgHex;
    document.body.style.backgroundColor = bgHex;

    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    let createdMeta = false;
    const prevMeta = meta?.getAttribute('content') || '';
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
      createdMeta = true;
    }
    meta.setAttribute('content', bgHex);

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (createdMeta && meta?.parentNode) {
        meta.parentNode.removeChild(meta);
      } else if (meta && prevMeta) {
        meta.setAttribute('content', prevMeta);
      }
    };
  }, [nightMode]);

  useEffect(() => {
    if (!cerMenuOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (cerMenuRef.current && !cerMenuRef.current.contains(e.target as Node)) {
        setCerMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCerMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [cerMenuOpen]);

  const toggleNightMode = () => {
    setNightMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CATERER_THEME_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {}
      return next;
    });
  };

  const fetchSheet = useCallback(
    async (isManualRefresh = false) => {
      if (!slug || !token) {
        setData(null);
        setSelectedScope('all');
        setPrintScope('all');
        setRevoked(true);
        setError('This kitchen link has expired — ask the planner for the updated link.');
        setLoading(false);
        return;
      }
      if (isManualRefresh) setRefreshing(true);
      try {
        const res = await fetch(
          `${WEDDING_API_BASE}/caterer/${encodeURIComponent(slug)}?t=${encodeURIComponent(token)}`,
          { cache: 'no-store', credentials: 'include' }
        );
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          if (
            res.status === 401 ||
            res.status === 403 ||
            json?.code === 'CATERER_LINK_FORBIDDEN'
          ) {
            setData(null);
            setSelectedScope('all');
            setPrintScope('all');
            setPrintModalOpen(false);
            setRevoked(true);
            setError('This kitchen link has expired — ask the planner for the updated link.');
          } else {
            setRevoked(false);
            setError(json?.error || 'Unable to refresh meal counts.');
          }
        } else {
          const json = (await res.json()) as CatererPayload;
          setData(json);
          setRevoked(false);
          setError(null);
        }
      } catch {
        setError('Unable to reach server — tap Refresh to try again.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [slug, token]
  );

  useEffect(() => {
    void fetchSheet(false);
    if (revoked) return;
    const id = setInterval(() => void fetchSheet(false), 30_000);
    return () => clearInterval(id);
  }, [fetchSheet, revoked]);

  const perCeremony = useMemo(
    () => data?.perCeremony || data?.summary?.perCeremony || [],
    [data?.perCeremony, data?.summary?.perCeremony]
  );

  // Keep selectedScope valid if ceremonies change
  useEffect(() => {
    if (
      selectedScope !== 'all' &&
      !perCeremony.some((c) => String(c.ceremonyId) === String(selectedScope))
    ) {
      setSelectedScope('all');
    }
  }, [perCeremony, selectedScope]);

  const venueTimezone = resolveSafeTimeZone(
    data?.wedding?.venueTimezone || data?.venueTimezone
  );
  const agencyName = String(data?.agency?.name || 'Wedding Hospitality').trim();
  const weddingHeading = buildClientWeddingHeading(
    data?.wedding?.coupleNames || data?.coupleNames,
    data?.wedding?.title || data?.weddingTitle
  );
  const weddingCity = String(data?.wedding?.city || data?.venueCity || '').trim();
  const dateRangeLabel =
    String(data?.wedding?.dateRangeLabel || '').trim() ||
    formatFallbackDateRange(perCeremony, venueTimezone);
  const headerMetaLine = [weddingCity, dateRangeLabel].filter(Boolean).join(' · ');

  const menuFoodOptions = useMemo(() => {
    return (
      data?.rsvpMenuConfig?.foodOptions ||
      data?.rsvpConfig?.configuredDietaryOptions ||
      []
    );
  }, [data?.rsvpMenuConfig?.foodOptions, data?.rsvpConfig?.configuredDietaryOptions]);

  const barEnabled = Boolean(
    data?.rsvpMenuConfig ? data.rsvpMenuConfig.barEnabled : data?.rsvpConfig?.barEnabled
  );
  const menuDrinkOptions = useMemo(() => {
    return data?.rsvpMenuConfig?.drinkOptions || data?.rsvpConfig?.drinkOptions || [];
  }, [data?.rsvpMenuConfig?.drinkOptions, data?.rsvpConfig?.drinkOptions]);

  const selectedCeremony = useMemo(
    () =>
      selectedScope === 'all'
        ? null
        : perCeremony.find((row) => String(row.ceremonyId) === String(selectedScope)) || null,
    [perCeremony, selectedScope]
  );

  const dashboardCounts: StatusCounts = useMemo(() => {
    if (selectedCeremony) return resolveCeremonyCounts(selectedCeremony);
    if (data?.dashboardAllCeremonies) return data.dashboardAllCeremonies;
    return perCeremony.reduce<StatusCounts>(
      (acc, row) => {
        const c = resolveCeremonyCounts(row);
        acc.confirmed += c.confirmed;
        acc.pending += c.pending;
        acc.cancelled += c.cancelled;
        acc.totalInvited += c.totalInvited;
        return acc;
      },
      { confirmed: 0, pending: 0, cancelled: 0, totalInvited: 0 }
    );
  }, [data?.dashboardAllCeremonies, perCeremony, selectedCeremony]);

  const visibleCeremonies = useMemo(
    () => (selectedCeremony ? [selectedCeremony] : perCeremony),
    [perCeremony, selectedCeremony]
  );

  const openPrintConfigurator = () => {
    setCerMenuOpen(false);
    setPrintScope(selectedScope);
    setPrintContentMode(categoryFilter);
    setPrintModalOpen(true);
  };

  const handleConfirmPrint = () => {
    setPrintModalOpen(false);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.print();
        });
      });
    }
  };

  // Dedicated Print BEO Dataset (strictly respects Print Scope + 4 Content Modes)
  const printCeremonies = useMemo(() => {
    if (printScope === 'all') return perCeremony;
    const hit = perCeremony.find((c) => String(c.ceremonyId) === String(printScope));
    return hit ? [hit] : perCeremony;
  }, [perCeremony, printScope]);

  const printCountsSummary = useMemo(() => {
    return printCeremonies.reduce<StatusCounts>(
      (acc, row) => {
        const c = resolveCeremonyCounts(row);
        acc.confirmed += c.confirmed;
        acc.pending += c.pending;
        acc.cancelled += c.cancelled;
        acc.totalInvited += c.totalInvited;
        return acc;
      },
      { confirmed: 0, pending: 0, cancelled: 0, totalInvited: 0 }
    );
  }, [printCeremonies]);

  const printFoodColumns = useMemo(() => {
    if (printContentMode === 'drinks') return [];
    const anyFoodActive = printCeremonies.some((c) => c.servesFood !== false);
    if (!anyFoodActive) return [];
    const seen = new Map<string, string>();
    for (const opt of menuFoodOptions) {
      seen.set(opt.key, opt.label);
    }
    for (const cer of printCeremonies) {
      for (const f of cer.foodBreakdown || []) {
        if (!seen.has(f.key)) seen.set(f.key, f.label);
      }
    }
    return Array.from(seen.entries()).map(([key, label]) => ({ key, label }));
  }, [menuFoodOptions, printCeremonies, printContentMode]);

  const printDrinkColumns = useMemo(() => {
    if (printContentMode === 'food' || !barEnabled) return [];
    const anyBarCeremony = printCeremonies.some((c) => Boolean(c.servesBar));
    if (!anyBarCeremony) return [];
    const seen = new Map<string, string>();
    for (const opt of menuDrinkOptions) {
      seen.set(opt.key, opt.label);
    }
    for (const cer of printCeremonies) {
      for (const d of cer.drinkBreakdown || []) {
        if (!seen.has(d.key)) seen.set(d.key, d.label);
      }
    }
    return Array.from(seen.entries()).map(([key, label]) => ({ key, label }));
  }, [barEnabled, menuDrinkOptions, printCeremonies, printContentMode]);

  const printModeLabel = useMemo(() => {
    const scopeText =
      printScope === 'all'
        ? 'All Ceremonies'
        : `Single Ceremony — ${printCeremonies[0]?.title || 'Selected Event'}`;
    const contentText =
      printContentMode === 'food'
        ? 'Food Only'
        : printContentMode === 'drinks'
          ? 'Drinks & Bar Only'
          : 'All (Food & Drinks)';
    return `${scopeText} · ${contentText}`;
  }, [printCeremonies, printContentMode, printScope]);

  // Surface tokens (Daylight #f8f9fb/#ffffff and Obsidian Dark #0a0a0c/#14151a/#1c1c22)
  const pageBgCls = nightMode
    ? 'bg-[#0a0a0c] text-zinc-100'
    : 'bg-[#f8f9fb] text-slate-950';
  const cardCls = nightMode
    ? 'bg-[#14151a] border-white/[0.08] text-zinc-100'
    : 'bg-white border-slate-900/[0.09] text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
  const tileCls = nightMode
    ? 'bg-[#1c1c22] border border-white/[0.06]'
    : 'bg-[#f8f9fb] border border-slate-900/[0.06]';
  const iconBtnCls = nightMode
    ? 'bg-[#14151a] hover:bg-[#1c1c22] border-white/[0.11] text-zinc-200'
    : 'bg-white hover:bg-slate-100 border-slate-900/[0.1] text-slate-800';
  const mutedTextCls = nightMode ? 'text-zinc-400' : 'text-slate-600';

  const syncedClock = data?.generatedAt ? formatSyncTime(data.generatedAt, venueTimezone) : '';

  const hasMultiCeremonyGrid = visibleCeremonies.length > 1;
  const isSingleCeremonyView = !hasMultiCeremonyGrid;

  return (
    <>
      {/* SCREEN UI (hidden automatically during print) */}
      <main
        className={`min-h-[100dvh] w-full pt-[max(1rem,calc(env(safe-area-inset-top)+0.5rem))] pb-[max(2.25rem,calc(env(safe-area-inset-bottom)+1.25rem))] pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))] transition-colors duration-200 print:hidden ${pageBgCls}`}
      >
        <div className="weds-caterer-container @container/shell max-w-6xl mx-auto w-full space-y-4 sm:space-y-5">
          {/* Clean 3-Line Header + Consistent Neutral Action Boxes Top-Right */}
          <header
            className={`flex items-start justify-between gap-3 sm:gap-4 border-b pb-4 ${
              nightMode ? 'border-white/[0.08]' : 'border-slate-900/[0.09]'
            }`}
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <p
                className={`text-xs font-semibold tracking-wide leading-snug break-words ${
                  nightMode ? 'text-emerald-400' : 'text-teal-700'
                }`}
              >
                {agencyName}
              </p>
              <h1 className="text-lg min-[380px]:text-xl sm:text-2xl font-bold tracking-tight leading-snug [overflow-wrap:anywhere]">
                {weddingHeading}
              </h1>
              {headerMetaLine && (
                <p className={`text-xs font-medium leading-snug break-words ${mutedTextCls}`}>
                  {headerMetaLine}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={toggleNightMode}
                title={nightMode ? 'Switch to Daylight mode' : 'Switch to Night Kitchen mode'}
                aria-label={nightMode ? 'Switch to Daylight mode' : 'Switch to Night Kitchen mode'}
                className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border inline-flex items-center justify-center transition-colors active:scale-[0.97] cursor-pointer ${iconBtnCls}`}
              >
                {nightMode ? (
                  <Sun className="w-[18px] h-[18px] text-zinc-200" />
                ) : (
                  <Moon className="w-[18px] h-[18px]" />
                )}
              </button>

              <button
                type="button"
                onClick={openPrintConfigurator}
                disabled={!data}
                title="Print Kitchen Sheet"
                aria-label="Open print kitchen sheet options"
                className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border inline-flex items-center justify-center transition-colors active:scale-[0.97] cursor-pointer disabled:opacity-45 ${iconBtnCls}`}
              >
                <Printer className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                disabled={refreshing}
                onClick={() => void fetchSheet(true)}
                title="Refresh counts"
                aria-label="Refresh meal and drink counts"
                className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border inline-flex items-center justify-center transition-colors active:scale-[0.97] cursor-pointer disabled:opacity-60 ${iconBtnCls}`}
              >
                <RefreshCw className={`w-[18px] h-[18px] ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </header>

          {loading && !data ? (
            <div className={`rounded-2xl border p-8 text-center text-sm ${cardCls} ${mutedTextCls}`}>
              Loading kitchen counts…
            </div>
          ) : revoked || (error && !data) ? (
            <div
              className={`rounded-2xl border p-6 text-center space-y-3 ${
                nightMode
                  ? 'bg-[#14151a] border-rose-500/35 text-rose-200'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <Lock className="w-5 h-5 mx-auto opacity-85" />
              <p className="text-sm font-semibold">
                {error || 'This kitchen link has expired — ask the planner for the updated link.'}
              </p>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void fetchSheet(true)}
                className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Try Again</span>
              </button>
            </div>
          ) : data ? (
            <>
              {error && (
                <div
                  className={`rounded-2xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 ${
                    nightMode
                      ? 'bg-[#1c1c22] border-amber-500/35 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    disabled={refreshing}
                    onClick={() => void fetchSheet(true)}
                    className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* DASHBOARD — Strictly 3 Equal Boxes in 1 Single Horizontal Row */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[13px] font-semibold">Dashboard</h2>
                  {((data.mealNotesCount ?? data.summary?.mealNotesCount ?? 0) > 0 ||
                    (data.drinkNotesCount ?? data.summary?.drinkNotesCount ?? 0) > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      {(data.mealNotesCount ?? data.summary?.mealNotesCount ?? 0) > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            nightMode
                              ? 'bg-[#1c1c22] text-zinc-200 border-white/10'
                              : 'bg-white text-slate-800 border-slate-900/[0.08]'
                          }`}
                        >
                          Meal Notes: {data.mealNotesCount ?? data.summary?.mealNotesCount ?? 0}
                        </span>
                      )}
                      {(data.drinkNotesCount ?? data.summary?.drinkNotesCount ?? 0) > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            nightMode
                              ? 'bg-[#1c1c22] text-zinc-200 border-white/10'
                              : 'bg-white text-slate-800 border-slate-900/[0.08]'
                          }`}
                        >
                          Drink Notes: {data.drinkNotesCount ?? data.summary?.drinkNotesCount ?? 0}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:gap-4 tabular-nums">
                  <div className={`rounded-2xl border p-3 sm:p-4 min-w-0 ${cardCls}`}>
                    <div className={`text-[11px] sm:text-xs font-semibold leading-tight ${mutedTextCls}`}>
                      Confirmed
                    </div>
                    <div
                      className={`text-xl min-[380px]:text-2xl sm:text-[26px] font-bold mt-1.5 leading-none ${
                        nightMode ? 'text-emerald-400' : 'text-teal-700'
                      }`}
                    >
                      {dashboardCounts.confirmed}
                    </div>
                  </div>

                  <div className={`rounded-2xl border p-3 sm:p-4 min-w-0 ${cardCls}`}>
                    <div className={`text-[11px] sm:text-xs font-semibold leading-tight ${mutedTextCls}`}>
                      Pending
                    </div>
                    <div
                      className={`text-xl min-[380px]:text-2xl sm:text-[26px] font-bold mt-1.5 leading-none ${
                        nightMode ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      {dashboardCounts.pending}
                    </div>
                  </div>

                  <div className={`rounded-2xl border p-3 sm:p-4 min-w-0 ${cardCls}`}>
                    <div className={`text-[11px] sm:text-xs font-semibold leading-tight ${mutedTextCls}`}>
                      Declined
                    </div>
                    <div
                      className={`text-xl min-[380px]:text-2xl sm:text-[26px] font-bold mt-1.5 leading-none ${
                        nightMode ? 'text-rose-300' : 'text-rose-700'
                      }`}
                    >
                      {dashboardCounts.cancelled}
                    </div>
                  </div>
                </div>
              </section>

              {/* FILTER TOOLBAR — Custom Apple HIG Ceremony Popover + All | Food | Drinks Segmented Control */}
              <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
                {/* Custom Popover Dropdown (NO native <select>, NO horizontal pill scroll) */}
                <div ref={cerMenuRef} className="relative w-full sm:w-[280px] md:w-[320px] max-w-full shrink-0">
                  <button
                    type="button"
                    aria-expanded={cerMenuOpen}
                    aria-haspopup="listbox"
                    onClick={() => setCerMenuOpen((v) => !v)}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${cardCls}`}
                  >
                    <span className="truncate text-left">
                      {selectedCeremony ? selectedCeremony.title : 'All Ceremonies'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        cerMenuOpen ? 'rotate-180' : ''
                      } ${mutedTextCls}`}
                    />
                  </button>

                  {cerMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Filter by ceremony"
                      className={`caterer-popover-panel absolute left-0 right-0 sm:right-auto sm:w-[min(360px,calc(100vw-3rem))] mt-1.5 z-40 rounded-2xl border shadow-2xl p-1.5 max-h-[min(320px,52dvh)] overflow-y-auto overscroll-contain ${cardCls}`}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedScope === 'all'}
                        onClick={() => {
                          setSelectedScope('all');
                          setCerMenuOpen(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                          selectedScope === 'all'
                            ? nightMode
                              ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                              : 'bg-teal-50 text-teal-800 font-semibold'
                            : nightMode
                              ? 'hover:bg-[#1c1c22] text-zinc-200'
                              : 'hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">All Ceremonies</div>
                          <div className={`text-[11px] font-normal ${mutedTextCls}`}>
                            {perCeremony.length} {perCeremony.length === 1 ? 'ceremony' : 'ceremonies'}
                          </div>
                        </div>
                        {selectedScope === 'all' && <Check className="w-4 h-4 shrink-0" />}
                      </button>

                      {perCeremony.map((row) => {
                        const isSelected = String(row.ceremonyId) === String(selectedScope);
                        const rowTime =
                          row.dateTimeFormatted ||
                          formatCeremonyTime(row.startTime, venueTimezone, row.delayMinutes);
                        return (
                          <button
                            key={row.ceremonyId}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedScope(String(row.ceremonyId));
                              setCerMenuOpen(false);
                            }}
                            className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                              isSelected
                                ? nightMode
                                  ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                                  : 'bg-teal-50 text-teal-800 font-semibold'
                                : nightMode
                                  ? 'hover:bg-[#1c1c22] text-zinc-200'
                                  : 'hover:bg-slate-100 text-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{row.title}</div>
                              <div className={`text-[11px] font-normal truncate ${mutedTextCls}`}>
                                {[row.venueName, rowTime].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                            {isSelected && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* All | Food | Drinks Segmented Control */}
                <div
                  role="tablist"
                  aria-label="Filter menu breakdown"
                  className={`grid grid-cols-3 sm:inline-grid sm:grid-flow-col sm:auto-cols-fr p-1 rounded-xl border min-h-[44px] w-full sm:w-auto sm:min-w-[234px] shrink-0 ${
                    nightMode
                      ? 'bg-[#14151a] border-white/[0.08]'
                      : 'bg-slate-200/70 border-slate-900/[0.08]'
                  }`}
                >
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'food', label: 'Food' },
                      { key: 'drinks', label: 'Drinks' },
                    ] as const
                  ).map((seg) => {
                    const active = categoryFilter === seg.key;
                    return (
                      <button
                        key={seg.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setCategoryFilter(seg.key)}
                        className={`min-h-[34px] px-3.5 sm:px-4 rounded-[8px] text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                          active
                            ? nightMode
                              ? 'bg-[#2a2c35] text-white shadow-sm'
                              : 'bg-white text-slate-950 shadow-sm'
                            : nightMode
                              ? 'text-zinc-400 hover:text-zinc-200'
                              : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {seg.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* PER-CEREMONY KITCHEN BREAKDOWN (Balanced 2-col desktop/foldable grid, 100% RSVP-configured tiles) */}
              <section
                data-multi-ceremony={hasMultiCeremonyGrid ? 'true' : 'false'}
                className={`caterer-ceremony-grid grid grid-cols-1 gap-3 sm:gap-4 ${
                  hasMultiCeremonyGrid ? '@[740px]/shell:grid-cols-2 items-stretch' : ''
                }`}
              >
                {visibleCeremonies.length === 0 ? (
                  <div
                    className={`rounded-2xl border p-8 text-center text-sm ${
                      hasMultiCeremonyGrid ? '@[740px]/shell:col-span-2' : ''
                    } ${cardCls} ${mutedTextCls}`}
                  >
                    No ceremonies scheduled yet.
                  </div>
                ) : (
                  visibleCeremonies.map((row) => {
                    const cerCounts = resolveCeremonyCounts(row);
                    const rowTime =
                      row.dateTimeFormatted ||
                      formatCeremonyTime(row.startTime, venueTimezone, row.delayMinutes);
                    const cerServesFood = row.servesFood !== false;
                    const cerServesBar = Boolean(barEnabled && row.servesBar);
                    const foodList = cerServesFood ? row.foodBreakdown || [] : [];
                    const drinkList = cerServesBar ? row.drinkBreakdown || [] : [];
                    const styleLabel = formatServiceStyleLabel(row.servingStyle);
                    const isDelayed = Number(row.delayMinutes) > 0 || row.liveState === 'delayed';
                    const isSwapped = Boolean(row.venueSwapped || row.usingBackupVenue);
                    const showFoodSection = categoryFilter === 'all' || categoryFilter === 'food';
                    const showDrinkSection = categoryFilter === 'all' || categoryFilter === 'drinks';

                    const metricTiles: Array<{ id: string; label: string; count: number; accent: 'primary' | 'neutral' }> = [];
                    const isOnlyDryDrinksView = categoryFilter === 'drinks' && !cerServesBar;
                    const isOnlyNoFoodView = categoryFilter === 'food' && !cerServesFood;

                    if (!isOnlyDryDrinksView && !isOnlyNoFoodView) {
                      metricTiles.push({
                        id: 'attending',
                        label: 'Confirmed',
                        count: cerCounts.confirmed,
                        accent: 'primary',
                      });
                    }
                    if (showFoodSection && cerServesFood) {
                      for (const f of foodList) {
                        metricTiles.push({
                          id: `food:${f.key}`,
                          label: f.label,
                          count: f.count,
                          accent: 'neutral',
                        });
                      }
                    }
                    if (showDrinkSection && cerServesBar) {
                      for (const d of drinkList) {
                        metricTiles.push({
                          id: `drink:${d.key}`,
                          label: d.label,
                          count: d.count,
                          accent: 'neutral',
                        });
                      }
                    }

                    const showAllergies =
                      showFoodSection &&
                      cerServesFood &&
                      Array.isArray(row.allergySummary) &&
                      row.allergySummary.length > 0;

                    const metricCount = metricTiles.length;
                    const metricGridCls =
                      metricCount <= 1
                        ? 'grid-cols-1 max-w-[240px]'
                        : metricCount === 2
                          ? 'grid-cols-2'
                          : metricCount === 3
                            ? 'grid-cols-2 @[340px]/cer:grid-cols-3'
                            : metricCount === 4
                              ? isSingleCeremonyView
                                ? 'grid-cols-2 @[520px]/cer:grid-cols-4'
                                : 'grid-cols-2'
                              : isSingleCeremonyView
                                ? 'grid-cols-2 @[380px]/cer:grid-cols-3 @[600px]/cer:grid-cols-4'
                                : 'grid-cols-2 @[420px]/cer:grid-cols-3';

                    return (
                      <article
                        key={row.ceremonyId}
                        className={`@container/cer h-full flex flex-col rounded-2xl border p-4 sm:p-5 gap-3.5 min-w-0 ${cardCls}`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold leading-snug break-words">{row.title}</h3>
                            {isDelayed && Number(row.delayMinutes) > 0 && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  nightMode ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-800'
                                }`}
                              >
                                Delayed +{row.delayMinutes}m
                              </span>
                            )}
                            {isSwapped && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  nightMode ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-800'
                                }`}
                              >
                                Backup Venue
                              </span>
                            )}
                            {row.pureVegOnly && cerServesFood && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  nightMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-500/12 text-emerald-800'
                                }`}
                              >
                                Pure Veg
                              </span>
                            )}
                            {styleLabel && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  nightMode ? 'bg-[#1c1c22] text-zinc-300' : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {styleLabel}
                              </span>
                            )}
                          </div>

                          <p className={`text-xs font-medium leading-snug break-words ${mutedTextCls}`}>
                            {[row.venueName, rowTime].filter(Boolean).join(' · ')}
                          </p>
                        </div>

                        {isOnlyDryDrinksView ? (
                          <div
                            className={`rounded-xl px-3.5 py-3 text-xs font-medium ${tileCls} ${mutedTextCls}`}
                          >
                            Dry ceremony — no bar or drinks service configured.
                          </div>
                        ) : isOnlyNoFoodView ? (
                          <div
                            className={`rounded-xl px-3.5 py-3 text-xs font-medium ${tileCls} ${mutedTextCls}`}
                          >
                            No food service configured for this ritual.
                          </div>
                        ) : (
                          <>
                            <div className={`grid ${metricGridCls} gap-2 sm:gap-2.5 tabular-nums`}>
                              {metricTiles.map((tile) => (
                                <div
                                  key={tile.id}
                                  className={`rounded-xl p-3 flex flex-col justify-between min-h-[74px] min-w-0 ${tileCls}`}
                                >
                                  <div
                                    className={`text-xs font-medium leading-snug break-words ${mutedTextCls}`}
                                  >
                                    {tile.label}
                                  </div>
                                  <div
                                    className={`text-xl font-bold mt-2 leading-none ${
                                      tile.accent === 'primary'
                                        ? nightMode
                                          ? 'text-emerald-400'
                                          : 'text-teal-700'
                                        : nightMode
                                          ? 'text-zinc-100'
                                          : 'text-slate-900'
                                    }`}
                                  >
                                    {tile.count}
                                  </div>
                                </div>
                              ))}
                            </div>

                            {categoryFilter === 'food' && cerServesFood && foodList.length === 0 && (
                              <p className={`text-xs ${mutedTextCls}`}>
                                No food menu options configured in Setup.
                              </p>
                            )}
                            {categoryFilter === 'drinks' && cerServesBar && drinkList.length === 0 && (
                              <p className={`text-xs ${mutedTextCls}`}>
                                No drink options configured in Setup.
                              </p>
                            )}
                          </>
                        )}

                        {showAllergies && (
                          <div
                            className={`mt-auto rounded-xl px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px] ${tileCls}`}
                          >
                            <span
                              className={`inline-flex items-center gap-1 font-semibold mr-1 ${
                                nightMode ? 'text-amber-300' : 'text-amber-800'
                              }`}
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Special Prep:</span>
                            </span>
                            {row.allergySummary!.map((a) => (
                              <span
                                key={a.key}
                                className={`px-2 py-0.5 rounded-md font-medium tabular-nums ${
                                  nightMode ? 'bg-[#14151a] text-zinc-200' : 'bg-white text-slate-800 border border-slate-900/[0.08]'
                                }`}
                              >
                                {a.label}: <strong>{a.count}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </section>

              {syncedClock && (
                <p className={`text-[11px] text-right tabular-nums ${mutedTextCls}`}>
                  Last synced {syncedClock}
                </p>
              )}
            </>
          ) : null}
        </div>
      </main>

      {/* CONFIGURABLE 4-MODE PRINT SHEET MODAL */}
      <CatererPrintModal
        open={printModalOpen}
        nightMode={nightMode}
        ceremonies={perCeremony.map((c) => ({
          ceremonyId: c.ceremonyId,
          title: c.title,
          venueName: c.venueName,
          dateTimeFormatted:
            c.dateTimeFormatted || formatCeremonyTime(c.startTime, venueTimezone, c.delayMinutes),
        }))}
        scope={printScope}
        contentMode={printContentMode}
        onScopeChange={setPrintScope}
        onContentModeChange={setPrintContentMode}
        onClose={() => setPrintModalOpen(false)}
        onConfirmPrint={handleConfirmPrint}
      />

      {/* DEDICATED CRISP @media print BEO SHEET (Zero screen UI / mobile duplicates) */}
      {data && (
        <section className="hidden print:block bg-white text-slate-950 p-2 space-y-4">
          <header className="border-b border-slate-300 pb-3 flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {agencyName}
              </p>
              <h1 className="text-2xl font-bold text-slate-950">{weddingHeading}</h1>
              {headerMetaLine && <p className="text-xs text-slate-700">{headerMetaLine}</p>}
            </div>
            <div className="text-right text-xs text-slate-700 space-y-0.5 tabular-nums">
              <p className="font-semibold text-slate-950">{printModeLabel}</p>
              {((data.mealNotesCount ?? data.summary?.mealNotesCount ?? 0) > 0 ||
                (data.drinkNotesCount ?? data.summary?.drinkNotesCount ?? 0) > 0) && (
                <p>
                  {[
                    (data.mealNotesCount ?? data.summary?.mealNotesCount ?? 0) > 0
                      ? `Meal Notes: ${data.mealNotesCount ?? data.summary?.mealNotesCount ?? 0}`
                      : '',
                    (data.drinkNotesCount ?? data.summary?.drinkNotesCount ?? 0) > 0
                      ? `Drink Notes: ${data.drinkNotesCount ?? data.summary?.drinkNotesCount ?? 0}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {syncedClock && <p>Printed · Synced {syncedClock}</p>}
            </div>
          </header>

          <div className="grid grid-cols-4 gap-2.5 tabular-nums">
            <div className="border border-slate-300 rounded-xl p-2.5">
              <div className="text-[11px] font-semibold text-slate-600">Confirmed</div>
              <div className="text-lg font-bold text-slate-950">{printCountsSummary.confirmed}</div>
            </div>
            <div className="border border-slate-300 rounded-xl p-2.5">
              <div className="text-[11px] font-semibold text-slate-600">Pending</div>
              <div className="text-lg font-bold text-slate-950">{printCountsSummary.pending}</div>
            </div>
            <div className="border border-slate-300 rounded-xl p-2.5">
              <div className="text-[11px] font-semibold text-slate-600">Declined</div>
              <div className="text-lg font-bold text-slate-950">{printCountsSummary.cancelled}</div>
            </div>
            <div className="border border-slate-300 rounded-xl p-2.5">
              <div className="text-[11px] font-semibold text-slate-600">Total Invited</div>
              <div className="text-lg font-bold text-slate-950">{printCountsSummary.totalInvited}</div>
            </div>
          </div>

          {printContentMode === 'drinks' && printDrinkColumns.length === 0 ? (
            <div className="border border-slate-300 rounded-xl p-4 text-xs text-slate-700">
              No bar or drinks service is enabled for the selected ceremony scope.
            </div>
          ) : (
            <div className="border border-slate-300 rounded-xl overflow-hidden">
              <table className="w-full text-left text-[11px] tabular-nums border-collapse">
                <thead className="bg-slate-100 text-slate-900 border-b border-slate-300">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">Ceremony &amp; Venue</th>
                    <th className="px-2 py-2 font-semibold text-right">Confirmed</th>
                    <th className="px-2 py-2 font-semibold text-right">Pending</th>
                    <th className="px-2 py-2 font-semibold text-right">Declined</th>
                    {printFoodColumns.map((col) => (
                      <th key={`pf:${col.key}`} className="px-2 py-2 font-semibold text-right">
                        {col.label}
                      </th>
                    ))}
                    {printDrinkColumns.map((col) => (
                      <th key={`pd:${col.key}`} className="px-2 py-2 font-semibold text-right">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {printCeremonies.map((row) => {
                    const c = resolveCeremonyCounts(row);
                    const rowTime =
                      row.dateTimeFormatted ||
                      formatCeremonyTime(row.startTime, venueTimezone, row.delayMinutes);
                    const foodMap = new Map((row.foodBreakdown || []).map((f) => [f.key, f.count]));
                    const drinkMap = new Map((row.drinkBreakdown || []).map((d) => [d.key, d.count]));
                    return (
                      <tr key={row.ceremonyId} className="caterer-print-block">
                        <td className="px-3 py-2 align-top">
                          <div className="font-semibold text-slate-950">{row.title}</div>
                          <div className="text-[11px] text-slate-600">
                            {[row.venueName, rowTime].filter(Boolean).join(' · ')}
                          </div>
                          {(row.pureVegOnly || !row.servesBar || Number(row.delayMinutes) > 0 || row.usingBackupVenue) && (
                            <div className="text-[10.5px] font-medium text-slate-700 mt-0.5">
                              {[
                                row.pureVegOnly ? 'Pure Veg Only' : '',
                                !row.servesBar ? 'Dry Ceremony' : '',
                                Number(row.delayMinutes) > 0 ? `Delayed +${row.delayMinutes}m` : '',
                                row.usingBackupVenue ? 'Backup Venue' : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {Array.isArray(row.allergySummary) && row.allergySummary.length > 0 && (
                            <div className="text-[10.5px] font-semibold text-amber-900 mt-0.5">
                              Special Prep:{' '}
                              {row.allergySummary
                                .map((a) => `${a.label}: ${a.count}`)
                                .join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold align-top">{c.confirmed}</td>
                        <td className="px-2.5 py-2 text-right align-top">{c.pending}</td>
                        <td className="px-2.5 py-2 text-right align-top">{c.cancelled}</td>
                        {printFoodColumns.map((col) => (
                          <td key={`pfv:${row.ceremonyId}:${col.key}`} className="px-2.5 py-2 text-right align-top">
                            {row.servesFood === false ? '—' : foodMap.get(col.key) ?? 0}
                          </td>
                        ))}
                        {printDrinkColumns.map((col) => (
                          <td key={`pdv:${row.ceremonyId}:${col.key}`} className="px-2.5 py-2 text-right align-top">
                            {!row.servesBar ? '—' : drinkMap.get(col.key) ?? 0}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
