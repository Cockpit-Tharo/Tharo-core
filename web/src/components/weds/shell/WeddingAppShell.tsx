'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { TabType } from '@/types';
import { IndustryVerticalId } from '@/config/verticals/types';
import '@/styles/tharo-platform.css';
import { useMobileKeyboardViewport } from '@/hooks/useMobileKeyboardViewport';
import { usePlatformStatus } from '@/hooks/usePlatformStatus';
import { PlatformMaintenanceScreen, PlatformStatusBanner } from '@/components/layout/PlatformStatusBanner';
import { MobilePullToRefresh } from '@/components/layout/MobilePullToRefresh';
import { WeddingNotificationDrawer } from './WeddingNotificationDrawer';
import {
  WeddingIssueNotificationPopup,
  type WeddingIssueAlertCardItem,
} from './WeddingIssueNotificationPopup';
import { WeddingWhatsAppSideDrawer } from './WeddingWhatsAppSideDrawer';
import { WeddingGuestIssuesPanel } from '@/components/weds/planner/WeddingGuestIssuesPanel';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { resolveWeddingPageGuidance } from './weddingPageGuidance';
import { useWeddingFrictionDetector } from './useWeddingFrictionDetector';
import type { PageGuideEntry } from '@/components/suggestions/pageGuidanceCatalog';
import type { SuggestionNavigationTarget } from '@/components/suggestions/NextStepPopup';
import type { SuggestionItem } from '@/components/suggestions/useSuggestionsEngine';
import { weddingApiFetch, WeddingApiError } from '@/weds/lib/apiClient';
import { isWeddingSubdomainHost } from '@/weds/lib/routing';
import { WeddingPlannerHubView } from '@/components/weds/planner/WeddingPlannerHubView';
import { WeddingActiveBundleProvider } from '@/components/weds/planner/weddingTopBarShared';
import {
  WeddingWhatsAppChatsView,
  WeddingTemplatesView,
  WeddingBroadcastView,
  WeddingConnectorsView,
  WeddingAutomationsView,
  WeddingSuggestionsView,
} from '@/components/weds/planner/WeddingTopBarViews';
import { WeddingHeader } from './WeddingHeader';
import { WeddingNavRail } from './WeddingNavRail';
import { WeddingUtilityRail, type WeddingUtilityPanelType } from './WeddingUtilityRail';
import { WeddingMobileDock, WeddingMobileProfileView } from './WeddingMobileDock';
import { WeddingAuthGate, clearWeddingLocalSessionStorage } from './WeddingAuthGate';
import {
  WeddingPersonalProfileModal,
  WeddingSettingsModal,
  type WeddingSettingsSectionId,
} from './WeddingProfileSettingsModal';
import { WeddingPipoDrawer } from './WeddingPipoDrawer';
import { WeddingEditWidgetsModal } from './WeddingEditWidgetsModal';
import { WeddingNextStepPopup } from './WeddingNextStepPopup';
import { playWeddingAlertChime, useWeddingNotifications } from './useWeddingNotifications';
import { useWeddingSuggestions } from './useWeddingSuggestions';

interface WeddingAppShellProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onSelectVertical: (vertical: IndustryVerticalId) => void;
  isWeddingHostLocked: boolean;
}

interface PlannerIdentityState {
  id?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
}

const VALID_WEDDING_TABS = new Set<TabType>([
  'wedding_os',
  'chats',
  'broadcast',
  'contacts',
  'templates',
  'automation',
  'connectors',
  'suggestions',
  'profile',
]);

const MOBILE_WA_SWIPE_ORDER: TabType[] = ['chats', 'broadcast', 'contacts', 'templates'];
const MOBILE_DOCK_SWIPE_ORDER: TabType[] = ['automation', 'connectors', 'suggestions', 'profile'];

function normalizeLegacyWeddingSubTab(raw: string): { tab?: TabType; subTab: string } {
  const s = (raw || '').trim();
  if (s === 'live_control') return { subTab: 'ceremonies' };
  if (s === 'retention' || s === 'retention_archive') return { subTab: 'dashboard' };
  if (s === 'setup_templates') return { tab: 'templates', subTab: 'dashboard' };
  if (s === 'contacts') return { tab: 'contacts', subTab: 'dashboard' };
  if (s === 'triage' || s === 'chats') return { tab: 'chats', subTab: 'dashboard' };
  if (s === 'automate' || s === 'automation') return { tab: 'automation', subTab: 'dashboard' };
  return { subTab: s || 'dashboard' };
}

