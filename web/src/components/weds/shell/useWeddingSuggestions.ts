'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { TabType } from '@/types';
import { resolveWeddingPageGuidance } from './weddingPageGuidance';
import type { PageGuideEntry } from '@/components/suggestions/pageGuidanceCatalog';
import type {
  PlaybookStep,
  ReadinessItem,
  SuggestionItem,
  SuggestionsEngineResult,
  VerticalPlaybook,
  WeddingTelemetryMetrics,
  WorkspaceActionEvent,
} from '@/components/suggestions/useSuggestionsEngine';

interface PersistedWeddingSuggestionsState {
  dismissedIds: string[];
  completedIds: string[];
  snoozedUntilById: Record<string, number>;
  autoSurfaceAfterActions: boolean;
  popupSuppressed: boolean;
  autoGuideWhenStuck: boolean;
  mutedGuidePages: string[];
}

interface WeddingSnapshot {
  metrics: WeddingTelemetryMetrics;
  fetchedAt: number;
  hadPartialError: boolean;
}

const TELEMETRY_TTL_MS = 20_000;
const ACTION_EVENT_NAME = 'tharo:action_completed';
const PREFS_UPDATED_EVENT = 'tharo:wedding_suggestions_prefs_updated';

const snapshotCache = new Map<string, WeddingSnapshot>();
const inFlightSnapshots = new Map<string, Promise<WeddingSnapshot>>();

const DEFAULT_PERSISTED_STATE: PersistedWeddingSuggestionsState = {
  dismissedIds: [],
  completedIds: [],
  snoozedUntilById: {},
  autoSurfaceAfterActions: true,
  popupSuppressed: false,
  autoGuideWhenStuck: true,
  mutedGuidePages: [],
};

function getStorageKey(scopeKey: string, weddingScope = 'default'): string {
  const safeWed = (weddingScope || 'default').trim() || 'default';
  return `tharo_suggestions_state_wedding_v2_${scopeKey}_${safeWed}`;
}

function readPersistedState(scopeKey: string, weddingScope = 'default'): PersistedWeddingSuggestionsState {
  if (!scopeKey || typeof window === 'undefined') return DEFAULT_PERSISTED_STATE;
  try {
    const raw = localStorage.getItem(getStorageKey(scopeKey, weddingScope));
    if (!raw) return DEFAULT_PERSISTED_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedWeddingSuggestionsState>;
    return {
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      snoozedUntilById:
        parsed.snoozedUntilById && typeof parsed.snoozedUntilById === 'object'
          ? parsed.snoozedUntilById
          : {},
      autoSurfaceAfterActions:
        typeof parsed.autoSurfaceAfterActions === 'boolean' ? parsed.autoSurfaceAfterActions : true,
      popupSuppressed:
        typeof parsed.popupSuppressed === 'boolean' ? parsed.popupSuppressed : false,
      autoGuideWhenStuck:
        typeof parsed.autoGuideWhenStuck === 'boolean' ? parsed.autoGuideWhenStuck : true,
      mutedGuidePages: Array.isArray(parsed.mutedGuidePages) ? parsed.mutedGuidePages : [],
    };
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

function writePersistedState(
  scopeKey: string,
  weddingScope: string,
  state: PersistedWeddingSuggestionsState
): void {
  if (!scopeKey || typeof window === 'undefined') return;
  const scopedComposite = `${scopeKey}:${weddingScope || 'default'}`;
  try {
    localStorage.setItem(getStorageKey(scopeKey, weddingScope), JSON.stringify(state));
  } catch {}
  window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT, { detail: { scopeKey: scopedComposite, state } }));
}

