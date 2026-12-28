'use client';

import './WeddingPlannerDarkSurfaces.css';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { DM_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  LayoutGrid,
  Link2,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Tenant } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import '@/styles/tharo-platform.css';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { WeddingWidgetGrid } from '@/components/weds/shell/WeddingWidgetGrid';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { WEDDING_ACTIVE_CHANGED_EVENT } from './weddingTopBarShared';
import { WeddingPortfolioView } from './WeddingPortfolioView';
import { WeddingLiveControlView } from './WeddingLiveControlView';
import { WeddingCeremoniesView } from './WeddingCeremoniesView';
import { WeddingRetentionArchiveView } from './WeddingRetentionArchiveView';
import { PlannerHouseholdsTab } from './PlannerHouseholdsTab';
import { PlannerThemeDesignTab } from './PlannerThemeDesignTab';
import { PlannerLogisticsTab } from './PlannerLogisticsTab';
import { WeddingInviteConfigPanel } from './WeddingInviteConfigPanel';
import { WeddingShareLinksDrawer } from './WeddingShareLinksDrawer';
import { WeddingReadOnlyGuard, WEDDING_SLATE_INPUT_CLASS, pluralize } from './WeddingFormControls';
import { WeddingTemplatesView } from './WeddingTopBarViews';
import { WeddingTeamHostsPanel } from './WeddingTeamHostsPanel';
import { WeddingSetupProgressStrip } from './WeddingSetupProgressStrip';
import { WeddingContactsView } from './WeddingContactsView';
import { openWeddingPreviewTab } from '@/weds/lib/weddingLifecycle';

export type WeddingPlannerSubTab =
  | 'dashboard'
  | 'weddings'
  | 'contacts'
  | 'live_control'
  | 'ceremonies'
  | 'households'
  | 'rooms'
  | 'pickups'
  | 'retention'
  | 'wedding_setup'
  | 'team_hosts'
  | 'theme_design'
  | 'setup_templates';