function syncWeddingUrlAndStorage(
  tab: TabType,
  subTab: string,
  weddingSlug: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('tharo_active_vertical', 'wedding_os');
    window.localStorage.setItem('tharo_active_tab', tab);
    if (subTab) {
      window.localStorage.setItem('tharo_wedding_subtab', subTab);
    }

    const cleanUrl = new URL(window.location.href);
    if (isWeddingSubdomainHost(window.location.host)) {
      cleanUrl.pathname = weddingSlug ? `/${weddingSlug}/planner` : '/';
      cleanUrl.searchParams.delete('vertical');
      if (tab && tab !== 'wedding_os') {
        cleanUrl.searchParams.set('tab', tab);
      } else {
        cleanUrl.searchParams.delete('tab');
      }
      if (tab === 'wedding_os' && subTab) {
        cleanUrl.searchParams.set('subtab', subTab);
      } else {
        cleanUrl.searchParams.delete('subtab');
      }
      cleanUrl.searchParams.delete('wedding');
    } else {
      cleanUrl.searchParams.set('vertical', 'wedding_os');
      cleanUrl.searchParams.set('tab', tab);
      if (tab === 'wedding_os' && subTab) {
        cleanUrl.searchParams.set('subtab', subTab);
      } else {
        cleanUrl.searchParams.delete('subtab');
      }
      if (weddingSlug) {
        cleanUrl.searchParams.set('wedding', weddingSlug);
      } else {
        cleanUrl.searchParams.delete('wedding');
      }
    }
    window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}`);
  } catch {
    // Non-fatal in private browsing / restricted history contexts
  }
}

export const WeddingAppShell: React.FC<WeddingAppShellProps> = ({
  isDarkMode,
  onToggleDarkMode,
  onSelectVertical,
  isWeddingHostLocked,
}) => {
  useMobileKeyboardViewport();
  const platformStatus = usePlatformStatus('wedding_os');

  const [activeTab, setActiveTab] = useState<TabType>('wedding_os');
  const [weddingSubTab, setWeddingSubTab] = useState<string>('dashboard');
  const [activeWeddingSlug, setActiveWeddingSlug] = useState<string | null>(null);
  const [activeWeddingId, setActiveWeddingId] = useState<string | null>(null);
  const [activeWeddingTitle, setActiveWeddingTitle] = useState<string | null>(null);
  const [activeWeddingIsViewOnly, setActiveWeddingIsViewOnly] = useState<boolean>(false);
  const [tabSlideDir, setTabSlideDir] = useState<number>(0);

  const [plannerIdentity, setPlannerIdentity] = useState<PlannerIdentityState | null>(null);
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [agencyName, setAgencyName] = useState<string>('Wedding Studio');
  const [authStatus, setAuthStatus] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
  const [authErrorMessage, setAuthErrorMessage] = useState<string | null>(null);

  const [navHistory, setNavHistory] = useState<Array<{ tab: TabType; subTab: string; slug: string | null }>>([]);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [activeUtilityPanel, setActiveUtilityPanel] = useState<WeddingUtilityPanelType>(null);
  const [isPipoOpen, setIsPipoOpen] = useState(false);
  const [isWhatsAppDrawerOpen, setIsWhatsAppDrawerOpen] = useState(false);
  const [isIssuesOpen, setIsIssuesOpen] = useState(false);
  const [openIssuesCount, setOpenIssuesCount] = useState(0);
  const [issuesContext, setIssuesContext] = useState<{
    householdId?: string | null;
    roomId?: string | null;
    pickupBatchId?: string | null;
  }>({});
  const [highlightedIssueId, setHighlightedIssueId] = useState<string | null>(null);
  const [issuesOpenCreateForm, setIssuesOpenCreateForm] = useState(false);
  const [issueAlerts, setIssueAlerts] = useState<WeddingIssueAlertCardItem[]>([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<WeddingSettingsSectionId | null>('agency');
  const [settingsInitialAnchorId, setSettingsInitialAnchorId] = useState<string | null>(null);
  const [settingsSearchFocus, setSettingsSearchFocus] = useState(false);
  const [isEditWidgetsOpen, setIsEditWidgetsOpen] = useState(false);
  const [weddingBroadcastDraftBody, setWeddingBroadcastDraftBody] = useState<string | null>(null);
  const [isMobileChatThreadOpen, setIsMobileChatThreadOpen] = useState(false);
  const [isNextStepDismissed, setIsNextStepDismissed] = useState(false);
  const [suggestionOrigin, setSuggestionOrigin] = useState<{
    tab: TabType;
    subTab: string;
  } | null>(null);

  const activeTabRef = useRef<TabType>(activeTab);
  const weddingSubTabRef = useRef<string>(weddingSubTab);
  const activeWeddingSlugRef = useRef<string | null>(activeWeddingSlug);
  const modalHistoryPushedRef = useRef<boolean>(false);
  const swipeGestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
  } | null>(null);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    weddingSubTabRef.current = weddingSubTab;
  }, [weddingSubTab]);

  useEffect(() => {
    activeWeddingSlugRef.current = activeWeddingSlug;
  }, [activeWeddingSlug]);

  // Initial URL & localStorage hydration
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const urlWeddingSlugParam = params.get('wedding');
      const pathnamePlannerMatch = window.location.pathname.match(
        /^\/(?:weds\/)?([^/]+)\/planner(?:-live)?$/i
      );
      const resolvedUrlWeddingSlug =
        (urlWeddingSlugParam || pathnamePlannerMatch?.[1] || '').trim().toLowerCase() || null;

      if (!resolvedUrlWeddingSlug) {
        try {
          window.localStorage.removeItem('tharo_wedding_active_id');
          window.dispatchEvent(new Event('tharo:wedding-active-changed'));
        } catch {}
      }

      const rawUrlTab = params.get('tab');
      const storedTab = window.localStorage.getItem('tharo_active_tab');
      let effectiveTab: TabType = 'wedding_os';
      if (rawUrlTab && VALID_WEDDING_TABS.has(rawUrlTab as TabType)) {
        effectiveTab = rawUrlTab as TabType;
      } else if (storedTab && VALID_WEDDING_TABS.has(storedTab as TabType)) {
        effectiveTab = storedTab as TabType;
      }

      if (
        !resolvedUrlWeddingSlug &&
        effectiveTab !== 'wedding_os' &&
        effectiveTab !== 'chats' &&
        effectiveTab !== 'connectors' &&
        effectiveTab !== 'suggestions' &&
        effectiveTab !== 'contacts'
      ) {
        effectiveTab = 'wedding_os';
      }

      const rawUrlSubTab = params.get('subtab');
      const storedSubTab = window.localStorage.getItem('tharo_wedding_subtab');
      let effectiveSubTab = 'dashboard';
      if (rawUrlSubTab) {
        const normalized = normalizeLegacyWeddingSubTab(rawUrlSubTab);
        effectiveSubTab = normalized.subTab;
        if (normalized.tab && !rawUrlTab) effectiveTab = normalized.tab;
      } else if (storedSubTab) {
        const normalized = normalizeLegacyWeddingSubTab(storedSubTab);
        effectiveSubTab = normalized.subTab;
        if (normalized.tab && !rawUrlTab) effectiveTab = normalized.tab;
      }

      if (
        !resolvedUrlWeddingSlug &&
        effectiveSubTab !== 'dashboard' &&
        effectiveSubTab !== 'weddings' &&
        effectiveSubTab !== 'contacts'
      ) {
        effectiveSubTab = 'dashboard';
      }

      activeTabRef.current = effectiveTab;
      weddingSubTabRef.current = effectiveSubTab;
      activeWeddingSlugRef.current = resolvedUrlWeddingSlug;

      queueMicrotask(() => {
        setActiveWeddingSlug(resolvedUrlWeddingSlug);
        setActiveTab(effectiveTab);
        setWeddingSubTab(effectiveSubTab);
      });

      syncWeddingUrlAndStorage(effectiveTab, effectiveSubTab, resolvedUrlWeddingSlug);
    } catch {
      // Safe fallback
    }
  }, []);

  // Hydrate Planner identity, agency metadata & shell-level auth gate via isolated Wedding endpoint
  const hydrateIdentity = useCallback(async (isCancelled?: () => boolean) => {
    try {
      const agencyRes = await weddingApiFetch<{ agency?: any; user?: any }>('/planner/agency');
      if (isCancelled?.()) return;

      const user = agencyRes?.user || null;
      if (user) {
        const uid = user._id ? String(user._id) : user.id ? String(user.id) : null;
        setPlannerIdentity({
          id: uid,
          name: user.name || null,
          email: user.email || null,
          role: user.agencyRole || user.role || null,
        });
        if (uid) {
          try {
            window.localStorage.setItem('tharo_wedding_user_id', uid);
          } catch {}
        }
      }
      if (agencyRes?.agency) {
        const ag = agencyRes.agency;
        if (ag._id) setAgencyId(String(ag._id));
        const cleanName = String(ag.name || 'Wedding Studio').replace(' — Dev Studio', '').trim();
        setAgencyName(cleanName || 'Wedding Studio');
        try {
          window.localStorage.setItem('tharo_wedding_agency_name', cleanName || 'Wedding Studio');
        } catch {}
      }
      setAuthErrorMessage(null);
      setAuthStatus('authenticated');
    } catch (err) {
      if (isCancelled?.()) return;
      if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
        clearWeddingLocalSessionStorage();
        setPlannerIdentity(null);
        setAgencyId(null);
        setAgencyName('Wedding Studio');
        setAuthErrorMessage(
          err.code === 'PLANNER_INACTIVE' || err.code === 'ACCOUNT_INACTIVE'
            ? 'Your Event Planner Studio account is currently inactive. Contact your Agency Founder.'
            : null
        );
        setAuthStatus('unauthenticated');
      } else {
        setAuthErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to reach Event Planner Studio right now.'
        );
        setAuthStatus('unauthenticated');
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void hydrateIdentity(() => cancelled);

    const onAgencyUpdated = (ev: Event) => {
      const detailName = (ev as CustomEvent<{ name?: string }>)?.detail?.name;
      if (detailName && detailName.trim()) {
        setAgencyName(detailName.trim());
        return;
      }
      try {
        const stored = (window.localStorage.getItem('tharo_wedding_agency_name') || '').trim();
        if (stored) setAgencyName(stored);
      } catch {}
    };
    const onSessionUpdated = () => {
      void hydrateIdentity(() => cancelled);
    };
    const onAuthRequired = () => {
      clearWeddingLocalSessionStorage();
      setPlannerIdentity(null);
      setAgencyId(null);
      setAgencyName('Wedding Studio');
      setAuthStatus('unauthenticated');
    };
    const onActiveWeddingChanged = () => {
      try {
        const wid = window.localStorage.getItem('tharo_wedding_active_id');
        setActiveWeddingId(wid || null);
      } catch {}
    };

    window.addEventListener('tharo:wedding-agency-updated', onAgencyUpdated);
    window.addEventListener('tharo:wedding-session-updated', onSessionUpdated);
    window.addEventListener('tharo:wedding-auth-required', onAuthRequired);
    window.addEventListener('tharo:wedding-active-changed', onActiveWeddingChanged);
    return () => {
      cancelled = true;
      window.removeEventListener('tharo:wedding-agency-updated', onAgencyUpdated);
      window.removeEventListener('tharo:wedding-session-updated', onSessionUpdated);
      window.removeEventListener('tharo:wedding-auth-required', onAuthRequired);
      window.removeEventListener('tharo:wedding-active-changed', onActiveWeddingChanged);
    };
  }, [hydrateIdentity]);

  // Push browser history state on mobile modal open
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isAnyModalOpen =
      isProfileOpen || isSettingsOpen || isWorkspaceOpen || isNotificationOpen || isEditWidgetsOpen;
    if (isAnyModalOpen && !modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = true;
      try {
        window.history.pushState({ wedModal: true }, '');
      } catch {}
    } else if (!isAnyModalOpen) {
      modalHistoryPushedRef.current = false;
    }
  }, [isProfileOpen, isSettingsOpen, isWorkspaceOpen, isNotificationOpen, isEditWidgetsOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      if (isSettingsOpen || isProfileOpen || isWorkspaceOpen || isNotificationOpen || isEditWidgetsOpen) {
        modalHistoryPushedRef.current = false;
        setIsSettingsOpen(false);
        setIsProfileOpen(false);
        setIsWorkspaceOpen(false);
        setIsNotificationOpen(false);
        setIsEditWidgetsOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isSettingsOpen, isProfileOpen, isWorkspaceOpen, isNotificationOpen, isEditWidgetsOpen]);

  const handleNavigateTab = useCallback((newTab: TabType, slideDir = 0) => {
    const prevTab = activeTabRef.current;
    const prevSubTab = weddingSubTabRef.current;
    const prevSlug = activeWeddingSlugRef.current;

    if (prevTab !== newTab) {
      setNavHistory((prev) => [...prev.slice(-19), { tab: prevTab, subTab: prevSubTab, slug: prevSlug }]);
    }

    if (newTab === 'suggestions' && prevTab !== 'suggestions') {
      setSuggestionOrigin({ tab: prevTab, subTab: prevSubTab });
    }
    if (newTab === 'chats') {
      setIsWhatsAppDrawerOpen(false);
    }
    if (newTab !== 'chats') {
      setIsMobileChatThreadOpen(false);
    }

    setTabSlideDir(slideDir);
    activeTabRef.current = newTab;
    setActiveTab(newTab);
    setActiveUtilityPanel(null);
    setIsWorkspaceOpen(false);
    setIsNextStepDismissed(false);

    syncWeddingUrlAndStorage(newTab, prevSubTab, prevSlug);
  }, []);

  const handleNavigateWeddingSubTab = useCallback((rawSubTab: string) => {
    const normalized = normalizeLegacyWeddingSubTab(rawSubTab);
    if (normalized.tab) {
      handleNavigateTab(normalized.tab);
      return;
    }
    const newSubTab = normalized.subTab;
    const prevTab = activeTabRef.current;
    const prevSubTab = weddingSubTabRef.current;
    const prevSlug = activeWeddingSlugRef.current;

    if (prevTab !== 'wedding_os' || prevSubTab !== newSubTab) {
      setNavHistory((prev) => [...prev.slice(-19), { tab: prevTab, subTab: prevSubTab, slug: prevSlug }]);
    }

    activeTabRef.current = 'wedding_os';
    weddingSubTabRef.current = newSubTab;
    setTabSlideDir(0);
    setActiveTab('wedding_os');
    setWeddingSubTab(newSubTab);
    setIsWorkspaceOpen(false);
    setActiveUtilityPanel(null);
    setIsNextStepDismissed(false);

    syncWeddingUrlAndStorage('wedding_os', newSubTab, prevSlug);
  }, [handleNavigateTab]);

  const handleSelectWeddingSlug = useCallback((nextSlug: string | null) => {
    const normalized = nextSlug ? nextSlug.trim().toLowerCase() : null;
    if (activeWeddingSlugRef.current === normalized) return;

    activeWeddingSlugRef.current = normalized;
    setActiveWeddingSlug(normalized);

    const curTab = activeTabRef.current;
    const curSubTab = weddingSubTabRef.current;

    if (!normalized) {
      setActiveWeddingId(null);
      setActiveWeddingTitle(null);
      setActiveWeddingIsViewOnly(false);
      try {
        window.localStorage.removeItem('tharo_wedding_active_id');
        window.dispatchEvent(new Event('tharo:wedding-active-changed'));
      } catch {}
      const keepOverviewTab =
        curSubTab === 'dashboard' || curSubTab === 'weddings' || curSubTab === 'contacts'
          ? curSubTab
          : 'dashboard';
      if (keepOverviewTab !== curSubTab) {
        weddingSubTabRef.current = keepOverviewTab;
        setWeddingSubTab(keepOverviewTab);
      }
      const nextTab =
        curTab === 'chats' ||
        curTab === 'connectors' ||
        curTab === 'contacts' ||
        curTab === 'suggestions'
          ? curTab
          : 'wedding_os';
      if (nextTab !== curTab) {
        activeTabRef.current = nextTab;
        setActiveTab(nextTab);
      }
      syncWeddingUrlAndStorage(nextTab, keepOverviewTab, null);
    } else {
      syncWeddingUrlAndStorage(curTab, curSubTab, normalized);
    }
  }, []);

  const handleActiveWeddingLifecycleResolved = useCallback((resolvedWedding: any | null) => {
    if (!resolvedWedding?._id) {
      setActiveWeddingId(null);
      setActiveWeddingTitle(null);
      setActiveWeddingIsViewOnly(false);
      return;
    }
    setActiveWeddingId(String(resolvedWedding._id));
    setActiveWeddingTitle(resolvedWedding.title ? String(resolvedWedding.title) : null);
    setActiveWeddingIsViewOnly(resolvedWedding.myAccess === 'view');
  }, []);

  const handleGoBack = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.length === 0) {
        if (activeTabRef.current !== 'wedding_os' || weddingSubTabRef.current !== 'dashboard') {
          activeTabRef.current = 'wedding_os';
          weddingSubTabRef.current = 'dashboard';
          setActiveTab('wedding_os');
          setWeddingSubTab('dashboard');
          setIsNextStepDismissed(false);
          syncWeddingUrlAndStorage('wedding_os', 'dashboard', activeWeddingSlugRef.current);
        }
        return prev;
      }
      const last = prev[prev.length - 1];
      activeTabRef.current = last.tab;
      weddingSubTabRef.current = last.subTab;
      activeWeddingSlugRef.current = last.slug;
      setActiveTab(last.tab);
      setWeddingSubTab(last.subTab);
      setActiveWeddingSlug(last.slug);
      setIsNextStepDismissed(false);
      syncWeddingUrlAndStorage(last.tab, last.subTab, last.slug);
      return prev.slice(0, -1);
    });
  }, []);

  const handleNavigateToChats = useCallback(() => handleNavigateTab('chats'), [handleNavigateTab]);
  const handleNavigateToBroadcast = useCallback(
    (tplBody?: string, opts?: { audienceFilter?: 'pending_non_opted_out' }) => {
      if (tplBody) setWeddingBroadcastDraftBody(tplBody);
      if (opts?.audienceFilter && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem('tharo_wedding_broadcast_preset', opts.audienceFilter);
          window.dispatchEvent(
            new CustomEvent('tharo:wedding-broadcast-preset', { detail: opts.audienceFilter })
          );
        } catch {}
      }
      handleNavigateTab('broadcast');
    },
    [handleNavigateTab]
  );
  const handleOpenProfile = useCallback(() => {
    setActiveUtilityPanel(null);
    setIsSettingsOpen(false);
    setIsProfileOpen(true);
  }, []);
  const handleOpenNotifications = useCallback(() => {
    setActiveUtilityPanel(null);
    setIsNotificationOpen(true);
  }, []);
  const handleOpenSettings = useCallback(
    (
      section: WeddingSettingsSectionId | null = 'agency',
      options?: { anchorId?: string | null; focusSearch?: boolean }
    ) => {
      setActiveUtilityPanel(null);
      setIsProfileOpen(false);
      setIsEditWidgetsOpen(false);
      setSettingsInitialSection(section);
      setSettingsInitialAnchorId(options?.anchorId ?? null);
      setSettingsSearchFocus(Boolean(options?.focusSearch));
      setIsSettingsOpen(true);
    },
    []
  );
  const handleOpenBilling = useCallback(() => handleOpenSettings('billing'), [handleOpenSettings]);
  const handleTogglePipo = useCallback(() => {
    setIsPipoOpen((prev) => {
      const next = !prev;
      if (next) setIsWhatsAppDrawerOpen(false);
      return next;
    });
  }, []);
  const handleClosePipo = useCallback(() => setIsPipoOpen(false), []);
  const handleToggleWhatsAppDrawer = useCallback(() => {
    if (activeTabRef.current === 'chats') {
      // Avoid duplicate live WeddingChatsView while full Chats tab is active
      setIsWhatsAppDrawerOpen(false);
      return;
    }
    setIsWhatsAppDrawerOpen((prev) => {
      const next = !prev;
      if (next) setIsPipoOpen(false);
      return next;
    });
  }, []);
  const handleCloseWhatsAppDrawer = useCallback(() => setIsWhatsAppDrawerOpen(false), []);
  const handleToggleIssues = useCallback(() => {
    setIsIssuesOpen((prev) => {
      if (prev) {
        setIssuesContext({});
        setHighlightedIssueId(null);
      }
      return !prev;
    });
  }, []);
  const handleCloseIssues = useCallback(() => {
    setIsIssuesOpen(false);
    setIssuesContext({});
    setHighlightedIssueId(null);
  }, []);
  const handleCloseWorkspace = useCallback(() => setIsWorkspaceOpen(false), []);
  const handleCloseUtilityPanel = useCallback(() => setActiveUtilityPanel(null), []);
  const handleOpenEditWidgetsFromShell = useCallback(() => {
    setActiveUtilityPanel(null);
    setIsProfileOpen(false);
    setIsSettingsOpen(false);
    setIsWorkspaceOpen(false);
    setIsEditWidgetsOpen(true);
  }, []);
  const handleOpenSettingsFromRail = useCallback(
    (section?: WeddingSettingsSectionId | null) => handleOpenSettings(section ?? 'agency'),
    [handleOpenSettings]
  );
  const handleOpenSettingsSearch = useCallback(
    () => handleOpenSettings(null, { focusSearch: true }),
    [handleOpenSettings]
  );
  const handleSelectForBroadcast = useCallback(
    (tplBody: string) => {
      setWeddingBroadcastDraftBody(tplBody);
      handleNavigateTab('broadcast');
    },
    [handleNavigateTab]
  );
  const handleNavigateStringTab = useCallback(
    (tab: string) => {
      if (VALID_WEDDING_TABS.has(tab as TabType)) {
        handleNavigateTab(tab as TabType);
      }
    },
    [handleNavigateTab]
  );

  const handleToggleUtilityPanel = useCallback((panel: Exclude<WeddingUtilityPanelType, null>) => {
    setIsEditWidgetsOpen(false);
    setIsProfileOpen(false);
    setIsSettingsOpen(false);
    setActiveUtilityPanel((prev) => (prev === panel ? null : panel));
  }, []);

  const handleExecuteSuggestionTarget = useCallback(
    (target: SuggestionNavigationTarget) => {
      if (target.externalUrl && /^https?:\/\//i.test(target.externalUrl) && typeof window !== 'undefined') {
        window.open(target.externalUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      if (target.openSettingsSection) {
        const mappedSection: WeddingSettingsSectionId =
          target.openSettingsSection === 'integrations' ? 'waba' : 'billing';
        handleOpenSettings(mappedSection);
        return;
      }
      if (target.weddingSubTab) {
        handleNavigateWeddingSubTab(target.weddingSubTab);
        return;
      }
      if (target.targetTab) {
        handleNavigateTab(target.targetTab);
      }
    },
    [handleOpenSettings, handleNavigateWeddingSubTab, handleNavigateTab]
  );

  // Wedding-scoped custom event bridges
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onWedNav = (evt: Event) => {
      const detail = (evt as CustomEvent<{ tab?: TabType; subTab?: string }>).detail;
      if (!detail) return;
      if (detail.subTab) {
        handleNavigateWeddingSubTab(detail.subTab);
      } else if (detail.tab) {
        handleNavigateTab(detail.tab);
      }
    };
    const onOpenEditWidgets = () => {
      setActiveUtilityPanel(null);
      setIsProfileOpen(false);
      setIsSettingsOpen(false);
      setIsEditWidgetsOpen(true);
    };
    const onOpenWedSettings = (evt: Event) => {
      const detail = (evt as CustomEvent<{
        section?: WeddingSettingsSectionId | null;
        anchorId?: string | null;
        focusSearch?: boolean;
      }>).detail;
      handleOpenSettings(detail?.section ?? 'agency', {
        anchorId: detail?.anchorId ?? null,
        focusSearch: Boolean(detail?.focusSearch),
      });
    };

    window.addEventListener('tharo:wedding-navigate', onWedNav);
    window.addEventListener('tharo:open-edit-widgets', onOpenEditWidgets);
    window.addEventListener('tharo:wedding-open-edit-widgets', onOpenEditWidgets);
    window.addEventListener('tharo:open-wedding-settings', onOpenWedSettings);
    return () => {
      window.removeEventListener('tharo:wedding-navigate', onWedNav);
      window.removeEventListener('tharo:open-edit-widgets', onOpenEditWidgets);
      window.removeEventListener('tharo:wedding-open-edit-widgets', onOpenEditWidgets);
      window.removeEventListener('tharo:open-wedding-settings', onOpenWedSettings);
    };
  }, [handleNavigateWeddingSubTab, handleNavigateTab, handleOpenSettings]);

  // Trigger resize re-measure when persistent WeddingPlannerHubView exits CSS `hidden`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeTab === 'wedding_os' || activeTab === 'contacts') {
      const raf = window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [activeTab]);

  const notificationManager = useWeddingNotifications();
  const suggestionsEngine = useWeddingSuggestions({
    activeTab,
    currentSubTab: weddingSubTab,
    activeWeddingId,
  });

  const handlePipoActionComplete = useCallback(() => {
    void suggestionsEngine.refreshTelemetry();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:wedding-session-updated'));
    }
  }, [suggestionsEngine]);

  // Keep top-bar open Issues badge synced for the active wedding
  useEffect(() => {
    if (!activeWeddingId) {
      setOpenIssuesCount(0);
      return;
    }
    let cancelled = false;
    const fetchCount = async () => {
      try {
        const res = await weddingApiFetch<{ issues?: Array<{ status?: string }> }>(
          `/planner/weddings/${encodeURIComponent(activeWeddingId)}/issues`
        );
        if (cancelled) return;
        const list = Array.isArray(res?.issues) ? res.issues : [];
        setOpenIssuesCount(list.filter((i) => i.status !== 'resolved').length);
      } catch {
        // Non-blocking badge sync
      }
    };
    void fetchCount();
    const onIssuesUpdated = () => {
      void fetchCount();
    };
    window.addEventListener('tharo:wedding-issues-updated', onIssuesUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('tharo:wedding-issues-updated', onIssuesUpdated);
    };
  }, [activeWeddingId]);

  // Deep-link listener: live toasts, Notification Center cards, and contextual row menus
  useEffect(() => {
    const onOpenIssues = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        weddingId?: string | null;
        issueId?: string | null;
        openCreateForm?: boolean;
        householdId?: string | null;
        roomId?: string | null;
        pickupBatchId?: string | null;
      }>)?.detail;
      if (detail?.weddingId && detail.weddingId !== activeWeddingId) {
        setActiveWeddingId(detail.weddingId);
        try {
          window.localStorage.setItem('tharo_wedding_active_id', detail.weddingId);
          window.dispatchEvent(new Event('tharo:wedding-active-changed'));
        } catch {}
      }
      setIssuesContext({
        householdId: detail?.householdId || null,
        roomId: detail?.roomId || null,
        pickupBatchId: detail?.pickupBatchId || null,
      });
      setHighlightedIssueId(detail?.issueId || null);
      setIssuesOpenCreateForm(Boolean(detail?.openCreateForm));
      setIsNotificationOpen(false);
      setIsIssuesOpen(true);
    };
    window.addEventListener('tharo:wedding-open-issues', onOpenIssues);
    return () => window.removeEventListener('tharo:wedding-open-issues', onOpenIssues);
  }, [activeWeddingId]);

  const isEffectiveWhatsAppDrawerOpen = isWhatsAppDrawerOpen && activeTab !== 'chats';
  const dockedRightPanel: 'none' | 'pipo' | 'whatsapp' = isEffectiveWhatsAppDrawerOpen
    ? 'whatsapp'
    : isPipoOpen
    ? 'pipo'
    : 'none';
  const activeRightCompanion: 'none' | 'pipo' | 'whatsapp' | 'issues' =
    isEffectiveWhatsAppDrawerOpen
      ? 'whatsapp'
      : isPipoOpen
      ? 'pipo'
      : isIssuesOpen
      ? 'issues'
      : 'none';

  const isIssuesOpenRef = useRef(isIssuesOpen);
  const dockedRightPanelRef = useRef(dockedRightPanel);
  isIssuesOpenRef.current = isIssuesOpen;
  dockedRightPanelRef.current = dockedRightPanel;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isCompanionOpen = activeRightCompanion !== 'none';
    window.dispatchEvent(
      new CustomEvent('tharo:wedding-companion-change', {
        detail: { companion: activeRightCompanion },
      })
    );
    window.dispatchEvent(
      new CustomEvent('tharo-pipo-state-change', {
        detail: { isOpen: isCompanionOpen },
      })
    );
  }, [activeRightCompanion]);

  // If a floating Add/Edit/View inspector opens while Issues is floating beside Pipo/WhatsApp,
  // close floating Issues cleanly so two floating cards never collide over the workspace.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFloatingInspectorOpened = () => {
      if (isIssuesOpenRef.current && dockedRightPanelRef.current !== 'none') {
        handleCloseIssues();
      }
    };
    window.addEventListener('tharo:wedding-floating-inspector-opened', onFloatingInspectorOpened);
    return () =>
      window.removeEventListener('tharo:wedding-floating-inspector-opened', onFloatingInspectorOpened);
  }, [handleCloseIssues]);

  // Live Guest Issue popups (transient card + optional sound; NEVER stored in Notification Center)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const enqueueIssuePopup = (detail: any) => {
      if (!detail || !detail.title) return;
      const alertId = String(
        detail.id || `wed_issue_pop_${Date.now()}_${Math.floor(Math.random() * 1000)}`
      );
      const priority: WeddingIssueAlertCardItem['priority'] =
        detail.priority === 'urgent' ? 'urgent' : detail.priority === 'high' ? 'high' : 'normal';
      const item: WeddingIssueAlertCardItem = {
        id: alertId,
        issueId: detail.issueId ? String(detail.issueId) : undefined,
        weddingId: detail.weddingId ? String(detail.weddingId) : undefined,
        familyName: detail.familyName ? String(detail.familyName) : undefined,
        title: String(detail.title),
        body: String(detail.body || ''),
        priority,
        createdAt: Date.now(),
      };
      setIssueAlerts((prev) => {
        const filtered = prev.filter(
          (existing) =>
            existing.id !== item.id && (!item.issueId || existing.issueId !== item.issueId)
        );
        return [item, ...filtered].slice(0, 6);
      });

      try {
        if (window.localStorage.getItem('tharo_notification_sound') !== 'false') {
          playWeddingAlertChime();
        }
        if (
          'Notification' in window &&
          Notification.permission === 'granted' &&
          window.localStorage.getItem('tharo_notification_push_paused') !== 'true'
        ) {
          const banner = new Notification(item.title, {
            body: item.familyName ? `${item.familyName} · ${item.body}` : item.body,
            icon: '/favicon.ico',
            tag: item.id,
          });
          banner.onclick = () => {
            window.focus();
            window.dispatchEvent(
              new CustomEvent('tharo:wedding-open-issues', {
                detail: { weddingId: item.weddingId || null, issueId: item.issueId || null },
              })
            );
            banner.close();
          };
        }
      } catch {
        // Ignore blocked audio/notification contexts
      }
    };

    const onIssueAlert = (ev: Event) => {
      enqueueIssuePopup((ev as CustomEvent<any>)?.detail);
    };
    const onLegacyNotifForIssue = (ev: Event) => {
      const detail = (ev as CustomEvent<any>)?.detail;
      if (detail && (detail.type === 'issue' || detail.actionSubTab === 'issues' || detail.issueId)) {
        enqueueIssuePopup(detail);
      }
    };
    window.addEventListener('tharo:wedding-issue-alert', onIssueAlert);
    window.addEventListener('tharo:wedding-notification', onLegacyNotifForIssue);
    return () => {
      window.removeEventListener('tharo:wedding-issue-alert', onIssueAlert);
      window.removeEventListener('tharo:wedding-notification', onLegacyNotifForIssue);
    };
  }, []);

  const isGuideOverlayBlocked =
    isSettingsOpen ||
    isProfileOpen ||
    isNotificationOpen ||
    isEditWidgetsOpen ||
    isPipoOpen ||
    isIssuesOpen ||
    isEffectiveWhatsAppDrawerOpen;

  const { frictionSignal, clearFrictionSignal } = useWeddingFrictionDetector({
    scopeKey: `${agencyId || 'wedding_studio'}:${activeWeddingId || 'default'}`,
    activeTab,
    currentSubTab: weddingSubTab,
    isBlocked: isGuideOverlayBlocked,
    engine: suggestionsEngine,
  });

  const originPageGuide: PageGuideEntry | undefined = useMemo(() => {
    if (!suggestionOrigin) return undefined;
    return resolveWeddingPageGuidance({
      activeTab: suggestionOrigin.tab,
      currentSubTab: suggestionOrigin.subTab,
    });
  }, [suggestionOrigin]);

  const handleDismissPopup = useCallback(
    (dismissedItem: SuggestionItem) => {
      setIsNextStepDismissed(true);
      suggestionsEngine.dismissSuggestion(dismissedItem.id);
      suggestionsEngine.suppressPopup();
      notificationManager.pushNotification(
        {
          type: 'system',
          sourceApp: 'suggestions',
          title: dismissedItem.title,
          body: dismissedItem.description,
          actionTab: dismissedItem.targetTab,
          actionSubTab: dismissedItem.weddingSubTab,
          suggestionId: dismissedItem.id,
          persist: true,
          priority: dismissedItem.phase === 'urgent' ? 'high' : 'normal',
        },
        { silent: true }
      );
    },
    [suggestionsEngine, notificationManager]
  );

  const handlePullRefresh = useCallback(async () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:wedding-pull-refresh'));
    }
    await suggestionsEngine.refreshTelemetry();
  }, [suggestionsEngine]);

  const plannerInitials = useMemo(() => {
    const label = (plannerIdentity?.name || agencyName || 'Wedding Planner').trim();
    const parts = label.split(/\s+/).filter(Boolean).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() || '').join('') || 'WP';
  }, [plannerIdentity?.name, agencyName]);

  if (
    platformStatus?.downtime?.active &&
    platformStatus.downtime.mode === 'maintenance' &&
    !platformStatus.bypassed
  ) {
    return <PlatformMaintenanceScreen status={platformStatus} />;
  }

  if (authStatus === 'checking') {
    return (
      <div
        id="wedding-shell-root"
        data-wedding-os-shell="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className={`flex h-[100dvh] w-full items-center justify-center ${
          isDarkMode ? 'dark bg-[#0a0a0c] text-zinc-200' : 'bg-[#f8fafc] text-slate-700'
        } font-sans antialiased`}
      >
        <div className="flex flex-col items-center gap-2.5 text-center px-4">
          <div className="w-7 h-7 rounded-full border-2 border-teal-600/25 border-t-teal-600 animate-spin" />
          <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Checking Event Planner session...
          </div>
        </div>
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return (
      <WeddingAuthGate
        isDarkMode={isDarkMode}
        initialError={authErrorMessage}
        onAuthenticated={() => {
          setAuthStatus('checking');
          setAuthErrorMessage(null);
          void hydrateIdentity();
        }}
      />
    );
  }

  const canGoBackMobile =
    navHistory.length > 0 || activeTab !== 'wedding_os' || weddingSubTab !== 'dashboard';

  return (
    <WeddingActiveBundleProvider>
      <div
        id="wedding-shell-root"
        data-wedding-os-shell="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className={`salon-app-viewport-root flex h-[calc(100dvh-var(--keyboard-inset,0px))] w-full overflow-hidden ${
          isDarkMode ? 'dark bg-[#0a0a0c] text-zinc-100' : 'bg-[#f8fafc] text-slate-900'
        } font-sans antialiased transition-colors duration-150 relative`}
      >
        <TahoeDelegatedTooltips />

        <MobilePullToRefresh activeVertical="wedding_os" onRefresh={handlePullRefresh} />

        {/* Ambient Mesh & Micro-Dot Canvas */}
        <div
          className="canvas-ambient-aurora pointer-events-none fixed inset-0 z-0 overflow-hidden"
          aria-hidden="true"
        >
          <div className="absolute -top-36 -left-20 w-[640px] h-[380px] rounded-full bg-emerald-500/5 dark:bg-emerald-500/6 blur-[130px] pointer-events-none transform-gpu" />
          <div className="absolute -bottom-36 -right-20 w-[640px] h-[380px] rounded-full bg-amber-500/4 dark:bg-amber-500/4 blur-[130px] pointer-events-none transform-gpu" />
          <div className="absolute inset-0 canvas-dot-grid pointer-events-none opacity-90" />
        </div>

        {/* Far-Left Utility Rail */}
        <WeddingUtilityRail
          isDarkMode={isDarkMode}
          onToggleDarkMode={onToggleDarkMode}
          activePanel={activeUtilityPanel}
          onTogglePanel={handleToggleUtilityPanel}
          onClosePanel={handleCloseUtilityPanel}
          onOpenEditWidgets={handleOpenEditWidgetsFromShell}
          isEditWidgetsOpen={isEditWidgetsOpen}
          canGoBack={navHistory.length > 0}
          onGoBack={handleGoBack}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettingsFromRail}
          onOpenSettingsSearch={handleOpenSettingsSearch}
          onSelectVertical={onSelectVertical}
          isWeddingHostLocked={isWeddingHostLocked}
          weddingHasActiveSlug={Boolean(activeWeddingSlug)}
          plannerIdentity={plannerIdentity}
          agencyName={agencyName}
        />

        {/* Wedding Navigation Sidebar & Mobile Drawer */}
        <WeddingNavRail
          isDarkMode={isDarkMode}
          activeTab={activeTab}
          onTabChange={handleNavigateTab}
          weddingSubTab={weddingSubTab}
          onWeddingSubTabChange={handleNavigateWeddingSubTab}
          weddingHasActiveSlug={Boolean(activeWeddingSlug)}
          isWeddingHostLocked={isWeddingHostLocked}
          isMobileOpen={isWorkspaceOpen}
          onCloseMobile={handleCloseWorkspace}
          onOpenEditWidgets={handleOpenEditWidgetsFromShell}
          plannerLabel={plannerIdentity?.name || agencyName}
          agencyName={agencyName}
        />

        {/* Center Main Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative z-10">
          <WeddingHeader
            activeTab={activeTab}
            onTabChange={handleNavigateTab}
            setIsWorkspaceOpen={setIsWorkspaceOpen}
            onToggleDarkMode={onToggleDarkMode}
            isDarkMode={isDarkMode}
            onOpenNotifications={handleOpenNotifications}
            unreadNotificationCount={notificationManager.unreadCount}
            onOpenProfile={handleOpenProfile}
            onOpenSettings={handleOpenSettings}
            onOpenBilling={handleOpenBilling}
            isNotificationOpen={isNotificationOpen}
            isPipoOpen={isPipoOpen}
            onTogglePipo={handleTogglePipo}
            isWhatsAppDrawerOpen={isEffectiveWhatsAppDrawerOpen}
            onToggleWhatsAppDrawer={handleToggleWhatsAppDrawer}
            isIssuesOpen={isIssuesOpen}
            openIssuesCount={openIssuesCount}
            onToggleIssues={handleToggleIssues}
            onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
            weddingHasActiveSlug={Boolean(activeWeddingSlug)}
            canGoBack={canGoBackMobile}
            onGoBack={handleGoBack}
          />

          <PlatformStatusBanner status={platformStatus} />

          <div className="flex-1 flex min-h-0 overflow-hidden relative">
            <main
              id="tharo-bento-viewport"
              data-pipo-open={activeRightCompanion !== 'none' ? 'true' : 'false'}
              data-right-companion={activeRightCompanion}
              onTouchStart={(e) => {
                if (typeof window === 'undefined' || window.innerWidth >= 1024 || e.touches.length !== 1) {
                  swipeGestureRef.current = null;
                  return;
                }
                const overlayOpen =
                  isSettingsOpen ||
                  isProfileOpen ||
                  isNotificationOpen ||
                  isEditWidgetsOpen ||
                  isWorkspaceOpen ||
                  isPipoOpen ||
                  isIssuesOpen ||
                  isEffectiveWhatsAppDrawerOpen ||
                  activeUtilityPanel !== null;
                const insideChatThread =
                  activeTab === 'chats' &&
                  Boolean(
                    (e.target as HTMLElement | null)?.closest(
                      '[data-chat-thread-open="true"], [data-wedding-chat-thread="true"]'
                    )
                  );
                const insideHorizontalScroll = Boolean(
                  (e.target as HTMLElement | null)?.closest('[data-no-swipe="true"], table, .overflow-x-auto')
                );
                if (overlayOpen || insideChatThread || insideHorizontalScroll) {
                  swipeGestureRef.current = null;
                  return;
                }
                const t = e.touches[0];
                swipeGestureRef.current = {
                  startX: t.clientX,
                  startY: t.clientY,
                  startTime: Date.now(),
                };
              }}
              onTouchEnd={(e) => {
                const start = swipeGestureRef.current;
                swipeGestureRef.current = null;
                if (!start || typeof window === 'undefined' || window.innerWidth >= 1024) return;
                const t = e.changedTouches[0];
                if (!t) return;
                const dx = t.clientX - start.startX;
                const dy = t.clientY - start.startY;
                const elapsed = Date.now() - start.startTime;
                if (elapsed > 480 || Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.8) {
                  return;
                }

                if (MOBILE_WA_SWIPE_ORDER.includes(activeTab)) {
                  const swipeOrder = !activeWeddingSlug
                    ? MOBILE_WA_SWIPE_ORDER.filter((tab) => tab !== 'broadcast')
                    : MOBILE_WA_SWIPE_ORDER;
                  const idx = swipeOrder.indexOf(activeTab);
                  if (idx === -1) return;
                  const nextIdx = dx < 0 ? idx + 1 : idx - 1;
                  if (nextIdx >= 0 && nextIdx < swipeOrder.length) {
                    handleNavigateTab(swipeOrder[nextIdx], dx < 0 ? 1 : -1);
                  }
                  return;
                }

                if (MOBILE_DOCK_SWIPE_ORDER.includes(activeTab)) {
                  const dockOrder = !activeWeddingSlug
                    ? MOBILE_DOCK_SWIPE_ORDER.filter((tab) => tab !== 'automation')
                    : MOBILE_DOCK_SWIPE_ORDER;
                  const idx = dockOrder.indexOf(activeTab);
                  if (idx === -1) return;
                  const nextIdx = dx < 0 ? idx + 1 : idx - 1;
                  if (nextIdx >= 0 && nextIdx < dockOrder.length) {
                    handleNavigateTab(dockOrder[nextIdx], dx < 0 ? 1 : -1);
                  }
                }
              }}
              className={`flex-1 flex min-w-0 overflow-hidden relative ${
                isDarkMode ? 'bg-[#0c0c0f]' : 'bg-white'
              } transition-colors duration-200`}
            >
              <WeddingIssueNotificationPopup
                alerts={issueAlerts}
                isDarkMode={isDarkMode}
                onDismiss={(id) =>
                  setIssueAlerts((prev) => prev.filter((item) => item.id !== id))
                }
                onOpenIssue={(alert) => {
                  setIssueAlerts((prev) => prev.filter((item) => item.id !== alert.id));
                  window.dispatchEvent(
                    new CustomEvent('tharo:wedding-open-issues', {
                      detail: {
                        weddingId: alert.weddingId || activeWeddingId || null,
                        issueId: alert.issueId || null,
                      },
                    })
                  );
                }}
              />
              <div
                id="wedding-os-workspace"
                data-wedding-surface="true"
                data-tharo-workspace="true"
                data-salon-mint-selects="true"
                className="flex-1 flex min-w-0 min-h-0 overflow-hidden relative"
              >
              {/* Keep WeddingPlannerHubView permanently mounted so Top-Bar tab switches never unmount or flash */}
              <div
                className={
                  activeTab === 'wedding_os' || activeTab === 'contacts'
                    ? 'flex-1 flex min-w-0 min-h-0 overflow-hidden relative'
                    : 'hidden'
                }
                aria-hidden={!(activeTab === 'wedding_os' || activeTab === 'contacts')}
              >
                <WeddingPlannerHubView
                  key="wedding-planner-hub"
                  isDarkMode={isDarkMode}
                  controlledSubTab={activeTab === 'contacts' ? 'contacts' : weddingSubTab}
                  controlledWeddingSlug={activeWeddingSlug}
                  onWeddingSlugChange={handleSelectWeddingSlug}
                  onSubTabChange={handleNavigateWeddingSubTab}
                  onNavigateToChats={handleNavigateToChats}
                  onNavigateToBroadcast={handleNavigateToBroadcast}
                  onActiveWeddingLifecycleResolved={handleActiveWeddingLifecycleResolved}
                />
              </div>

              {activeTab !== 'wedding_os' && activeTab !== 'contacts' && (
                <motion.div
                  key={activeTab}
                  initial={tabSlideDir !== 0 ? { opacity: 0.72, x: tabSlideDir * 28 } : { opacity: 0.88 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex-1 flex min-w-0 min-h-0 overflow-hidden relative"
                >
                  {activeTab === 'chats' && (
                    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
                      <WeddingWhatsAppChatsView
                        isDarkMode={isDarkMode}
                        isReadOnly={activeWeddingIsViewOnly}
                        controlledWeddingSlug={activeWeddingSlug}
                        onWeddingSlugChange={handleSelectWeddingSlug}
                        onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                        onNavigateTab={handleNavigateStringTab}
                        onMobileThreadOpenChange={setIsMobileChatThreadOpen}
                      />
                    </div>
                  )}

                  {activeTab === 'templates' && (
                    <WeddingTemplatesView
                      isDarkMode={isDarkMode}
                      isReadOnly={activeWeddingIsViewOnly}
                      onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                      onSelectForBroadcast={handleSelectForBroadcast}
                    />
                  )}

                  {activeTab === 'broadcast' && (
                    <WeddingBroadcastView
                      isDarkMode={isDarkMode}
                      isReadOnly={activeWeddingIsViewOnly}
                      initialTemplateBody={weddingBroadcastDraftBody}
                      onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                    />
                  )}

                  {activeTab === 'connectors' && (
                    <WeddingConnectorsView
                      isDarkMode={isDarkMode}
                      isReadOnly={activeWeddingIsViewOnly}
                      onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                    />
                  )}

                  {activeTab === 'automation' && (
                    <WeddingAutomationsView
                      isDarkMode={isDarkMode}
                      isReadOnly={activeWeddingIsViewOnly}
                      onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                    />
                  )}

                  {activeTab === 'suggestions' && (
                    <WeddingSuggestionsView
                      isDarkMode={isDarkMode}
                      onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                      onNavigateTab={handleNavigateStringTab}
                      isPopupDismissed={isNextStepDismissed}
                      onSetPopupDismissed={setIsNextStepDismissed}
                      engine={suggestionsEngine}
                      originPageGuide={originPageGuide}
                      onExecuteTarget={handleExecuteSuggestionTarget}
                    />
                  )}

                  {activeTab === 'profile' && (
                    <WeddingMobileProfileView
                      isDarkMode={isDarkMode}
                      onToggleDarkMode={onToggleDarkMode}
                      onOpenEditProfile={handleOpenProfile}
                      onOpenSettings={handleOpenSettings}
                      onSelectVertical={onSelectVertical}
                      isWeddingHostLocked={isWeddingHostLocked}
                      agencyName={agencyName}
                      plannerIdentity={plannerIdentity}
                    />
                  )}
                </motion.div>
              )}
              </div>
            </main>

            <WeddingWhatsAppSideDrawer
              isOpen={isEffectiveWhatsAppDrawerOpen}
              onClose={handleCloseWhatsAppDrawer}
              isFullChatsActive={activeTab === 'chats'}
              activeWeddingSlug={activeWeddingSlug}
              isDarkMode={isDarkMode}
              isReadOnly={activeWeddingIsViewOnly}
              onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
              onNavigateTab={handleNavigateStringTab}
            />

            <WeddingGuestIssuesPanel
              isOpen={isIssuesOpen}
              onClose={handleCloseIssues}
              weddingId={activeWeddingId}
              initialHouseholdId={issuesContext.householdId || null}
              initialRoomId={issuesContext.roomId || null}
              initialPickupBatchId={issuesContext.pickupBatchId || null}
              highlightedIssueId={highlightedIssueId}
              onHighlightConsumed={() => setHighlightedIssueId(null)}
              openCreateForm={issuesOpenCreateForm}
              onCreateFormConsumed={() => setIssuesOpenCreateForm(false)}
              onClearContext={() => setIssuesContext({})}
              isReadOnly={activeWeddingIsViewOnly}
              onCountChange={(count) => setOpenIssuesCount(count)}
              dockedRightPanel={dockedRightPanel}
              isDarkMode={isDarkMode}
            />

            <WeddingPipoDrawer
              isOpen={isPipoOpen}
              onClose={handleClosePipo}
              weddingId={activeWeddingId}
              weddingTitle={activeWeddingTitle}
              isReadOnly={activeWeddingIsViewOnly}
              onNavigateSubTab={handleNavigateWeddingSubTab}
              onActionComplete={handlePipoActionComplete}
              isDarkMode={isDarkMode}
            />
          </div>
        </div>

        {/* Mobile Floating 4-Slot Dock (1:1 Salon OS Parity) */}
        {!isMobileChatThreadOpen && (
          <WeddingMobileDock
            activeTab={activeTab}
            onNavigateTab={handleNavigateTab}
            weddingHasActiveSlug={Boolean(activeWeddingSlug)}
            initials={plannerInitials}
          />
        )}

        {/* Next-Step Guide Card */}
        <WeddingNextStepPopup
          isVisible={
            !isGuideOverlayBlocked &&
            ((suggestionsEngine.isReady && !suggestionsEngine.isPopupSuppressed && !isNextStepDismissed) ||
              Boolean(frictionSignal))
          }
          isDarkMode={isDarkMode}
          activeTab={activeTab}
          isMobileChat={isMobileChatThreadOpen}
          isRightDrawerOccupied={isPipoOpen || isEffectiveWhatsAppDrawerOpen || isIssuesOpen}
          suggestions={suggestionsEngine.popupQueue}
          pageGuide={suggestionsEngine.currentPageGuide}
          frictionSignal={frictionSignal}
          onDismissFriction={clearFrictionSignal}
          onMutePageGuide={suggestionsEngine.muteGuideForPage}
          onDismissPopup={handleDismissPopup}
          onMarkStepDone={suggestionsEngine.markSuggestionDone}
          onSnoozeStep={suggestionsEngine.snoozeSuggestion}
          onNavigateTab={(tab) => handleNavigateTab(tab)}
          onExecuteTarget={handleExecuteSuggestionTarget}
        />

        {/* Wedding Notifications Slide Drawer (All | Chats | System) */}
        <WeddingNotificationDrawer
          isOpen={isNotificationOpen}
          onClose={() => setIsNotificationOpen(false)}
          notifications={notificationManager.notifications}
          unreadCount={notificationManager.unreadCount}
          permission={notificationManager.permission}
          isSoundEnabled={notificationManager.isSoundEnabled}
          isPushPaused={notificationManager.isPushPaused}
          onRequestPermission={notificationManager.requestDesktopPermission}
          onTogglePushEnabled={notificationManager.togglePushEnabled}
          onToggleSound={notificationManager.toggleSound}
          onMarkAsRead={notificationManager.markAsRead}
          onMarkAllAsRead={notificationManager.markAllAsRead}
          onClearAll={notificationManager.clearAll}
          onDismissNotification={notificationManager.dismissNotification}
          onDismissStack={notificationManager.dismissNotifications}
          onNotificationClick={(notif) => {
            if (notif.actionTab === 'wedding_os' && notif.actionSubTab) {
              if (notif.actionSubTab === 'triage' || notif.actionSubTab === 'chats') {
                handleNavigateTab('chats');
              } else {
                handleNavigateWeddingSubTab(notif.actionSubTab);
              }
              setIsNotificationOpen(false);
              return;
            }
            if (notif.actionTab && VALID_WEDDING_TABS.has(notif.actionTab as TabType)) {
              handleNavigateTab(notif.actionTab as TabType);
            }
            setIsNotificationOpen(false);
          }}
        />

        {/* Modals */}
        <WeddingPersonalProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          onOpenAgencySettings={() => {
            setIsProfileOpen(false);
            handleOpenSettings('agency');
          }}
        />

        <WeddingSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => {
            setIsSettingsOpen(false);
            setSettingsInitialAnchorId(null);
            setSettingsSearchFocus(false);
          }}
          initialSection={settingsInitialSection}
          initialAnchorId={settingsInitialAnchorId}
          initialSearchFocus={settingsSearchFocus}
        />

        <WeddingEditWidgetsModal
          isOpen={isEditWidgetsOpen}
          onClose={() => setIsEditWidgetsOpen(false)}
          weddingId={activeWeddingId || undefined}
          isDarkMode={isDarkMode}
        />
      </div>
    </WeddingActiveBundleProvider>
  );
};
