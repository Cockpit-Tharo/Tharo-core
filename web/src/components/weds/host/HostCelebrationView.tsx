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
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { HostInfoSheet, HostLogIssueSheet } from './HostConciergeSheets';
import { HostCoupleStorySheet } from './HostCoupleStorySheet';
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
  formatWeddingDateRange,
  HostGuestStatusFilter,
  normalizeHostPermissions,
} from './hostViewModel';

type HostTab = 'dashboard' | 'guests' | 'support' | 'stay_travel' | 'events';
const ALL_HOST_TABS: HostTab[] = ['dashboard', 'guests', 'support', 'stay_travel', 'events'];

interface HostPreviewDraftOverride {
  hostPermissions?: Record<string, boolean>;
  hostPortalEnabled?: boolean;
  hostSideIsolation?: boolean;
  hidePendingGuestNames?: boolean;
  hostSupportDirectory?: any[];
  previewSide?: 'both' | 'bride' | 'groom';
}

interface HostCelebrationViewProps {
  slug: string;
  host: string;
  isPlannerPreview?: boolean;
  isEmbeddedPreview?: boolean;
  initialPreviewSide?: 'both' | 'bride' | 'groom';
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
  isEmbeddedPreview = false,
  initialPreviewSide = 'both',
}: HostCelebrationViewProps) {
  const [activeTab, setActiveTab] = useState<HostTab>('dashboard');
  const [guestStatusFilter, setGuestStatusFilter] = useState<HostGuestStatusFilter>('all');
  const [guestEventFilter, setGuestEventFilter] = useState<string>('all');
  const [guestSearch, setGuestSearch] = useState('');
  const [staySubTab, setStaySubTab] = useState<'arrivals' | 'rooms'>('arrivals');
  const [highlightedCeremonyId, setHighlightedCeremonyId] = useState<string | null>(null);

  const { activeScript, setActiveLocale, t } = useWeddingLocale();
  const [hostLargeText, setHostLargeText] = useState(false);
  const [langPopoverOpen, setLangPopoverOpen] = useState(false);
  const [hostInfoOpen, setHostInfoOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [logIssueOpen, setLogIssueOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [portalDisabled, setPortalDisabled] = useState(false);
  const [authRevoked, setAuthRevoked] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [sseDisconnected, setSseDisconnected] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [weddingId, setWeddingId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [previewSide, setPreviewSide] = useState<'both' | 'bride' | 'groom'>(initialPreviewSide);
  const [draftOverride, setDraftOverride] = useState<HostPreviewDraftOverride | null>(null);

  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const visibleTabsRef = useRef<HostTab[]>(ALL_HOST_TABS);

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

      const sideQuery =
        isPlannerPreview && (previewSide === 'bride' || previewSide === 'groom')
          ? `?previewSide=${encodeURIComponent(previewSide)}`
          : '';
      const data = await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(wid)}/dashboard${sideQuery}`
      );
      setDashboard(data);
      hasLoadedOnceRef.current = true;
      setPortalDisabled(
        Boolean(data?.wedding?.hostPortalEnabled === false && !isPlannerPreview)
      );
      setAuthRevoked(false);
      setError(null);
      setRefreshError(false);
    } catch (err: any) {
      if (err?.code === 'HOST_PORTAL_DISABLED') {
        setPortalDisabled(true);
        setAuthRevoked(true);
      } else if (err?.status === 401 || err?.status === 403) {
        setAuthRevoked(true);
      }
      if (!hasLoadedOnceRef.current) {
        setError(err?.message || 'Unable to load Host Dashboard.');
      } else {
        setRefreshError(true);
      }
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  }, [slug, weddingId, isPlannerPreview, previewSide]);

  useEffect(() => {
    void loadHostDashboard();
  }, [loadHostDashboard]);

  // Embedded planner preview live-draft bridge (strictly same-origin postMessage)
  useEffect(() => {
    if (!isPlannerPreview || !isEmbeddedPreview || typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'tharo:host-preview-refresh') {
        void loadHostDashboard();
        return;
      }
      if (msg.type === 'tharo:host-preview-jump' && typeof msg.sectionId === 'string') {
        const jumpMap: Record<string, { tab: HostTab; scrollTargetId?: string }> = {
          'host-sec-authorized': { tab: 'dashboard' },
          'host-vis-dashboard': { tab: 'dashboard' },
          'host-vis-guests': { tab: 'guests' },
          'host-vis-sojourn': { tab: 'stay_travel' },
          'host-vis-events': { tab: 'events' },
          'host-vis-support': { tab: 'support' },
          'host-sec-directory': { tab: 'support', scrollTargetId: 'host-support-directory' },
        };
        const target = jumpMap[msg.sectionId];
        if (!target || !visibleTabsRef.current.includes(target.tab)) return;
        setActiveTab(target.tab);
        const reduced =
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';
        window.setTimeout(() => {
          if (target.scrollTargetId) {
            const el = document.getElementById(target.scrollTargetId);
            if (el) {
              el.scrollIntoView({ behavior, block: 'start' });
              return;
            }
          }
          window.scrollTo({ top: 0, behavior });
        }, 40);
        return;
      }
      if (msg.type === 'tharo:host-preview-draft' && msg.draft && typeof msg.draft === 'object') {
        const nextSide =
          msg.draft.previewSide === 'bride' ||
          msg.draft.previewSide === 'groom' ||
          msg.draft.previewSide === 'both'
            ? msg.draft.previewSide
            : undefined;
        if (nextSide) setPreviewSide(nextSide);
        setDraftOverride(msg.draft as HostPreviewDraftOverride);
      }
    };
    window.addEventListener('message', handleMessage);
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'tharo:host-preview-ready', slug }, window.location.origin);
    }
    return () => window.removeEventListener('message', handleMessage);
  }, [isPlannerPreview, isEmbeddedPreview, slug, loadHostDashboard]);

  // Same-origin SSE live sync with debounce & exponential backoff (stops cleanly on 401/403)
  useEffect(() => {
    if (!weddingId || authRevoked || typeof EventSource === 'undefined') {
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
      es.addEventListener('wedding.updated', refresh);
      es.addEventListener('rsvp.updated', refresh);
      es.addEventListener('household.updated', refresh);
      es.addEventListener('room.published', refresh);
      es.addEventListener('room.updated', refresh);
      es.addEventListener('room.hamper_updated', refresh);
      es.addEventListener('room.key_handover_updated', refresh);
      es.addEventListener('pickup.updated', refresh);
      es.addEventListener('host.guest_request_reviewed', refresh);
      es.addEventListener('host.permissions_updated', refresh);
      es.addEventListener('issue.updated', refresh);
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      es?.close();
    };
  }, [weddingId, authRevoked, loadHostDashboard]);

  // 20-second resilient fallback polling while SSE is disconnected
  useEffect(() => {
    if (!weddingId || authRevoked || !sseDisconnected) return;
    const poll = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void loadHostDashboard();
      }
    }, 20000);
    return () => window.clearInterval(poll);
  }, [weddingId, authRevoked, sseDisconnected, loadHostDashboard]);

  const rawWedding = dashboard?.wedding;
  const viewer = dashboard?.viewer || null;
  const venueTz = rawWedding?.venueTimezone || 'Asia/Kolkata';
  const ceremonies: any[] = dashboard?.ceremonies || [];
  const rawHouseholds: any[] = dashboard?.households || [];
  const rooms: any[] = dashboard?.roomsOverview || [];
  const batches: any[] = dashboard?.pickupTracker || [];
  const liveFeed: any[] = dashboard?.liveFeed || [];
  const issuesSummary = dashboard?.issuesSummary || null;
  const permissions = useMemo(
    () => normalizeHostPermissions(draftOverride?.hostPermissions ?? rawWedding?.hostPermissions),
    [draftOverride?.hostPermissions, rawWedding?.hostPermissions]
  );
  const effectivePortalEnabled =
    draftOverride?.hostPortalEnabled !== undefined
      ? draftOverride.hostPortalEnabled
      : rawWedding?.hostPortalEnabled !== false;
  const effectiveSideIsolation =
    draftOverride?.hostSideIsolation !== undefined
      ? draftOverride.hostSideIsolation
      : Boolean(rawWedding?.hostSideIsolation);
  const effectiveHidePendingGuestNames =
    draftOverride?.hidePendingGuestNames !== undefined
      ? draftOverride.hidePendingGuestNames
      : Boolean(rawWedding?.hidePendingGuestNames);
  const effectivePreviewSide = draftOverride?.previewSide ?? previewSide;
  const effectiveSupportDirectory =
    draftOverride?.hostSupportDirectory !== undefined
      ? draftOverride.hostSupportDirectory
      : rawWedding?.hostSupportDirectory;
  const wedding = useMemo(
    () =>
      rawWedding
        ? {
            ...rawWedding,
            hostPortalEnabled: effectivePortalEnabled,
            hostSideIsolation: effectiveSideIsolation,
            hidePendingGuestNames: effectiveHidePendingGuestNames,
            hostPermissions: permissions,
            hostSupportDirectory: effectiveSupportDirectory,
          }
        : rawWedding,
    [
      rawWedding,
      effectivePortalEnabled,
      effectiveSideIsolation,
      effectiveHidePendingGuestNames,
      permissions,
      effectiveSupportDirectory,
    ]
  );
  const households: any[] = useMemo(() => {
    if (
      !isPlannerPreview ||
      !isEmbeddedPreview ||
      !effectiveSideIsolation ||
      (effectivePreviewSide !== 'bride' && effectivePreviewSide !== 'groom')
    ) {
      return rawHouseholds;
    }
    return rawHouseholds.filter(
      (hh) => hh?.side === effectivePreviewSide || hh?.side === 'both' || !hh?.side
    );
  }, [rawHouseholds, isPlannerPreview, isEmbeddedPreview, effectiveSideIsolation, effectivePreviewSide]);

  const visibleTabs = useMemo<HostTab[]>(() => {
    const allowed: Record<HostTab, boolean> = {
      dashboard: true,
      guests: permissions.showGuestsTab,
      support: permissions.showSupportTab,
      stay_travel: permissions.showSojournArrivals || permissions.showSojournRooms,
      events: permissions.showEventsTab,
    };
    return ALL_HOST_TABS.filter((tab) => allowed[tab]);
  }, [permissions]);

  visibleTabsRef.current = visibleTabs;

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.includes(activeTab)) {
      setActiveTab(visibleTabs[0]);
    }
  }, [visibleTabs, activeTab]);

  useEffect(() => {
    if (staySubTab === 'arrivals' && !permissions.showSojournArrivals && permissions.showSojournRooms) {
      setStaySubTab('rooms');
    } else if (
      staySubTab === 'rooms' &&
      !permissions.showSojournRooms &&
      permissions.showSojournArrivals
    ) {
      setStaySubTab('arrivals');
    }
  }, [staySubTab, permissions.showSojournArrivals, permissions.showSojournRooms]);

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

      const idx = visibleTabs.indexOf(activeTab);
      if (dx < 0 && idx >= 0 && idx < visibleTabs.length - 1) {
        setActiveTab(visibleTabs[idx + 1]);
      } else if (dx > 0 && idx > 0) {
        setActiveTab(visibleTabs[idx - 1]);
      }
    },
    [activeTab, visibleTabs]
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

  if (portalDisabled) {
    return (
      <div
        className={`weds-host-root ${hostLargeText ? 'weds-host-large' : ''} min-h-[100dvh] flex items-center justify-center p-6`}
      >
        <div className="weds-host-card max-w-md rounded-2xl p-6 text-center space-y-3">
          <h1 className="host-fs-title font-semibold text-[#1C1917]">
            {t('host_portal_paused_title')}
          </h1>
          <p className="host-fs-body text-[#57534E]">
            {t('host_portal_paused_body')}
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
  const datesLabel = formatWeddingDateRange(wedding.startDate, wedding.endDate, venueTz);
  const upperMetaLine = [wedding.venueCity, datesLabel, stageLabel].filter(Boolean).join(' · ');
  const showConnectionErrorPill = (!isEmbeddedPreview && sseDisconnected) || refreshError;
  const canShowStory = Boolean(
    wedding?.coupleStory?.enabled || wedding?.myAccess === 'edit' || isPlannerPreview
  );

  const dockCatalog: Array<{
    key: HostTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'dashboard', label: t('host_nav_dashboard'), Icon: LayoutGrid },
    { key: 'guests', label: t('host_nav_guests'), Icon: Users },
    { key: 'support', label: t('host_nav_support'), Icon: Headphones },
    { key: 'stay_travel', label: t('host_nav_stay_travel'), Icon: BedDouble },
    { key: 'events', label: t('host_nav_events'), Icon: CalendarDays },
  ];
  const dockItems = dockCatalog.filter((item) => visibleTabs.includes(item.key));
  const dockTemplateColumns = dockItems
    .map((item) =>
      item.key === 'stay_travel' ? '1.35fr' : item.key === 'dashboard' ? '1.1fr' : '0.88fr'
    )
    .join(' ');

  return (
    <div
      className={`weds-host-root ${hostLargeText ? 'weds-host-large' : ''} min-h-[100dvh] flex flex-col`}
    >
      {/* Minimalist Sticky Upper Bar (`h-14`, 2 crisp lines left, 3 icon-only 44x44px buttons right) */}
      <header className="weds-host-topbar sticky top-0 z-30 h-14">
        <div className="max-w-3xl mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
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
            <span
              aria-label={sseDisconnected ? t('host_sse_reconnecting') : t('host_sse_live')}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                sseDisconnected
                  ? 'bg-[#FFF5F6] border-[#BE123C]/25 text-[#BE123C]'
                  : 'bg-[#ECFDF5] border-[#047857]/25 text-[#047857]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  sseDisconnected ? 'bg-[#BE123C]' : 'bg-[#047857]'
                }`}
              />
              <span>{sseDisconnected ? t('host_sse_reconnecting') : t('host_sse_live')}</span>
            </span>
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
                  className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white border border-[#E7E2D8] p-1.5 shadow-xl z-40 space-y-0.5"
                >
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={activeScript !== 'hi'}
                    onClick={() => {
                      setActiveLocale('en');
                      setLangPopoverOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 host-fs-meta font-semibold cursor-pointer ${
                      activeScript !== 'hi'
                        ? 'bg-[#F5EFE6] text-[#1C1917]'
                        : 'text-[#57534E] hover:bg-[#F7F5F0]'
                    }`}
                  >
                    <span>English</span>
                    {activeScript !== 'hi' && <Check className="w-4 h-4 text-[#8C5A2B] shrink-0" />}
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={activeScript === 'hi'}
                    onClick={() => {
                      setActiveLocale('hi');
                      setLangPopoverOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 host-fs-meta font-semibold cursor-pointer ${
                      activeScript === 'hi'
                        ? 'bg-[#F5EFE6] text-[#1C1917]'
                        : 'text-[#57534E] hover:bg-[#F7F5F0]'
                    }`}
                  >
                    <span>हिन्दी (Hindi)</span>
                    {activeScript === 'hi' && <Check className="w-4 h-4 text-[#8C5A2B] shrink-0" />}
                  </button>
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
        {/* Embedded Planner Preview Notice When Host Portal Is Paused */}
        {isPlannerPreview && isEmbeddedPreview && !effectivePortalEnabled && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-50/95 px-3.5 py-2.5 text-xs text-amber-950 font-medium">
            Host Portal is paused for family hosts — planner preview shown below.
          </div>
        )}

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
              className="min-h-[44px] px-3.5 rounded-full bg-white border border-[#BE123C]/30 text-[#BE123C] host-fs-meta font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              <span>{t('host_cta_retry')}</span>
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <HostDashboardTab
            wedding={wedding}
            ceremonies={ceremonies}
            households={households}
            liveFeed={liveFeed}
            issuesSummary={issuesSummary}
            metrics={metrics}
            permissions={permissions}
            canShowStory={canShowStory}
            venueTz={venueTz}
            nowMs={nowMs}
            onOpenGuests={openGuestsTab}
            onOpenStayTravel={openStayTravelTab}
            onOpenEvents={openEventsTab}
            onOpenSupport={() => setActiveTab('support')}
            onOpenStory={() => setStoryOpen(true)}
          />
        )}

        {activeTab === 'guests' && permissions.showGuestsTab && (
          <HostGuestsTab
            households={households}
            ceremonies={ceremonies}
            roomsByHouseholdId={roomsByHouseholdId}
            arrivalByHouseholdId={arrivalByHouseholdId}
            metrics={metrics}
            permissions={permissions}
            hidePendingGuestNames={Boolean(wedding?.hidePendingGuestNames)}
            venueTz={venueTz}
            search={guestSearch}
            onSearchChange={setGuestSearch}
            statusFilter={guestStatusFilter}
            onStatusFilterChange={setGuestStatusFilter}
            eventFilter={guestEventFilter}
            onEventFilterChange={setGuestEventFilter}
          />
        )}

        {activeTab === 'support' && permissions.showSupportTab && (
          <HostSupportTab
            wedding={wedding}
            permissions={permissions}
            issuesSummary={issuesSummary}
            onOpenLogIssue={() => setLogIssueOpen(true)}
          />
        )}

        {activeTab === 'stay_travel' &&
          (permissions.showSojournArrivals || permissions.showSojournRooms) && (
            <HostStayTravelTab
              subTab={staySubTab}
              onSubTabChange={setStaySubTab}
              arrivalRecords={arrivalRecords}
              hasAnyDepartureLegs={hasAnyDepartureLegs}
              stayRecords={stayRecords}
              uniqueHotels={uniqueHotels}
              permissions={permissions}
              hidePendingGuestNames={Boolean(wedding?.hidePendingGuestNames)}
              venueTz={venueTz}
            />
          )}

        {activeTab === 'events' && permissions.showEventsTab && (
          <HostEventsTab
            ceremonies={ceremonies}
            households={households}
            permissions={permissions}
            venueMapFallback={wedding?.venueMapUrl}
            venueTz={venueTz}
            nowMs={nowMs}
            highlightedCeremonyId={highlightedCeremonyId}
            onOpenCeremonyGuests={(cid) => openGuestsTab('all', cid)}
          />
        )}
      </main>

      {/* Dynamic Permission-Scoped Floating Pill Bottom Dock */}
      {dockItems.length > 0 && (
        <nav
          aria-label="Host navigation"
          className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 px-1.5 sm:px-4 pointer-events-none"
        >
          <div
            style={{ gridTemplateColumns: dockTemplateColumns }}
            className="max-w-lg mx-auto weds-host-dock rounded-full p-1 sm:p-1.5 pointer-events-auto weds-host-dock-grid"
          >
            {dockItems.map(({ key, label, Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveTab(key);
                    if (
                      isPlannerPreview &&
                      isEmbeddedPreview &&
                      typeof window !== 'undefined' &&
                      window.parent &&
                      window.parent !== window
                    ) {
                      window.parent.postMessage(
                        { type: 'tharo:host-preview-tab-selected', slug, tab: key },
                        window.location.origin
                      );
                    }
                  }}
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
      )}

      {/* Minimal Host Info Sheet */}
      <HostInfoSheet
        open={hostInfoOpen}
        onClose={() => setHostInfoOpen(false)}
        slug={slug}
        host={host}
        wedding={wedding}
        viewer={viewer}
        isPlannerPreview={isPlannerPreview}
        largeText={hostLargeText}
        onOpenStory={() => setStoryOpen(true)}
      />

      {/* Couple Story & Family Tree Sheet */}
      {wedding?._id && (
        <HostCoupleStorySheet
          open={storyOpen}
          onClose={() => setStoryOpen(false)}
          weddingId={String(wedding._id)}
          wedding={wedding}
          coupleLabel={coupleTitle || wedding.title}
          canEdit={Boolean(wedding?.myAccess === 'edit' || isPlannerPreview)}
          onSaved={loadHostDashboard}
        />
      )}

      {/* Log Family Concern Sheet (gated by allowHostLogIssue) */}
      {wedding?._id && permissions.allowHostLogIssue && (
        <HostLogIssueSheet
          open={logIssueOpen}
          onClose={() => setLogIssueOpen(false)}
          weddingId={String(wedding._id)}
          households={households}
          largeText={hostLargeText}
          onCreated={loadHostDashboard}
        />
      )}
    </div>
  );
}
