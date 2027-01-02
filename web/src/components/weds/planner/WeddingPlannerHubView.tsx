'use client';

import './WeddingPlannerDarkSurfaces.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { DM_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import {
  AlertCircle,
  LayoutGrid,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Tenant } from '@/types';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import '@/styles/tharo-platform.css';
import { WeddingWidgetGrid } from '@/components/weds/shell/WeddingWidgetGrid';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  useActiveWeddingBundle,
  WEDDING_ACTIVE_CHANGED_EVENT,
} from './weddingTopBarShared';
import { WeddingPortfolioView } from './WeddingPortfolioView';
import { WeddingCeremoniesView } from './WeddingCeremoniesView';
import { PlannerHouseholdsTab } from './PlannerHouseholdsTab';
import { PlannerThemeDesignTab } from './PlannerThemeDesignTab';
import { PlannerLogisticsTab } from './PlannerLogisticsTab';
import { WeddingInviteConfigPanel } from './WeddingInviteConfigPanel';
import { WeddingReadOnlyGuard, pluralize } from './WeddingFormControls';
import { WeddingHostPortalTab } from './WeddingHostPortalTab';
import { WeddingSetupProgressStrip } from './WeddingSetupProgressStrip';
import { WeddingContactsView } from './WeddingContactsView';
import { WeddingFlipClock } from './WeddingFlipClock';
import {
  WeddingSharedPhoneStage,
  type SharedPhoneStageSlots,
} from './WeddingSharedPhoneStage';
import { WEDDING_HEADER_WIDGET_VISIBILITY_EVENT } from './WeddingHeaderSummaryWidget';
import {
  doesHouseholdNeedRoom,
  isPickupBatchCompleted,
  normalizeCeremonyState,
  normalizeRsvpStatus,
} from '../shared/weddingStatusCanonical';

export type WeddingPlannerSubTab =
  | 'dashboard'
  | 'weddings'
  | 'contacts'
  | 'ceremonies'
  | 'households'
  | 'rooms'
  | 'pickups'
  | 'wedding_setup'
  | 'team_hosts'
  | 'theme_design';

interface WeddingPlannerHubViewProps {
  tenant?: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  controlledWeddingSlug?: string | null;
  onWeddingSlugChange?: (slug: string | null) => void;
  onSubTabChange?: (subTab: string) => void;
  onNavigateToChats?: () => void;
  onNavigateToBroadcast?: (
    templateBody?: string,
    opts?: { audienceFilter?: 'pending_non_opted_out' }
  ) => void;
  onActiveWeddingLifecycleResolved?: (wedding: any | null) => void;
  initialSlug?: string;
  standaloneMode?: boolean;
  host?: string;
}

const ACTIVE_WEDDING_STORAGE_KEY = 'tharo_wedding_active_id';

const weddingDisplayFont = DM_Sans({
  subsets: ['latin'],
  weight: ['500', '600'],
});

const weddingBodyFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
});

const MODULE_META: Record<WeddingPlannerSubTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Event Planner Cockpit',
    subtitle: 'Wedding readiness, guest confirmations, room reveals, and ceremony schedule',
  },
  weddings: {
    title: 'All Weddings',
    subtitle: 'Create client weddings, track lifecycle status, and inspect active workspaces',
  },
  contacts: {
    title: 'Agency Contacts',
    subtitle: 'Import phonebooks from Google, Apple, or Excel and add families to any wedding',
  },
  wedding_setup: {
    title: 'RSVP & Rules',
    subtitle: 'Set function groups, family dietary presets, helpdesk contacts, and guest privacy rules',
  },
  team_hosts: {
    title: 'Host Portal',
    subtitle: 'Authorize family hosts, control view-only visibility, and share support contacts',
  },
  theme_design: {
    title: 'Design & Preview',
    subtitle: 'Style your digital invitation card, cultural theme, crest artwork, and venue stamp',
  },
  ceremonies: {
    title: 'Ceremonies & Timetable',
    subtitle: 'Manage wedding ceremonies, venues, dress codes, guest access, and meal counts',
  },
  households: {
    title: 'Households & CSV',
    subtitle: 'Manage family guest lists, RSVPs, invite links, and stay or pickup requests',
  },
  rooms: {
    title: 'Rooms & Keys',
    subtitle: 'Assign hotel rooms, manage guest room visibility, hampers, and key handovers',
  },
  pickups: {
    title: 'Pickups & Vehicles',
    subtitle: 'Coordinate airport and station transfers, vehicles, and driver assignments',
  },
};