async function fetchWeddingTelemetrySnapshot(
  cacheKey: string,
  preferredWeddingId?: string | null,
  force = false
): Promise<WeddingSnapshot> {
  const cached = snapshotCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAt < TELEMETRY_TTL_MS) {
    return cached;
  }
  const inFlight = inFlightSnapshots.get(cacheKey);
  if (!force && inFlight) {
    return inFlight;
  }

  const emptyMetrics: WeddingTelemetryMetrics & {
    pendingRsvpCount: number;
    unassignedOutstationRooms: number;
    pendingPickupDetails: number;
    wabaConnected: boolean;
    inviteHeroConfigured: boolean;
    openGuestIssues: number;
  } = {
    weddingTitle: 'Wedding Studio',
    isDemo: false,
    householdsCount: 0,
    confirmedRsvp: 0,
    pendingRsvp: 0,
    pendingRsvpCount: 0,
    unassignedOutstationRooms: 0,
    pendingPickupDetails: 0,
    wabaConnected: true,
    inviteHeroConfigured: false,
    openGuestIssues: 0,
    roomsTotal: 0,
    draftRooms: 0,
    publishedRooms: 0,
    audioPending: 0,
    textPending: 0,
    unlinkedNums: 0,
    hostESignPending: false,
    pendingHostDesign: false,
    prepEnabled: true,
    wabaMode: 'platform_shared',
    wabaBrand: 'Wedding Invite',
    coExEnabled: true,
    approvedTemplatesCount: 0,
    campaignsCount: 0,
  };

  const promise = (async (): Promise<WeddingSnapshot> => {
    try {
      interface WeddingSummaryRaw {
        _id?: string;
        title?: string;
        isDemo?: boolean;
        inviteHeroMode?: string;
        customInviteMedia?: { storageKey?: string; url?: string };
        backdropWebpKey?: string;
        customCoverBannerUrl?: string;
        hostESign?: { approved?: boolean };
        eSignApproval?: { approved?: boolean };
        hostDesignRequest?: { status?: string };
        rsvpConfig?: { prepReminderEnabled?: boolean };
      }
      interface WeddingsListRes {
        weddings?: WeddingSummaryRaw[];
        demoWedding?: WeddingSummaryRaw | null;
      }

      const weddingsRes = await weddingApiFetch<WeddingsListRes>('/planner/weddings');

      const list: WeddingSummaryRaw[] = weddingsRes?.weddings || [];
      const demo: WeddingSummaryRaw | null = weddingsRes?.demoWedding || null;
      const allKnown = demo ? [...list, demo] : list;
      const activeId =
        (preferredWeddingId ? String(preferredWeddingId).trim() : '') ||
        (typeof window !== 'undefined' && window.localStorage.getItem('tharo_wedding_active_id')) ||
        String((list.find((w) => !w.isDemo) || list[0] || demo)?._id || '');
      const selected = allKnown.find((w) => String(w._id) === activeId) || list[0] || demo || null;

      if (!selected?._id) {
        const snap = { metrics: emptyMetrics, fetchedAt: Date.now(), hadPartialError: false };
        snapshotCache.set(cacheKey, snap);
        return snap;
      }

      const wid = encodeURIComponent(String(selected._id));
      const [hhRes, rmRes, trRes, wbRes, tplRes, cmpRes, issRes] = await Promise.allSettled([
        weddingApiFetch<{
          households?: Array<{
            rsvpStatus?: string;
            needsRoom?: string;
            needsPickup?: string;
            guestOrigin?: string;
            roomIds?: unknown[];
            members?: Array<{ travelLegs?: unknown[] }>;
          }>;
        }>(`/planner/weddings/${wid}/households`),
        weddingApiFetch<{ rooms?: Array<{ visibility?: string }> }>(`/planner/weddings/${wid}/rooms`),
        weddingApiFetch<{
          audioReplies?: Array<{ hasUnreviewedReply?: boolean }>;
          textReplies?: Array<{ hasUnreviewedReply?: boolean }>;
          unlinkedNumbers?: unknown[];
        }>(`/planner/weddings/${wid}/replies/triage`),
        weddingApiFetch<{ mode?: string; brandName?: string; coExEnabled?: boolean; connectionStatus?: string }>(
          '/planner/waba-config'
        ),
        weddingApiFetch<{ templates?: Array<{ status?: string }> }>('/planner/templates'),
        weddingApiFetch<{ campaigns?: unknown[] }>(`/planner/weddings/${wid}/campaigns`),
        weddingApiFetch<{ issues?: Array<{ status?: string }> }>(`/planner/weddings/${wid}/issues`),
      ]);

      const hadPartialError = [hhRes, rmRes, trRes, wbRes, tplRes, cmpRes, issRes].some(
        (r) => r.status === 'rejected'
      );
      const households = hhRes.status === 'fulfilled' ? hhRes.value.households || [] : [];
      const rooms = rmRes.status === 'fulfilled' ? rmRes.value.rooms || [] : [];
      const triage = trRes.status === 'fulfilled' ? trRes.value : {};
      const waba = wbRes.status === 'fulfilled' ? wbRes.value : {};
      const tpls = tplRes.status === 'fulfilled' ? tplRes.value.templates || [] : [];
      const cmps = cmpRes.status === 'fulfilled' ? cmpRes.value.campaigns || [] : [];
      const issues = issRes.status === 'fulfilled' ? issRes.value.issues || [] : [];

      const draftRooms = rooms.filter((r) => r.visibility === 'draft_assigned').length;
      const publishedRooms = rooms.filter(
        (r) => r.visibility === 'published' || r.visibility === 'checked_in'
      ).length;
      const audioPending = (triage?.audioReplies || []).filter((x) => x.hasUnreviewedReply).length;
      const textPending = (triage?.textReplies || []).filter((x) => x.hasUnreviewedReply).length;
      const unlinkedNums = (triage?.unlinkedNumbers || []).length;
      const pendingRsvp = households.filter((h) => h.rsvpStatus === 'pending').length;
      const confirmedRsvp = households.filter(
        (h) => h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial'
      ).length;
      const unassignedOutstationRooms = households.filter(
        (h) =>
          (h.needsRoom === 'yes' || h.guestOrigin !== 'local') &&
          h.rsvpStatus !== 'declined' &&
          (!Array.isArray(h.roomIds) || h.roomIds.length === 0)
      ).length;
      const pendingPickupDetails = households.filter(
        (h) =>
          h.needsPickup === 'yes' &&
          h.rsvpStatus === 'confirmed' &&
          !(h.members || []).some((m) => Array.isArray(m.travelLegs) && m.travelLegs.length > 0)
      ).length;
      const openGuestIssues = issues.filter((i) => i.status !== 'resolved').length;
      const inviteHeroConfigured = Boolean(
        selected.inviteHeroMode ||
          selected.customInviteMedia?.storageKey ||
          selected.customInviteMedia?.url ||
          selected.backdropWebpKey ||
          selected.customCoverBannerUrl
      );

      const snap: WeddingSnapshot = {
        hadPartialError,
        fetchedAt: Date.now(),
        metrics: {
          weddingId: String(selected._id),
          weddingTitle: selected.title || 'Wedding Studio',
          isDemo: Boolean(selected.isDemo),
          householdsCount: households.length,
          confirmedRsvp,
          pendingRsvp,
          pendingRsvpCount: pendingRsvp,
          unassignedOutstationRooms,
          pendingPickupDetails,
          wabaConnected: waba?.connectionStatus !== 'offboarded_reconnecting',
          inviteHeroConfigured,
          openGuestIssues,
          roomsTotal: rooms.length,
          draftRooms,
          publishedRooms,
          audioPending,
          textPending,
          unlinkedNums,
          hostESignPending: !(selected.hostESign?.approved || selected.eSignApproval?.approved),
          pendingHostDesign: selected.hostDesignRequest?.status === 'pending',
          prepEnabled: selected.rsvpConfig?.prepReminderEnabled !== false,
          wabaMode: waba?.mode || 'platform_shared',
          wabaBrand: waba?.mode === 'agency_waba' ? waba.brandName || 'Own WABA' : 'Wedding Invite',
          coExEnabled: waba?.coExEnabled !== false,
          approvedTemplatesCount: tpls.filter((t) => t.status === 'APPROVED').length,
          campaignsCount: cmps.length,
        } as WeddingTelemetryMetrics,
      };
      snapshotCache.set(cacheKey, snap);
      return snap;
    } catch {
      return { metrics: emptyMetrics, fetchedAt: Date.now(), hadPartialError: true };
    } finally {
      inFlightSnapshots.delete(cacheKey);
    }
  })();

  inFlightSnapshots.set(cacheKey, promise);
  return promise;
}

