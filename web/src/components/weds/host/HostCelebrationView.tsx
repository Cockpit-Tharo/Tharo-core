'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BedDouble,
  CalendarDays,
  Check,
  Globe,
  Headphones,
  LayoutGrid,
  RefreshCw,
  UserRound,
  Users,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { HostInfoSheet } from './HostConciergeSheets';
import {
  HostDashboardTab,
  HostEventsTab,
  HostGuestsTab,
  HostStayTravelTab,
  HostSupportTab,
} from './HostTabViews';
import {
  buildHostMetrics,
  buildHouseholdArrivalRecords,
  buildHouseholdStayRecords,
  buildRoomsByHouseholdMap,
  formatHostStageLabel,
  HostGuestStatusFilter,
} from './hostViewModel';

type HostTab = 'dashboard' | 'guests' | 'support' | 'stay_travel' | 'events';
const HOST_TAB_ORDER: HostTab[] = ['dashboard', 'guests', 'support', 'stay_travel', 'events'];

interface HostCelebrationViewProps {
  slug: string;
  host: string;
  isPlannerPreview?: boolean;
}

/**
 * Isolated View-Only Family Host Live Dashboard.
 * - Calm Warm Ivory & Antique Bronze Apple HIG mobile UI + Ambient Bento Status Pills
 * - 100% real Event Planner OS telemetry via GET /host/weddings/:weddingId/dashboard & same-origin SSE
 * - Strictly isolated from Salon OS, shared shells, and Guest Portal `.weds-large-text`
 */