export const WeddingPlannerHubView: React.FC<WeddingPlannerHubViewProps> = ({
  isDarkMode,
  controlledSubTab = 'dashboard',
  controlledWeddingSlug,
  onWeddingSlugChange,
  onSubTabChange,
  onNavigateToChats,
  onNavigateToBroadcast,
  onActiveWeddingLifecycleResolved,
  initialSlug,
  standaloneMode = false,
  host: hostProp,
}) => {
  const currentSubTab = (
    controlledSubTab === 'live_control'
      ? 'ceremonies'
      : controlledSubTab === 'retention'
      ? 'dashboard'
      : (MODULE_META as Record<string, unknown>)[controlledSubTab]
      ? controlledSubTab
      : 'dashboard'
  ) as WeddingPlannerSubTab;

  const { subscribeToWeddingSse } = useActiveWeddingBundle({ skipCoreData: true });
  const wedHubRootRef = useRef<HTMLDivElement>(null);
  const dashboardHeaderRef = useRef<HTMLElement>(null);
  const [dashboardHeaderHeight, setDashboardHeaderHeight] = useState(78);
  const [subHeaderWidgetSlot, setSubHeaderWidgetSlot] = useState<HTMLDivElement | null>(null);
  const [sharedPhoneSlots, setSharedPhoneSlots] = useState<SharedPhoneStageSlots | null>(null);
  const handleSharedPhoneSlotsChange = useCallback((slots: SharedPhoneStageSlots | null) => {
    setSharedPhoneSlots(slots);
  }, []);
  const [livePreviewSyncEnabled, setLivePreviewSyncEnabled] = useState<boolean>(true);
  const handleToggleLivePreviewSync = useCallback(() => {
    setLivePreviewSyncEnabled((prev) => !prev);
  }, []);
  const [wedHubWidth, setWedHubWidth] = useState<number>(1280);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(true);
  const [subHeaderWidgetVisible, setSubHeaderWidgetVisible] = useState<boolean>(true);

  useEffect(() => {
    const el = wedHubRootRef.current;
    if (!el || typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setWedHubWidth(Math.round(w));
      setIsDesktopViewport(mq.matches);
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    mq.addEventListener('change', sync);
    window.addEventListener('resize', sync);
    return () => {
      ro?.disconnect();
      mq.removeEventListener('change', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!['contacts', 'households', 'rooms', 'pickups'].includes(currentSubTab)) {
      setSubHeaderWidgetVisible(false);
      return;
    }
    try {
      const saved = window.localStorage.getItem(
        `tharo_wedding_header_widget_visible_${currentSubTab}`
      );
      setSubHeaderWidgetVisible(saved !== 'false');
    } catch {
      setSubHeaderWidgetVisible(true);
    }
    const onVisibilityChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sectionKey?: string; visible?: boolean }>)?.detail;
      if (detail?.sectionKey === currentSubTab && typeof detail.visible === 'boolean') {
        setSubHeaderWidgetVisible(detail.visible);
      }
    };
    window.addEventListener(WEDDING_HEADER_WIDGET_VISIBILITY_EVENT, onVisibilityChange);
    return () =>
      window.removeEventListener(WEDDING_HEADER_WIDGET_VISIBILITY_EVENT, onVisibilityChange);
  }, [currentSubTab]);

  const [host, setHost] = useState<string>(hostProp || '');
  const [bootstrapping, setBootstrapping] = useState(true);
  const [retryingWorkspace, setRetryingWorkspace] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState(false);

  // Agency & Portfolio state
  const [agency, setAgency] = useState<any>(null);
  const [plannerUser, setPlannerUser] = useState<any>(null);
  const [pendingEditRequestsCount, setPendingEditRequestsCount] = useState(0);
  const [isDevMode, setIsDevMode] = useState(false);
  const [weddings, setWeddings] = useState<any[]>([]);
  const [demoWedding, setDemoWedding] = useState<any | null>(null);
  const [demoVisibility, setDemoVisibility] = useState<any>(null);
  const [themes, setThemes] = useState<any[]>([]);
  const [tonePacks, setTonePacks] = useState<any[]>([]);
  const [activeWeddingId, setActiveWeddingId] = useState<string | null>(null);

  useEffect(() => {
    const el = dashboardHeaderRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateHeight = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setDashboardHeaderHeight(h);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [currentSubTab, activeWeddingId]);

  // View-only Edit Access Request UI state
  const [editReqModalOpen, setEditReqModalOpen] = useState(false);
  const [editReqNote, setEditReqNote] = useState('');
  const [editReqSentWeddingIds, setEditReqSentWeddingIds] = useState<Record<string, boolean>>({});
  const [editReqBusy, setEditReqBusy] = useState(false);

  // Active Wedding Live Telemetry state
  const [overview, setOverview] = useState<any>(null);
  const [households, setHouseholds] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [triage, setTriage] = useState<any>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [guestIssues, setGuestIssues] = useState<any[]>([]);
  const openIssuesPanel = useCallback(
    (opts?: {
      householdId?: string | null;
      familyName?: string | null;
      roomId?: string | null;
      pickupBatchId?: string | null;
      issueId?: string | null;
      openCreateForm?: boolean;
      initialNote?: string | null;
      side?: 'bride' | 'groom' | 'both' | null;
      category?: string | null;
    }) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-open-issues', {
            detail: {
              weddingId: activeWeddingId || null,
              householdId: opts?.householdId || null,
              familyName: opts?.familyName || null,
              roomId: opts?.roomId || null,
              pickupBatchId: opts?.pickupBatchId || null,
              issueId: opts?.issueId || null,
              openCreateForm: Boolean(opts?.openCreateForm),
              initialNote: opts?.initialNote || null,
              side: opts?.side || null,
              category: opts?.category || null,
            },
          })
        );
      }
    },
    [activeWeddingId]
  );
  const [guestRequests, setGuestRequests] = useState<any[]>([]);
  const activeWeddingIdRef = useRef<string | null>(null);
  activeWeddingIdRef.current = activeWeddingId;
  const stale404RecoveryRef = useRef<string | null>(null);
  const detailsSeqRef = useRef(0);
  const [liveToastNotice, setLiveToastNotice] = useState<{
    message: string;
    actionLabel?: string;
    targetTab?: string;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!hostProp && typeof window !== 'undefined') {
      setHost(window.location.host);
    }
  }, [hostProp]);

  const controlledWeddingSlugRef = useRef(controlledWeddingSlug);
  const onWeddingSlugChangeRef = useRef(onWeddingSlugChange);

  useEffect(() => {
    controlledWeddingSlugRef.current = controlledWeddingSlug;
  }, [controlledWeddingSlug]);

  useEffect(() => {
    onWeddingSlugChangeRef.current = onWeddingSlugChange;
  }, [onWeddingSlugChange]);

  const navigateSubTab = useCallback(
    (next: string) => {
      if (next === 'chats' || next === 'triage') {
        onNavigateToChats?.();
        return;
      }
      if (next === 'broadcast') {
        onNavigateToBroadcast?.();
        return;
      }
      if (next === 'broadcast_pending') {
        onNavigateToBroadcast?.(undefined, { audienceFilter: 'pending_non_opted_out' });
        return;
      }
      if (next === 'issues') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('tharo:wedding-open-issues', {
              detail: { weddingId: activeWeddingId || null },
            })
          );
        }
        return;
      }
      const mapped =
        next === 'live_control'
          ? 'ceremonies'
          : next === 'retention'
          ? 'dashboard'
          : next;
      if (onSubTabChange) {
        onSubTabChange(mapped);
      }
    },
    [activeWeddingId, onSubTabChange, onNavigateToChats, onNavigateToBroadcast]
  );

  const dispatchAuthRequired = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
    }
  }, []);

  const loadPortfolio = useCallback(async (preferredWeddingId?: string): Promise<string | null> => {
    const [agencyRes, weddingsRes, presetsRes] = await Promise.all([
      weddingApiFetch('/planner/agency'),
      weddingApiFetch('/planner/weddings'),
      weddingApiFetch('/planner/presets'),
    ]);

    const list: any[] = weddingsRes.weddings || [];
    const nextDemo: any | null = weddingsRes.demoWedding || null;
    const allKnown = nextDemo ? [...list, nextDemo] : list;
    const nextAgency = agencyRes.agency || null;
    setAgency(nextAgency);
    if (typeof window !== 'undefined' && nextAgency?.name) {
      try {
        const cleanAgencyName = String(nextAgency.name).replace(' — Dev Studio', '').trim();
        window.localStorage.setItem('tharo_wedding_agency_name', cleanAgencyName);
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-agency-updated', { detail: { name: cleanAgencyName } })
        );
      } catch {}
    }
    setPlannerUser(agencyRes.user || null);
    setPendingEditRequestsCount(Number(agencyRes.pendingEditRequestsCount || 0));
    setIsDevMode(Boolean(agencyRes.isDevMode));
    setRefreshError(false);
    setWeddings(list);
    setDemoWedding(nextDemo);
    setDemoVisibility(weddingsRes.demoVisibility || null);
    setThemes(presetsRes.themes || []);
    setTonePacks(presetsRes.tonePacks || []);

    if (preferredWeddingId) {
      const preferredMatch = allKnown.find((w) => String(w._id) === String(preferredWeddingId));
      if (preferredMatch?._id) {
        const idStr = String(preferredMatch._id);
        activeWeddingIdRef.current = idStr;
        setActiveWeddingId(idStr);
        try {
          window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, idStr);
          window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
        } catch {}
        if (preferredMatch.subdomainSlug) {
          onWeddingSlugChangeRef.current?.(preferredMatch.subdomainSlug);
        }
        return idStr;
      }
    }

    const currentControlledSlug = controlledWeddingSlugRef.current;
    const targetSlug =
      currentControlledSlug !== undefined ? currentControlledSlug : initialSlug || undefined;

    let nextActiveId: string | null = null;
    if (targetSlug === null) {
      nextActiveId = null;
    } else if (typeof targetSlug === 'string' && targetSlug.trim()) {
      const bySlug = allKnown.find(
        (w) => String(w.subdomainSlug || '').toLowerCase() === targetSlug.trim().toLowerCase()
      );
      nextActiveId = bySlug?._id ? String(bySlug._id) : null;
      if (!nextActiveId) {
        try {
          window.localStorage.removeItem(ACTIVE_WEDDING_STORAGE_KEY);
          window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
        } catch {}
        onWeddingSlugChangeRef.current?.(null);
      }
    } else {
      const prev = activeWeddingIdRef.current;
      if (prev && allKnown.some((w) => String(w._id) === prev)) {
        nextActiveId = prev;
      } else {
        try {
          const stored = window.localStorage.getItem(ACTIVE_WEDDING_STORAGE_KEY);
          if (stored && allKnown.some((w) => String(w._id) === stored)) {
            nextActiveId = stored;
          }
        } catch {}
        if (!nextActiveId) {
          const preferred = list[0] || null;
          nextActiveId = preferred?._id ? String(preferred._id) : null;
        }
      }
    }

    activeWeddingIdRef.current = nextActiveId;
    setActiveWeddingId(nextActiveId);
    return nextActiveId;
  }, [initialSlug]);

  const selectWeddingContext = useCallback(
    (nextWeddingId: string | null, fallbackWeddingObj?: any) => {
      if (!nextWeddingId) {
        activeWeddingIdRef.current = null;
        setActiveWeddingId(null);
        setOverview(null);
        setRefreshError(false);
        try {
          window.localStorage.removeItem(ACTIVE_WEDDING_STORAGE_KEY);
          window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
        } catch {}
        onWeddingSlugChange?.(null);
        return;
      }
      const allKnown = demoWedding ? [...weddings, demoWedding] : weddings;
      const match =
        allKnown.find((w) => String(w._id) === String(nextWeddingId)) || fallbackWeddingObj;
      const nextIdStr = String(nextWeddingId);
      activeWeddingIdRef.current = nextIdStr;
      setActiveWeddingId(nextIdStr);
      try {
        window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, nextIdStr);
        window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
      } catch {}
      if (match?.subdomainSlug) {
        onWeddingSlugChange?.(match.subdomainSlug);
      }
    },
    [weddings, demoWedding, onWeddingSlugChange]
  );

  // Sync controlledWeddingSlug prop changes cleanly without flashing bootstrapping spinner
  useEffect(() => {
    const allKnown = demoWedding ? [...weddings, demoWedding] : weddings;
    if (controlledWeddingSlug === undefined || allKnown.length === 0) return;
    if (controlledWeddingSlug === null) {
      if (activeWeddingId !== null) setActiveWeddingId(null);
      return;
    }
    const target = allKnown.find(
      (w) => String(w.subdomainSlug || '').toLowerCase() === controlledWeddingSlug.trim().toLowerCase()
    );
    if (target?._id && String(target._id) !== activeWeddingId) {
      setActiveWeddingId(String(target._id));
    }
  }, [controlledWeddingSlug, weddings, demoWedding, activeWeddingId]);

  const loadActiveWeddingDetails = useCallback(async (weddingId: string | null) => {
    if (!weddingId) {
      detailsSeqRef.current += 1;
      setOverview(null);
      setHouseholds([]);
      setRooms([]);
      setTriage(null);
      setGroups([]);
      setBatches([]);
      setGuestIssues([]);
      setGuestRequests([]);
      setRefreshError(false);
      setRefreshing(false);
      return;
    }
    const seq = ++detailsSeqRef.current;
    setRefreshing(true);
    const loadSettled = await Promise.allSettled([
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/overview`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/households`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/rooms`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/replies/triage`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/groups`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/pickups`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/issues`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/guest-requests`),
    ]);
    if (seq !== detailsSeqRef.current) return;
    try {
      const hitAuth = loadSettled.some(
        (r) =>
          r.status === 'rejected' &&
          (Number((r.reason as any)?.status || 0) === 401 ||
            Number((r.reason as any)?.status || 0) === 403)
      );
      if (hitAuth) {
        dispatchAuthRequired();
        return;
      }
      const [ov, hh, rm, tr, gr, pk, iss, reqs] = loadSettled;
      const isBothNotFound =
        ov.status === 'rejected' &&
        hh.status === 'rejected' &&
        Number((ov.reason as any)?.status || 0) === 404 &&
        Number((hh.reason as any)?.status || 0) === 404;

      if (isBothNotFound && stale404RecoveryRef.current !== weddingId) {
        stale404RecoveryRef.current = weddingId;
        try {
          const recoveredId = await loadPortfolio();
          if (seq !== detailsSeqRef.current) return;
          if (!recoveredId || recoveredId !== weddingId) {
            setRefreshing(false);
            return;
          }
        } catch {
          // Fall through to standard refresh error state if portfolio re-sync also failed
        }
      }

      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (hh.status === 'fulfilled') setHouseholds(hh.value.households || []);
      if (rm.status === 'fulfilled') setRooms(rm.value.rooms || []);
      if (tr.status === 'fulfilled') setTriage(tr.value);
      if (gr.status === 'fulfilled') setGroups(gr.value.groups || []);
      if (pk.status === 'fulfilled') setBatches(pk.value.batches || []);
      if (iss.status === 'fulfilled') setGuestIssues(iss.value.issues || []);
      if (reqs.status === 'fulfilled') setGuestRequests(reqs.value.guestRequests || []);
      const failed = ov.status === 'rejected' && hh.status === 'rejected';
      if (!failed) stale404RecoveryRef.current = null;
      setRefreshError(failed);
    } catch (err: any) {
      setRefreshError(true);
      setAuthError(err?.message || 'Unable to load wedding workspace');
    } finally {
      if (seq === detailsSeqRef.current) setRefreshing(false);
    }
  }, [dispatchAuthRequired, loadPortfolio]);

  // Initial session hydration: strictly isolated Wedding OS endpoints (`credentials: 'include'`).
  // Zero calls to Salon `/login`, zero `core-sso` bridge, zero reads of `tharo_jwt_token`.
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setBootstrapping(true);
      setAuthError(null);
      try {
        try {
          await loadPortfolio();
        } catch (firstErr: any) {
          if (cancelled) return;
          const firstStatus = Number(firstErr?.status || 0);
          if (firstStatus === 0 || firstStatus >= 500) {
            await new Promise((resolve) => setTimeout(resolve, 1200));
            if (cancelled) return;
            await loadPortfolio();
          } else {
            throw firstErr;
          }
        }
      } catch (err: any) {
        if (cancelled) return;
        const status = Number(err?.status || 0);
        if (status === 401 || status === 403) {
          dispatchAuthRequired();
        } else {
          setRefreshError(true);
          setAuthError(
            `${status ? `HTTP ${status}: ` : ''}${err?.message || 'Unable to reach Wedding Studio backend.'}`
          );
        }
      } finally {
        if (!cancelled) setBootstrapping(false);
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [loadPortfolio, dispatchAuthRequired]);

  useEffect(() => {
    if (!activeWeddingId) {
      try {
        window.localStorage.removeItem(ACTIVE_WEDDING_STORAGE_KEY);
        window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
      } catch {}
      void loadActiveWeddingDetails(null);
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, activeWeddingId);
      window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
    } catch {}
    void loadActiveWeddingDetails(activeWeddingId);
  }, [activeWeddingId, loadActiveWeddingDetails]);

  // Refresh portfolio + access state whenever Settings or mobile pull-to-refresh dispatches sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSessionUpdated = () => {
      void loadPortfolio()
        .then((nextId) => {
          if (nextId) return loadActiveWeddingDetails(nextId);
          return loadActiveWeddingDetails(null);
        })
        .catch((err: any) => {
          const status = Number(err?.status || 0);
          if (status === 401 || status === 403) {
            dispatchAuthRequired();
          } else {
            setRefreshError(true);
          }
        });
    };
    window.addEventListener('tharo:wedding-session-updated', onSessionUpdated);
    window.addEventListener('tharo:wedding-pull-refresh', onSessionUpdated);
    const onBundleSynced = () => {
      if (activeWeddingId) {
        void loadActiveWeddingDetails(activeWeddingId);
      }
    };
    window.addEventListener('tharo:wedding-bundle-synced', onBundleSynced);
    const onIssuesUpdatedSync = () => {
      if (!activeWeddingId) return;
      void weddingApiFetch<{ issues?: any[] }>(
        `/planner/weddings/${encodeURIComponent(activeWeddingId)}/issues`
      )
        .then((res) => {
          if (Array.isArray(res?.issues)) setGuestIssues(res.issues);
        })
        .catch(() => {});
    };
    window.addEventListener('tharo:wedding-issues-updated', onIssuesUpdatedSync);
    return () => {
      window.removeEventListener('tharo:wedding-session-updated', onSessionUpdated);
      window.removeEventListener('tharo:wedding-pull-refresh', onSessionUpdated);
      window.removeEventListener('tharo:wedding-bundle-synced', onBundleSynced);
      window.removeEventListener('tharo:wedding-issues-updated', onIssuesUpdatedSync);
    };
  }, [loadPortfolio, loadActiveWeddingDetails, activeWeddingId, dispatchAuthRequired]);

  const activeWeddingTitleRef = useRef<string>('Live');

  // Subscribe to the single consolidated, debounced (400ms) SSE hub in WeddingActiveBundleProvider
  useEffect(() => {
    if (!activeWeddingId || typeof window === 'undefined') return;
    const refresh = () => {
      void loadActiveWeddingDetails(activeWeddingId);
    };
    const refreshPortfolioSafe = () => {
      void loadPortfolio().catch((err: any) => {
        const status = Number(err?.status || 0);
        if (status === 401 || status === 403) {
          dispatchAuthRequired();
        } else {
          setRefreshError(true);
        }
      });
    };
    const dispatchBell = (
      title: string,
      body: string,
      actionSubTab: string,
      opts?: {
        type?: 'message' | 'system' | 'issue';
        priority?: 'high' | 'normal' | 'urgent';
        id?: string;
        actionTab?: string;
        issueId?: string;
        weddingId?: string;
        familyName?: string;
      }
    ) => {
      window.dispatchEvent(
        new CustomEvent('tharo:wedding-notification', {
          detail: {
            id: opts?.id,
            title,
            body,
            actionTab: opts?.actionTab,
            actionSubTab,
            type: opts?.type || 'system',
            priority: opts?.priority || 'normal',
            category: opts?.type === 'issue' ? 'Guest Issues' : `Wedding OS · ${activeWeddingTitleRef.current}`,
            issueId: opts?.issueId,
            weddingId: opts?.weddingId || activeWeddingId || undefined,
            familyName: opts?.familyName,
          },
        })
      );
    };

    const unsubscribe = subscribeToWeddingSse((eventType, rawPayload) => {
      const parsed = (rawPayload && typeof rawPayload === 'object' ? rawPayload : {}) as Record<string, any>;
      const evId = parsed?.eventId ? `wed_sse_${parsed.eventId}` : undefined;
      switch (eventType) {
        case 'host.design_requested':
          dispatchBell('Host Theme Request', 'Family Host requested a stationery/theme update.', 'theme_design', { priority: 'high', id: evId });
          refresh();
          break;
        case 'wedding.esign_approved':
        case 'host.esign_approved':
          dispatchBell('Host E-Sign Approved', 'Invite proof was approved by Family Host.', 'theme_design', { id: evId });
          refresh();
          break;
        case 'host.invite_draft_uploaded':
          dispatchBell('Host Draft Uploaded', 'Custom invite draft ready for Planner review.', 'theme_design', { id: evId });
          refresh();
          break;
        case 'family_member_joined':
          dispatchBell('Family Member Joined', 'A guest joined via Family Invite Code.', 'households', { id: evId });
          refresh();
          break;
        case 'family_slot_claimed':
          dispatchBell('Family Slot Claimed', 'A guest verified and claimed their family slot.', 'households', { id: evId });
          refresh();
          break;
        case 'ceremony.status_changed':
          dispatchBell('Ceremony Updated', 'Ceremony schedule or contingency changed.', 'ceremonies', { id: evId });
          refresh();
          break;
        case 'room.published':
          dispatchBell('Rooms Revealed', 'Hotel room assignments were revealed to guests.', 'rooms', { id: evId });
          refresh();
          break;
        case 'room.updated':
        case 'room.hamper_updated':
        case 'room.key_handover_updated':
        case 'hospitality_config.updated':
        case 'hotel_desk_link.updated':
        case 'pickup.updated':
        case 'crew.gate_checkin':
        case 'household.updated':
        case 'household.cap_tightened':
        case 'family_member_unlinked':
        case 'household.family_link_lock_changed':
        case 'chat.message_updated':
        case 'host.guest_request_reviewed':
        case 'wedding.updated':
        case 'wedding.theme_updated':
        case 'wedding.theme_published':
          refresh();
          break;
        case 'host.guest_request_created':
          dispatchBell(
            'Extra Seat / +1 Request',
            'A guest submitted a +1 family seat request for approval.',
            'households',
            { priority: 'high', id: evId }
          );
          refresh();
          break;
        case 'issue.updated': {
          const issData = parsed?.data || {};
          if (issData.escalatedToUrgent) {
            const issId = issData.issueId ? String(issData.issueId) : undefined;
            const famName = issData.familyName ? String(issData.familyName) : undefined;
            window.dispatchEvent(
              new CustomEvent('tharo:wedding-issue-alert', {
                detail: {
                  id: evId,
                  issueId: issId,
                  weddingId: parsed?.weddingId || activeWeddingId || undefined,
                  familyName: famName,
                  title: 'Urgent Issue Escalated',
                  body: issData.title || 'An issue was escalated to Urgent.',
                  priority: 'urgent',
                },
              })
            );
          }
          window.dispatchEvent(new CustomEvent('tharo:wedding-issues-updated'));
          refresh();
          break;
        }
        case 'issue.created': {
          const issData = parsed?.data || {};
          const issId = issData.issueId ? String(issData.issueId) : undefined;
          const famName = issData.familyName ? String(issData.familyName) : undefined;
          const isUrgent = issData.priority === 'urgent';
          window.dispatchEvent(
            new CustomEvent('tharo:wedding-issue-alert', {
              detail: {
                id: evId,
                issueId: issId,
                weddingId: parsed?.weddingId || activeWeddingId || undefined,
                familyName: famName,
                title: isUrgent ? 'Urgent Guest Issue' : 'New Guest Issue',
                body: issData.title || 'A guest issue was logged and needs attention.',
                priority: isUrgent ? 'urgent' : 'high',
              },
            })
          );
          window.dispatchEvent(new CustomEvent('tharo:wedding-issues-updated'));
          refresh();
          break;
        }
        case 'rsvp.updated':
          dispatchBell('RSVP Updated', 'A family updated their ceremony RSVP.', 'households', { id: evId });
          refresh();
          break;
        case 'reply.audio_received':
          dispatchBell('Inbound Voice Note', 'New WhatsApp voice reply metadata received.', 'chats', { priority: 'high', id: evId, type: 'message', actionTab: 'chats' });
          refresh();
          break;
        case 'reply.text_received':
          dispatchBell('Inbound WhatsApp Reply', 'New guest WhatsApp message received.', 'chats', { id: evId, type: 'message', actionTab: 'chats' });
          refresh();
          break;
        case 'edit_access.requested':
          dispatchBell('Edit Access Requested', 'An Event Lead requested edit permissions.', 'team_hosts', { priority: 'high', id: evId });
          refreshPortfolioSafe();
          break;
        case 'edit_access.resolved':
          refreshPortfolioSafe();
          refresh();
          break;
        case 'wedding.lead_delegated':
          dispatchBell('Acting Lead Delegated', 'Lead Planner ownership was updated for this wedding.', 'team_hosts', { id: evId });
          refreshPortfolioSafe();
          refresh();
          break;
        case 'host.guest_suggested': {
          const hName = parsed?.data?.householdName || 'a new family';
          setLiveToastNotice({
            message: `Host suggested adding "${hName}" — ready for tier review.`,
            actionLabel: 'Review in Households',
            targetTab: 'households',
          });
          dispatchBell('Host Guest Suggestion', `Host suggested adding "${hName}" for planner review.`, 'households', { priority: 'high', id: evId });
          refresh();
          break;
        }
        default:
          break;
      }
    });

    return unsubscribe;
  }, [activeWeddingId, subscribeToWeddingSse, loadActiveWeddingDetails, loadPortfolio, dispatchAuthRequired]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNavigateSubTabEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ subTab?: string; focusConfigTab?: string }>).detail;
      if (detail?.focusConfigTab) {
        try {
          window.sessionStorage.setItem('wed_pending_config_tab', String(detail.focusConfigTab));
        } catch {
          // ignore storage errors
        }
      }
      if (detail?.subTab) {
        navigateSubTab(String(detail.subTab));
      }
      if (detail?.focusConfigTab) {
        window.requestAnimationFrame(() => {
          window.dispatchEvent(
            new CustomEvent('tharo:wedding-focus-config-tab', {
              detail: { tab: detail.focusConfigTab },
            })
          );
        });
      }
    };
    window.addEventListener('tharo:wedding-navigate-subtab', onNavigateSubTabEvent);
    return () => {
      window.removeEventListener('tharo:wedding-navigate-subtab', onNavigateSubTabEvent);
    };
  }, [navigateSubTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBillingUpdated = () => {
      void loadPortfolio().catch(() => null);
    };
    const onDemoUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: string; weddingId?: string | null }>).detail;
      if (detail?.action === 'clear') {
        void loadPortfolio().catch(() => null);
        return;
      }
      void loadPortfolio(detail?.weddingId || undefined).catch(() => null);
    };
    window.addEventListener('tharo:wedding-billing-updated', onBillingUpdated);
    window.addEventListener('tharo:wedding-demo-updated', onDemoUpdated);
    return () => {
      window.removeEventListener('tharo:wedding-billing-updated', onBillingUpdated);
      window.removeEventListener('tharo:wedding-demo-updated', onDemoUpdated);
    };
  }, [loadPortfolio]);

  const activeWedding =
    overview?.wedding ||
    weddings.find((w) => String(w._id) === activeWeddingId) ||
    (demoWedding && String(demoWedding._id) === activeWeddingId ? demoWedding : null);
  activeWeddingTitleRef.current = activeWedding?.title || 'Live';
  const ceremonies = overview?.ceremonies || [];
  const catering = overview?.catering || null;

  useEffect(() => {
    if (!onActiveWeddingLifecycleResolved || !activeWedding?._id) return;
    onActiveWeddingLifecycleResolved(activeWedding);
  }, [
    onActiveWeddingLifecycleResolved,
    activeWedding?._id,
    activeWedding?.myAccess,
    activeWedding?.status,
    activeWedding?.startDate,
    activeWedding?.endDate,
  ]);

  const isAgencySuperAdmin = Boolean(
    plannerUser && (plannerUser.agencyRole || '') === 'super_admin'
  );
  const currentWeddingAccess: 'edit' | 'view' = useMemo(() => {
    if (!activeWeddingId) return isAgencySuperAdmin ? 'edit' : 'view';
    if (isAgencySuperAdmin) return 'edit';
    const listed = weddings.find((w) => String(w._id) === String(activeWeddingId));
    if (listed?.myAccess === 'edit' || listed?.myAccess === 'view') return listed.myAccess;
    const perm = (plannerUser?.weddingPermissions || []).find(
      (p: any) => String(p.weddingId) === String(activeWeddingId)
    );
    return perm?.access === 'edit' ? 'edit' : 'view';
  }, [activeWeddingId, isAgencySuperAdmin, weddings, plannerUser]);

  const activeWeddingPerm = (plannerUser?.weddingPermissions || []).find(
    (p: any) => String(p.weddingId) === String(activeWeddingId)
  );
  const isLeadPlannerOnActiveWedding =
    isAgencySuperAdmin ||
    Boolean(
      activeWedding?.leadPartnerUserId &&
        plannerUser?.userId &&
        String(activeWedding.leadPartnerUserId) === String(plannerUser.userId)
    ) ||
    activeWeddingPerm?.weddingRole === 'lead_planner' ||
    (plannerUser?.agencyRole !== 'admin' && currentWeddingAccess === 'edit');
  const isSetupReadOnly = !isLeadPlannerOnActiveWedding || currentWeddingAccess === 'view';

  const handleRequestEditAccess = async () => {
    if (!activeWeddingId) return;
    setEditReqBusy(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(activeWeddingId)}/request-edit-access`, {
        method: 'POST',
        body: JSON.stringify({ note: editReqNote.trim() || undefined }),
      });
      setEditReqSentWeddingIds((prev) => ({ ...prev, [activeWeddingId]: true }));
      setEditReqModalOpen(false);
      setEditReqNote('');
      setLiveToastNotice({
        message: `Edit access request sent to your Super Admin for ${activeWedding?.title || 'this wedding'}.`,
        actionLabel: 'View Team & Hosts',
        targetTab: 'team_hosts',
      });
    } catch (err: any) {
      setLiveToastNotice({
        message: err?.message || 'Unable to submit edit access request.',
      });
    } finally {
      setEditReqBusy(false);
    }
  };

  // Greeting message matching Salon OS calm typography
  const greetingText = useMemo(() => {
    const hour = new Date().getHours();
    const salutation = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const agencyName = agency?.name ? agency.name.replace(' — Dev Studio', '') : 'Event Planner Studio';
    return `${salutation}, ${agencyName}`;
  }, [agency?.name]);

  // Live MongoDB Telemetry payload for the 6 core Event Planner bento widgets (+ optional widgets in gallery)
  const weddingLiveWidgets = useMemo<Record<string, unknown>>(() => {
    const nowMs = Date.now();
    const venueTz = activeWedding?.venueTimezone || 'Asia/Kolkata';

    const confirmedPax = catering?.totalAttendingPax ?? catering?.totalConfirmedPax ?? 0;
    const totalHouseholds = households.length || 0;
    const confirmedHh = households.filter((h) => normalizeRsvpStatus(h.rsvpStatus) === 'confirmed').length;
    const partialHh = 0;
    const maybeHh = 0;
    const declinedHh = households.filter((h) => normalizeRsvpStatus(h.rsvpStatus) === 'declined').length;
    const pendingHh = Math.max(0, totalHouseholds - confirmedHh - declinedHh);
    const pendingEligibleCount = households.filter(
      (h) => normalizeRsvpStatus(h.rsvpStatus) === 'pending' && !h.whatsappOptOut
    ).length;
    const attendingHh = confirmedHh;
    const rsvpPct = totalHouseholds > 0 ? Math.round((attendingHh / totalHouseholds) * 100) : 0;

    // Strictly MECE Side & Geography (Native · Domestic · NRI) household breakdowns
    const sideBreakdown = {
      bride: { confirmed: 0, pending: 0, declined: 0, total: 0 },
      groom: { confirmed: 0, pending: 0, declined: 0, total: 0 },
      both: { confirmed: 0, pending: 0, declined: 0, total: 0 },
    };
    const originBreakdown = {
      native: { confirmed: 0, pending: 0, declined: 0, total: 0 },
      domestic: { confirmed: 0, pending: 0, declined: 0, total: 0 },
      nri: { confirmed: 0, pending: 0, declined: 0, total: 0 },
    };
    for (const h of households) {
      const st = normalizeRsvpStatus(h.rsvpStatus);
      const bucketKey: 'confirmed' | 'declined' | 'pending' =
        st === 'confirmed' ? 'confirmed' : st === 'declined' ? 'declined' : 'pending';
      const sideRaw = String(h.side || 'both').toLowerCase();
      const sideKey: 'bride' | 'groom' | 'both' =
        sideRaw === 'bride' ? 'bride' : sideRaw === 'groom' ? 'groom' : 'both';
      sideBreakdown[sideKey][bucketKey] += 1;
      sideBreakdown[sideKey].total += 1;

      const origRaw = String(h.guestOrigin || 'outstation').toLowerCase();
      const origKey: 'native' | 'domestic' | 'nri' =
        origRaw === 'local' ? 'native' : origRaw === 'nri' ? 'nri' : 'domestic';
      originBreakdown[origKey][bucketKey] += 1;
      originBreakdown[origKey].total += 1;
    }

    // Strictly MECE Active Room States: Checked-In + Assigned (No Key) + Available Open === totalActiveRooms
    const activeRoomsList = rooms.filter((r) => r.visibility !== 'maintenance');
    const maintenanceRooms = rooms.length - activeRoomsList.length;
    const checkedInCount = activeRoomsList.filter(
      (r) =>
        Boolean(r.assignedHouseholdId) &&
        (r.visibility === 'checked_in' || Boolean(r.keyHandedOver || r.keyHandedOverAt))
    ).length;
    const assignedAwaitingKeyCount = activeRoomsList.filter(
      (r) =>
        Boolean(r.assignedHouseholdId) &&
        !(r.visibility === 'checked_in' || Boolean(r.keyHandedOver || r.keyHandedOverAt))
    ).length;
    const assignedRooms = checkedInCount + assignedAwaitingKeyCount;
    const revealedRooms = activeRoomsList.filter(
      (r) =>
        r.visibility === 'published' ||
        r.visibility === 'checked_in' ||
        r.visibility === 'draft_assigned'
    ).length;
    const draftLockedRooms = 0;
    const keyHandedOverCount = checkedInCount;
    const hamperPlacedAssignedCount = activeRoomsList.filter(
      (r) =>
        Boolean(r.assignedHouseholdId) &&
        (r.hamperStatus === 'placed_in_room' ||
          r.hamperStatus === 'handed_over' ||
          Boolean(r.hamperPlaced))
    ).length;
    const hamperDeliveredCount = rooms.filter(
      (r) =>
        r.hamperStatus === 'placed_in_room' ||
        r.hamperStatus === 'handed_over' ||
        Boolean(r.hamperPlaced)
    ).length;
    const availableRoomsCount = activeRoomsList.filter((r) => !r.assignedHouseholdId).length;
    const roomPct =
      activeRoomsList.length > 0
        ? Math.round((assignedRooms / activeRoomsList.length) * 100)
        : 0;

    const hhNameById = new Map<string, string>();
    for (const h of households) {
      if (h?._id) hhNameById.set(String(h._id), h.householdName || '');
    }

    const unreviewedAudioReplies =
      typeof triage?.counts?.unreviewed_audio === 'number'
        ? triage.counts.unreviewed_audio
        : (triage?.audioReplies || []).filter((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed').length;
    const unreviewedTextReplies =
      typeof triage?.counts?.unreviewed_text === 'number'
        ? triage.counts.unreviewed_text
        : (triage?.textReplies || []).filter((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed').length;
    const audioReplies = unreviewedAudioReplies;
    const textReplies = unreviewedTextReplies;
    const followUps = triage?.changedFollowUp?.length ?? 0;
    const unlinkedNums = triage?.unlinkedNumbers?.length ?? 0;
    const noReplyCount = triage?.noReplyYet?.length ?? triage?.no_reply_yet ?? pendingHh;
    const totalTriage =
      typeof triage?.counts?.unreviewed_total === 'number'
        ? triage.counts.unreviewed_total
        : new Set([
            ...(triage?.audioReplies || [])
              .filter((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed')
              .map((r: any) => String(r.householdId || r._id)),
            ...(triage?.textReplies || [])
              .filter((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed')
              .map((r: any) => String(r.householdId || r._id)),
            ...(triage?.changedFollowUp || []).map((r: any) => String(r.householdId || r._id)),
          ]).size + unlinkedNums;

    const toDayKey = (d: Date) => {
      try {
        return d.toLocaleDateString('en-CA', { timeZone: venueTz });
      } catch {
        return d.toISOString().slice(0, 10);
      }
    };
    const todayKey = toDayKey(new Date(nowMs));
    const sortedCeremonies = [...ceremonies].sort((a: any, b: any) => {
      const ta = a?.startTime ? new Date(a.startTime).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b?.startTime ? new Date(b.startTime).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
    const liveCeremony = sortedCeremonies.find((c: any) => normalizeCeremonyState(c.state) === 'live');
    const upcomingCeremony = sortedCeremonies.find((c: any) => {
      if (normalizeCeremonyState(c.state) === 'completed') return false;
      const t = c.startTime ? new Date(c.startTime).getTime() : 0;
      return t === 0 || t >= nowMs - 2 * 3600 * 1000;
    });
    const nextCeremony = liveCeremony || upcomingCeremony || sortedCeremonies[0];
    const activeDelay = Number(nextCeremony?.delayMinutes || activeWedding?.liveOverride?.delayMinutes || 0);
    const displayCeremonies = (() => {
      if (liveCeremony) return [liveCeremony, ...sortedCeremonies.filter((c) => c !== liveCeremony)];
      const todayAndFuture = sortedCeremonies.filter((c: any) => {
        if (normalizeCeremonyState(c.state) === 'completed') return false;
        const dKey = c.startTime ? toDayKey(new Date(c.startTime)) : '';
        return !dKey || dKey >= todayKey;
      });
      return todayAndFuture.length > 0 ? todayAndFuture : sortedCeremonies;
    })();

    // Match Rooms & Keys exact auto-wiring: only count confirmed families who need a room
    const unassignedConfirmed = households.filter((h) => {
      if (Array.isArray(h.roomIds) && h.roomIds.length > 0) return false;
      return doesHouseholdNeedRoom(h, { onlyConfirmed: true });
    }).length;
    const pendingHostDesign = activeWedding?.hostDesignRequest?.status === 'pending' ? 1 : 0;
    const pendingESign = activeWedding?.eSignApproval?.approved ? 0 : 1;
    const pendingDrafts = activeWedding?.customInviteMedia?.status === 'host_draft' ? 1 : 0;

    const dietaryTotals: Record<string, number> = catering?.dietaryTotals || {};
    const dietaryEntries = Object.entries(dietaryTotals)
      .filter(([, count]) => Number(count) > 0)
      .map(([label, count]) => ({ label, count: Number(count) }));
    const chauviharCount = Number(catering?.chauviharCount || 0);
    const jainPlates =
      dietaryEntries
        .filter((row) => row.label.toLowerCase().includes('jain'))
        .reduce((acc, row) => acc + row.count, 0) || dietaryTotals.Jain || 0;
    const vegPlates = dietaryTotals.Vegetarian || dietaryTotals['Regular Veg'] || 0;
    const nonVegPlates = dietaryTotals['Non-Vegetarian'] || dietaryTotals['Non-Veg'] || 0;

    // Mutually exclusive 4-state Arrivals & Pickups tracker
    const batchStatusByHhOrMember = new Map<string, string>();
    const batchHasDriver = new Map<string, boolean>();
    for (const b of batches) {
      const st = String(b.status || 'scheduled').toLowerCase();
      const hasDriver = Boolean(b.driverName || b.vehiclePlate);
      for (const stop of b.memberStops || []) {
        if (stop.householdId) {
          batchStatusByHhOrMember.set(`hh:${String(stop.householdId)}`, st);
          batchHasDriver.set(`hh:${String(stop.householdId)}`, hasDriver);
        }
        if (stop.memberId) {
          batchStatusByHhOrMember.set(`m:${String(stop.memberId)}`, st);
          batchHasDriver.set(`m:${String(stop.memberId)}`, hasDriver);
        }
      }
    }

    let pickedUpCount = 0;
    let driverAssignedCount = 0;
    let awaitingDriverCount = 0;
    let detailsPendingCount = 0;
    let outstationMembers = 0;
    let idUploaded = 0;
    let travelNeedsCount = 0;
    let ticketsUploaded = 0;
    for (const h of households) {
      const isOutstation = h.guestOrigin !== 'local';
      const hasHouseholdTicket = Array.isArray(h.ticketAttachments) && h.ticketAttachments.length > 0;
      let hasMemberTicket = false;
      let hasAnyArrivalLeg = false;
      let hhPickedUp = false;
      let hhDriverAssigned = false;
      let hhAwaitingDriver = false;
      const hhIdKey = `hh:${String(h._id)}`;
      for (const m of h.members || []) {
        if (isOutstation) {
          outstationMembers += 1;
          if (m.idDocKey) idUploaded += 1;
        }
        if (m.ticketStorageKey) hasMemberTicket = true;
        const legs = Array.isArray(m.travelLegs) ? m.travelLegs : [];
        const hasArrival = legs.some((l: any) => l?.direction === 'arrival' || l?.scheduledTime);
        if (hasArrival || m.ticketStorageKey) {
          hasAnyArrivalLeg = true;
          const mSt = batchStatusByHhOrMember.get(`m:${String(m._id)}`) || batchStatusByHhOrMember.get(hhIdKey);
          const mDrv = batchHasDriver.get(`m:${String(m._id)}`) ?? batchHasDriver.get(hhIdKey) ?? false;
          if (mSt && isPickupBatchCompleted(mSt)) {
            hhPickedUp = true;
          } else if (mDrv) {
            hhDriverAssigned = true;
          } else {
            hhAwaitingDriver = true;
          }
        }
      }
      if (h.needsPickup !== 'not_needed' && h.needsPickup !== 'self_arranged' && (isOutstation || h.needsPickup === 'yes')) {
        travelNeedsCount += 1;
        if (hasHouseholdTicket || hasMemberTicket) ticketsUploaded += 1;
        if (!hasAnyArrivalLeg && !hasHouseholdTicket) {
          detailsPendingCount += 1;
        } else if (hhPickedUp) {
          pickedUpCount += 1;
        } else if (hhDriverAssigned) {
          driverAssignedCount += 1;
        } else if (hhAwaitingDriver || hasHouseholdTicket) {
          const hhSt = batchStatusByHhOrMember.get(hhIdKey);
          const hhDrv = batchHasDriver.get(hhIdKey) ?? false;
          if (hhSt && isPickupBatchCompleted(hhSt)) {
            pickedUpCount += 1;
          } else if (hhDrv) {
            driverAssignedCount += 1;
          } else {
            awaitingDriverCount += 1;
          }
        }
      }
    }
    const idMissing = Math.max(0, outstationMembers - idUploaded);
    const ticketsPending = Math.max(0, travelNeedsCount - ticketsUploaded);

    const wh = overview?.whatsappHealth || {};
    const sentToday = Number(wh.sentToday ?? 0);
    const scheduled24h = Number(wh.scheduled24h ?? 0);
    const failedCount = Number(wh.failedCount ?? 0);
    const approvedTemplatesCount = Number(wh.approvedTemplatesCount ?? 0);
    const optOutCount = households.filter((h) => Boolean(h.whatsappOptOut)).length;
    const completedBatchesCount = batches.filter((b: any) =>
      isPickupBatchCompleted(b.status)
    ).length;
    const hostApprovalsPending = pendingHostDesign + pendingESign + pendingDrafts;
    const fmtCeremonyTime = (iso?: string) => {
      if (!iso) return 'Time TBD';
      try {
        return new Date(iso).toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: venueTz,
        });
      } catch {
        return 'Time TBD';
      }
    };
    const fmtCeremonyDate = (iso?: string) => {
      if (!iso) return '';
      try {
        return new Date(iso).toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          timeZone: venueTz,
        });
      } catch {
        return '';
      }
    };

    // Map per-ceremony catering stats strictly excluding servesFood: false from catering widget
    const rawPerCeremony: any[] = Array.isArray(catering?.perCeremony) ? catering.perCeremony : [];
    const cateringByCerId = new Map<string, any>();
    for (const row of rawPerCeremony) {
      if (row?.ceremonyId) cateringByCerId.set(String(row.ceremonyId), row);
    }
    const foodCeremonies = rawPerCeremony
      .filter((row: any) => row?.servesFood !== false)
      .map((row: any) => {
        const foodBreakdown = Array.isArray(row?.foodBreakdown)
          ? row.foodBreakdown.map((f: any) => ({
              label: String(f?.label || 'Meal'),
              count: Math.max(0, Number(f?.count || 0)),
              ...(f?.isNonVeg ? { isNonVeg: true } : {}),
            }))
          : [];
        const totalPlates = foodBreakdown.reduce((s: number, f: any) => s + f.count, 0) || Math.max(0, Number(row?.attendingCount || 0));
        return {
          ceremonyId: String(row.ceremonyId),
          title: String(row.title || 'Ceremony'),
          totalPlates,
          kidsCount: Math.max(0, Number(row?.kidsCount || 0)),
          chauviharCount: Math.max(0, Number(row?.chauviharCount || 0)),
          foodBreakdown,
        };
      });
    // Aggregate All Food Events strictly from servesFood !== false ceremonies
    const allFoodTotalsMap = new Map<string, number>();
    for (const fc of foodCeremonies) {
      for (const fb of fc.foodBreakdown) {
        if (fb.count > 0) {
          allFoodTotalsMap.set(fb.label, (allFoodTotalsMap.get(fb.label) || 0) + fb.count);
        }
      }
    }
    const allEventsFoodBreakdown = Array.from(allFoodTotalsMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);

    // Build deduplicated searchable WhatsApp threads list (zero mock threads)
    const threadSeen = new Set<string>();
    const inboxThreads: Array<{
      id: string;
      name: string;
      snippet: string;
      type: 'audio' | 'text' | 'followup' | 'unlinked';
      timeLabel: string;
    }> = [];
    const pushThread = (
      id: string,
      name: string,
      snippet: string,
      type: 'audio' | 'text' | 'followup' | 'unlinked',
      ts?: string
    ) => {
      const key = id || `${type}:${name}:${snippet}`;
      if (threadSeen.has(key)) return;
      threadSeen.add(key);
      inboxThreads.push({
        id: key,
        name: name || 'Guest',
        snippet: String(snippet || (type === 'audio' ? 'Voice note awaiting review' : 'Message awaiting review')).slice(0, 80),
        type,
        timeLabel: ts ? fmtCeremonyTime(ts) : '',
      });
    };
    for (const m of triage?.audioReplies || []) {
      pushThread(
        String(m.replyId || m._id || m.householdId || ''),
        m.householdName || m.senderProfileName || m.fromPhoneE164 || 'Guest',
        'Voice note awaiting review',
        'audio',
        m.lastInboundAt || m.receivedAt || m.createdAt
      );
    }
    for (const m of triage?.textReplies || []) {
      pushThread(
        String(m.replyId || m._id || m.householdId || ''),
        m.householdName || m.senderProfileName || m.fromPhoneE164 || 'Guest',
        m.textBody || 'Text reply awaiting review',
        'text',
        m.lastInboundAt || m.receivedAt || m.createdAt
      );
    }
    for (const m of triage?.changedFollowUp || []) {
      pushThread(
        `fu:${String(m.householdId || m._id || '')}`,
        m.householdName || m.senderProfileName || m.fromPhoneE164 || 'Guest',
        m.textBody || 'RSVP changed with unread reply',
        'followup',
        m.lastInboundAt || m.receivedAt || m.createdAt
      );
    }
    for (const m of triage?.unlinkedNumbers || []) {
      pushThread(
        `ul:${String(m._id || m.fromPhoneE164 || '')}`,
        m.senderProfileName || m.fromPhoneE164 || 'Unknown Number',
        m.textBody || 'Unlinked WhatsApp reply',
        'unlinked',
        m.receivedAt || m.createdAt
      );
    }
    const latestAudioSnippet = (triage?.audioReplies || []).find((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed')?.householdName
      ? `Latest from ${(triage?.audioReplies || []).find((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed')?.householdName}`
      : '';
    const latestTextRow = (triage?.textReplies || []).find((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed');
    const latestTextSnippet = latestTextRow
      ? `${latestTextRow.householdName || 'Guest'}: ${String(latestTextRow.textBody || 'Text reply').slice(0, 40)}`
      : '';
    const latestFollowUpRow = (triage?.changedFollowUp || [])[0];
    const latestFollowUpSnippet = latestFollowUpRow
      ? `${latestFollowUpRow.householdName || 'Guest'} updated RSVP`
      : '';

    // Real chronological pickup batch slots (up to 7, zero fabricated filler bars)
    const pickupSlots = [...batches]
      .sort((a: any, b: any) => {
        const ta = new Date(a?.windowStart || a?.memberStops?.[0]?.arrivalTime || a?.createdAt || 0).getTime();
        const tb = new Date(b?.windowStart || b?.memberStops?.[0]?.arrivalTime || b?.createdAt || 0).getTime();
        return ta - tb;
      })
      .slice(0, 7)
      .map((b: any) => {
        const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
        const stopPax = stops.reduce(
          (sum: number, st: any) => sum + Math.max(1, Number(st?.paxCount || 1)),
          0
        );
        const totalUnits = stopPax > 0 ? stopPax : Math.max(0, stops.length);
        const completed = isPickupBatchCompleted(b.status);
        const timeIso = b.windowStart || stops[0]?.arrivalTime;
        return {
          id: String(b._id || b.batchLabel || b.vehicleLabel),
          label: String(b.batchLabel || b.vehicleLabel || 'Shuttle'),
          direction: String(b.direction || 'arrival'),
          timeLabel: timeIso ? fmtCeremonyTime(timeIso) : '',
          vehicleLabel: String(b.vehicleLabel || b.batchLabel || 'Vehicle'),
          driverName: String(b.driverName || ''),
          completedCount: completed ? totalUnits : 0,
          scheduledCount: completed ? 0 : totalUnits,
          totalStops: stops.length,
          status: String(b.status || 'scheduled'),
        };
      });

    // Rich ceremony rows joined with catering confirmed/invited counts
    const ceremonyRows = displayCeremonies.map((c: any) => {
      const cCat = cateringByCerId.get(String(c._id));
      const dKey = c.startTime ? toDayKey(new Date(c.startTime)) : '';
      return {
        id: String(c._id || c.title),
        title: String(c.title || 'Ceremony'),
        phaseKey: c.phaseKey,
        state: String(c.state || 'scheduled'),
        isToday: Boolean(dKey && dKey === todayKey),
        startTimeIso: c.startTime ? new Date(c.startTime).toISOString() : undefined,
        timeLabel: fmtCeremonyTime(c.startTime),
        dateLabel: fmtCeremonyDate(c.startTime),
        venueName: c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName,
        usingBackupVenue: Boolean(c.usingBackupVenue),
        activeNoticeReason: c.activeNoticeReason,
        delayMinutes: Number(c.delayMinutes || 0),
        confirmedCount: Number(cCat?.counts?.confirmed ?? cCat?.attendingCount ?? 0),
        totalInvited: Number(cCat?.counts?.totalInvited ?? 0),
        servesFood: c.servesFood !== false,
      };
    });

    return {
      wedding_confirmed_guests: {
        formatted: `${confirmedPax} ${pluralize(confirmedPax, 'Guest')}`,
        status: `${attendingHh}/${totalHouseholds} ${pluralize(totalHouseholds, 'family', 'families')} attending`,
        percentage: rsvpPct,
        change: `${rsvpPct}% RSVP`,
        confirmedPax,
        totalHouseholds,
        optOutCount,
        confirmedHh,
        partialHh,
        maybeHh,
        pendingHh,
        declinedHh,
        sideBreakdown,
        originBreakdown,
        items: households.slice(0, 4).map((h) => ({
          name: h.householdName,
          category: `${h.side || 'both'} · ${h.members?.length || 0} ${pluralize(h.members?.length || 0, 'guest')}`,
          status: h.rsvpStatus || 'pending',
          time: h.familyInviteCode || '',
        })),
      },
      wedding_room_readiness: {
        formatted: `${assignedRooms}/${activeRoomsList.length}`,
        status: `${revealedRooms} assigned · ${keyHandedOverCount} keys · ${hamperDeliveredCount} hampers`,
        percentage: roomPct,
        totalRooms: rooms.length,
        totalActiveRooms: activeRoomsList.length,
        checkedInCount,
        assignedAwaitingKeyCount,
        availableOpenCount: availableRoomsCount,
        assignedRooms,
        publishedRooms: revealedRooms,
        draftRooms: draftLockedRooms,
        availableRooms: availableRoomsCount,
        maintenanceRooms,
        keyHandedOverCount,
        hamperPlacedAssignedCount,
        hamperDeliveredCount,
        needsRoomPendingCount: unassignedConfirmed,
        items: rooms.slice(0, 4).map((r) => ({
          name: `${r.hotelName} · ${r.roomNumber}`,
          category: r.roomType || 'suite',
          status:
            r.visibility === 'maintenance'
              ? 'Maintenance'
              : r.visibility === 'checked_in' || r.keyHandedOver
              ? 'Checked In'
              : r.visibility === 'published' || r.visibility === 'draft_assigned'
              ? 'Assigned'
              : 'Available',
          time: (r.assignedHouseholdId && hhNameById.get(String(r.assignedHouseholdId))) || 'Unassigned',
        })),
      },
      wedding_reply_triage: {
        formatted: totalTriage > 0 ? `${totalTriage} Unread` : 'All Caught Up',
        status: `${audioReplies} voice · ${textReplies} text`,
        channels: 'Open guest replies in WhatsApp Chats',
        totalPending: totalTriage,
        audioReplies,
        textReplies,
        followUps,
        unlinkedNums,
        noReplyCount,
        pendingEligibleCount,
        latestAudioSnippet,
        latestTextSnippet,
        latestFollowUpSnippet,
        threads: inboxThreads,
        items:
          Array.isArray(overview?.inboxPreview) && overview.inboxPreview.length > 0
            ? overview.inboxPreview.slice(0, 2).map((m: any) => ({
                name: m.householdName || 'Guest',
                category: m.type === 'audio' ? 'Voice note awaiting review' : m.snippet || 'Text reply',
                status: m.type === 'audio' ? 'Voice' : 'Text',
              }))
            : [
                ...(triage?.audioReplies || []).slice(0, 2).map((m: any) => ({
                  name: m.householdName || m.senderProfileName || m.fromPhoneE164,
                  category: 'Voice note awaiting review',
                  status: 'Voice',
                })),
                ...(triage?.textReplies || []).slice(0, 2).map((m: any) => ({
                  name: m.householdName || m.senderProfileName || m.fromPhoneE164,
                  category: m.textBody || 'Text reply',
                  status: 'Text',
                })),
              ].slice(0, 2),
      },
      wedding_ceremony_pulse: {
        formatted: liveCeremony ? liveCeremony.title : nextCeremony?.title || 'No Ceremonies Yet',
        status:
          activeDelay > 0
            ? `+${activeDelay}m delay`
            : `${displayCeremonies.length} ${pluralize(displayCeremonies.length, 'ceremony', 'ceremonies')}`,
        nextTime: nextCeremony ? fmtCeremonyTime(nextCeremony.startTime) : '',
        isLiveNow: Boolean(liveCeremony),
        upcomingNext: nextCeremony?.venueName || activeWedding?.venueCity || 'Venue ready',
        venueTimezone: venueTz,
        ceremonyRows,
        items: displayCeremonies.slice(0, 5).map((c: any) => ({
          name: c.title,
          phaseKey: c.phaseKey,
          category: c.usingBackupVenue
            ? `${c.activeNoticeReason || 'Alternate Venue'}: ${c.backupVenueName}`
            : c.venueName,
          status: c.state || 'scheduled',
          time: c.delayMinutes ? `+${c.delayMinutes}m` : fmtCeremonyTime(c.startTime),
        })),
      },
      wedding_catering_dietary: {
        formatted: `${confirmedPax} ${pluralize(confirmedPax, 'Plate')}`,
        status:
          allEventsFoodBreakdown.length > 0
            ? allEventsFoodBreakdown.map((e) => `${e.label} ${e.count}`).join(' · ')
            : 'No confirmed plates yet',
        dietaryEntries,
        allEventsFoodBreakdown,
        perCeremony: foodCeremonies,
        chauviharCount,
        maybePax: Number(catering?.totalMaybePax ?? 0),
        kidsCount: Number(catering?.kidsCount ?? 0),
        elderCount: Number(catering?.ageTotals?.elder ?? 0),
        jainPlates,
        vegPlates,
        nonVegPlates,
        items:
          allEventsFoodBreakdown.length > 0
            ? allEventsFoodBreakdown.map((e) => ({
                name: e.label,
                category: 'Configured dietary preference',
                status: `${e.count}`,
              }))
            : [
                { name: 'Confirmed Ceremonies', category: 'Active meal events', status: `${foodCeremonies.length}` },
              ],
      },
      wedding_pickup_batches: {
        formatted: `${batches.length} ${pluralize(batches.length, 'Vehicle')}`,
        status: `${pickedUpCount} picked · ${driverAssignedCount} assigned · ${awaitingDriverCount} awaiting`,
        batchesCount: batches.length,
        completedBatches: completedBatchesCount,
        pickedUpCount,
        driverAssignedCount,
        awaitingDriverCount,
        detailsPendingCount,
        venueTimezone: venueTz,
        slotUnitLabel: 'pax',
        slots: pickupSlots,
        readyToClusterCount: Number(overview?.pickupSummary?.readyToClusterCount ?? 0),
        pendingFlightCount: Number(overview?.pickupSummary?.pendingFlightCount ?? 0),
        nextArrivalLabel: overview?.pickupSummary?.nextArrival
          ? [
              overview.pickupSummary.nextArrival.carrierCode,
              fmtCeremonyTime(overview.pickupSummary.nextArrival.scheduledTime),
              overview.pickupSummary.nextArrival.terminalOrStation,
            ]
              .filter(Boolean)
              .join(' · ')
          : '',
        items: batches.slice(0, 4).map((b: any) => {
          const stopCount = b.memberStops?.length || 0;
          return {
            name: b.vehicleLabel || b.batchLabel || `${b.mode || 'flight'} Transfer`,
            category: `${b.driverName || 'Assign driver'} · ${b.vehiclePlate || 'No plate'}`,
            status: String(b.status || 'scheduled').replace(/_/g, ' '),
            time: `${stopCount} ${pluralize(stopCount, 'stop')}`,
          };
        }),
      },
      wedding_host_approvals: {
        formatted: `${hostApprovalsPending} Pending`,
        status: activeWedding?.eSignApproval?.approved ? 'E-Sign completed' : 'Awaiting Host E-Sign',
        pendingCount: hostApprovalsPending,
        totalGates: 3,
        items: [
          {
            name: 'Host Final E-Sign',
            category: 'Ceremony schedule lock',
            status: activeWedding?.eSignApproval?.approved ? 'Approved' : 'Pending',
          },
          {
            name: 'Host Design Request',
            category: activeWedding?.hostDesignRequest?.themeKey || 'No pending change',
            status: pendingHostDesign ? 'Pending' : 'Synced',
          },
          {
            name: 'Host Custom Invite Draft',
            category: activeWedding?.customInviteMedia?.status === 'host_draft' ? 'Waiting to publish' : 'No pending draft',
            status: pendingDrafts ? 'Review' : 'Clear',
          },
        ],
      },
      wedding_id_and_tickets_tracker: {
        formatted: `${idUploaded} / ${outstationMembers} IDs`,
        status: `${ticketsUploaded} / ${travelNeedsCount} family tickets uploaded`,
        idUploaded,
        idMissing,
        outstationMembers,
        ticketsUploaded,
        ticketsPending,
        items: [
          {
            name: 'Guest ID Proofs Uploaded',
            category: `${outstationMembers} Domestic / NRI members`,
            status: `${idUploaded}`,
          },
          {
            name: 'Travel Tickets Uploaded',
            category: `${travelNeedsCount} shuttle-eligible families`,
            status: `${ticketsUploaded}`,
          },
        ],
      },
      wedding_whatsapp_delivery_health: {
        formatted: `${sentToday} Sent Today`,
        status: `${scheduled24h} scheduled · ${failedCount} failed`,
        sentToday,
        scheduled24h,
        failedCount,
        optOutCount,
        approvedTemplatesCount,
        items: [
          { name: 'Scheduled Next 24h', category: 'Rolling reminders & blasts', status: `${scheduled24h}` },
          { name: 'Opted-Out Households', category: 'Automatic DND skip', status: `${optOutCount}` },
        ],
      },
      wedding_guest_issues: (() => {
        const roomLabelById = new Map<string, string>();
        for (const r of rooms) {
          if (r?._id) {
            roomLabelById.set(
              String(r._id),
              [r.hotelName, r.roomNumber ? `Room ${r.roomNumber}` : ''].filter(Boolean).join(' · ')
            );
          }
        }
        return {
          weddingId: activeWeddingId || undefined,
          isReadOnly: isSetupReadOnly,
          issues: guestIssues.map((iss: any) => ({
            _id: String(iss._id),
            weddingId: iss.weddingId ? String(iss.weddingId) : activeWeddingId || undefined,
            title: String(iss.title || 'Guest issue'),
            category: iss.category || 'other',
            priority: iss.priority === 'urgent' ? 'urgent' : 'normal',
            status:
              iss.status === 'resolved'
                ? 'resolved'
                : iss.status === 'in_progress'
                ? 'in_progress'
                : 'open',
            familyName:
              iss.familyName ||
              (iss.householdId ? hhNameById.get(String(iss.householdId)) || undefined : undefined),
            assignedToName: iss.assignedToName || undefined,
            roomLabel: iss.roomId ? roomLabelById.get(String(iss.roomId)) || undefined : undefined,
            createdAt: iss.createdAt,
            updatedAt: iss.updatedAt,
          })),
        };
      })(),
    };
  }, [activeWedding, activeWeddingId, batches, catering, ceremonies, guestIssues, households, isSetupReadOnly, overview, rooms, triage]);

  const readinessAlerts = useMemo(() => {
    if (!activeWedding) return [];
    const alerts: Array<{ id: string; label: string; actionLabel: string; targetTab: string }> = [];
    if (activeWedding.hostDesignRequest?.status === 'pending') {
      alerts.push({
        id: 'host-design',
        label: 'Host requested a stationery theme or crest update',
        actionLabel: 'Review Design',
        targetTab: 'theme_design',
      });
    }
    if (activeWedding.customInviteMedia?.status === 'host_draft') {
      alerts.push({
        id: 'host-draft',
        label: 'Host submitted a draft WhatsApp invite for planner approval',
        actionLabel: 'Review Invite',
        targetTab: 'theme_design',
      });
    }
    return alerts;
  }, [activeWedding]);

  const moduleMeta = MODULE_META[currentSubTab] || MODULE_META.dashboard;
  const isHeaderWidgetExpanded =
    ['contacts', 'households', 'rooms', 'pickups'].includes(currentSubTab) &&
    (currentSubTab === 'contacts' || Boolean(activeWedding)) &&
    subHeaderWidgetVisible;
  const openIssuesList = useMemo(
    () =>
      guestIssues.filter(
        (iss) => iss?.status === 'open' || iss?.status === 'in_progress'
      ),
    [guestIssues]
  );

  // Honest backend/network error card with real spinning Retry feedback
  if (!bootstrapping && authError && weddings.length === 0 && !demoWedding) {
    const handleRetryWorkspace = () => {
      setRetryingWorkspace(true);
      setAuthError(null);
      void loadPortfolio()
        .catch((err: any) => {
          const status = Number(err?.status || 0);
          if (status === 401 || status === 403) {
            dispatchAuthRequired();
          } else {
            setRefreshError(true);
            setAuthError(
              `${status ? `HTTP ${status}: ` : ''}${err?.message || 'Unable to reach Wedding Studio backend.'}`
            );
          }
        })
        .finally(() => {
          setRetryingWorkspace(false);
          setBootstrapping(false);
        });
    };

    return (
      <div
        id={standaloneMode ? 'wedding-subview-surface' : undefined}
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex items-center justify-center p-6 overflow-auto"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200/85 dark:border-white/[0.11] bg-white/95 dark:bg-[#14151a] p-6 shadow-sm space-y-4 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Wedding Studio</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
            Unable to load Wedding Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{authError}</p>
          <button
            type="button"
            disabled={retryingWorkspace}
            onClick={handleRetryWorkspace}
            className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retryingWorkspace ? 'animate-spin' : ''}`} />
            <span>{retryingWorkspace ? 'Retrying...' : 'Retry'}</span>
          </button>
        </div>
      </div>
    );
  }

  const isRailManagedSubTab = Boolean(
    activeWedding &&
      (currentSubTab === 'theme_design' ||
        currentSubTab === 'wedding_setup' ||
        currentSubTab === 'team_hosts')
  );
  const isThemeRightSplitActive =
    (currentSubTab === 'theme_design' ||
      currentSubTab === 'team_hosts' ||
      currentSubTab === 'wedding_setup') &&
    Boolean(activeWedding) &&
    isDesktopViewport &&
    wedHubWidth >= 840;

  return (
    <div
      ref={wedHubRootRef}
      data-tahoe-tooltip-scope="true"
      data-wedding-surface="true"
      className={`@container/wedhub relative flex-1 flex ${
        isThemeRightSplitActive ? 'flex-row items-stretch' : 'flex-col'
      } h-full min-w-0 overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans`}
    >
      <TahoeDelegatedTooltips />
      <MotionConfig reducedMotion="user">
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* ── UNIFIED ACTION HEADER BAR (Floating Sequoia Matte Vibrancy Overlay on Dashboard; Clean bg-transparent on Sub-Modules) ── */}
        <header
          ref={dashboardHeaderRef}
          className={
            currentSubTab === 'dashboard'
              ? 'absolute top-0 left-0 right-0 z-[35] px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 salon-tahoe-header flex flex-col @[700px]/wedhub:flex-row @[700px]/wedhub:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0'
              : currentSubTab === 'theme_design' ||
                currentSubTab === 'team_hosts' ||
                currentSubTab === 'wedding_setup'
              ? 'pl-4 sm:pl-5 pr-4 sm:pr-5 pt-3 pb-0 bg-transparent flex flex-wrap @[640px]/wedhub:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0 overflow-visible'
              : isRailManagedSubTab
              ? 'pl-4 pr-3 sm:pr-4 pt-3 pb-0 bg-transparent flex flex-col @[780px]/wedhub:flex-row @[780px]/wedhub:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0 overflow-visible'
              : 'px-3 sm:px-5 pt-3 pb-0 bg-transparent flex flex-col @[780px]/wedhub:flex-row @[780px]/wedhub:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0 overflow-visible'
          }
        >
          {/* Left: Greeting Hero on Dashboard, Active Module Identity on Sub-Modules */}
          <div
            className={
              currentSubTab === 'dashboard'
                ? 'flex items-start justify-between gap-2 min-w-0 flex-1 py-0.5'
                : 'flex items-center justify-between gap-2 min-w-0 flex-1 py-0'
            }
          >
            {currentSubTab === 'dashboard' ? (
              <div className="flex items-start justify-between gap-2 min-w-0 flex-1">
                <div className="min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeWeddingId || 'default'}
                      initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -4, filter: 'blur(4px)' }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <h1
                          className={`${weddingDisplayFont.className} text-[19px] sm:text-[22px] lg:text-[24px] font-semibold text-slate-900 dark:text-white leading-tight`}
                        >
                          {greetingText}
                        </h1>
                        {refreshError && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/12 border border-rose-400/35 text-rose-700 dark:text-rose-300 text-[10.5px] font-semibold shrink-0">
                            Sync failed
                          </span>
                        )}
                      </div>

                      {/* Line 2: Inline single-line Wedding Switcher + Refresh right beside dropdown */}
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {(weddings.length > 0 || (process.env.NODE_ENV !== 'production' && isAgencySuperAdmin && demoWedding)) ? (
                          <div className="inline-flex items-center max-w-full min-w-0">
                            <SalonSelect
                              value={activeWeddingId || ''}
                              onChange={(e) => selectWeddingContext(e.target.value || null)}
                              aria-label="Switch active wedding workspace"
                              className="tahoe-touch-target h-7 max-w-[300px] sm:max-w-[360px] rounded-lg bg-slate-900/[0.04] hover:bg-slate-900/[0.07] dark:bg-[#17181b] dark:hover:bg-[#202227] border border-slate-200/80 dark:border-white/[0.10] px-2.5 text-base md:text-[12px] font-semibold text-slate-800 dark:text-zinc-100 whitespace-nowrap"
                            >
                              {!activeWeddingId && <option value="">Select a wedding workspace</option>}
                              {weddings.map((w) => (
                                <option key={String(w._id)} value={String(w._id)}>
                                  {w.coupleNames?.partner1 && w.coupleNames?.partner2
                                    ? `${w.coupleNames.partner1} & ${w.coupleNames.partner2}`
                                    : w.title}
                                  {w.venueCity ? ` · ${w.venueCity}` : ''}
                                </option>
                              ))}
                              {process.env.NODE_ENV !== 'production' && isAgencySuperAdmin && demoWedding && (
                                <option value={String(demoWedding._id)}>
                                  {demoWedding.coupleNames?.partner1 && demoWedding.coupleNames?.partner2
                                    ? `${demoWedding.coupleNames.partner1} & ${demoWedding.coupleNames.partner2}`
                                    : demoWedding.title}
                                  {demoWedding.venueCity ? ` · ${demoWedding.venueCity}` : ''} · Sandbox
                                </option>
                              )}
                            </SalonSelect>
                          </div>
                        ) : (
                          <p
                            className={`${weddingBodyFont.className} text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 leading-snug`}
                          >
                            Event Planner Studio · {weddings.length} assigned wedding{weddings.length === 1 ? '' : 's'}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            void loadPortfolio()
                              .then((nextId) => loadActiveWeddingDetails(nextId))
                              .catch((err: any) => {
                                const status = Number(err?.status || 0);
                                if (status === 401 || status === 403) dispatchAuthRequired();
                                else setRefreshError(true);
                              });
                          }}
                          aria-label="Refresh wedding data"
                          data-tahoe-tooltip="Refresh"
                          className="tahoe-touch-target relative h-7 w-7 rounded-lg salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center transition cursor-pointer shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>
                        {isAgencySuperAdmin && pendingEditRequestsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => navigateSubTab('team_hosts')}
                            className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            · {pendingEditRequestsCount} pending request{pendingEditRequestsCount === 1 ? '' : 's'}
                          </button>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1
                    className={`${weddingDisplayFont.className} ${
                      isHeaderWidgetExpanded
                        ? 'text-[24px] sm:text-[28px] lg:text-[31px] leading-[1.15] tracking-[-0.02em]'
                        : 'text-[19px] sm:text-[22px] leading-tight tracking-tight'
                    } font-semibold text-slate-900 dark:text-white whitespace-normal break-words transition-[font-size,line-height,letter-spacing] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none`}
                  >
                    {moduleMeta.title}
                  </h1>
                  {refreshError && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/12 border border-rose-400/35 text-rose-700 dark:text-rose-300 text-[10px] sm:text-[10.5px] font-semibold shrink-0">
                      Sync failed
                    </span>
                  )}
                </div>
                <p
                  className={`${weddingBodyFont.className} hidden sm:block ${
                    isHeaderWidgetExpanded
                      ? 'text-[13px] sm:text-[14px] lg:text-[15px] mt-1 leading-[1.4] text-slate-500/90 dark:text-zinc-400/90'
                      : 'text-xs sm:text-[13px] mt-0.5 leading-snug text-slate-500 dark:text-zinc-400'
                  } font-medium whitespace-normal break-words transition-[font-size,margin,line-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none`}
                >
                  {moduleMeta.subtitle}
                </p>
              </div>
            )}

          </div>

          {currentSubTab === 'dashboard' && activeWedding && (
            <div className="flex items-center shrink-0 self-start @[700px]/wedhub:self-auto max-w-full">
              <WeddingFlipClock wedding={activeWedding} isDarkMode={isDarkMode} />
            </div>
          )}

          {currentSubTab !== 'dashboard' &&
            ['contacts', 'households', 'rooms', 'pickups', 'ceremonies', 'theme_design', 'team_hosts', 'wedding_setup'].includes(currentSubTab) && (
              <div
                ref={setSubHeaderWidgetSlot}
                data-testid="subheader-summary-widget-slot"
                className={`flex items-center shrink-0 ${
                  currentSubTab === 'theme_design' ||
                  currentSubTab === 'team_hosts' ||
                  currentSubTab === 'wedding_setup'
                    ? 'self-center'
                    : 'self-start @[780px]/wedhub:self-auto'
                } max-w-full overflow-visible`}
              />
            )}
        </header>

        {/* ── WEDDING SUBVIEW SURFACE (sits inside #wedding-os-workspace directly below page header) ── */}
        <div
          id="wedding-subview-surface"
          data-wedding-surface="true"
          data-tharo-workspace="true"
          data-salon-mint-selects="true"
          className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
        >
          <div
            className={
              currentSubTab !== 'dashboard'
                ? isRailManagedSubTab
                  ? 'flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden pl-1.5 sm:pl-2 pr-4 sm:pr-5 pt-3 pb-0 lg:pb-3 space-y-2 lg:space-y-0'
                  : `flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-3 ${
                      !standaloneMode ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4' : 'pb-4'
                    } space-y-3 lg:space-y-0 scrollbar-none`
                : `flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-3 sm:px-5 ${
                    !standaloneMode ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6' : 'pb-6'
                  } space-y-3 scrollbar-none`
            }
            style={
              currentSubTab === 'dashboard'
                ? { paddingTop: `${dashboardHeaderHeight + 12}px` }
                : undefined
            }
          >
            {/* Standalone Mode Desktop Navigation Bar (mobile uses left-side Operations Menu drawer) */}
            {standaloneMode && (
              <div className="hidden md:block shrink-0 pb-3 overflow-x-auto scrollbar-none">
                <div className="inline-flex items-center gap-1.5">
                  {(Object.keys(MODULE_META) as WeddingPlannerSubTab[]).map((tabKey) => {
                    const active = currentSubTab === tabKey;
                    return (
                      <button
                        key={tabKey}
                        type="button"
                        onClick={() => navigateSubTab(tabKey)}
                        className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-teal-700 text-white'
                            : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {MODULE_META[tabKey].title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeWedding && (currentWeddingAccess === 'view' || editReqModalOpen) && (
              <div className="shrink-0 mb-2.5 rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3.5 py-2 text-xs text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                  <span className="font-medium">
                    {currentWeddingAccess === 'view' ? (
                      <>
                        <strong>View-Only Access:</strong> You can inspect all guests, rooms, and chats for{' '}
                        {activeWedding.title}. Only your Super Admin can authorize edits.
                      </>
                    ) : (
                      <>
                        <strong>Request Lead Control:</strong> Ask your Super Admin to assign Lead Planner permissions for{' '}
                        {activeWedding.title}.
                      </>
                    )}
                  </span>
                </div>
                {editReqSentWeddingIds[String(activeWeddingId)] ? (
                  <span className="h-7 px-2.5 rounded-lg bg-amber-500/15 text-amber-900 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center">
                    Request Pending
                  </span>
                ) : editReqModalOpen ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={editReqNote}
                      onChange={(e) => setEditReqNote(e.target.value)}
                      placeholder="Optional note for Super Admin"
                      className="h-8 w-48 px-2.5 rounded-lg bg-white dark:bg-[#17181b] border border-amber-300 dark:border-amber-500/30 text-base md:text-[11px] text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={editReqBusy}
                      onClick={handleRequestEditAccess}
                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {editReqBusy ? 'Sending' : 'Send Request'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditReqModalOpen(false)}
                      className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[11px] text-amber-900 dark:text-amber-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditReqModalOpen(true)}
                    className="tahoe-touch-target relative h-7 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Request Edit Access
                  </button>
                )}
              </div>
            )}

            {liveToastNotice && (
              <div className="shrink-0 mb-2.5 rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-100 flex items-center justify-between gap-2">
                <span>{liveToastNotice.message}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {liveToastNotice.actionLabel && (liveToastNotice.targetTab || (liveToastNotice as any).issueId) && (
                    <button
                      type="button"
                      onClick={() => {
                        const issueId = (liveToastNotice as any).issueId as string | undefined;
                        const target = liveToastNotice.targetTab!;
                        setLiveToastNotice(null);
                        if (issueId) {
                          window.dispatchEvent(
                            new CustomEvent('tharo:wedding-open-issues', {
                              detail: { issueId, weddingId: activeWeddingId },
                            })
                          );
                        } else {
                          navigateSubTab(target);
                        }
                      }}
                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {liveToastNotice.actionLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLiveToastNotice(null)}
                    className="tahoe-touch-target relative text-amber-800 dark:text-amber-200 px-1.5 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Loading State */}
            {bootstrapping ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.11] bg-white/95 dark:bg-[#14151a] px-6 py-5 text-center space-y-2 shadow-2xs">
                  <RefreshCw className="w-5 h-5 mx-auto animate-spin text-teal-600 dark:text-teal-400" />
                  <p className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                    Loading Event Planner Workspace
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Connecting studio portfolio, households, and live ceremony telemetry
                  </p>
                </div>
              </div>
            ) : (
              /* Main Active Module Canvas — single scroll path on Dashboard & Mobile/Tablet */
              <div
                className={
                  currentSubTab === 'dashboard'
                    ? 'flex-1 min-w-0 flex flex-col'
                    : 'flex-1 min-h-0 flex flex-col lg:overflow-hidden'
                }
              >
                {currentSubTab === 'dashboard' && !activeWedding && (
                  <div className="flex-1 flex items-center justify-center py-8">
                    <div className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-white/[0.11] bg-white/95 dark:bg-[#14151a] p-6 sm:p-8 text-center space-y-4 shadow-sm">
                      <div className="w-12 h-12 rounded-2xl bg-teal-500/12 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto">
                        <LayoutGrid className="w-6 h-6" />
                      </div>
                      <div className="space-y-1.5">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          Welcome to Event Planner Studio
                        </h2>
                        <p className="text-xs sm:text-[13px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                          {weddings.length > 0
                            ? 'Choose one of your assigned weddings above to inspect live KPIs, setup portals, and ground logistics.'
                            : isAgencySuperAdmin
                            ? 'Create your first client wedding to configure ceremonies, stationery, rooms, and guest invites.'
                            : 'No weddings are assigned to your account yet. Ask your Super Admin to assign a wedding, or manage your agency phonebook in Contacts.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        {weddings.length > 0 || isAgencySuperAdmin ? (
                          <button
                            type="button"
                            onClick={() => navigateSubTab('weddings')}
                            className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            {weddings.length > 0 ? 'Browse All Weddings' : '+ Create First Wedding'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigateSubTab('contacts')}
                            className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Open Agency Contacts
                          </button>
                        )}
                        {process.env.NODE_ENV !== 'production' && isAgencySuperAdmin && demoWedding && (
                          <button
                            type="button"
                            onClick={() => selectWeddingContext(String(demoWedding._id))}
                            className="h-9 px-4 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            Open Local Sandbox ({demoWedding.venueCity || 'Udaipur'})
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {currentSubTab === 'dashboard' && activeWedding && (
                  <div className="space-y-3">
                    {/* Guided 4-Step Setup Progress Strip (auto-hides once complete or dismissed) */}
                    <WeddingSetupProgressStrip
                      wedding={activeWedding}
                      ceremoniesCount={ceremonies.length}
                      onNavigateSubTab={navigateSubTab}
                      onDismissed={() => loadActiveWeddingDetails(activeWeddingId)}
                    />

                    {/* Calm Actionable Readiness Alerts Strip (full width for 1 alert, 2-col for 2+) */}
                    {readinessAlerts.length > 0 && (
                      <div
                        className={`grid grid-cols-1 ${
                          readinessAlerts.length >= 2 ? '@[760px]:grid-cols-2' : ''
                        } gap-2.5`}
                      >
                        {readinessAlerts.map((al) => (
                          <div
                            key={al.id}
                            className="rounded-2xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/85 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span className="text-xs font-medium text-amber-950 dark:text-amber-200">
                                {al.label}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigateSubTab(al.targetTab)}
                              className="h-7 px-2.5 rounded-lg bg-white/90 dark:bg-white/10 border border-amber-300/60 dark:border-white/15 text-[11px] font-semibold text-slate-900 dark:text-white shrink-0 cursor-pointer"
                            >
                              {al.actionLabel}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Modular macOS 26 Tahoe Dashboard Bento Widget Grid */}
                    <WeddingWidgetGrid
                      weddingId={activeWeddingId || undefined}
                      isDarkMode={isDarkMode}
                      isSuperAdmin={isAgencySuperAdmin}
                      liveData={weddingLiveWidgets}
                      handlers={{
                        onNavigateSubTab: navigateSubTab,
                      }}
                      onOpenEditWidgets={() => {
                        if (typeof window !== 'undefined') {
                          window.dispatchEvent(new CustomEvent('tharo:open-edit-widgets'));
                        }
                      }}
                    />
                  </div>
                )}

            {currentSubTab === 'weddings' && (
              <WeddingPortfolioView
                agency={agency}
                currentUser={plannerUser}
                isDevMode={isDevMode}
                weddings={weddings}
                activeWeddingId={activeWeddingId}
                tonePacks={tonePacks}
                host={host}
                onSelectWedding={(id) => {
                  selectWeddingContext(id);
                  navigateSubTab('dashboard');
                }}
                onWeddingCreated={async (created) => {
                  await loadPortfolio(String(created._id));
                  selectWeddingContext(String(created._id), created);
                  navigateSubTab('wedding_setup');
                }}
                onRefresh={async () => {
                  const nextId = await loadPortfolio();
                  await loadActiveWeddingDetails(nextId);
                }}
                isRefreshing={refreshing}
                onNavigateSubTab={(sub) => navigateSubTab(sub as WeddingPlannerSubTab)}
              />
            )}

            {currentSubTab === 'team_hosts' && activeWedding && (
              <WeddingReadOnlyGuard
                isReadOnly={isSetupReadOnly}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                <WeddingHostPortalTab
                  wedding={activeWedding}
                  host={host}
                  isSetupReadOnly={isSetupReadOnly}
                  isRefreshing={refreshing}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  sharedPhoneStage={isThemeRightSplitActive ? sharedPhoneSlots : null}
                  isFullHeightRightSlot={isThemeRightSplitActive}
                  liveSyncEnabled={livePreviewSyncEnabled}
                  onToggleLiveSync={handleToggleLivePreviewSync}
                  onRequestLeadControl={() => setEditReqModalOpen(true)}
                  onRefresh={async () => {
                    await loadPortfolio();
                    if (activeWeddingId) await loadActiveWeddingDetails(activeWeddingId);
                  }}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'ceremonies' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={currentWeddingAccess === 'view'}>
                <WeddingCeremoniesView
                  wedding={activeWedding}
                  ceremonies={ceremonies}
                  households={households}
                  catering={catering}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  isReadOnly={currentWeddingAccess === 'view'}
                  isRefreshing={refreshing}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'contacts' && (
              <WeddingContactsView
                activeWedding={activeWedding}
                headerWidgetSlot={subHeaderWidgetSlot}
                isReadOnly={currentWeddingAccess === 'view'}
                isRefreshing={refreshing}
                onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                onPromotedToWedding={() => loadActiveWeddingDetails(activeWeddingId)}
                onNavigateHouseholds={() => navigateSubTab('households')}
              />
            )}

            {currentSubTab === 'households' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={currentWeddingAccess === 'view'}>
                <PlannerHouseholdsTab
                  wedding={activeWedding}
                  host={host}
                  households={households}
                  rooms={rooms}
                  batches={batches}
                  ceremonies={ceremonies}
                  guestRequests={guestRequests}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  isReadOnly={currentWeddingAccess === 'view'}
                  isRefreshing={refreshing}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                  guestIssues={guestIssues}
                  onOpenIssues={(opts) =>
                    openIssuesPanel(
                      typeof opts === 'string' ? { householdId: opts } : opts
                    )
                  }
                  openIssuesCount={openIssuesList.length}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'theme_design' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={isSetupReadOnly}>
                {isSetupReadOnly && currentWeddingAccess !== 'view' && (
                  <div className="mb-3 rounded-2xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <span className="text-xs text-amber-900 dark:text-amber-200 font-medium">
                      Co-Planner View-Only Setup Mode — request Lead Control to modify stationery themes.
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditReqModalOpen(true)}
                      className="h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Request Lead Control
                    </button>
                  </div>
                )}
                <PlannerThemeDesignTab
                  wedding={overview?.wedding || activeWedding}
                  ceremonies={ceremonies}
                  themes={themes}
                  tonePacks={tonePacks}
                  isRefreshing={refreshing}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  sharedPhoneStage={isThemeRightSplitActive ? sharedPhoneSlots : null}
                  isFullHeightRightSlot={isThemeRightSplitActive}
                  liveSyncEnabled={livePreviewSyncEnabled}
                  onToggleLiveSync={handleToggleLivePreviewSync}
                  onRefresh={async () => {
                    await Promise.all([loadPortfolio(), loadActiveWeddingDetails(activeWeddingId)]);
                  }}
                  onPublished={async () => {
                    await Promise.all([loadPortfolio(), loadActiveWeddingDetails(activeWeddingId)]);
                  }}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'wedding_setup' && activeWedding && (
              <WeddingReadOnlyGuard
                isReadOnly={isSetupReadOnly}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {isSetupReadOnly && currentWeddingAccess !== 'view' && (
                  <div className="mb-3 ml-3.5 sm:ml-4 rounded-2xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <span className="text-xs text-amber-900 dark:text-amber-200 font-medium">
                      Co-Planner View-Only Setup Mode — request Lead Control to edit wedding configuration.
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditReqModalOpen(true)}
                      className="h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Request Lead Control
                    </button>
                  </div>
                )}
                <WeddingInviteConfigPanel
                  wedding={activeWedding}
                  ceremonies={ceremonies}
                  themes={themes}
                  isReadOnly={isSetupReadOnly}
                  isRefreshing={refreshing}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  sharedPhoneStage={isThemeRightSplitActive ? sharedPhoneSlots : null}
                  isFullHeightRightSlot={isThemeRightSplitActive}
                  liveSyncEnabled={livePreviewSyncEnabled}
                  onToggleLiveSync={handleToggleLivePreviewSync}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                  onNavigateSubTab={navigateSubTab}
                  onSaved={() => loadActiveWeddingDetails(activeWeddingId)}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'rooms' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={currentWeddingAccess === 'view'}>
                <PlannerLogisticsTab
                  mode="rooms"
                  wedding={activeWedding}
                  host={host}
                  rooms={rooms}
                  households={households}
                  batches={batches}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  isReadOnly={currentWeddingAccess === 'view'}
                  isRefreshing={refreshing}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                  onOpenIssues={(opts) => openIssuesPanel(opts)}
                  openIssuesCount={openIssuesList.length}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'pickups' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={currentWeddingAccess === 'view'}>
                <PlannerLogisticsTab
                  mode="pickups"
                  wedding={activeWedding}
                  host={host}
                  rooms={rooms}
                  households={households}
                  batches={batches}
                  headerWidgetSlot={subHeaderWidgetSlot}
                  isReadOnly={currentWeddingAccess === 'view'}
                  isRefreshing={refreshing}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                  onOpenIssues={(opts) => openIssuesPanel(opts)}
                  openIssuesCount={openIssuesList.length}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab !== 'dashboard' &&
              currentSubTab !== 'weddings' &&
              currentSubTab !== 'contacts' &&
              !activeWedding && (
              <div className="flex-1 flex items-center justify-center">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.11] bg-white/95 dark:bg-[#14151a] p-6 text-center space-y-3 max-w-sm shadow-2xs">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    No Active Wedding Selected
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Open All Weddings to select or create a client wedding workspace
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateSubTab('weddings')}
                    className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open All Weddings
                  </button>
                </div>
              </div>
            )}
              </div>
            )}
          </div>
        </div>
        </div>

        {(currentSubTab === 'theme_design' ||
          currentSubTab === 'team_hosts' ||
          currentSubTab === 'wedding_setup') &&
          Boolean(activeWedding) &&
          isThemeRightSplitActive && (
          <div
            key="shared-right-preview-slot"
            data-testid={
              currentSubTab === 'team_hosts'
                ? 'host-right-preview-slot'
                : currentSubTab === 'wedding_setup'
                ? 'rsvp-rules-right-preview-slot'
                : 'theme-right-preview-slot'
            }
            className="w-[clamp(304px,34%,468px)] shrink-0 h-full min-h-0 flex flex-col p-3.5 sm:p-4 pl-2.5 overflow-visible"
          >
            <WeddingSharedPhoneStage
              maxScale={1.3}
              liveSyncEnabled={livePreviewSyncEnabled}
              onToggleLiveSync={handleToggleLivePreviewSync}
              onSlotsChange={handleSharedPhoneSlotsChange}
            />
          </div>
        )}

        {/* Global Guest Issues drawer now lives docked inside WeddingAppShell beside Pipo AI */}
      </MotionConfig>
    </div>
  );
};