export function useWeddingSuggestions({
  activeTab,
  currentSubTab = 'dashboard',
  activeWeddingId,
}: {
  activeTab: TabType | string;
  currentSubTab?: string;
  activeWeddingId?: string | null;
}): SuggestionsEngineResult {
  const [userScope, setUserScope] = useState<string>(() => {
    if (typeof window === 'undefined') return 'anon';
    try {
      return (
        (
          window.localStorage.getItem('tharo_user_email') ||
          window.localStorage.getItem('tharo_user_name') ||
          'planner'
        )
          .trim()
          .toLowerCase() || 'planner'
      );
    } catch {
      return 'planner';
    }
  });

  const [storageWeddingScope, setStorageWeddingScope] = useState<string>(() => {
    if (typeof window === 'undefined') return 'default';
    try {
      return window.localStorage.getItem('tharo_wedding_active_id') || 'default';
    } catch {
      return 'default';
    }
  });

  const weddingScope = (activeWeddingId || '').trim() || storageWeddingScope || 'default';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncUser = () => {
      try {
        setUserScope(
          (
            window.localStorage.getItem('tharo_user_email') ||
            window.localStorage.getItem('tharo_user_name') ||
            'planner'
          )
            .trim()
            .toLowerCase() || 'planner'
        );
      } catch {}
    };
    const onWeddingChanged = () => {
      try {
        setStorageWeddingScope(window.localStorage.getItem('tharo_wedding_active_id') || 'default');
      } catch {
        setStorageWeddingScope('default');
      }
      snapshotCache.clear();
    };
    window.addEventListener('tharo:auth_changed', syncUser);
    window.addEventListener('tharo:wedding-active-changed', onWeddingChanged);
    window.addEventListener('tharo:wedding-session-updated', onWeddingChanged);
    return () => {
      window.removeEventListener('tharo:auth_changed', syncUser);
      window.removeEventListener('tharo:wedding-active-changed', onWeddingChanged);
      window.removeEventListener('tharo:wedding-session-updated', onWeddingChanged);
    };
  }, []);

  const cacheKey = `wedding_os:${userScope}:${weddingScope}`;
  const persistedScopeComposite = `${userScope}:${weddingScope}`;

  const [snapshotState, setSnapshotState] = useState<{
    key: string;
    snap: WeddingSnapshot;
  } | null>(() => {
    const cached = snapshotCache.get(cacheKey);
    return cached ? { key: cacheKey, snap: cached } : null;
  });

  const snapshot = useMemo(() => {
    if (snapshotState && snapshotState.key === cacheKey) return snapshotState.snap;
    return snapshotCache.get(cacheKey) ?? null;
  }, [cacheKey, snapshotState]);

  const [isFetching, setIsFetching] = useState(false);
  const [persistedEnvelope, setPersistedEnvelope] = useState<{
    scopeKey: string;
    state: PersistedWeddingSuggestionsState;
  }>(() => ({
    scopeKey: persistedScopeComposite,
    state: readPersistedState(userScope, weddingScope),
  }));

  const persistedState = useMemo(() => {
    if (persistedEnvelope.scopeKey === persistedScopeComposite) return persistedEnvelope.state;
    return readPersistedState(userScope, weddingScope);
  }, [persistedEnvelope, persistedScopeComposite, userScope, weddingScope]);

  const [recentAction, setRecentAction] = useState<WorkspaceActionEvent | null>(null);
  const [actionRevision, setActionRevision] = useState(0);
  const [clockMs, setClockMs] = useState(() => Date.now());
  const snapshotRef = useRef<WeddingSnapshot | null>(null);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const refreshTelemetry = useCallback(
    async (force = false, silent = false) => {
      if (!silent && (force || !snapshotCache.get(cacheKey))) {
        setIsFetching(true);
      }
      try {
        const snap = await fetchWeddingTelemetrySnapshot(cacheKey, activeWeddingId, force);
        setSnapshotState({ key: cacheKey, snap });
      } finally {
        setIsFetching(false);
      }
    },
    [cacheKey, activeWeddingId]
  );

  useEffect(() => {
    let cancelled = false;
    fetchWeddingTelemetrySnapshot(cacheKey, activeWeddingId, false)
      .then((snap) => {
        if (!cancelled) {
          setSnapshotState({ key: cacheKey, snap });
          setIsFetching(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, activeWeddingId]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onPrefsUpdated = (evt: Event) => {
      const customEvt = evt as CustomEvent<{
        scopeKey: string;
        state: PersistedWeddingSuggestionsState;
      }>;
      if (!customEvt.detail || customEvt.detail.scopeKey !== persistedScopeComposite) return;
      setPersistedEnvelope({ scopeKey: persistedScopeComposite, state: customEvt.detail.state });
    };
    const onActionCompleted = (evt: Event) => {
      const customEvt = evt as CustomEvent<WorkspaceActionEvent>;
      if (!customEvt.detail) return;
      setRecentAction(customEvt.detail);
      setClockMs(customEvt.detail.timestamp || Date.now());
      setActionRevision((n) => n + 1);
      if (customEvt.detail.type !== 'message_sent') {
        void refreshTelemetry(true, Boolean(snapshotRef.current));
      }
    };
    window.addEventListener(PREFS_UPDATED_EVENT, onPrefsUpdated);
    window.addEventListener(ACTION_EVENT_NAME, onActionCompleted);
    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, onPrefsUpdated);
      window.removeEventListener(ACTION_EVENT_NAME, onActionCompleted);
    };
  }, [persistedScopeComposite, refreshTelemetry]);

  const updatePersisted = useCallback(
    (updater: (prev: PersistedWeddingSuggestionsState) => PersistedWeddingSuggestionsState) => {
      const current = readPersistedState(userScope, weddingScope);
      const next = updater(current);
      setPersistedEnvelope({ scopeKey: persistedScopeComposite, state: next });
      writePersistedState(userScope, weddingScope, next);
    },
    [persistedScopeComposite, userScope, weddingScope]
  );

  const dismissSuggestion = useCallback(
    (id: string) => {
      updatePersisted((prev) => ({
        ...prev,
        dismissedIds: prev.dismissedIds.includes(id) ? prev.dismissedIds : [...prev.dismissedIds, id],
      }));
    },
    [updatePersisted]
  );

  const snoozeSuggestion = useCallback(
    (id: string, durationMs = 2 * 60 * 60 * 1000) => {
      const until = Date.now() + durationMs;
      updatePersisted((prev) => ({
        ...prev,
        snoozedUntilById: { ...(prev.snoozedUntilById || {}), [id]: until },
      }));
    },
    [updatePersisted]
  );

  const markSuggestionDone = useCallback(
    (id: string) => {
      updatePersisted((prev) => ({
        ...prev,
        completedIds: prev.completedIds.includes(id) ? prev.completedIds : [...prev.completedIds, id],
        dismissedIds: prev.dismissedIds.filter((item) => item !== id),
      }));
    },
    [updatePersisted]
  );

  const restoreSuggestion = useCallback(
    (id: string) => {
      updatePersisted((prev) => {
        const nextSnoozed = { ...(prev.snoozedUntilById || {}) };
        delete nextSnoozed[id];
        return {
          ...prev,
          dismissedIds: prev.dismissedIds.filter((item) => item !== id),
          completedIds: prev.completedIds.filter((item) => item !== id),
          snoozedUntilById: nextSnoozed,
        };
      });
    },
    [updatePersisted]
  );

  const restoreAllDismissed = useCallback(() => {
    updatePersisted((prev) => ({ ...prev, dismissedIds: [], snoozedUntilById: {} }));
  }, [updatePersisted]);

  const toggleAutoSurfaceAfterActions = useCallback(() => {
    updatePersisted((prev) => ({ ...prev, autoSurfaceAfterActions: !prev.autoSurfaceAfterActions }));
  }, [updatePersisted]);

  const suppressPopup = useCallback(() => {
    updatePersisted((prev) => (prev.popupSuppressed ? prev : { ...prev, popupSuppressed: true }));
  }, [updatePersisted]);

  const resetPopupSuppression = useCallback(() => {
    updatePersisted((prev) => (!prev.popupSuppressed ? prev : { ...prev, popupSuppressed: false }));
  }, [updatePersisted]);

  const toggleAutoGuideWhenStuck = useCallback(() => {
    updatePersisted((prev) => ({ ...prev, autoGuideWhenStuck: !prev.autoGuideWhenStuck }));
  }, [updatePersisted]);

  const muteGuideForPage = useCallback(
    (pageKey: string) => {
      if (!pageKey) return;
      updatePersisted((prev) => ({
        ...prev,
        mutedGuidePages: prev.mutedGuidePages.includes(pageKey)
          ? prev.mutedGuidePages
          : [...prev.mutedGuidePages, pageKey],
      }));
    },
    [updatePersisted]
  );

  const resetMutedGuidePages = useCallback(() => {
    updatePersisted((prev) => ({ ...prev, mutedGuidePages: [] }));
  }, [updatePersisted]);

  const wm = snapshot?.metrics;

  const currentPageGuide: PageGuideEntry = useMemo(
    () =>
      resolveWeddingPageGuidance({
        activeTab,
        currentSubTab,
      }),
    [activeTab, currentSubTab]
  );

  const readinessItems: ReadinessItem[] = useMemo(() => {
    const triageCount = (wm?.audioPending ?? 0) + (wm?.textPending ?? 0);
    return [
      {
        id: 'wed_ready_waba',
        label: 'WhatsApp Sender',
        statusText: wm?.wabaBrand || 'Wedding Invite',
        isReady: Boolean(wm),
        targetTab: 'connectors',
      },
      {
        id: 'wed_ready_hh',
        label: 'Households Imported',
        statusText: `${wm?.householdsCount ?? 0} families · ${wm?.confirmedRsvp ?? 0} confirmed`,
        isReady: (wm?.householdsCount ?? 0) > 0,
        targetTab: 'wedding_os',
        weddingSubTab: 'households',
      },
      {
        id: 'wed_ready_rooms',
        label: 'Room Visibility',
        statusText:
          (wm?.draftRooms ?? 0) > 0
            ? `${wm?.draftRooms} hidden from guests`
            : 'All shared with guests',
        isReady: (wm?.draftRooms ?? 0) === 0,
        targetTab: 'wedding_os',
        weddingSubTab: 'rooms',
      },
      {
        id: 'wed_ready_triage',
        label: 'Guest Replies',
        statusText: triageCount > 0 ? `${triageCount} waiting` : 'Queue clear',
        isReady: triageCount === 0,
        targetTab: 'chats',
      },
      {
        id: 'wed_ready_templates',
        label: 'Meta Templates',
        statusText: `${wm?.approvedTemplatesCount ?? 0} approved`,
        isReady: (wm?.approvedTemplatesCount ?? 0) > 0,
        targetTab: 'templates',
      },
    ];
  }, [wm]);

  const allSuggestions: SuggestionItem[] = useMemo(() => {
    if (!wm) return [];
    const wedItems: SuggestionItem[] = [];

    if (wm.audioPending + wm.textPending + wm.unlinkedNums > 0) {
      wedItems.push({
        id: 'wed_triage',
        phase: 'urgent',
        contextLabel: 'Inbound Guest Replies Waiting',
        category: 'Chats',
        title: `Review ${wm.audioPending} Voice & ${wm.textPending} Text Replies${wm.unlinkedNums > 0 ? ` (${wm.unlinkedNums} unlinked)` : ''}`,
        description: 'Open in Wedding WhatsApp Chats cleanly without server audio downloads and apply official RSVPs.',
        actionLabel: 'Open Reply Inbox',
        targetTab: 'chats',
        relevantTabs: ['wedding_os', 'chats', 'suggestions'],
        relevantSubTabs: ['dashboard'],
        priorityScore: 98,
      });
    }

    if (wm.draftRooms > 0) {
      wedItems.push({
        id: 'wed_rooms_lock',
        phase: 'before',
        contextLabel: 'Hidden from Guests',
        category: 'Contacts',
        title: `Share Assigned Rooms with Guests (${wm.draftRooms} Hidden Suite${wm.draftRooms === 1 ? '' : 's'})`,
        description: 'Rooms marked Assigned (Hidden) stay private on guest portals until you set them to Shared for arriving families.',
        actionLabel: 'Open Rooms Studio',
        targetTab: 'wedding_os',
        weddingSubTab: 'rooms',
        relevantTabs: ['wedding_os', 'suggestions'],
        relevantSubTabs: ['dashboard', 'rooms'],
        priorityScore: 92,
      });
    }

    if (wm.pendingHostDesign) {
      wedItems.push({
        id: 'wed_host_design_review',
        phase: 'urgent',
        contextLabel: 'Host Review Requested',
        category: 'Templates',
        title: 'Approve Host Theme & Stationery Request',
        description: 'The host family requested a stationery theme or crest update inside Theme & Design Studio.',
        actionLabel: 'Review Theme',
        targetTab: 'wedding_os',
        weddingSubTab: 'theme_design',
        relevantTabs: ['wedding_os', 'suggestions'],
        relevantSubTabs: ['dashboard', 'theme_design'],
        priorityScore: 91,
      });
    }

    if (wm.pendingRsvp > 0) {
      wedItems.push({
        id: 'wed_nudge_pending',
        phase: 'opportunity',
        contextLabel: 'RSVP Follow-Up Opportunity',
        category: 'Campaigns',
        title: `Follow Up With ${wm.pendingRsvp} Undecided Household${wm.pendingRsvp === 1 ? '' : 's'}`,
        description: `Send a targeted reminder via ${wm.wabaBrand} in Broadcast Studio.`,
        actionLabel: 'Open Broadcast',
        targetTab: 'broadcast',
        relevantTabs: ['broadcast', 'wedding_os', 'chats'],
        relevantSubTabs: ['households', 'dashboard'],
        priorityScore: 86,
      });
    }

    if (wm.hostESignPending) {
      wedItems.push({
        id: 'wed_host_esign_pending',
        phase: 'before',
        contextLabel: 'Pre-Broadcast Governance',
        category: 'Account',
        title: 'Collect Host Approval Before Full Launch',
        description: 'Share the Host Portal link from Host Portal so hosts sign off prior to large invite broadcasts.',
        actionLabel: 'Open Host Portal',
        targetTab: 'wedding_os',
        weddingSubTab: 'team_hosts',
        relevantTabs: ['broadcast', 'wedding_os'],
        relevantSubTabs: ['team_hosts', 'dashboard'],
        priorityScore: 83,
      });
    }

    if (!wm.prepEnabled) {
      wedItems.push({
        id: 'wed_enable_prep_reminders',
        phase: 'before',
        contextLabel: 'Ceremony Prep Automation Paused',
        category: 'Automate',
        title: 'Re-Enable Automated Ceremony Prep Reminders',
        description: 'Automated T-2h ceremony reminders are currently paused for this wedding.',
        actionLabel: 'Open Automate',
        targetTab: 'automation',
        relevantTabs: ['automation', 'wedding_os'],
        priorityScore: 80,
      });
    }

    wedItems.push({
      id: 'wed_sender_connectors_check',
      phase: 'after',
      contextLabel: `Sender: ${wm.wabaBrand}`,
      category: 'Account',
      title: 'Configure Host CoEx QR or Branded WABA Sender',
      description: 'Connect couple/host WhatsApp Business App via Meta v5 QR so automated invites show their own Name & DP.',
      actionLabel: 'Open Connectors',
      targetTab: 'connectors',
      relevantTabs: ['connectors', 'broadcast', 'templates', 'chats'],
      priorityScore: 68,
    });

    return wedItems.sort((a, b) => b.priorityScore - a.priorityScore);
  }, [wm]);

  const activeSuggestions = useMemo(
    () =>
      allSuggestions.filter((item) => {
        if (persistedState.dismissedIds.includes(item.id)) return false;
        if (persistedState.completedIds.includes(item.id)) return false;
        const snoozeUntil = persistedState.snoozedUntilById?.[item.id];
        if (typeof snoozeUntil === 'number' && snoozeUntil > clockMs) return false;
        return true;
      }),
    [allSuggestions, persistedState, clockMs]
  );

  const completedSuggestions = useMemo(
    () => allSuggestions.filter((item) => persistedState.completedIds.includes(item.id)),
    [allSuggestions, persistedState.completedIds]
  );

  const dismissedSuggestions = useMemo(
    () =>
      allSuggestions.filter((item) => {
        if (persistedState.dismissedIds.includes(item.id)) return true;
        const snoozeUntil = persistedState.snoozedUntilById?.[item.id];
        return typeof snoozeUntil === 'number' && snoozeUntil > clockMs;
      }),
    [allSuggestions, persistedState, clockMs]
  );

  const popupQueue = useMemo(() => {
    const scored = [...activeSuggestions].sort((a, b) => {
      const aSubMatch = a.relevantSubTabs?.includes(currentSubTab) ? 1 : 0;
      const bSubMatch = b.relevantSubTabs?.includes(currentSubTab) ? 1 : 0;
      if (aSubMatch !== bSubMatch) return bSubMatch - aSubMatch;
      const aMatch = a.relevantTabs.includes(activeTab as TabType) ? 1 : 0;
      const bMatch = b.relevantTabs.includes(activeTab as TabType) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return b.priorityScore - a.priorityScore;
    });
    return scored.slice(0, 6);
  }, [activeSuggestions, activeTab, currentSubTab]);

  const playbooks: VerticalPlaybook[] = useMemo(() => {
    const wabaReady = Boolean(wm);
    const tplsReady = (wm?.approvedTemplatesCount ?? 0) > 0;
    const hhReady = (wm?.householdsCount ?? 0) > 0;
    const rsvpActive = (wm?.confirmedRsvp ?? 0) > 0;
    const triageClear = (wm?.audioPending ?? 0) + (wm?.textPending ?? 0) === 0;
    const roomsPublished = (wm?.publishedRooms ?? 0) > 0 && (wm?.draftRooms ?? 0) === 0;

    return [
      {
        id: 'lead_flow',
        title: 'Pre-Wedding Setup & WABA Sender',
        subtitle: 'Lock your WhatsApp sender identity, approved invite templates, and family roster.',
        steps: [
          {
            id: 'wed_pb_1',
            stage: 'Before',
            title: 'Configure Our Number or Host Own CoEx QR',
            detail: `Active sender: ${wm?.wabaBrand || 'Wedding Invite'}. Tokens are encrypted at rest via AES-256-GCM.`,
            actionLabel: 'Open Connectors',
            targetTab: 'connectors',
            isSatisfied: wabaReady,
          },
          {
            id: 'wed_pb_2',
            stage: 'Before',
            title: 'Approve official invite & hospitality templates',
            detail: 'Verify Header, Footer, and interactive buttons before launching family broadcasts.',
            actionLabel: 'Open Templates',
            targetTab: 'templates',
            isSatisfied: tplsReady,
          },
          {
            id: 'wed_pb_3',
            stage: 'During',
            title: 'Import families & configure ceremony access',
            detail: `${wm?.householdsCount ?? 0} households staged in ${wm?.weddingTitle || 'Studio'}.`,
            actionLabel: 'Open Households',
            targetTab: 'wedding_os',
            weddingSubTab: 'households',
            isSatisfied: hhReady,
          },
        ] as PlaybookStep[],
      },
      {
        id: 'broadcast_cycle',
        title: 'RSVP, Ceremony Rules & Room Visibility Cycle',
        subtitle: 'Collect split ceremony RSVPs, resolve WhatsApp replies, and lift room privacy locks.',
        steps: [
          {
            id: 'wed_rc_1',
            stage: 'Before',
            title: 'Schedule ceremony-filtered invite & RSVP broadcasts',
            detail: `${wm?.pendingRsvp ?? 0} households awaiting RSVP confirmation.`,
            actionLabel: 'Open Broadcast',
            targetTab: 'broadcast',
            isSatisfied: rsvpActive,
          },
          {
            id: 'wed_rc_2',
            stage: 'During',
            title: 'Triage WhatsApp voice notes & direct family chats',
            detail: 'Apply planner RSVP updates and private coordinator desk notes across all devices.',
            actionLabel: 'Open Chats',
            targetTab: 'chats',
            isSatisfied: triageClear,
          },
          {
            id: 'wed_rc_3',
            stage: 'After',
            title: 'Share assigned rooms with guests',
            detail: `${wm?.publishedRooms ?? 0} shared with guests · ${wm?.draftRooms ?? 0} assigned (hidden).`,
            actionLabel: 'Open Rooms',
            targetTab: 'wedding_os',
            weddingSubTab: 'rooms',
            isSatisfied: roomsPublished,
          },
        ] as PlaybookStep[],
      },
    ];
  }, [wm]);

  const metrics = useMemo<SuggestionsEngineResult['metrics']>(
    () => ({
      customersTotal: wm?.householdsCount ?? 0,
      awaitingCustomers: [],
      awaitingCount: (wm?.audioPending ?? 0) + (wm?.textPending ?? 0),
      slaBreachedCount: 0,
      labeledCustomersCount: wm?.confirmedRsvp ?? 0,
      unlabeledCustomersCount: wm?.pendingRsvp ?? 0,
      approvedTemplatesCount: wm?.approvedTemplatesCount ?? 0,
      pendingTemplatesCount: 0,
      rejectedTemplates: [],
      workflowHealth: [],
      workflowsTotal: 0,
      activeWorkflowsCount: 0,
      pausedWorkflowsCount: 0,
      recentFailingWorkflows: [],
      failedLast24hTotal: 0,
      invalidWorkflows: [],
      stuckWorkflows: [],
      activeWaitingTotal: 0,
      hasInactivityFlow: false,
      hasPaymentFlow: false,
      campaignsTotal: wm?.campaignsCount ?? 0,
      activeCampaignsCount: 0,
      walletBalance: 0,
      channelsCount: 0,
      channelsSummary: undefined,
      teamSummary: undefined,
      workspaceStatus: undefined,
      verticalMetrics: undefined,
      weddingMetrics: wm,
    }),
    [wm]
  );

  const triggerRefreshTelemetry = useCallback(
    () => refreshTelemetry(true, false),
    [refreshTelemetry]
  );

  return useMemo(
    () => ({
      isLoading: isFetching && !snapshot,
      isReady: snapshot !== null,
      hadPartialError: snapshot?.hadPartialError ?? false,
      metrics,
      currentPageGuide,
      readinessItems,
      allSuggestions,
      activeSuggestions,
      completedSuggestions,
      dismissedSuggestions,
      popupQueue,
      playbooks,
      domainCopy: {
        workspaceLabel: 'Event Planner OS',
        leadNoun: 'household',
        leadPlural: 'households',
        leadPluralTitle: 'Households',
        bookingNoun: 'ceremony & stay',
        verticalTab: 'wedding_os' as TabType,
        verticalTabLabel: 'Planner Cockpit',
        starterLeadTemplateId: 'tharo_wedding_invite_v1',
      },
      recentAction,
      actionRevision,
      autoSurfaceAfterActions: persistedState.autoSurfaceAfterActions,
      isPopupSuppressed: persistedState.popupSuppressed,
      autoGuideWhenStuck: persistedState.autoGuideWhenStuck,
      mutedGuidePages: persistedState.mutedGuidePages,
      refreshTelemetry: triggerRefreshTelemetry,
      dismissSuggestion,
      snoozeSuggestion,
      markSuggestionDone,
      restoreSuggestion,
      restoreAllDismissed,
      toggleAutoSurfaceAfterActions,
      suppressPopup,
      resetPopupSuppression,
      toggleAutoGuideWhenStuck,
      muteGuideForPage,
      resetMutedGuidePages,
    }),
    [
      isFetching,
      snapshot,
      metrics,
      currentPageGuide,
      readinessItems,
      allSuggestions,
      activeSuggestions,
      completedSuggestions,
      dismissedSuggestions,
      popupQueue,
      playbooks,
      recentAction,
      actionRevision,
      persistedState,
      triggerRefreshTelemetry,
      dismissSuggestion,
      snoozeSuggestion,
      markSuggestionDone,
      restoreSuggestion,
      restoreAllDismissed,
      toggleAutoSurfaceAfterActions,
      suppressPopup,
      resetPopupSuppression,
      toggleAutoGuideWhenStuck,
      muteGuideForPage,
      resetMutedGuidePages,
    ]
  );
}
