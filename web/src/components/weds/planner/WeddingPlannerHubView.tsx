'use client';

import './WeddingPlannerDarkSurfaces.css';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { DM_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Tenant } from '@/types';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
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
import {
  doesHouseholdNeedRoom,
  isPickupBatchCompleted,
  normalizeCeremonyState,
  normalizeRsvpStatus,
} from '../shared/weddingStatusCanonical';

function computeWeddingCountdownLabel(
  wedding: any,
  nowMs: number
): { label: string; tone: 'upcoming' | 'live' | 'completed' } | null {
  if (!wedding) return null;
  const rawStatus = String(wedding.lifecycleStatus || wedding.status || '').toLowerCase();
  if (rawStatus === 'completed' || rawStatus === 'archived') {
    return { label: 'Completed', tone: 'completed' };
  }
  if (!wedding.startDate) return null;
  const tz = String(wedding.venueTimezone || 'Asia/Kolkata');
  const toLocalDayNum = (val: string | number | Date): number | null => {
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    try {
      const ymd = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
      const [y, m, day] = ymd.split('-').map(Number);
      if (!y || !m || !day) return null;
      return Math.floor(Date.UTC(y, m - 1, day) / 86_400_000);
    } catch {
      return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86_400_000);
    }
  };

  const todayDay = toLocalDayNum(nowMs);
  const startDay = toLocalDayNum(wedding.startDate);
  if (todayDay === null || startDay === null) return null;
  const endDay = wedding.endDate ? toLocalDayNum(wedding.endDate) ?? startDay : startDay;
  const safeEndDay = Math.max(startDay, endDay);

  if (todayDay < startDay) {
    const diff = startDay - todayDay;
    return {
      label: diff === 1 ? '1 day to go' : `${diff} days to go`,
      tone: 'upcoming',
    };
  }
  if (todayDay <= safeEndDay) {
    const totalDays = safeEndDay - startDay + 1;
    if (totalDays <= 1) return { label: 'Live today', tone: 'live' };
    return {
      label: `Day ${todayDay - startDay + 1} of ${totalDays}`,
      tone: 'live',
    };
  }
  return { label: 'Completed', tone: 'completed' };
}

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

const WEDDING_WIDGETS_VISIBLE_STORAGE_KEY = 'tharo_wedding_widgets_visible';
const WEDDING_WIDGETS_STORAGE_EVENT = 'tharo-wedding-widgets-visible-change';
const ACTIVE_WEDDING_STORAGE_KEY = 'tharo_wedding_active_id';

const weddingDisplayFont = DM_Sans({
  subsets: ['latin'],
  weight: ['500', '600'],
});

const weddingBodyFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
});

const subscribeWidgetsStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(WEDDING_WIDGETS_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(WEDDING_WIDGETS_STORAGE_EVENT, callback);
  };
};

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
    title: 'Configure',
    subtitle: 'Set invite tiers, family dietary presets, helpdesk contacts, and guest privacy rules',
  },
  team_hosts: {
    title: 'Host Portal',
    subtitle: 'Authorize family hosts, control view-only visibility, and share support contacts',
  },
  theme_design: {
    title: 'Theme & Invite Card',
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
  const layout = useAdaptiveWorkspaceLayout('wedding-os-workspace');
  const dashboardHeaderRef = useRef<HTMLElement>(null);
  const [dashboardHeaderHeight, setDashboardHeaderHeight] = useState(78);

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
  }, [currentSubTab]);

  const showKpiWidgets = useSyncExternalStore(
    subscribeWidgetsStorage,
    () => {
      try {
        return window.localStorage.getItem(WEDDING_WIDGETS_VISIBLE_STORAGE_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );

  const toggleKpiWidgets = () => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(WEDDING_WIDGETS_VISIBLE_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(WEDDING_WIDGETS_STORAGE_EVENT));
    } catch {
      // Ignore storage restrictions
    }
  };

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
      roomId?: string | null;
      pickupBatchId?: string | null;
      issueId?: string | null;
    }) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-open-issues', {
            detail: {
              weddingId: activeWeddingId || null,
              householdId: opts?.householdId || null,
              roomId: opts?.roomId || null,
              pickupBatchId: opts?.pickupBatchId || null,
              issueId: opts?.issueId || null,
            },
          })
        );
      }
    },
    [activeWeddingId]
  );
  const [guestRequests, setGuestRequests] = useState<any[]>([]);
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

  const loadPortfolio = useCallback(async (preferredWeddingId?: string) => {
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
        setActiveWeddingId(idStr);
        try {
          window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, idStr);
          window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
        } catch {}
        if (preferredMatch.subdomainSlug) {
          onWeddingSlugChangeRef.current?.(preferredMatch.subdomainSlug);
        }
        return;
      }
    }

    const currentControlledSlug = controlledWeddingSlugRef.current;
    const targetSlug =
      currentControlledSlug !== undefined ? currentControlledSlug : initialSlug || undefined;

    if (targetSlug === null) {
      setActiveWeddingId(null);
    } else if (typeof targetSlug === 'string' && targetSlug.trim()) {
      const bySlug = allKnown.find(
        (w) => String(w.subdomainSlug || '').toLowerCase() === targetSlug.trim().toLowerCase()
      );
      setActiveWeddingId(bySlug?._id ? String(bySlug._id) : null);
    } else {
      setActiveWeddingId((prev) => {
        if (prev && allKnown.some((w) => String(w._id) === prev)) return prev;
        try {
          const stored = window.localStorage.getItem(ACTIVE_WEDDING_STORAGE_KEY);
          if (stored && allKnown.some((w) => String(w._id) === stored)) return stored;
        } catch {}
        const preferred = list[0] || null;
        return preferred?._id ? String(preferred._id) : null;
      });
    }
  }, [initialSlug]);

  const selectWeddingContext = useCallback(
    (nextWeddingId: string | null, fallbackWeddingObj?: any) => {
      if (!nextWeddingId) {
        setActiveWeddingId(null);
        setOverview(null);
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
      setActiveWeddingId(String(nextWeddingId));
      try {
        window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, String(nextWeddingId));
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
      setOverview(null);
      setGuestIssues([]);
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
      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (hh.status === 'fulfilled') setHouseholds(hh.value.households || []);
      if (rm.status === 'fulfilled') setRooms(rm.value.rooms || []);
      if (tr.status === 'fulfilled') setTriage(tr.value);
      if (gr.status === 'fulfilled') setGroups(gr.value.groups || []);
      if (pk.status === 'fulfilled') setBatches(pk.value.batches || []);
      if (iss.status === 'fulfilled') setGuestIssues(iss.value.issues || []);
      if (reqs.status === 'fulfilled') setGuestRequests(reqs.value.guestRequests || []);
      setRefreshError(ov.status === 'rejected' && hh.status === 'rejected');
    } catch (err: any) {
      setRefreshError(true);
      setAuthError(err?.message || 'Unable to load wedding workspace');
    } finally {
      if (seq === detailsSeqRef.current) setRefreshing(false);
    }
  }, [dispatchAuthRequired]);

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
      } catch {}
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, activeWeddingId);
    } catch {}
    void loadActiveWeddingDetails(activeWeddingId);
  }, [activeWeddingId, loadActiveWeddingDetails]);

  // Refresh portfolio + access state whenever Settings or mobile pull-to-refresh dispatches sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSessionUpdated = () => {
      void loadPortfolio().catch((err: any) => {
        const status = Number(err?.status || 0);
        if (status === 401 || status === 403) {
          dispatchAuthRequired();
        } else {
          setRefreshError(true);
        }
      });
      if (activeWeddingId) void loadActiveWeddingDetails(activeWeddingId);
    };
    window.addEventListener('tharo:wedding-session-updated', onSessionUpdated);
    window.addEventListener('tharo:wedding-pull-refresh', onSessionUpdated);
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
        case 'pickup.updated':
        case 'wedding.theme_published':
        case 'issue.updated': {
          const issData = parsed?.data || {};
          if (issData.escalatedToUrgent) {
            const issId = issData.issueId ? String(issData.issueId) : undefined;
            const famName = issData.familyName ? String(issData.familyName) : undefined;
            dispatchBell(
              'Urgent Issue Escalated',
              `${famName ? `${famName}: ` : ''}${issData.title || 'An issue was escalated to Urgent.'}`,
              'issues',
              {
                type: 'issue',
                priority: 'urgent',
                id: evId,
                issueId: issId,
                weddingId: parsed?.weddingId || activeWeddingId || undefined,
                familyName: famName,
              }
            );
            setLiveToastNotice({
              message: `Urgent issue: ${issData.title || 'Needs immediate attention'}`,
              actionLabel: 'Open Issue',
              targetTab: 'dashboard',
              issueId: issId,
            } as any);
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
          dispatchBell(
            isUrgent ? 'Urgent Guest Issue' : 'New Guest Issue',
            `${famName ? `${famName}: ` : ''}${issData.title || 'A guest issue was logged and needs attention.'}`,
            'issues',
            {
              type: 'issue',
              priority: isUrgent ? 'urgent' : 'high',
              id: evId,
              issueId: issId,
              weddingId: parsed?.weddingId || activeWeddingId || undefined,
              familyName: famName,
            }
          );
          setLiveToastNotice({
            message: `${isUrgent ? 'Urgent issue' : 'New guest issue'}: ${issData.title || 'Needs attention'}`,
            actionLabel: 'Open Issue',
            targetTab: 'dashboard',
            issueId: issId,
          } as any);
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
          dispatchBell('Host Guest Suggestion', `Host suggested adding "${hName}" for tier review.`, 'households', { priority: 'high', id: evId });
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

  // Reactive client clock for Dashboard countdown pill (avoids SSR/hydration mismatch)
  const [countdownClockMs, setCountdownClockMs] = useState<number | null>(null);
  useEffect(() => {
    setCountdownClockMs(Date.now());
    const timer = window.setInterval(() => setCountdownClockMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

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

    const assignedRooms = rooms.filter((r) => Boolean(r.assignedHouseholdId)).length;
    const revealedRooms = rooms.filter((r) => r.visibility === 'published' || r.visibility === 'checked_in').length;
    const draftLockedRooms = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const maintenanceRooms = rooms.filter((r) => r.visibility === 'maintenance').length;
    const keyHandedOverCount = rooms.filter(
      (r) => r.visibility !== 'maintenance' && (r.visibility === 'checked_in' || Boolean(r.keyHandedOver || r.keyHandedOverAt))
    ).length;
    const hamperDeliveredCount = rooms.filter(
      (r) =>
        r.hamperStatus === 'placed_in_room' ||
        r.hamperStatus === 'handed_over' ||
        Boolean(r.hamperPlaced)
    ).length;
    const availableRoomsCount = rooms.filter(
      (r) => !r.assignedHouseholdId && r.visibility !== 'maintenance'
    ).length;
    const roomPct = rooms.length > 0 ? Math.round((assignedRooms / rooms.length) * 100) : 0;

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

    return {
      wedding_confirmed_guests: {
        formatted: `${confirmedPax} ${pluralize(confirmedPax, 'Guest')}`,
        status: `${attendingHh}/${totalHouseholds} ${pluralize(totalHouseholds, 'family', 'families')} attending`,
        percentage: rsvpPct,
        change: `${rsvpPct}% RSVP`,
        confirmedHh,
        partialHh,
        maybeHh,
        pendingHh,
        declinedHh,
        items: households.slice(0, 4).map((h) => ({
          name: h.householdName,
          category: `${h.side || 'common'} · ${h.members?.length || 0} ${pluralize(h.members?.length || 0, 'guest')}`,
          status: h.rsvpStatus || 'pending',
          time: h.familyInviteCode || '',
        })),
      },
      wedding_room_readiness: {
        formatted: `${assignedRooms}/${rooms.length}`,
        status: `${revealedRooms} visible · ${keyHandedOverCount} keys · ${hamperDeliveredCount} hampers`,
        percentage: roomPct,
        totalRooms: rooms.length,
        assignedRooms,
        publishedRooms: revealedRooms,
        draftRooms: draftLockedRooms,
        availableRooms: availableRoomsCount,
        maintenanceRooms,
        keyHandedOverCount,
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
              : r.visibility === 'published'
              ? 'Shared'
              : r.visibility === 'draft_assigned'
              ? 'Assigned (Hidden)'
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
          dietaryEntries.length > 0
            ? dietaryEntries.map((e) => `${e.label} ${e.count}`).join(' · ')
            : 'No confirmed plates yet',
        dietaryEntries,
        chauviharCount,
        maybePax: Number(catering?.totalMaybePax ?? 0),
        kidsCount: Number(catering?.kidsCount ?? 0),
        elderCount: Number(catering?.ageTotals?.elder ?? 0),
        jainPlates,
        vegPlates,
        nonVegPlates,
        items:
          dietaryEntries.length > 0
            ? dietaryEntries.map((e) => ({
                name: e.label,
                category: 'Configured dietary preference',
                status: `${e.count}`,
              }))
            : [
                { name: 'Confirmed Ceremonies', category: 'Active meal events', status: `${displayCeremonies.length}` },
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
            category: `${outstationMembers} outstation members`,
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
        id={standaloneMode ? 'wedding-os-workspace' : undefined}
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

  return (
    <div
      data-tahoe-tooltip-scope="true"
      data-wedding-surface="true"
      className="relative flex-1 flex flex-col h-full min-w-0 overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />
      <MotionConfig reducedMotion="user">
        {/* ── UNIFIED ACTION HEADER BAR (Floating Sequoia Matte Vibrancy Overlay on Dashboard; Clean bg-transparent on Sub-Modules) ── */}
        <header
          ref={dashboardHeaderRef}
          className={
            currentSubTab === 'dashboard'
              ? 'absolute top-0 left-0 right-0 z-[35] px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 salon-tahoe-header flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0'
              : 'px-3 sm:px-5 lg:px-6 pt-2.5 sm:pt-3 pb-1.5 sm:pb-2 bg-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0 shrink-0'
          }
        >
          {/* Left: Greeting Hero on Dashboard, Active Module Identity on Sub-Modules */}
          <div
            className={
              currentSubTab === 'dashboard'
                ? 'flex items-start justify-between gap-2 min-w-0 flex-1 py-0.5'
                : 'flex items-start justify-between gap-2 min-w-0 flex-1 py-0.5'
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
                            void loadPortfolio().catch((err: any) => {
                              const status = Number(err?.status || 0);
                              if (status === 401 || status === 403) dispatchAuthRequired();
                              else setRefreshError(true);
                            });
                            if (activeWeddingId) void loadActiveWeddingDetails(activeWeddingId);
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
                    className={`${weddingDisplayFont.className} text-[19px] sm:text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white leading-tight whitespace-normal break-words`}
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
                  className={`${weddingBodyFont.className} hidden sm:block text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words`}
                >
                  {moduleMeta.subtitle}
                </p>
              </div>
            )}

          </div>

          {currentSubTab === 'dashboard' && (() => {
            const countdown =
              countdownClockMs !== null
                ? computeWeddingCountdownLabel(activeWedding, countdownClockMs)
                : null;
            if (!countdown) return null;
            const toneClass =
              countdown.tone === 'live'
                ? 'bg-emerald-500/14 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : countdown.tone === 'completed'
                ? 'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300'
                : 'bg-teal-500/10 border-teal-500/25 text-teal-800 dark:text-teal-300';
            return (
              <div className="flex items-center shrink-0">
                <span
                  data-testid="dashboard-wedding-countdown"
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold tabular-nums whitespace-nowrap ${toneClass}`}
                >
                  {countdown.tone === 'live' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  )}
                  <span>{countdown.label}</span>
                </span>
              </div>
            );
          })()}

          {currentSubTab !== 'dashboard' && (() => {
            const tabHasKpiWidgets = [
              'contacts',
              'households',
              'rooms',
              'pickups',
            ].includes(currentSubTab);
            if (!tabHasKpiWidgets) return null;
            const widgetTooltipLabel = showKpiWidgets ? 'Hide Widgets' : 'Show Widgets';
            return (
              <div className="flex items-center gap-1.5 shrink-0 pb-0.5 sm:pb-0">
                <button
                  type="button"
                  onClick={toggleKpiWidgets}
                  aria-pressed={showKpiWidgets}
                  data-tahoe-tooltip={widgetTooltipLabel}
                  aria-label={widgetTooltipLabel}
                  className={`tahoe-touch-target relative h-8 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                    showKpiWidgets
                      ? 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                      : 'salon-tahoe-control-pill ring-1 ring-slate-900/12 dark:ring-white/20 text-slate-900 dark:text-white'
                  }`}
                >
                  <LayoutGrid
                    className={`w-3.5 h-3.5 shrink-0 ${
                      showKpiWidgets
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-teal-600 dark:text-teal-400'
                    }`}
                  />
                  {!layout.isPipoOpen && (
                    <span className="hidden md:inline whitespace-nowrap">
                      {showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                    </span>
                  )}
                  {showKpiWidgets ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                  )}
                </button>
              </div>
            );
          })()}
        </header>

        {/* ── WEDDING WORKSPACE ROOT + SCROLLABLE BODY (Matches #salon-os-workspace 1:1) ── */}
        <div
          id="wedding-os-workspace"
          data-wedding-surface="true"
          data-tharo-workspace="true"
          data-salon-mint-selects="true"
          className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
        >
          <div
            className={
              currentSubTab !== 'dashboard'
                ? `flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 ${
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
                  await loadPortfolio();
                  if (activeWeddingId) await loadActiveWeddingDetails(activeWeddingId);
                }}
                isRefreshing={refreshing}
                onNavigateSubTab={(sub) => navigateSubTab(sub as WeddingPlannerSubTab)}
              />
            )}

            {currentSubTab === 'team_hosts' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={isSetupReadOnly}>
                <WeddingHostPortalTab
                  wedding={activeWedding}
                  host={host}
                  isSetupReadOnly={isSetupReadOnly}
                  isRefreshing={refreshing}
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
                  isReadOnly={currentWeddingAccess === 'view'}
                  isRefreshing={refreshing}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'contacts' && (
              <WeddingContactsView
                activeWedding={activeWedding}
                showKpiWidgets={showKpiWidgets}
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
                  ceremonies={ceremonies}
                  guestRequests={guestRequests}
                  showKpiWidgets={showKpiWidgets}
                  isReadOnly={currentWeddingAccess === 'view'}
                  isRefreshing={refreshing}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                  onOpenIssues={(householdId) => openIssuesPanel({ householdId: householdId || null })}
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
                className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2 lg:pb-6"
              >
                {isSetupReadOnly && currentWeddingAccess !== 'view' && (
                  <div className="mb-3 rounded-2xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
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
                  showKpiWidgets={showKpiWidgets}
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
                  showKpiWidgets={showKpiWidgets}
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

        {/* Global Guest Issues drawer now lives docked inside WeddingAppShell beside Pipo AI */}
      </MotionConfig>
    </div>
  );
};