export function HostCelebrationView({
  slug,
  host,
  isPlannerPreview = false,
}: HostCelebrationViewProps) {
  const [activeTab, setActiveTab] = useState<HostTab>('dashboard');
  const [guestStatusFilter, setGuestStatusFilter] = useState<HostGuestStatusFilter>('all');
  const [guestEventFilter, setGuestEventFilter] = useState<string>('all');
  const [guestSearch, setGuestSearch] = useState('');
  const [staySubTab, setStaySubTab] = useState<'arrivals' | 'rooms'>('arrivals');
  const [highlightedCeremonyId, setHighlightedCeremonyId] = useState<string | null>(null);

  const [hostLargeText, setHostLargeText] = useState(false);
  const [langPopoverOpen, setLangPopoverOpen] = useState(false);
  const [hostInfoOpen, setHostInfoOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState(false);
  const [sseDisconnected, setSseDisconnected] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [weddingId, setWeddingId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage.getItem('wed_host_large_text') === '1') {
        setHostLargeText(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleHostLargeText = useCallback(() => {
    setHostLargeText((prev) => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('wed_host_large_text', next ? '1' : '0');
        }
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!langPopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLangPopoverOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [langPopoverOpen]);

  const loadHostDashboard = useCallback(async () => {
    try {
      const wid =
        weddingId ||
        (await weddingApiFetch(`/host/weddings/by-slug/${encodeURIComponent(slug)}`)).weddingId;
      if (!weddingId && wid) setWeddingId(wid);

      const data = await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(wid)}/dashboard`
      );
      setDashboard(data);
      hasLoadedOnceRef.current = true;
      setError(null);
      setRefreshError(false);
    } catch (err: any) {
      if (!hasLoadedOnceRef.current) {
        setError(err?.message || 'Unable to load Host Dashboard.');
      } else {
        setRefreshError(true);
      }
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  }, [slug, weddingId]);

  useEffect(() => {
    void loadHostDashboard();
  }, [loadHostDashboard]);

  // Same-origin SSE live sync with debounce & exponential backoff
  useEffect(() => {
    if (!weddingId || typeof EventSource === 'undefined') {
      return;
    }
    const streamUrl = `/api/wedding/host/weddings/${encodeURIComponent(weddingId)}/events/stream`;
    let closed = false;
    let es: EventSource | null = null;
    let retryTimer: number | null = null;
    let debounceTimer: number | null = null;
    let retryDelayMs = 2000;

    const refresh = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void loadHostDashboard();
      }, 400);
    };

    const connect = () => {
      if (closed) return;
      try {
        es = new EventSource(streamUrl, { withCredentials: true });
      } catch {
        setSseDisconnected(true);
        return;
      }

      es.onopen = () => {
        retryDelayMs = 2000;
        setSseDisconnected(false);
      };

      es.onerror = () => {
        setSseDisconnected(true);
        es?.close();
        es = null;
        if (!closed) {
          retryTimer = window.setTimeout(() => {
            retryDelayMs = Math.min(15000, retryDelayMs * 2);
            connect();
          }, retryDelayMs);
        }
      };

      es.addEventListener('family_member_joined', refresh);
      es.addEventListener('ceremony.status_changed', refresh);
      es.addEventListener('wedding.theme_published', refresh);
      es.addEventListener('wedding.theme_updated', refresh);
      es.addEventListener('rsvp.updated', refresh);
      es.addEventListener('room.published', refresh);
      es.addEventListener('room.updated', refresh);
      es.addEventListener('pickup.updated', refresh);
      es.addEventListener('host.guest_request_reviewed', refresh);
      es.addEventListener('guest.blessing_posted', refresh);
      es.addEventListener('media.moderated', refresh);
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      es?.close();
    };
  }, [weddingId, loadHostDashboard]);

  const wedding = dashboard?.wedding;
  const viewer = dashboard?.viewer || null;
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const ceremonies: any[] = dashboard?.ceremonies || [];
  const households: any[] = dashboard?.households || [];
  const rooms: any[] = dashboard?.roomsOverview || [];
  const batches: any[] = dashboard?.pickupTracker || [];
  const liveFeed: any[] = dashboard?.liveFeed || [];

  const { roomsByHouseholdId } = useMemo(
    () => buildRoomsByHouseholdMap(rooms, households),
    [rooms, households]
  );

  const { records: arrivalRecords, hasAnyDepartureLegs } = useMemo(
    () => buildHouseholdArrivalRecords(households, batches, roomsByHouseholdId),
    [households, batches, roomsByHouseholdId]
  );

  const arrivalByHouseholdId = useMemo(() => {
    const map = new Map<string, (typeof arrivalRecords)[number]>();
    for (const r of arrivalRecords) map.set(r.householdId, r);
    return map;
  }, [arrivalRecords]);

  const { records: stayRecords, uniqueHotels } = useMemo(
    () => buildHouseholdStayRecords(households, roomsByHouseholdId),
    [households, roomsByHouseholdId]
  );

  const metrics = useMemo(
    () => buildHostMetrics(households, arrivalRecords, stayRecords, roomsByHouseholdId),
    [households, arrivalRecords, stayRecords, roomsByHouseholdId]
  );

  const openGuestsTab = useCallback(
    (status: HostGuestStatusFilter = 'all', eventId = 'all') => {
      setGuestStatusFilter(status);
      setGuestEventFilter(eventId);
      setActiveTab('guests');
    },
    []
  );

  const openStayTravelTab = useCallback((subTab: 'arrivals' | 'rooms') => {
    setStaySubTab(subTab);
    setActiveTab('stay_travel');
  }, []);

  const openEventsTab = useCallback((ceremonyId?: string) => {
    setActiveTab('events');
    if (ceremonyId) {
      setHighlightedCeremonyId(ceremonyId);
      window.setTimeout(() => {
        const el = document.getElementById(`host-ceremony-${ceremonyId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      window.setTimeout(() => setHighlightedCeremonyId(null), 2200);
    }
  }, []);

  // Edge-guarded horizontal swipe navigation across 5 tabs
  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (langPopoverOpen || hostInfoOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select, [data-host-popover="true"]')) {
        touchSwipeStartRef.current = null;
        return;
      }
      if (e.touches.length !== 1) return;
      const t0 = e.touches[0];
      const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
      if (t0.clientX <= 28 || t0.clientX >= vw - 28) {
        touchSwipeStartRef.current = null;
        return;
      }
      touchSwipeStartRef.current = { x: t0.clientX, y: t0.clientY };
    },
    [langPopoverOpen, hostInfoOpen]
  );

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const start = touchSwipeStartRef.current;
      touchSwipeStartRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      const t1 = e.changedTouches[0];
      const dx = t1.clientX - start.x;
      const dy = t1.clientY - start.y;
      if (Math.abs(dx) <= 55 || Math.abs(dx) <= 2.2 * Math.abs(dy)) return;

      const idx = HOST_TAB_ORDER.indexOf(activeTab);
      if (dx < 0 && idx < HOST_TAB_ORDER.length - 1) {
        setActiveTab(HOST_TAB_ORDER[idx + 1]);
      } else if (dx > 0 && idx > 0) {
        setActiveTab(HOST_TAB_ORDER[idx - 1]);
      }
    },
    [activeTab]
  );

  if (loading) {
    return (
      <div
        className={`weds-host-root ${hostLargeText ? 'weds-host-large' : ''} min-h-[100dvh] flex items-center justify-center p-6`}
      >
        <div className="weds-host-card rounded-2xl px-6 py-4 host-fs-body text-[#57534E]">
          Opening Host Dashboard...
        </div>
      </div>
    );
  }

  if (error || !wedding) {
    return (
      <div
        className={`weds-host-root ${hostLargeText ? 'weds-host-large' : ''} min-h-[100dvh] flex items-center justify-center p-6`}
      >
        <div className="weds-host-card max-w-md rounded-2xl p-6 text-center space-y-3">
          <p className="host-fs-body font-semibold text-[#1C1917]">
            {error || 'Unable to load Host Dashboard.'}
          </p>
          <Link
            href={buildWeddingHref(host, slug)}
            className="inline-flex min-h-[44px] px-5 rounded-full bg-[#8C5A2B] text-white host-fs-meta font-semibold items-center"
          >
            Return to Invitation
          </Link>
        </div>
      </div>
    );
  }

  const coupleTitle = [wedding.coupleNames?.partner1, wedding.coupleNames?.partner2]
    .filter(Boolean)
    .join(' & ');
  const stageLabel = formatHostStageLabel(
    wedding.startDate,
    wedding.endDate,
    wedding.status,
    venueTz
  );
  const upperMetaLine = [wedding.venueCity, stageLabel].filter(Boolean).join(' · ');
  const showConnectionErrorPill = sseDisconnected || refreshError;

  const dockItems: Array<{
    key: HostTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'dashboard', label: 'Dashboard', Icon: LayoutGrid },
    { key: 'guests', label: 'Guests', Icon: Users },
    { key: 'support', label: 'Support', Icon: Headphones },
    { key: 'stay_travel', label: 'Stay & Travel', Icon: BedDouble },
    { key: 'events', label: 'Events', Icon: CalendarDays },
  ];

  return (
    <div
      className={`weds-host-root ${hostLargeText ? 'weds-host-large' : ''} min-h-[100dvh] flex flex-col`}
    >
      {/* Minimalist Sticky Upper Bar (`h-14`, 2 crisp lines left, 3 icon-only 44x44px buttons right) */}
      <header className="weds-host-topbar sticky top-0 z-30 h-14">
        <div className="max-w-3xl mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="host-fs-title font-semibold text-[#1C1917] truncate leading-tight">
              {coupleTitle || wedding.title}
            </p>
            {upperMetaLine && (
              <p className="host-fs-meta text-[#78716C] truncate leading-tight">
                {upperMetaLine}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleHostLargeText}
              aria-pressed={hostLargeText}
              aria-label={hostLargeText ? 'Standard text size' : 'Larger text size'}
              className={`min-w-[44px] min-h-[44px] rounded-full border inline-flex items-center justify-center text-xs font-bold transition-colors cursor-pointer ${
                hostLargeText
                  ? 'bg-[#F5EFE6] border-[#8C5A2B] text-[#8C5A2B] ring-1 ring-[#8C5A2B]/35'
                  : 'bg-white border-[#E7E2D8] text-[#1C1917] hover:bg-[#F4F1EA]'
              }`}
            >
              Aa
            </button>

            <div ref={langMenuRef} className="relative" data-host-popover={langPopoverOpen ? 'true' : undefined}>
              <button
                type="button"
                onClick={() => setLangPopoverOpen((prev) => !prev)}
                aria-expanded={langPopoverOpen}
                aria-label="Language"
                className="min-w-[44px] min-h-[44px] rounded-full border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#F4F1EA] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Globe className="w-4 h-4" />
              </button>

              {langPopoverOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white border border-[#E7E2D8] p-1.5 shadow-xl z-40"
                >
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked="true"
                    onClick={() => setLangPopoverOpen(false)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5EFE6] text-[#1C1917] flex items-center justify-between gap-2 host-fs-meta font-semibold cursor-pointer"
                  >
                    <span>English</span>
                    <Check className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                  </button>
                  <div
                    role="menuitem"
                    aria-disabled="true"
                    className="w-full min-h-[44px] px-3 rounded-xl text-[#78716C] flex items-center justify-between gap-2 host-fs-meta opacity-75"
                  >
                    <span>Hindi</span>
                    <span className="text-[11px] font-medium">Coming Soon</span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setHostInfoOpen(true)}
              aria-label="Host Profile"
              className="min-w-[44px] min-h-[44px] rounded-full border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#F4F1EA] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <UserRound className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Scroll Area */}
      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] space-y-4"
      >
        {/* Error-Only Non-Blocking Pop-Up Pill */}
        {showConnectionErrorPill && (
          <div className="rounded-2xl border border-[#BE123C]/25 bg-[#FFF5F6] px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="host-fs-meta text-[#BE123C] font-medium flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {refreshError
                  ? 'Could not refresh live updates.'
                  : 'Reconnecting to live updates...'}
              </span>
            </span>
            <button
              type="button"
              disabled={retrying}
              onClick={() => {
                setRetrying(true);
                void loadHostDashboard();
              }}
              className="min-h-[36px] px-3 rounded-full bg-white border border-[#BE123C]/30 text-[#BE123C] host-fs-meta font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <HostDashboardTab
            wedding={wedding}
            ceremonies={ceremonies}
            households={households}
            liveFeed={liveFeed}
            metrics={metrics}
            venueTz={venueTz}
            nowMs={nowMs}
            onOpenGuests={openGuestsTab}
            onOpenStayTravel={openStayTravelTab}
            onOpenEvents={openEventsTab}
          />
        )}

        {activeTab === 'guests' && (
          <HostGuestsTab
            households={households}
            ceremonies={ceremonies}
            roomsByHouseholdId={roomsByHouseholdId}
            arrivalByHouseholdId={arrivalByHouseholdId}
            metrics={metrics}
            venueTz={venueTz}
            search={guestSearch}
            onSearchChange={setGuestSearch}
            statusFilter={guestStatusFilter}
            onStatusFilterChange={setGuestStatusFilter}
            eventFilter={guestEventFilter}
            onEventFilterChange={setGuestEventFilter}
          />
        )}

        {activeTab === 'support' && <HostSupportTab wedding={wedding} />}

        {activeTab === 'stay_travel' && (
          <HostStayTravelTab
            subTab={staySubTab}
            onSubTabChange={setStaySubTab}
            arrivalRecords={arrivalRecords}
            hasAnyDepartureLegs={hasAnyDepartureLegs}
            stayRecords={stayRecords}
            uniqueHotels={uniqueHotels}
            venueTz={venueTz}
          />
        )}

        {activeTab === 'events' && (
          <HostEventsTab
            ceremonies={ceremonies}
            households={households}
            venueTz={venueTz}
            nowMs={nowMs}
            highlightedCeremonyId={highlightedCeremonyId}
            onOpenCeremonyGuests={(cid) => openGuestsTab('all', cid)}
          />
        )}
      </main>

      {/* Uniform 5-Tab Floating Pill Bottom Dock */}
      <nav
        aria-label="Host navigation"
        className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 px-1.5 sm:px-4 pointer-events-none"
      >
        <div className="max-w-lg mx-auto weds-host-dock rounded-full p-1 sm:p-1.5 pointer-events-auto weds-host-dock-grid">
          {dockItems.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[46px] px-0.5 sm:px-1 py-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer min-w-0 ${
                  active
                    ? 'bg-[#F5EFE6] text-[#8C5A2B]'
                    : 'text-[#57534E] hover:text-[#1C1917] hover:bg-[#F7F5F0]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="host-fs-dock font-semibold whitespace-nowrap truncate max-w-full">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Minimal Host Info Sheet */}
      <HostInfoSheet
        open={hostInfoOpen}
        onClose={() => setHostInfoOpen(false)}
        wedding={wedding}
        viewer={viewer}
        isPlannerPreview={isPlannerPreview}
        largeText={hostLargeText}
      />
    </div>
  );
}