interface WeddingPlannerHubViewProps {
  tenant?: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  controlledWeddingSlug?: string | null;
  onWeddingSlugChange?: (slug: string | null) => void;
  onSubTabChange?: (subTab: string) => void;
  onNavigateToChats?: () => void;
  onNavigateToBroadcast?: (templateBody?: string) => void;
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
    subtitle: 'Create client weddings, track celebration status, and preview demo workspaces',
  },
  contacts: {
    title: 'Agency Contacts',
    subtitle: 'Import phonebooks from Google, Apple, or Excel and add families to any wedding',
  },
  wedding_setup: {
    title: 'Details & Privacy',
    subtitle: 'Set invite tiers, family dietary presets, helpdesk contacts, and guest privacy rules',
  },
  team_hosts: {
    title: 'Team & Family Hosts',
    subtitle: 'Assign planners, delegate lead control, and invite family hosts',
  },
  theme_design: {
    title: 'Theme & Invite Card',
    subtitle: 'Style your digital invitation card, cultural theme, crest artwork, and venue stamp',
  },
  setup_templates: {
    title: 'WhatsApp Templates',
    subtitle: 'Create and preview WhatsApp invitation, reminder, and room-reveal templates',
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
    subtitle: 'Assign hotel rooms, manage guest room visibility, and track key handovers',
  },
  pickups: {
    title: 'Travel & Pickups',
    subtitle: 'Coordinate airport and station transfers, vehicles, and driver assignments',
  },
  retention: {
    title: 'Memories & Archive',
    subtitle: 'Manage guest photo albums, post-wedding archives, and automatic ID cleanup',
  },
  live_control: {
    title: 'Live Control',
    subtitle: 'Start or end ceremonies, post timing delays, switch to backup venues, and alert guests',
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
  const currentSubTab = ((MODULE_META as Record<string, unknown>)[controlledSubTab]
    ? controlledSubTab
    : 'dashboard') as WeddingPlannerSubTab;

  const { isSuperAdmin, isMultiBranch, currentBranch } = useBranch();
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

  const [timeScope, setTimeScope] = useState<'today' | 'week' | 'event'>('event');
  const [shareLinksOpen, setShareLinksOpen] = useState(false);
  const [previewMenuOpen, setPreviewMenuOpen] = useState(false);
  const previewBtnRef = useRef<HTMLButtonElement | null>(null);
  const [host, setHost] = useState<string>(hostProp || '');
  const [bootstrapping, setBootstrapping] = useState(true);
  const [weddingAuthRequired, setWeddingAuthRequired] = useState(false);
  const [retryingWorkspace, setRetryingWorkspace] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [wedOtpIdentifier, setWedOtpIdentifier] = useState('');
  const [wedOtpChallengeId, setWedOtpChallengeId] = useState('');
  const [wedOtpCode, setWedOtpCode] = useState('');
  const [wedOtpDevCode, setWedOtpDevCode] = useState<string | null>(null);
  const [wedOtpSent, setWedOtpSent] = useState(false);
  const [wedOtpBusy, setWedOtpBusy] = useState(false);

  // Agency & Portfolio state
  const [agency, setAgency] = useState<any>(null);
  const [plannerUser, setPlannerUser] = useState<any>(null);
  const [pendingEditRequestsCount, setPendingEditRequestsCount] = useState(0);
  const [isDevMode, setIsDevMode] = useState(false);
  const [weddings, setWeddings] = useState<any[]>([]);
  const [launchpad, setLaunchpad] = useState<any>(null);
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
  const [crewPasses, setCrewPasses] = useState<any[]>([]);
  const [guestRequests, setGuestRequests] = useState<any[]>([]);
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

  // Auto-close floating Share Links & Preview overlays whenever Planner navigates tabs or switches weddings
  useEffect(() => {
    setShareLinksOpen(false);
    setPreviewMenuOpen(false);
  }, [currentSubTab, activeWeddingId]);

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
      if (onSubTabChange) {
        onSubTabChange(next);
      }
    },
    [onSubTabChange, onNavigateToChats]
  );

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
    setLaunchpad(agencyRes.launchpad || weddingsRes.launchpad || null);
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
      return;
    }
    setRefreshing(true);
    const loadSettled = await Promise.allSettled([
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/overview`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/households`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/rooms`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/replies/triage`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/groups`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/pickups`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/crew-passes`),
      weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/guest-requests`),
    ]);
    try {
      const [ov, hh, rm, tr, gr, pk, cp, reqs] = loadSettled;
      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (hh.status === 'fulfilled') setHouseholds(hh.value.households || []);
      if (rm.status === 'fulfilled') setRooms(rm.value.rooms || []);
      if (tr.status === 'fulfilled') setTriage(tr.value);
      if (gr.status === 'fulfilled') setGroups(gr.value.groups || []);
      if (pk.status === 'fulfilled') setBatches(pk.value.batches || []);
      if (cp.status === 'fulfilled') setCrewPasses(cp.value.passes || []);
      if (reqs.status === 'fulfilled') setGuestRequests(reqs.value.guestRequests || []);
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to load wedding workspace');
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Initial session hydration: strictly isolated Wedding OS endpoints (`credentials: 'include'`).
  // Zero calls to Salon `/login`, zero `core-sso` bridge, zero reads of `tharo_jwt_token`.
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setBootstrapping(true);
      setAuthError(null);
      setWeddingAuthRequired(false);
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
          setWeddingAuthRequired(true);
          setAuthError('Sign in with your Wedding Studio phone or email to continue.');
        } else {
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
  }, [loadPortfolio]);

  const authBlocked = weddingAuthRequired;

  useEffect(() => {
    if (authBlocked) return;
    if (!activeWeddingId) {
      try {
        window.localStorage.removeItem(ACTIVE_WEDDING_STORAGE_KEY);
      } catch {}
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_WEDDING_STORAGE_KEY, activeWeddingId);
    } catch {}
    loadActiveWeddingDetails(activeWeddingId);
  }, [activeWeddingId, authBlocked, loadActiveWeddingDetails]);

  // Refresh portfolio + access state whenever Settings or mobile pull-to-refresh dispatches sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSessionUpdated = () => {
      void loadPortfolio();
      if (activeWeddingId) void loadActiveWeddingDetails(activeWeddingId);
    };
    window.addEventListener('tharo:wedding-session-updated', onSessionUpdated);
    window.addEventListener('tharo:wedding-pull-refresh', onSessionUpdated);
    return () => {
      window.removeEventListener('tharo:wedding-session-updated', onSessionUpdated);
      window.removeEventListener('tharo:wedding-pull-refresh', onSessionUpdated);
    };
  }, [loadPortfolio, loadActiveWeddingDetails, activeWeddingId]);

  const activeWeddingTitleRef = useRef<string>('Live');

  // Live SSE Subscription for real-time Planner <-> Host <-> Guest sync
  useEffect(() => {
    if (!activeWeddingId || authBlocked || typeof window === 'undefined') return;
    const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const es = new EventSource(
      `${sseBase}/api/wedding/planner/weddings/${encodeURIComponent(activeWeddingId)}/events/stream`,
      { withCredentials: true }
    );
    const refresh = () => {
      loadActiveWeddingDetails(activeWeddingId);
    };
    const dispatchBell = (
      title: string,
      body: string,
      actionSubTab: string,
      opts?: { type?: 'message' | 'system'; priority?: 'high' | 'normal'; id?: string; actionTab?: string }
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
            category: `Wedding OS · ${activeWeddingTitleRef.current}`,
          },
        })
      );
    };
    const refreshWithNotif = (
      title: string,
      body: string,
      subTab: string,
      high = false,
      opts?: { type?: 'message' | 'system'; actionTab?: string }
    ) => (ev: any) => {
      let evId: string | undefined;
      try {
        const parsed = JSON.parse(ev?.data || '{}');
        if (parsed?.eventId) evId = `wed_sse_${parsed.eventId}`;
      } catch {}
      dispatchBell(title, body, subTab, {
        priority: high ? 'high' : 'normal',
        id: evId,
        type: opts?.type,
        actionTab: opts?.actionTab,
      });
      refresh();
    };
    es.addEventListener('host.design_requested', refreshWithNotif('Host Theme Request', 'Family Host requested a stationery/theme update.', 'theme_design', true));
    es.addEventListener('wedding.esign_approved', refreshWithNotif('Host E-Sign Approved', 'Invite proof was approved by Family Host.', 'theme_design'));
    es.addEventListener('host.esign_approved', refreshWithNotif('Host E-Sign Approved', 'Invite proof was approved by Family Host.', 'theme_design'));
    es.addEventListener('host.invite_draft_uploaded', refreshWithNotif('Host Draft Uploaded', 'Custom invite draft ready for Planner review.', 'theme_design'));
    es.addEventListener('family_member_joined', refreshWithNotif('Family Member Joined', 'A guest joined via Family Invite Code.', 'households'));
    es.addEventListener('family_slot_claimed', refreshWithNotif('Family Slot Claimed', 'A guest verified and claimed their family slot.', 'households'));
    es.addEventListener('ceremony.status_changed', refreshWithNotif('Ceremony Updated', 'Live ceremony schedule or contingency changed.', 'live_control'));
    es.addEventListener('room.published', refreshWithNotif('Rooms Revealed', 'Hotel room assignments were revealed to guests.', 'rooms'));
    es.addEventListener('room.updated', refresh);
    es.addEventListener('pickup.updated', refresh);
    es.addEventListener('rsvp.updated', refreshWithNotif('RSVP Updated', 'A family updated their ceremony RSVP.', 'households'));
    es.addEventListener('reply.audio_received', refreshWithNotif('Inbound Voice Note', 'New WhatsApp voice reply metadata received.', 'chats', true, { type: 'message', actionTab: 'chats' }));
    es.addEventListener('reply.text_received', refreshWithNotif('Inbound WhatsApp Reply', 'New guest WhatsApp message received.', 'chats', false, { type: 'message', actionTab: 'chats' }));
    es.addEventListener('wedding.theme_published', refresh);
    es.addEventListener('guest.blessing_posted', refresh);
    es.addEventListener('media.moderated', refresh);
    es.addEventListener('edit_access.requested', () => {
      dispatchBell('Edit Access Requested', 'An Event Lead requested edit permissions.', 'team_hosts', { priority: 'high' });
      void loadPortfolio();
    });
    es.addEventListener('edit_access.resolved', () => {
      void loadPortfolio();
      refresh();
    });
    es.addEventListener('wedding.lead_delegated', () => {
      dispatchBell('Acting Lead Delegated', 'Lead Planner ownership was updated for this wedding.', 'team_hosts');
      void loadPortfolio();
      refresh();
    });
    es.addEventListener('host.guest_suggested', (ev: any) => {
      try {
        const parsed = JSON.parse(ev.data || '{}');
        const hName = parsed?.data?.householdName || 'a new family';
        setLiveToastNotice({
          message: `Host suggested adding "${hName}" — ready for tier review.`,
          actionLabel: 'Review in Households',
          targetTab: 'households',
        });
        dispatchBell('Host Guest Suggestion', `Host suggested adding "${hName}" for tier review.`, 'households', {
          priority: 'high',
          id: parsed?.eventId ? `wed_sse_${parsed.eventId}` : undefined,
        });
      } catch {
        setLiveToastNotice({
          message: 'Host suggested a new family for guest review.',
          actionLabel: 'Review in Households',
          targetTab: 'households',
        });
      }
      refresh();
    });
    return () => {
      es.close();
    };
  }, [activeWeddingId, authBlocked, loadActiveWeddingDetails, loadPortfolio]);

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
    activeWedding?.status,
    activeWedding?.startDate,
    activeWedding?.endDate,
  ]);

  const isAgencySuperAdmin =
    !plannerUser || (plannerUser.agencyRole || 'super_admin') === 'super_admin';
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

  // Live MongoDB Telemetry payload for DashboardWidgetGrid's 8 Event Planner widgets (respects timeScope)
  const weddingLiveWidgets = useMemo<Record<string, unknown>>(() => {
    const nowMs = Date.now();
    const todayEndMs = nowMs + 24 * 60 * 60 * 1000;
    const weekEndMs = nowMs + 7 * 24 * 60 * 60 * 1000;
    const inTimeScope = (dateVal?: string | Date | null) => {
      if (timeScope === 'event' || !dateVal) return true;
      const t = new Date(dateVal).getTime();
      if (Number.isNaN(t)) return true;
      if (timeScope === 'today') return t >= nowMs - 12 * 3600 * 1000 && t <= todayEndMs;
      return t >= nowMs - 24 * 3600 * 1000 && t <= weekEndMs;
    };
    const scopedCeremonies = ceremonies.filter((c: any) => inTimeScope(c.startTime));
    const displayCeremonies = scopedCeremonies.length > 0 || timeScope === 'event' ? scopedCeremonies : ceremonies;
    const scopedBatches = batches.filter((b: any) => inTimeScope(b.windowStart));
    const displayBatches = scopedBatches.length > 0 || timeScope === 'event' ? scopedBatches : batches;
    const scopeLabel = timeScope === 'today' ? 'Today' : timeScope === 'week' ? '7 Days' : 'Full Event';

    const confirmedPax = catering?.totalAttendingPax ?? catering?.totalConfirmedPax ?? 0;
    const totalHouseholds = households.length || 0;
    const confirmedHh = households.filter((h) => h.rsvpStatus === 'confirmed').length;
    const partialHh = households.filter((h) => h.rsvpStatus === 'partial').length;
    const maybeHh = households.filter((h) => h.rsvpStatus === 'maybe').length;
    const declinedHh = households.filter((h) => h.rsvpStatus === 'declined').length;
    const pendingHh = Math.max(0, totalHouseholds - confirmedHh - partialHh - maybeHh - declinedHh);
    const attendingHh = confirmedHh + partialHh;
    const rsvpPct = totalHouseholds > 0 ? Math.round((attendingHh / totalHouseholds) * 100) : 0;

    const assignedRooms = rooms.filter((r) => Boolean(r.assignedHouseholdId)).length;
    const revealedRooms = rooms.filter((r) => r.visibility === 'published' || r.visibility === 'checked_in').length;
    const draftLockedRooms = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const maintenanceRooms = rooms.filter((r) => r.visibility === 'maintenance').length;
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

    const liveCeremony = displayCeremonies.find((c: any) => c.state === 'live');
    const nextCeremony = displayCeremonies.find((c: any) => c.state !== 'ended' && c.state !== 'completed') || displayCeremonies[0];
    const activeDelay = activeWedding?.liveOverride?.delayMinutes || 0;

    // Match Rooms & Keys exact auto-wiring: only count confirmed/partial families who actually need a room
    const unassignedConfirmed = households.filter((h) => {
      if (h.rsvpStatus !== 'confirmed' && h.rsvpStatus !== 'partial') return false;
      if (Array.isArray(h.roomIds) && h.roomIds.length > 0) return false;
      if (h.needsRoom === 'yes') return true;
      if (h.needsRoom === 'own_stay' || h.needsRoom === 'not_needed') return false;
      return h.guestOrigin !== 'local';
    }).length;
    const pendingHostDesign = activeWedding?.hostDesignRequest?.status === 'pending' ? 1 : 0;
    const pendingESign = activeWedding?.eSignApproval?.approved ? 0 : 1;
    const pendingDrafts = activeWedding?.customInviteMedia?.status === 'host_draft' ? 1 : 0;
    const blockersCount =
      (unassignedConfirmed > 0 ? 1 : 0) +
      (audioReplies > 0 ? 1 : 0) +
      pendingHostDesign +
      pendingESign +
      pendingDrafts;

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

    const activeCrewList = crewPasses.filter(
      (p) => !p.revokedAt && (!p.expiresAt || new Date(p.expiresAt).getTime() > nowMs)
    );
    const activePasses = activeCrewList.length;
    const freeCrewCount = activeCrewList.filter((p: any) => (p.availabilityStatus || 'free') === 'free').length;
    const busyCrewCount = activeCrewList.filter((p: any) => p.availabilityStatus === 'busy').length;
    const breakCrewCount = activeCrewList.filter((p: any) => p.availabilityStatus === 'break').length;

    let outstationMembers = 0;
    let idUploaded = 0;
    let travelNeedsCount = 0;
    let ticketsUploaded = 0;
    for (const h of households) {
      const isOutstation = h.guestOrigin !== 'local';
      const hasHouseholdTicket = Array.isArray(h.ticketAttachments) && h.ticketAttachments.length > 0;
      let hasMemberTicket = false;
      for (const m of h.members || []) {
        if (isOutstation) {
          outstationMembers += 1;
          if (m.idDocKey) idUploaded += 1;
        }
        if (m.ticketStorageKey) hasMemberTicket = true;
      }
      if (h.needsPickup !== 'not_needed' && h.needsPickup !== 'self_arranged' && (isOutstation || h.needsPickup === 'yes')) {
        travelNeedsCount += 1;
        if (hasHouseholdTicket || hasMemberTicket) ticketsUploaded += 1;
      }
    }
    const idMissing = Math.max(0, outstationMembers - idUploaded);
    const ticketsPending = Math.max(0, travelNeedsCount - ticketsUploaded);

    const ms = overview?.momentsSummary || {};
    const pendingMoments = Number(ms.pendingCount ?? 0);
    const approvedMoments = Number(ms.approvedCount ?? 0);
    const hiddenMoments = Number(ms.hiddenCount ?? 0);
    const tableQrEnabled = ms.tableQrEnabled ?? activeWedding?.tableQrEnabled !== false;
    const daysToArchiveLock = Number(ms.daysToArchiveLock ?? activeWedding?.galleryRetentionDays ?? 45);

    const wh = overview?.whatsappHealth || {};
    const sentToday = Number(wh.sentToday ?? 0);
    const scheduled24h = Number(wh.scheduled24h ?? 0);
    const failedCount = Number(wh.failedCount ?? 0);
    const approvedTemplatesCount = Number(wh.approvedTemplatesCount ?? 0);
    const optOutCount = households.filter((h) => Boolean(h.whatsappOptOut)).length;
    const completedBatchesCount = displayBatches.filter((b: any) =>
      ['picked_up', 'reached_hotel', 'completed'].includes(String(b.status || ''))
    ).length;
    const hostApprovalsPending = pendingHostDesign + pendingESign + pendingDrafts;
    const fmtCeremonyTime = (iso?: string) => {
      if (!iso) return 'Time TBD';
      try {
        return new Date(iso).toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: activeWedding?.venueTimezone || 'Asia/Kolkata',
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
        status: `${revealedRooms} visible to guests`,
        percentage: roomPct,
        totalRooms: rooms.length,
        publishedRooms: revealedRooms,
        draftRooms: draftLockedRooms,
        availableRooms: availableRoomsCount,
        maintenanceRooms,
        items: rooms.slice(0, 4).map((r) => ({
          name: `${r.hotelName} · ${r.roomNumber}`,
          category: r.roomType || 'suite',
          status:
            r.visibility === 'published' || r.visibility === 'checked_in'
              ? 'Visible'
              : r.visibility === 'draft_assigned'
              ? 'Hidden'
              : r.visibility === 'maintenance'
              ? 'Maintenance'
              : 'Open',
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
      wedding_readiness_radar: {
        formatted: `${blockersCount} ${pluralize(blockersCount, 'Blocker')}`,
        status: blockersCount === 0 ? 'All systems ready' : 'Action needed before ceremony',
        blockersCount,
        unassignedConfirmed,
        unassignedRooms: unassignedConfirmed,
        availableRooms: availableRoomsCount,
        pendingTriage: totalTriage,
        unansweredHouseholds: noReplyCount,
        pendingApprovals: hostApprovalsPending,
        confirmedPax,
        confirmedHh,
        pendingHh,
        publishedRooms: revealedRooms,
        pickupBatchesCount: displayBatches.length,
        items: [
          {
            name: 'Confirmed Families Needing Rooms',
            category: 'Hospitality & Room Visibility',
            status: unassignedConfirmed > 0 ? `${unassignedConfirmed} ${pluralize(unassignedConfirmed, 'family', 'families')}` : 'Clear',
          },
          {
            name: 'Host E-Sign Verification',
            category: 'Family Host Portal',
            status: pendingESign ? 'Pending' : 'Signed',
          },
          {
            name: 'Pending Host Design Request',
            category: 'Theme & Design Studio',
            status: pendingHostDesign ? 'Review' : 'Clear',
          },
          {
            name: 'Inbound Voice Replies',
            category: 'WhatsApp Reply Triage',
            status: audioReplies > 0 ? `${audioReplies} waiting` : 'Clear',
          },
        ],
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
        formatted: `${displayBatches.length} ${pluralize(displayBatches.length, 'Vehicle')}`,
        status: `${activePasses} active 72h crew ${pluralize(activePasses, 'pass', 'passes')}`,
        activePasses,
        batchesCount: displayBatches.length,
        completedBatches: completedBatchesCount,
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
        items: displayBatches.slice(0, 4).map((b: any) => {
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
      wedding_ground_crew_roster: {
        formatted: `${activePasses} Active Crew`,
        status: `${freeCrewCount} Free · ${busyCrewCount} Busy · ${breakCrewCount} Break`,
        freeCount: freeCrewCount,
        busyCount: busyCrewCount,
        breakCount: breakCrewCount,
        activeCount: activePasses,
        waitingArrivals: Number(overview?.pickupSummary?.readyToClusterCount ?? 0),
        items: activeCrewList.slice(0, 4).map((p: any) => ({
          name: p.label || 'Crew Desk',
          category: p.role || 'coordinator',
          status: p.availabilityStatus || 'free',
        })),
      },
      wedding_moments_and_table_qr: {
        formatted: `${approvedMoments} Approved`,
        status: `${pendingMoments} awaiting moderation · Table QR ${tableQrEnabled ? 'Active' : 'Paused'}`,
        pendingCount: pendingMoments,
        approvedCount: approvedMoments,
        hiddenCount: hiddenMoments,
        tableQrEnabled,
        daysToArchiveLock,
        items: [
          { name: 'Pending Moderation Queue', category: 'Table QR & Guest Cam', status: `${pendingMoments}` },
          { name: 'Published Moments', category: 'Visible to guests', status: `${approvedMoments}` },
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
    };
  }, [activeWedding, batches, catering, ceremonies, crewPasses, households, overview, rooms, timeScope, triage]);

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

  // Isolated Wedding-only Auth Gate (full-screen overlay covering any sidebar when planner returns 401)
  if (weddingAuthRequired) {
    const handleWeddingOtpRequest = async (e: React.FormEvent) => {
      e.preventDefault();
      setWedOtpBusy(true);
      setAuthError(null);
      try {
        const trimmed = wedOtpIdentifier.trim();
        const isEmail = trimmed.includes('@');
        const res = await weddingApiFetch('/auth/otp/request', {
          method: 'POST',
          body: JSON.stringify({
            purpose: 'planner_auth',
            identifier: trimmed,
            identifierType: isEmail ? 'email' : 'phone',
          }),
        });
        setWedOtpChallengeId(String(res?.challengeId || ''));
        setWedOtpDevCode(res?.devPreviewCode ? String(res.devPreviewCode) : null);
        setWedOtpSent(true);
      } catch (err: any) {
        setAuthError(err?.message || 'Unable to send Wedding Studio verification code.');
      } finally {
        setWedOtpBusy(false);
      }
    };

    const handleWeddingOtpVerify = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!wedOtpChallengeId) {
        setAuthError('Request a verification code first.');
        return;
      }
      setWedOtpBusy(true);
      setAuthError(null);
      try {
        await weddingApiFetch('/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            role: 'planner',
            challengeId: wedOtpChallengeId,
            code: wedOtpCode.trim(),
          }),
        });
        setWeddingAuthRequired(false);
        setWedOtpSent(false);
        setWedOtpCode('');
        setWedOtpDevCode(null);
        setBootstrapping(true);
        await loadPortfolio();
      } catch (err: any) {
        setAuthError(err?.message || 'Invalid verification code.');
      } finally {
        setWedOtpBusy(false);
        setBootstrapping(false);
      }
    };

    return (
      <div
        id="wedding-os-workspace"
        data-wedding-surface="true"
        data-tharo-workspace="true"
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-50 dark:bg-[#0d0e12] p-6 overflow-auto"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-white/[0.11] bg-white dark:bg-[#14151a] p-6 shadow-lg space-y-4">
          <div className="space-y-1 text-center">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Wedding Studio</span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
              Planner Sign In
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Enter your registered Wedding Studio mobile number or email
            </p>
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-500/25 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {authError}
            </div>
          )}

          {!wedOtpSent ? (
            <form onSubmit={handleWeddingOtpRequest} className="space-y-3">
              <input
                type="text"
                required
                value={wedOtpIdentifier}
                onChange={(e) => setWedOtpIdentifier(e.target.value)}
                placeholder="+9198XXXXXXXX or planner@studio.in"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <button
                type="submit"
                disabled={wedOtpBusy}
                className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {wedOtpBusy ? 'Sending code...' : 'Send Verification Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleWeddingOtpVerify} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={wedOtpCode}
                onChange={(e) => setWedOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                className={`${WEDDING_SLATE_INPUT_CLASS} font-mono tracking-widest`}
              />
              {wedOtpDevCode && (
                <p className="text-[11px] text-teal-700 dark:text-teal-400 tabular-nums">
                  Local dev code: {wedOtpDevCode}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWedOtpSent(false);
                    setWedOtpCode('');
                    setWedOtpDevCode(null);
                  }}
                  className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={wedOtpBusy}
                  className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {wedOtpBusy ? 'Verifying...' : 'Verify & Open Studio'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Honest backend/network error card with real spinning Retry feedback
  if (!bootstrapping && authError && weddings.length === 0 && !demoWedding) {
    const handleRetryWorkspace = () => {
      setRetryingWorkspace(true);
      setAuthError(null);
      void loadPortfolio()
        .catch((err: any) => {
          const status = Number(err?.status || 0);
          if (status === 401 || status === 403) {
            setWeddingAuthRequired(true);
            setAuthError('Sign in with your Wedding Studio phone or email to continue.');
          } else {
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
        id="wedding-os-workspace"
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
                        {activeWedding?.isDemo && (
                          <span
                            data-tahoe-tooltip="Viewing isolated Udaipur demo sandbox — real client weddings are unaffected"
                            className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-800 dark:text-amber-200 text-[10.5px] font-semibold tracking-wide shrink-0"
                          >
                            Demo Mode
                          </span>
                        )}
                      </div>

                      {/* Line 2: Inline single-line Wedding Switcher (eliminates duplicate wedding title & wrapped chevron) */}
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {(weddings.length > 0 || (isAgencySuperAdmin && demoWedding)) ? (
                          <div className="inline-flex items-center max-w-full min-w-0">
                            <SalonSelect
                              value={activeWeddingId || ''}
                              onChange={(e) => selectWeddingContext(e.target.value || null)}
                              aria-label="Switch active wedding workspace"
                              className="tahoe-touch-target h-7 max-w-[300px] sm:max-w-[360px] rounded-lg bg-slate-900/[0.04] hover:bg-slate-900/[0.07] dark:bg-white/[0.07] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.10] px-2.5 text-[12px] font-semibold text-slate-800 dark:text-zinc-100 whitespace-nowrap"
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
                              {isAgencySuperAdmin && demoWedding && (
                                <option value={String(demoWedding._id)}>
                                  {demoWedding.coupleNames?.partner1 && demoWedding.coupleNames?.partner2
                                    ? `${demoWedding.coupleNames.partner1} & ${demoWedding.coupleNames.partner2}`
                                    : demoWedding.title}
                                  {demoWedding.venueCity ? ` · ${demoWedding.venueCity}` : ''} · Demo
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
                  {activeWedding?.isDemo && (
                    <span
                      data-tahoe-tooltip="Viewing isolated Udaipur demo sandbox — real client weddings are unaffected"
                      className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-800 dark:text-amber-200 text-[10px] sm:text-[10.5px] font-semibold tracking-wide shrink-0"
                    >
                      Demo Mode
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

          {currentSubTab === 'dashboard' && (
            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 shrink-0">
              <SalonSegmentedControl
                layoutId="wedding-hub-time-scope"
                ariaLabel="Dashboard time horizon"
                compact={layout.isPipoOpen}
                equalWidth={false}
                className="shrink-0 max-w-full overflow-x-auto scrollbar-none"
                buttonClassName="px-3"
                value={timeScope}
                onChange={(next) => setTimeScope(next as 'today' | 'week' | 'event')}
                options={[
                  { value: 'today', label: 'Today' },
                  { value: 'week', label: 'Week' },
                  { value: 'event', label: 'Event' },
                ]}
              />
              {activeWedding?.subdomainSlug && (
                <button
                  type="button"
                  onClick={() => setShareLinksOpen(true)}
                  data-tahoe-tooltip="Share Guest, Host, Crew & Calendar links"
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap shadow-2xs"
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Share Links</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  loadPortfolio();
                  if (activeWeddingId) loadActiveWeddingDetails(activeWeddingId);
                }}
                aria-label="Refresh wedding data"
                data-tahoe-tooltip="Refresh"
                className="h-8 w-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}

          {currentSubTab !== 'dashboard' && (
          <div className="flex items-center gap-1.5 shrink-0 pb-0.5 sm:pb-0">
            {activeWedding && currentSubTab !== 'live_control' && (
              <button
                type="button"
                onClick={() => navigateSubTab('live_control')}
                data-tahoe-tooltip="Open Live Event Control & On-Ground Hub"
                className="hidden md:inline-flex h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Radio className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                <span>On-Ground Hub</span>
              </button>
            )}
            {/* Calm Secondary Header Action: Preview & Share popover on All Weddings; neutral Share Links pill on other views (never competing with the page's primary + Add teal CTA) */}
            {activeWedding?.subdomainSlug && currentSubTab === 'weddings' ? (
              <>
                <button
                  ref={previewBtnRef}
                  type="button"
                  onClick={() => setPreviewMenuOpen((v) => !v)}
                  aria-expanded={previewMenuOpen}
                  aria-haspopup="menu"
                  className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                  <span className="hidden sm:inline">Preview &amp; Share</span>
                  <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform ${previewMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                <TahoeAnchoredPopover
                  open={previewMenuOpen}
                  onClose={() => setPreviewMenuOpen(false)}
                  anchorEl={previewBtnRef.current}
                  preferredPlacement="bottom-end"
                  width={256}
                  ariaLabel="Preview and share wedding links"
                  role="menu"
                >
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewMenuOpen(false);
                        void openWeddingPreviewTab(activeWedding, host, 'guest');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950 text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                        <span>Preview as Guest</span>
                      </span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewMenuOpen(false);
                        void openWeddingPreviewTab(activeWedding, host, 'host');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950 text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                        <span>Preview as Family Host</span>
                      </span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </button>
                    <div className="my-1 border-t border-slate-200/75 dark:border-white/[0.08]" />
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewMenuOpen(false);
                        setShareLinksOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950 text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Link2 className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                        <span>All Invite &amp; Portal Links</span>
                      </span>
                    </button>
                    {activeWedding.isDemo && weddings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewMenuOpen(false);
                          selectWeddingContext(String(weddings[0]._id));
                        }}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-950/40 text-left text-xs font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-2 cursor-pointer"
                      >
                        <span>Switch to Real Wedding</span>
                      </button>
                    )}
                  </div>
                </TahoeAnchoredPopover>
              </>
            ) : activeWedding?.subdomainSlug ? (
              <button
                type="button"
                onClick={() => setShareLinksOpen(true)}
                data-tahoe-tooltip="Share Guest, Host, Crew & Calendar links"
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                <span className="hidden sm:inline">Share Links</span>
              </button>
            ) : null}

            {/* Manual Refresh Trigger */}
            <button
              type="button"
              onClick={() => {
                loadPortfolio();
                if (activeWeddingId) loadActiveWeddingDetails(activeWeddingId);
              }}
              aria-label="Refresh wedding data"
              data-tahoe-tooltip="Refresh"
              className="h-8 w-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Hide / Show KPI Widgets Toggle Pill — rendered ONLY on pages that have KPI widgets */}
            {(() => {
              const tabHasKpiWidgets = [
                'weddings',
                'contacts',
                'setup_templates',
                'live_control',
                'ceremonies',
                'households',
                'theme_design',
                'rooms',
                'pickups',
                'retention',
              ].includes(currentSubTab);
              if (!tabHasKpiWidgets) return null;
              const widgetTooltipLabel = showKpiWidgets ? 'Hide Widgets' : 'Show Widgets';
              return (
                <button
                  type="button"
                  onClick={toggleKpiWidgets}
                  aria-pressed={showKpiWidgets}
                  data-tahoe-tooltip={widgetTooltipLabel}
                  aria-label={widgetTooltipLabel}
                  className={`h-8 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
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
              );
            })()}
          </div>
          )}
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
                  {liveToastNotice.actionLabel && liveToastNotice.targetTab && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = liveToastNotice.targetTab!;
                        setLiveToastNotice(null);
                        navigateSubTab(target);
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
                            ? 'Create your first client wedding to configure ceremonies, stationery, rooms, and guest invites—or explore the pre-sale Udaipur demo sandbox.'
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
                        {isAgencySuperAdmin && demoWedding && (
                          <button
                            type="button"
                            onClick={() => selectWeddingContext(String(demoWedding._id))}
                            className="h-9 px-4 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            Launch Demo Sandbox ({demoWedding.venueCity || 'Udaipur'})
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
                      timeScope={timeScope}
                      isDarkMode={isDarkMode}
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
                demoWedding={demoWedding}
                activeWeddingId={activeWeddingId}
                demoVisibility={demoVisibility}
                tonePacks={tonePacks}
                host={host}
                showKpiWidgets={showKpiWidgets}
                launchpad={launchpad}
                onSelectWedding={(id) => {
                  selectWeddingContext(id);
                  navigateSubTab('dashboard');
                }}
                onWeddingCreated={async (created) => {
                  selectWeddingContext(String(created._id), created);
                  await loadPortfolio(String(created._id));
                  navigateSubTab('wedding_setup');
                }}
                onOpenDemoWorkspace={(dw) => {
                  setDemoWedding(dw);
                  selectWeddingContext(String(dw._id), dw);
                  navigateSubTab('dashboard');
                }}
                onRefresh={async () => {
                  await loadPortfolio();
                  if (activeWeddingId) await loadActiveWeddingDetails(activeWeddingId);
                }}
                onNavigateSubTab={navigateSubTab}
              />
            )}

            {currentSubTab === 'team_hosts' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={isSetupReadOnly}>
                <WeddingTeamHostsPanel
                  wedding={activeWedding}
                  plannerUser={plannerUser}
                  isAgencySuperAdmin={isAgencySuperAdmin}
                  isLeadPlanner={isLeadPlannerOnActiveWedding}
                  isSetupReadOnly={isSetupReadOnly}
                  onRequestLeadControl={() => setEditReqModalOpen(true)}
                  onRefresh={async () => {
                    await loadPortfolio();
                    if (activeWeddingId) await loadActiveWeddingDetails(activeWeddingId);
                  }}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'setup_templates' && (
              <WeddingTemplatesView
                embedded
                externalShowKpiWidgets={showKpiWidgets}
                isDarkMode={isDarkMode}
                onNavigateWeddingSubTab={navigateSubTab}
                onSelectForBroadcast={(tplBody) => {
                  if (onNavigateToBroadcast) {
                    onNavigateToBroadcast(tplBody);
                  } else {
                    navigateSubTab('live_control');
                  }
                }}
              />
            )}

            {currentSubTab === 'live_control' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={currentWeddingAccess === 'view'}>
                <WeddingLiveControlView
                  wedding={activeWedding}
                  ceremonies={ceremonies}
                  households={households}
                  rooms={rooms}
                  batches={batches}
                  groups={groups}
                  catering={catering}
                  showKpiWidgets={showKpiWidgets}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                  onNavigateSubTab={navigateSubTab}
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
                  showKpiWidgets={showKpiWidgets}
                  isReadOnly={currentWeddingAccess === 'view'}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'contacts' && (
              <WeddingContactsView
                activeWedding={activeWedding}
                showKpiWidgets={showKpiWidgets}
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
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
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
                  showKpiWidgets={showKpiWidgets}
                  onPublished={async () => {
                    await Promise.all([loadPortfolio(), loadActiveWeddingDetails(activeWeddingId)]);
                  }}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'wedding_setup' && activeWedding && (
              <WeddingReadOnlyGuard
                isReadOnly={isSetupReadOnly}
                className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-28 lg:pb-6"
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
                  crewPasses={crewPasses}
                  showKpiWidgets={showKpiWidgets}
                  isReadOnly={currentWeddingAccess === 'view'}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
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
                  crewPasses={crewPasses}
                  showKpiWidgets={showKpiWidgets}
                  isReadOnly={currentWeddingAccess === 'view'}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab === 'retention' && activeWedding && (
              <WeddingReadOnlyGuard isReadOnly={currentWeddingAccess === 'view'}>
                <WeddingRetentionArchiveView
                  wedding={activeWedding}
                  ceremonies={ceremonies}
                  showKpiWidgets={showKpiWidgets}
                  isReadOnly={currentWeddingAccess === 'view'}
                  onRefresh={() => loadActiveWeddingDetails(activeWeddingId)}
                />
              </WeddingReadOnlyGuard>
            )}

            {currentSubTab !== 'dashboard' &&
              currentSubTab !== 'weddings' &&
              currentSubTab !== 'setup_templates' &&
              currentSubTab !== 'contacts' &&
              !activeWedding && (
              <div className="flex-1 flex items-center justify-center">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.11] bg-white/95 dark:bg-[#14151a] p-6 text-center space-y-3 max-w-sm shadow-2xs">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    No Active Wedding Selected
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Open the Weddings &amp; Demo Hub to select or create a wedding workspace
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateSubTab('weddings')}
                    className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Weddings Hub
                  </button>
                </div>
              </div>
            )}
              </div>
            )}
          </div>
        </div>

        {/* Central Share Links Drawer (Guest QR, Host Portal, Crew Passes + PIN Reset, .ics Calendar) */}
        <WeddingShareLinksDrawer
          isOpen={shareLinksOpen}
          onClose={() => setShareLinksOpen(false)}
          wedding={activeWedding}
          host={host}
          crewPasses={crewPasses}
          onRefresh={() => {
            if (activeWeddingId) loadActiveWeddingDetails(activeWeddingId);
          }}
        />
      </MotionConfig>
    </div>
  );
};
