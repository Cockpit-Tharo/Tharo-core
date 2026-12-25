'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient, clearStoredAuth, getAuthToken, getStoredTenantId, setStoredTenantId, storeAuthSession } from '@/lib/api';
import { Header } from '@/components/layout/Header';
import { FloatingNavRail } from '@/components/layout/FloatingNavRail';
import { UtilityRail, UtilityPanelType } from '@/components/layout/UtilityRail';
import { UtilitySidePanels, WorkspaceSwitchOption } from '@/components/layout/UtilitySidePanels';
import { ZeroAccessHoldingView, PendingInviteSummary } from '@/components/auth/ZeroAccessHoldingView';
import { normalizeFrontendVertical, resolveVerticalFromHostname, isLocalDevHostname } from '@/lib/verticalHostConfig';
import SupportImpersonationBanner from '@/components/layout/SupportImpersonationBanner';
import { ChatsView } from '@/components/chats/ChatsView';
import { ContactsView } from '@/components/contacts/ContactsView';
import { TemplatesView } from '@/components/templates/TemplatesView';
import { SimulatorView } from '@/components/simulator/SimulatorView';
import { CalendarView } from '@/components/calendar/CalendarView';
import { BroadcastView } from '@/components/broadcast/BroadcastView';
import { ConnectorsView } from '@/components/connectors/ConnectorsView';
import { AutomationView } from '@/components/automation/AutomationView';
import { SuggestionsView } from '@/components/suggestions/SuggestionsView';
import { NextStepPopup, SuggestionNavigationTarget } from '@/components/suggestions/NextStepPopup';
import { resolvePageGuidance } from '@/components/suggestions/pageGuidanceCatalog';
import { usePageFrictionDetector } from '@/components/suggestions/usePageFrictionDetector';
import {
  dispatchStudioCommand,
  StudioCommandPayload,
  useSuggestionsEngine,
} from '@/components/suggestions/useSuggestionsEngine';
import { DentalHubView } from '@/components/dental/DentalHubView';
import { SalonHubView } from '@/components/salon/SalonHubView';
import { RealEstateHubView } from '@/components/real_estate/RealEstateHubView';
import { DeveloperOSHubView } from '@/components/real_estate/developer/DeveloperOSHubView';
import { BrokerOSHubView } from '@/components/real_estate/broker/BrokerOSHubView';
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
import { PipoAIDrawer } from '@/components/pipo/PipoAIDrawer';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { useNotificationManager } from '@/hooks/useNotificationManager';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { NotificationDrawer } from '@/components/notifications/NotificationDrawer';
import { PersonalProfileModal, SettingsModal, SettingsSectionId } from '@/components/profile/UserProfileModal';
import { SystemLogsModal } from '@/components/admin/SystemLogsModal';
import { ClientResolutionAlertBanner } from '@/components/notifications/ClientResolutionAlertBanner';
import { useMobileKeyboardViewport } from '@/hooks/useMobileKeyboardViewport';
import { BranchProvider, DemoDatasetSize, useBranch } from '@/context/BranchContext';
import { getVerticalConfig } from '@/config/verticals';
import { UpgradePlanModal } from '@/components/profile/UpgradePlanModal';
import { ConnectedEditWidgetsModal } from '@/components/widgets/EditWidgetsModal';
import { MobilePullToRefresh } from '@/components/layout/MobilePullToRefresh';
import { detectInitialPerfTier, subscribeAdaptivePerfTier } from '@/lib/devicePerformanceTier';
import { MobileProfileView } from '@/components/layout/MobileProfileView';
import { IndustryVerticalId } from '@/config/verticals/types';
import { usePlatformStatus } from '@/hooks/usePlatformStatus';
import { PlatformMaintenanceScreen, PlatformStatusBanner } from '@/components/layout/PlatformStatusBanner';
import { isWeddingSubdomainHost } from '@/weds/lib/routing';
import { resolveWeddingLifecycleStage } from '@/weds/lib/weddingLifecycle';
import {
  MessageSquare,
  Users,
  FileText,
  Calendar,
  CalendarDays,
  Megaphone,
  Play,
  Plug,
  Workflow,
  Sparkles,
  ArrowRight,
  Scissors,
  CreditCard,
  Menu,
  Stethoscope,
  ShoppingBag,
  Receipt,
  Radio,
  BedDouble,
  Car
} from 'lucide-react';

function GlobalUpgradePlanModal() {
  const { isUpgradeModalOpen, closeUpgradeModal } = useBranch();
  return <UpgradePlanModal isOpen={isUpgradeModalOpen} onClose={closeUpgradeModal} />;
}

function MaybeWeddingBundleProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  return enabled ? <WeddingActiveBundleProvider>{children}</WeddingActiveBundleProvider> : <>{children}</>;
}

const MOBILE_WA_SWIPE_ORDER: TabType[] = ['chats', 'broadcast', 'contacts', 'templates'];
const MOBILE_DOCK_SWIPE_ORDER: TabType[] = ['automation', 'connectors', 'suggestions', 'profile'];
const WEDDING_SUBTAB_SWIPE_ORDER = ['live_control', 'households', 'rooms', 'pickups'] as const;

function HomeContent() {
  const {
    activeVertical,
    setActiveVertical,
    openUpgradeModal,
    isMultiBranch,
    currentBranch,
    isSuperAdmin,
    isPlatformDeveloper,
    canViewAuditLogs,
    canEditAuditLogs,
    selectedPersona,
    presenceStatus,
    activeDemoSize,
    setDemoSizeForOs,
    applyBranchesAndStaffForSize,
    salonPersona,
    isExplicitSalonPersona,
  } = useBranch();
  const salonPersonaDisabledPages = React.useMemo(() => {
    if (activeVertical !== 'salon' || !isExplicitSalonPersona) return [];
    if (salonPersona === 'stylist' || salonPersona === 'viewer') {
      return ['pos', 'invoices', 'expenses', 'payroll', 'inventory'];
    }
    if (salonPersona === 'receptionist') return ['expenses', 'payroll'];
    if (salonPersona === 'accountant') return ['waitlist', 'forms', 'pos'];
    return [];
  }, [activeVertical, isExplicitSalonPersona, salonPersona]);
  const platformStatus = usePlatformStatus(activeVertical);
  const [activeTab, setActiveTab] = useState<TabType>('chats');
  const [tabSlideDir, setTabSlideDir] = useState<-1 | 0 | 1>(0);
  const [dentalSubTab, setDentalSubTab] = useState<string>('appointments');
  const [salonSubTab, setSalonSubTab] = useState<string>('dashboard');
  useEffect(() => {
    if (activeVertical === 'salon' && salonPersonaDisabledPages.includes(salonSubTab)) {
      const id = window.setTimeout(() => setSalonSubTab('dashboard'), 0);
      return () => window.clearTimeout(id);
    }
  }, [activeVertical, salonPersonaDisabledPages, salonSubTab]);
  const [developerSubTab, setDeveloperSubTab] = useState<string>('dashboard');
  const [brokerSubTab, setBrokerSubTab] = useState<string>('dashboard');
  const [realEstateSubTab, setRealEstateSubTab] = useState<string>('dashboard');
  const [weddingSubTab, setWeddingSubTab] = useState<string>('dashboard');
  const weddingHasExplicitSubtabRef = useRef<boolean>(false);
  const weddingMobileAutoLiveAppliedForRef = useRef<string | null>(null);
  const [isWeddingHostLocked, setIsWeddingHostLocked] = useState(false);
  const [activeWeddingSlug, setActiveWeddingSlug] = useState<string | null>(null);
  const activeWeddingSlugRef = useRef<string | null>(null);
  activeWeddingSlugRef.current = activeWeddingSlug;
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [activeWorkspaces, setActiveWorkspaces] = useState<WorkspaceSwitchOption[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInviteSummary[]>([]);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<{ id?: string; email?: string; name?: string; role?: string } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isHoldingZeroAccess, setIsHoldingZeroAccess] = useState(false);
  useTenantRealtimeEvents(tenant?.id);
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [broadcastDraft, setBroadcastDraft] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSectionId | null>(null);
  const [settingsInitialAnchorId, setSettingsInitialAnchorId] = useState<string | null>(null);
  const [settingsSearchFocus, setSettingsSearchFocus] = useState(false);
  const [isSystemLogsOpen, setIsSystemLogsOpen] = useState(false);
  const [isEditWidgetsOpen, setIsEditWidgetsOpen] = useState(false);
  const [activeUtilityPanel, setActiveUtilityPanel] = useState<UtilityPanelType>(null);
  const [isPipoOpen, setIsPipoOpen] = useState(false);
  const swipeGestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    blocked: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('tharo-pipo-state-change', { detail: { isOpen: isPipoOpen } })
    );
  }, [isPipoOpen]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (activeVertical !== 'salon') {
      delete root.dataset.app;
      delete root.dataset.perfTier;
      return;
    }
    root.dataset.app = 'salon';
    root.dataset.perfTier = detectInitialPerfTier();
    const unsubscribe = subscribeAdaptivePerfTier((tier) => {
      if (root.dataset.app === 'salon') {
        root.dataset.perfTier = tier;
      }
    });
    return () => {
      unsubscribe();
      delete root.dataset.app;
      delete root.dataset.perfTier;
    };
  }, [activeVertical]);

  const [isNextStepDismissed, setIsNextStepDismissed] = useState(false);
  const [weddingMobileChatOpen, setWeddingMobileChatOpen] = useState(false);
  const [weddingBroadcastDraftBody, setWeddingBroadcastDraftBody] = useState<string | null>(null);
  const modalHistoryPushedRef = useRef(false);

  // Deep-link query param & widget corner menu event listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    if (p.get('editWidgets') === 'true') {
      queueMicrotask(() => setIsEditWidgetsOpen(true));
    }
    if (p.get('notifications') === 'true') {
      queueMicrotask(() => setIsNotificationOpen(true));
    }
    if (p.get('openSettings') === 'whatsapp') {
      queueMicrotask(() => {
        setSettingsInitialSection('integrations');
        setSettingsInitialAnchorId('integrations-routing-channels');
        setSettingsSearchFocus(false);
        setIsSettingsOpen(true);
      });
    }
    const handleOpenEditWidgets = () => {
      setActiveUtilityPanel(null);
      setIsEditWidgetsOpen(true);
    };
    window.addEventListener('tharo:open-edit-widgets', handleOpenEditWidgets);
    return () => window.removeEventListener('tharo:open-edit-widgets', handleOpenEditWidgets);
  }, []);

  // Native back navigation handling (Android back gesture & browser back button)
  useEffect(() => {
    const isAnyModalOpen = isProfileOpen || isSettingsOpen || isWorkspaceOpen || isNotificationOpen || isSystemLogsOpen || isEditWidgetsOpen;
    if (isAnyModalOpen && !modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = true;
      try {
        window.history.pushState({ modalOpen: true }, '');
      } catch { }
    } else if (!isAnyModalOpen) {
      modalHistoryPushedRef.current = false;
    }

    const handlePopState = () => {
      if (isProfileOpen) {
        setIsProfileOpen(false);
      } else if (isSettingsOpen) {
        setIsSettingsOpen(false);
        setSettingsInitialSection(null);
      } else if (isWorkspaceOpen) {
        setIsWorkspaceOpen(false);
      } else if (isNotificationOpen) {
        setIsNotificationOpen(false);
      } else if (isSystemLogsOpen) {
        setIsSystemLogsOpen(false);
      } else if (isEditWidgetsOpen) {
        setIsEditWidgetsOpen(false);
      }
      modalHistoryPushedRef.current = false;
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isProfileOpen, isSettingsOpen, isWorkspaceOpen, isNotificationOpen, isSystemLogsOpen, isEditWidgetsOpen]);

  // In-App Navigation History Stack (top-left Back button & sub-view back propagation)
  const [navHistory, setNavHistory] = useState<Array<{
    vertical: IndustryVerticalId;
    tab: TabType;
    subTab: string;
    activeCustomer: Customer | null;
  }>>([]);

  const syncUrlAndStorage = (
    vert: IndustryVerticalId,
    tab: TabType,
    subTab?: string,
    weddingSlugOverride?: string | null
  ) => {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem('tharo_active_vertical', vert);
      localStorage.setItem('tharo_active_tab', tab);
      if (vert === 'salon' && subTab) {
        localStorage.setItem('tharo_salon_subtab', subTab);
      } else if (vert === 'developer_os' && subTab) {
        localStorage.setItem('tharo_developer_os_subtab', subTab);
      } else if (vert === 'broker_os' && subTab) {
        localStorage.setItem('tharo_broker_os_subtab', subTab);
      } else if (vert === 'real_estate' && subTab) {
        localStorage.setItem('tharo_real_estate_subtab', subTab);
      } else if (vert === 'wedding_os' && subTab) {
        localStorage.setItem('tharo_wedding_os_subtab', subTab);
      } else if (vert === 'dental' && subTab) {
        localStorage.setItem('tharo_dental_subtab', subTab);
      }

      const resolvedSlug =
        weddingSlugOverride !== undefined ? weddingSlugOverride : activeWeddingSlugRef.current;

      if (vert === 'wedding_os' && isWeddingSubdomainHost(window.location.host)) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.pathname = resolvedSlug ? `/${resolvedSlug}/planner` : '/';
        cleanUrl.searchParams.delete('vertical');
        cleanUrl.searchParams.delete('wedding');
        if (tab !== 'wedding_os') cleanUrl.searchParams.set('tab', tab);
        else cleanUrl.searchParams.delete('tab');
        if (subTab && subTab !== 'dashboard') cleanUrl.searchParams.set('subtab', subTab);
        else cleanUrl.searchParams.delete('subtab');
        window.history.replaceState({}, '', cleanUrl.toString());
        return;
      }

      const url = new URL(window.location.href);
      if (url.pathname.startsWith('/weds/')) {
        url.pathname = '/';
      }
      url.searchParams.set('vertical', vert);
      if (tab !== vert) {
        url.searchParams.set('tab', tab);
      } else {
        url.searchParams.delete('tab');
      }
      if (subTab && subTab !== 'dashboard') {
        url.searchParams.set('subtab', subTab);
      } else {
        url.searchParams.delete('subtab');
      }
      if (vert === 'wedding_os' && resolvedSlug) {
        url.searchParams.set('wedding', resolvedSlug);
      } else {
        url.searchParams.delete('wedding');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Safe fallback
    }
  };

  const handleSelectWeddingSlug = (nextSlug: string | null) => {
    const normalized = nextSlug ? nextSlug.trim().toLowerCase() : null;
    setActiveWeddingSlug(normalized);
    activeWeddingSlugRef.current = normalized;
    if (!normalized) {
      try {
        localStorage.removeItem('tharo_wedding_active_id');
      } catch {}
      const keepOverviewTab =
        weddingSubTab === 'dashboard' || weddingSubTab === 'weddings'
          ? weddingSubTab
          : 'dashboard';
      if (keepOverviewTab !== weddingSubTab) {
        setWeddingSubTab(keepOverviewTab);
      }
      syncUrlAndStorage(
        'wedding_os',
        activeTab === 'chats' || activeTab === 'connectors' ? activeTab : 'wedding_os',
        keepOverviewTab,
        null
      );
    } else {
      syncUrlAndStorage('wedding_os', activeTab, weddingSubTab, normalized);
    }
  };

  const getSubTabForVertical = (vert: IndustryVerticalId) => {
    if (vert === 'salon') return salonSubTab;
    if (vert === 'developer_os') return developerSubTab;
    if (vert === 'broker_os') return brokerSubTab;
    if (vert === 'real_estate') return realEstateSubTab;
    if (vert === 'wedding_os') return weddingSubTab;
    return dentalSubTab;
  };

  const setSubTabForVertical = (vert: IndustryVerticalId, subTab: string) => {
    if (vert === 'salon') setSalonSubTab(subTab);
    else if (vert === 'developer_os') setDeveloperSubTab(subTab);
    else if (vert === 'broker_os') setBrokerSubTab(subTab);
    else if (vert === 'real_estate') setRealEstateSubTab(subTab);
    else if (vert === 'wedding_os') setWeddingSubTab(subTab);
    else setDentalSubTab(subTab);
  };

  const pushNavState = (
    currentVertical: IndustryVerticalId,
    currentTab: TabType,
    currentSubTab: string,
    currentCustomer: Customer | null
  ) => {
    setNavHistory((prev) => {
      const last = prev[prev.length - 1];
      if (
        last &&
        last.vertical === currentVertical &&
        last.tab === currentTab &&
        last.subTab === currentSubTab &&
        last.activeCustomer?._id === currentCustomer?._id
      ) {
        return prev;
      }
      return [
        ...prev.slice(-30),
        {
          vertical: currentVertical,
          tab: currentTab,
          subTab: currentSubTab,
          activeCustomer: currentCustomer,
        },
      ];
    });
  };

  const [suggestionOrigin, setSuggestionOrigin] = useState<{
    tab: TabType;
    vertical: IndustryVerticalId;
    subTab: string;
  } | null>(null);

  const handleNavigateTab = (newTab: TabType, explicitDir?: -1 | 0 | 1) => {
    if (newTab === 'suggestions') {
      if (activeTab !== 'suggestions') {
        setSuggestionOrigin({
          tab: activeTab,
          vertical: activeVertical,
          subTab: getSubTabForVertical(activeVertical),
        });
      }
      suggestionsEngine.resetPopupSuppression();
      setIsNextStepDismissed(false);
    }
    if (newTab === activeTab) return;

    let computedDir: -1 | 0 | 1 = 0;
    if (explicitDir !== undefined) {
      computedDir = explicitDir;
    } else if (
      MOBILE_WA_SWIPE_ORDER.includes(activeTab) &&
      MOBILE_WA_SWIPE_ORDER.includes(newTab)
    ) {
      computedDir =
        MOBILE_WA_SWIPE_ORDER.indexOf(newTab) > MOBILE_WA_SWIPE_ORDER.indexOf(activeTab) ? 1 : -1;
    } else if (
      MOBILE_DOCK_SWIPE_ORDER.includes(activeTab) &&
      MOBILE_DOCK_SWIPE_ORDER.includes(newTab)
    ) {
      computedDir =
        MOBILE_DOCK_SWIPE_ORDER.indexOf(newTab) > MOBILE_DOCK_SWIPE_ORDER.indexOf(activeTab)
          ? 1
          : -1;
    }
    setTabSlideDir(computedDir);

    const currentSub = getSubTabForVertical(activeVertical);
    pushNavState(activeVertical, activeTab, currentSub, activeCustomer);
    setActiveTab(newTab);
    const vert: IndustryVerticalId = newTab === 'salon' ? 'salon'
      : (newTab === 'developer_os' ? 'developer_os'
        : (newTab === 'broker_os' ? 'broker_os'
          : (newTab === 'real_estate' ? 'real_estate'
            : (newTab === 'wedding_os' ? 'wedding_os'
              : (newTab === 'dental' ? 'dental' : activeVertical)))));
    if (newTab === 'salon' || newTab === 'dental' || newTab === 'developer_os' || newTab === 'broker_os' || newTab === 'real_estate' || newTab === 'wedding_os') {
      setActiveVertical(vert);
    }
    syncUrlAndStorage(vert, newTab, getSubTabForVertical(vert));
  };

  const navigateVerticalSubTab = (vert: IndustryVerticalId, newSubTab: string) => {
    const currentSub = getSubTabForVertical(vert);
    if (newSubTab === currentSub && activeTab === vert && activeVertical === vert) return;
    pushNavState(activeVertical, activeTab, getSubTabForVertical(activeVertical), activeCustomer);
    setSubTabForVertical(vert, newSubTab);
    setActiveTab(vert);
    setActiveVertical(vert);
    syncUrlAndStorage(vert, vert, newSubTab);
  };

  const handleNavigateDentalSubTab = (newSubTab: string) => navigateVerticalSubTab('dental', newSubTab);
  const handleNavigateSalonSubTab = (newSubTab: string) => navigateVerticalSubTab('salon', newSubTab);
  const handleNavigateDeveloperSubTab = (newSubTab: string) => navigateVerticalSubTab('developer_os', newSubTab);
  const handleNavigateBrokerSubTab = (newSubTab: string) => navigateVerticalSubTab('broker_os', newSubTab);
  const handleNavigateRealEstateSubTab = (newSubTab: string) => navigateVerticalSubTab('real_estate', newSubTab);
  const handleNavigateWeddingSubTab = (newSubTab: string) => {
    weddingHasExplicitSubtabRef.current = true;
    navigateVerticalSubTab('wedding_os', newSubTab);
  };

  const currentSubTab = getSubTabForVertical(activeVertical);
  const isAtRootDashboard =
    activeTab === activeVertical &&
    currentSubTab === 'dashboard' &&
    activeCustomer === null;
  const canGoBack = navHistory.length > 0 || !isAtRootDashboard;

  const handleGoBack = () => {
    if (navHistory.length > 0) {
      const previous = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveVertical(previous.vertical);
      setActiveTab(previous.tab);
      setSubTabForVertical(previous.vertical, previous.subTab);
      setActiveCustomer(previous.activeCustomer);
      syncUrlAndStorage(previous.vertical, previous.tab, previous.subTab);
      return;
    }

    if (activeTab === 'chats' && activeCustomer !== null) {
      setActiveCustomer(null);
      return;
    }

    if (!isAtRootDashboard) {
      setActiveTab(activeVertical);
      setSubTabForVertical(activeVertical, 'dashboard');
      setActiveCustomer(null);
      syncUrlAndStorage(activeVertical, activeVertical, 'dashboard');
    }
  };

  const notificationManager = useNotificationManager(activeVertical);
  useMobileKeyboardViewport();

  const { pushNotification } = notificationManager;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRealtimeAlert = (e: Event) => {
      if (activeVertical === 'wedding_os') return;
      const detail = (e as CustomEvent<{ eventName?: string; data?: Record<string, any> }>).detail;
      if (!detail?.eventName) return;
      if (detail.eventName === 'customer:sla_breached') {
        const d = detail.data || {};
        pushNotification({
          type: 'sla_breach',
          title: `SLA Breach (${d.thresholdMinutes || 15}m)`,
          body: `${d.name || d.phone || 'Customer'} has been waiting ${d.waitMinutes || d.thresholdMinutes || 15}m without a reply in ${d.chatQueue || 'General'}.`,
          customerId: d.customerId ? String(d.customerId) : undefined,
          customerName: d.name ? String(d.name) : undefined,
          phone: d.phone ? String(d.phone) : undefined,
          priority: 'urgent',
          actionTab: 'chats',
        });
      } else if (detail.eventName === 'flow:submitted') {
        const d = detail.data || {};
        pushNotification({
          type: 'system',
          title: `WhatsApp Flow Submitted`,
          body: `${d.customerName || d.phone || 'Customer'} completed "${d.flowName || 'Form'}".`,
          customerId: d.customerId ? String(d.customerId) : undefined,
          customerName: d.customerName ? String(d.customerName) : undefined,
          phone: d.phone ? String(d.phone) : undefined,
          priority: 'high',
          actionTab: 'chats',
        });
      } else if (detail.eventName === 'channel:quality_updated') {
        const d = detail.data || {};
        if (d.qualityRating === 'RED' || d.status === 'RESTRICTED' || d.status === 'PAYMENT_ISSUE') {
          pushNotification({
            type: 'system',
            title: `WhatsApp Channel Alert (${d.qualityRating || d.status})`,
            body: `${d.displayPhoneNumber || 'Channel'} reported ${d.qualityRating || d.status}. Check Meta Health & Billing.`,
            priority: 'urgent',
            actionTab: 'connectors',
          });
        }
      }
    };
    window.addEventListener('tharo:realtime', onRealtimeAlert);
    const onOpenSettingsSection = (e: Event) => {
      const sec = (e as CustomEvent<SettingsSectionId>).detail;
      setSettingsInitialSection(sec || null);
      setSettingsInitialAnchorId(null);
      setSettingsSearchFocus(false);
      setIsSettingsOpen(true);
    };
    const onGlobalSettingsShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
        e.preventDefault();
        setActiveUtilityPanel(null);
        setIsProfileOpen(false);
        setSettingsInitialSection(null);
        setSettingsInitialAnchorId(null);
        setSettingsSearchFocus(true);
        setIsSettingsOpen(true);
      }
    };
    window.addEventListener('tharo-open-settings-section', onOpenSettingsSection);
    window.addEventListener('keydown', onGlobalSettingsShortcut);
    return () => {
      window.removeEventListener('tharo:realtime', onRealtimeAlert);
      window.removeEventListener('tharo-open-settings-section', onOpenSettingsSection);
      window.removeEventListener('keydown', onGlobalSettingsShortcut);
    };
  }, [pushNotification, activeVertical]);

  const { syncSalonInventoryAlert } = notificationManager;
  useEffect(() => {
    if (!tenant?.id || activeVertical !== 'salon') return;
    let isCancelled = false;
    const syncCriticalInventory = async () => {
      try {
        const res = await apiClient<{
          success?: boolean;
          products?: Array<{
            _id: string;
            name: string;
            sku: string;
            stockLevel: number;
            lowStockThreshold: number;
          }>;
        }>('/api/salon/products');
        if (isCancelled || !res?.products) return;
        const critical = res.products
          .filter((p) => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5))
          .sort((a, b) => Number(a.stockLevel ?? 0) - Number(b.stockLevel ?? 0))
          .map((p) => ({
            _id: p._id,
            name: p.name,
            sku: p.sku,
            stockLevel: Number(p.stockLevel ?? 0),
            lowStockThreshold: Number(p.lowStockThreshold ?? 5),
          }));
        syncSalonInventoryAlert(critical);
      } catch {
        // Ignore background inventory alert fetch errors
      }
    };
    syncCriticalInventory();
    window.addEventListener('salon-inventory-updated', syncCriticalInventory);
    return () => {
      isCancelled = true;
      window.removeEventListener('salon-inventory-updated', syncCriticalInventory);
    };
  }, [tenant?.id, activeVertical, syncSalonInventoryAlert]);

  // Hydrate theme and active vertical, tab, and subtabs on mount
  useEffect(() => {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const urlTheme = params?.get('theme');
      const saved = urlTheme || localStorage.getItem('tharo_theme');
      if (saved !== 'light') {
        setIsDarkMode(true);
        document.documentElement.classList.add('dark');
      } else {
        setIsDarkMode(false);
        document.documentElement.classList.remove('dark');
      }

      // Check URL search params or localStorage for vertical, tab, subtab
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const urlVertical = params.get('vertical') as IndustryVerticalId | null;
        const urlTab = params.get('tab') as TabType | null;
        const urlSubTab = params.get('subtab');
        const urlWeddingSlugParam = params.get('wedding');

        const isWedSubdomain = isWeddingSubdomainHost(window.location.host);
        const pathnamePlannerMatch = window.location.pathname.match(
          /^\/(?:weds\/)?([^/]+)\/planner(?:-live)?$/i
        );
        const isWedPlannerEntry =
          isWedSubdomain ||
          window.location.pathname === '/weds/planner' ||
          Boolean(pathnamePlannerMatch);
        const resolvedUrlWeddingSlug = (
          urlWeddingSlugParam ||
          pathnamePlannerMatch?.[1] ||
          ''
        )
          .trim()
          .toLowerCase() || null;

        if (isWedSubdomain) {
          setIsWeddingHostLocked(true);
        }

        const storedVertical = localStorage.getItem('tharo_active_vertical') as IndustryVerticalId | null;
        const storedTab = localStorage.getItem('tharo_active_tab') as TabType | null;
        const storedSalonSubTab = localStorage.getItem('tharo_salon_subtab');
        const storedDentalSubTab = localStorage.getItem('tharo_dental_subtab');
        const storedDeveloperSubTab = localStorage.getItem('tharo_developer_os_subtab');
        const storedBrokerSubTab = localStorage.getItem('tharo_broker_os_subtab');
        const storedRealEstateSubTab = localStorage.getItem('tharo_real_estate_subtab');
        const storedWeddingSubTab = localStorage.getItem('tharo_wedding_os_subtab');

        // Determine effective vertical: Wedding subdomain lock > URL param > localStorage > hostname mapping > default ('dental')
        const hostnameVertical = resolveVerticalFromHostname(window.location.hostname);
        let effectiveVertical: IndustryVerticalId = hostnameVertical || 'dental';
        if (isWedPlannerEntry) {
          effectiveVertical = 'wedding_os';
        } else if (urlVertical === 'developer_os' || (!urlVertical && storedVertical === 'developer_os') || (!urlVertical && !storedVertical && storedTab === 'developer_os')) {
          effectiveVertical = 'developer_os';
        } else if (urlVertical === 'broker_os' || (!urlVertical && storedVertical === 'broker_os') || (!urlVertical && !storedVertical && storedTab === 'broker_os')) {
          effectiveVertical = 'broker_os';
        } else if (urlVertical === 'salon' || (!urlVertical && storedVertical === 'salon') || (!urlVertical && !storedVertical && storedTab === 'salon')) {
          effectiveVertical = 'salon';
        } else if (urlVertical === 'wedding_os' || (!urlVertical && storedVertical === 'wedding_os') || (!urlVertical && !storedVertical && storedTab === 'wedding_os')) {
          effectiveVertical = 'wedding_os';
        } else if (urlVertical === 'real_estate' || (!urlVertical && storedVertical === 'real_estate') || (!urlVertical && !storedVertical && storedTab === 'real_estate')) {
          effectiveVertical = 'real_estate';
        } else if (urlVertical === 'dental' || (!urlVertical && storedVertical === 'dental')) {
          effectiveVertical = 'dental';
        } else if (!urlVertical && !storedVertical && hostnameVertical) {
          effectiveVertical = hostnameVertical;
        }

        if (effectiveVertical === 'wedding_os') {
          setActiveWeddingSlug(resolvedUrlWeddingSlug);
          activeWeddingSlugRef.current = resolvedUrlWeddingSlug;
          if (!resolvedUrlWeddingSlug) {
            try {
              localStorage.removeItem('tharo_wedding_active_id');
            } catch {}
          }
        }

        setActiveVertical(effectiveVertical);

        // Determine effective active tab: URL tab > stored tab > URL vertical > default ('chats')
        const rawUrlTab = params.get('tab');
        const normalizeTab = (t: string | null): TabType | null => {
          if (!t) return null;
          if (t === 'segments') return 'contacts';
          return t as TabType;
        };
        const resolvedUrlTab = normalizeTab(rawUrlTab);
        const resolvedStoredTab = normalizeTab(storedTab as string | null);

        let effectiveTab: TabType = 'chats';
        if (resolvedUrlTab) {
          effectiveTab = resolvedUrlTab;
        } else if (isWedPlannerEntry) {
          effectiveTab = 'wedding_os';
        } else if (resolvedStoredTab) {
          if (resolvedStoredTab === 'salon' || resolvedStoredTab === 'dental' || resolvedStoredTab === 'developer_os' || resolvedStoredTab === 'broker_os' || resolvedStoredTab === 'real_estate' || resolvedStoredTab === 'wedding_os') {
            effectiveTab = effectiveVertical;
          } else {
            effectiveTab = resolvedStoredTab;
          }
        } else if (urlVertical) {
          effectiveTab = urlVertical === 'salon' ? 'salon'
            : (urlVertical === 'developer_os' ? 'developer_os'
              : (urlVertical === 'broker_os' ? 'broker_os'
                : (urlVertical === 'wedding_os' ? 'wedding_os'
                  : (urlVertical === 'dental' ? 'dental' : 'real_estate'))));
        } else {
          effectiveTab = 'chats';
        }

        if (
          effectiveVertical === 'wedding_os' &&
          !resolvedUrlWeddingSlug &&
          effectiveTab !== 'wedding_os' &&
          effectiveTab !== 'chats' &&
          effectiveTab !== 'connectors' &&
          effectiveTab !== 'suggestions'
        ) {
          effectiveTab = 'wedding_os';
        }

        setActiveTab(effectiveTab);

        // Restore active subtabs
        let effectiveSubTab = 'appointments';
        if (effectiveVertical === 'developer_os' || effectiveTab === 'developer_os') {
          effectiveSubTab = 'dashboard';
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setDeveloperSubTab(urlSubTab);
          } else if (storedDeveloperSubTab) {
            effectiveSubTab = storedDeveloperSubTab;
            setDeveloperSubTab(storedDeveloperSubTab);
          }
        } else if (effectiveVertical === 'broker_os' || effectiveTab === 'broker_os') {
          effectiveSubTab = 'dashboard';
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setBrokerSubTab(urlSubTab);
          } else if (storedBrokerSubTab) {
            effectiveSubTab = storedBrokerSubTab;
            setBrokerSubTab(storedBrokerSubTab);
          }
        } else if (effectiveVertical === 'salon' || effectiveTab === 'salon') {
          effectiveSubTab = 'dashboard';
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setSalonSubTab(urlSubTab);
          } else if (storedSalonSubTab) {
            effectiveSubTab = storedSalonSubTab;
            setSalonSubTab(storedSalonSubTab);
          }
        } else if (effectiveVertical === 'wedding_os' || effectiveTab === 'wedding_os') {
          effectiveSubTab = 'dashboard';
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            weddingHasExplicitSubtabRef.current = true;
          } else if (storedWeddingSubTab) {
            effectiveSubTab = storedWeddingSubTab;
          }
          if (
            !resolvedUrlWeddingSlug &&
            effectiveSubTab !== 'dashboard' &&
            effectiveSubTab !== 'weddings'
          ) {
            effectiveSubTab = 'dashboard';
          }
          setWeddingSubTab(effectiveSubTab);
        } else if (effectiveVertical === 'real_estate' || effectiveTab === 'real_estate') {
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setRealEstateSubTab(urlSubTab);
          } else if (storedRealEstateSubTab) {
            effectiveSubTab = storedRealEstateSubTab;
            setRealEstateSubTab(storedRealEstateSubTab);
          }
        } else {
          effectiveSubTab = 'appointments';
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setDentalSubTab(urlSubTab);
          } else if (storedDentalSubTab) {
            effectiveSubTab = storedDentalSubTab;
            setDentalSubTab(storedDentalSubTab);
          } else {
            setDentalSubTab('appointments');
          }
        }

        // Keep URL and localStorage in sync
        syncUrlAndStorage(effectiveVertical, effectiveTab, effectiveSubTab, resolvedUrlWeddingSlug);
      }
    } catch {
      // Safe fallback
    }
  }, []);

  // Theme Switcher: Instantaneous zero-lag toggle on mobile, smooth transition on desktop
  const handleToggleTheme = () => {
    const willBeDark = !isDarkMode;

    const applyTheme = () => {
      if (willBeDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      setIsDarkMode(willBeDark);
      try {
        localStorage.setItem('tharo_theme', willBeDark ? 'dark' : 'light');
      } catch {
        // Safe fallback
      }
    };

    const doc = document as any;
    const isMobile = typeof window !== 'undefined' && (
      window.innerWidth < 1024 ||
      window.matchMedia('(pointer: coarse)').matches
    );

    // Bypass View Transitions on mobile touch screens to eliminate dropped frames & lag
    if (isMobile || !doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme();
      return;
    }

    doc.startViewTransition(() => {
      applyTheme();
    });
  };

  // Load tenant metadata, multi-workspace memberships & authentication
  // Load tenant metadata, multi-workspace memberships & authentication
  const fetchTenantData = async (forceRefresh = false, verticalOverride?: IndustryVerticalId) => {
    try {
      let effectiveVertical: IndustryVerticalId = verticalOverride || activeVertical;
      if (!verticalOverride && typeof window !== 'undefined') {
        const urlVert = normalizeFrontendVertical(
          new URLSearchParams(window.location.search).get('vertical')
        ) as IndustryVerticalId | null;
        const hostVert = resolveVerticalFromHostname(window.location.hostname) as IndustryVerticalId | null;
        const storedVert = normalizeFrontendVertical(
          localStorage.getItem('tharo_active_vertical')
        ) as IndustryVerticalId | null;
        if (urlVert || hostVert || storedVert) {
          effectiveVertical = (urlVert || hostVert || storedVert) as IndustryVerticalId;
        }
      }
      const isSalonVertical = effectiveVertical === 'salon';

      const token = await getAuthToken(forceRefresh, {
        allowDevDemoToken: !isSalonVertical
      });

      if (!token) {
        if (isSalonVertical || process.env.NODE_ENV === 'production') {
          clearStoredAuth();
          setAuthUser(null);
          setActiveWorkspaces([]);
          setPendingInvites([]);
          setTenant(null);
          setIsHoldingZeroAccess(false);
          if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
            window.location.replace('/login');
          }
          return;
        }
      }

      let targetSlug = isSalonVertical ? '' : 'tharo-demo';
      let wsResponse: {
        user?: { id?: string; email?: string; name?: string; role?: string } | null;
        activeWorkspaces?: WorkspaceSwitchOption[];
        pendingInvites?: PendingInviteSummary[];
        activeTenantId?: string;
      } | null = null;
      try {
        wsResponse = await apiClient('/api/auth/workspaces');
      } catch {
        wsResponse = null;
      }

      if (isSalonVertical) {
        if (!wsResponse || !wsResponse.user) {
          clearStoredAuth();
          setAuthUser(null);
          setActiveWorkspaces([]);
          setPendingInvites([]);
          setTenant(null);
          setIsHoldingZeroAccess(false);
          if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
            window.location.replace('/login');
          }
          return;
        }

        const list: WorkspaceSwitchOption[] = Array.isArray(wsResponse.activeWorkspaces)
          ? wsResponse.activeWorkspaces
          : [];
        const pending: PendingInviteSummary[] = Array.isArray(wsResponse.pendingInvites)
          ? wsResponse.pendingInvites
          : [];
        setAuthUser(wsResponse.user);
        setActiveWorkspaces(list);
        setPendingInvites(pending);

        if (list.length === 0) {
          setIsHoldingZeroAccess(true);
          setTenant(null);
          return;
        }
        setIsHoldingZeroAccess(false);

        const currentStored = getStoredTenantId();
        const chosen =
          (currentStored && list.find((w) => w.tenantId === currentStored)) ||
          (wsResponse.activeTenantId && list.find((w) => w.tenantId === wsResponse.activeTenantId)) ||
          list[0];
        targetSlug = chosen.slug;
        setStoredTenantId(chosen.tenantId);

        if (wsResponse.activeTenantId && wsResponse.activeTenantId !== chosen.tenantId) {
          try {
            const switched = await apiClient('/api/auth/switch-workspace', {
              method: 'POST',
              body: JSON.stringify({ tenantId: chosen.tenantId }),
            });
            if (switched?.accessToken) {
              storeAuthSession({
                accessToken: switched.accessToken,
                user: switched.user || null,
                tenant: { id: chosen.tenantId },
              });
            }
          } catch {
            // Keep metadata fetch moving cleanly
          }
        }
      } else if (wsResponse && wsResponse.user) {
        const list: WorkspaceSwitchOption[] = Array.isArray(wsResponse.activeWorkspaces)
          ? wsResponse.activeWorkspaces
          : [];
        const pending: PendingInviteSummary[] = Array.isArray(wsResponse.pendingInvites)
          ? wsResponse.pendingInvites
          : [];
        setAuthUser(wsResponse.user);
        setActiveWorkspaces(list);
        setPendingInvites(pending);

        if (list.length === 0 && wsResponse.user.role !== 'SUPER_ADMIN') {
          setIsHoldingZeroAccess(true);
          setTenant(null);
          return;
        }
        setIsHoldingZeroAccess(false);

        if (list.length > 0) {
          const currentStored = getStoredTenantId();
          const chosen =
            (currentStored && list.find((w) => w.tenantId === currentStored)) ||
            (wsResponse.activeTenantId && list.find((w) => w.tenantId === wsResponse.activeTenantId)) ||
            list[0];
          targetSlug = chosen.slug;
          setStoredTenantId(chosen.tenantId);

          if (wsResponse.activeTenantId && wsResponse.activeTenantId !== chosen.tenantId) {
            try {
              const switched = await apiClient('/api/auth/switch-workspace', {
                method: 'POST',
                body: JSON.stringify({ tenantId: chosen.tenantId }),
              });
              if (switched?.accessToken) {
                storeAuthSession({
                  accessToken: switched.accessToken,
                  user: switched.user || null,
                  tenant: { id: chosen.tenantId },
                });
              }
            } catch {
              // Keep metadata fetch moving cleanly
            }
          }
        }
      }

      if (!targetSlug) {
        return;
      }

      let res;
      try {
        res = await apiClient(`/api/tenants/${encodeURIComponent(targetSlug)}/metadata`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '';
        const isAuthOrMissing =
          message.includes('Tenant not found') ||
          message.includes('404') ||
          message.includes('Access denied') ||
          message.includes('Not authenticated') ||
          message.includes('token');

        if (
          !isSalonVertical &&
          isAuthOrMissing &&
          process.env.NODE_ENV !== 'production' &&
          targetSlug === 'tharo-demo'
        ) {
          await getAuthToken(true, { allowDevDemoToken: true });
          try {
            await apiClient('/api/dev/seed-demo', { method: 'POST' });
          } catch {
            // Safe fallback if already initialized
          }
          await getAuthToken(true, { allowDevDemoToken: true });
          res = await apiClient('/api/tenants/tharo-demo/metadata');
        } else {
          throw err;
        }
      }

      if (res && res.tenant) {
        setStoredTenantId(res.tenant.id);
        setTenant({
          id: res.tenant.id,
          name: res.tenant.name,
          slug: res.tenant.slug,
          vertical: res.tenant.vertical,
          planTier: res.tenant.planTier || 'GROWTH',
          walletBalance: res.tenant.walletBalance || 0,
          channelsCount: res.tenant.channelsCount || 1,
          channels: res.tenant.channels || [],
          settings: res.tenant.settings || {},
        });

        // For real paid/invited workspaces (not tharo-demo multi-OS sandbox), align active OS to workspace vertical
        // unless the user is explicitly on the Wedding OS host/URL/vertical.
        if (res.tenant.slug !== 'tharo-demo') {
          const workspaceVert = normalizeFrontendVertical(res.tenant.vertical);
          const p = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
          const isExplicitWeddingContext =
            effectiveVertical === 'wedding_os' ||
            (typeof window !== 'undefined' && isWeddingSubdomainHost(window.location.host)) ||
            normalizeFrontendVertical(p?.get('vertical')) === 'wedding_os';
          if (workspaceVert && !isExplicitWeddingContext) {
            setActiveVertical(workspaceVert);
            if (p && !p.get('vertical') && !p.get('tab') && !p.get('openSettings')) {
              setActiveTab(workspaceVert);
            }
          }
        }
      }
    } catch (err) {
      console.warn('Could not load tenant metadata:', err);
    } finally {
      setAuthChecked(true);
    }
  };

  const handleSwitchWorkspace = async (nextTenantId: string) => {
    try {
      const switched = await apiClient('/api/auth/switch-workspace', {
        method: 'POST',
        body: JSON.stringify({ tenantId: nextTenantId }),
      });
      if (switched?.accessToken) {
        storeAuthSession({
          accessToken: switched.accessToken,
          user: switched.user || null,
          tenant: { id: nextTenantId },
        });
      }
      setStoredTenantId(nextTenantId);
      const nextVert = normalizeFrontendVertical(switched?.workspace?.vertical);
      if (nextVert) {
        setActiveVertical(nextVert);
        setActiveTab(nextVert);
      }
      await fetchTenantData(false);
    } catch (err) {
      console.warn('Workspace switch failed:', err);
    }
  };

  useEffect(() => {
    fetchTenantData();
    const handleMetaRefresh = () => {
      fetchTenantData(false);
    };
    window.addEventListener('tharo:metadata_updated', handleMetaRefresh);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleMetaRefresh);
    };
  }, []);

  const handleSeedDemo = async (options?: { size?: DemoDatasetSize; applyAllOs?: boolean }) => {
    if (activeVertical === 'salon' && !options?.applyAllOs) return;
    const targetSize: DemoDatasetSize = options?.size || activeDemoSize || 'medium';
    const applyAllOs = Boolean(options?.applyAllOs);
    setIsLoadingDemo(true);
    try {
      await getAuthToken(true, { allowDevDemoToken: true });
      if (!tenant?.id) {
        await apiClient('/api/dev/seed-demo', { method: 'POST' });
        await getAuthToken(true, { allowDevDemoToken: true });
        await fetchTenantData(true);
      }

      const vertical = getVerticalConfig(activeVertical);
      if (applyAllOs) {
        await apiClient('/api/dev/seed-all-os', {
          method: 'POST',
          body: JSON.stringify({ size: targetSize })
        });
        try {
          await fetch('/api/wedding/auth/dev-bootstrap', { method: 'POST', credentials: 'include' });
          await fetch('/api/wedding/planner/demo/reset', { method: 'POST', credentials: 'include' });
        } catch {
          // Optional Wedding OS sandbox reset in dev
        }
        (['dental', 'developer_os', 'broker_os', 'wedding_os'] as IndustryVerticalId[]).forEach((v) => {
          setDemoSizeForOs(v, targetSize);
          applyBranchesAndStaffForSize(v, targetSize);
        });
        setSeedNotice(`Loaded ${targetSize} demo datasets across non-Salon Operating Systems.`);
      } else if (activeVertical === 'wedding_os') {
        setDemoSizeForOs('wedding_os', targetSize);
        applyBranchesAndStaffForSize('wedding_os', targetSize);
        await fetch('/api/wedding/auth/dev-bootstrap', { method: 'POST', credentials: 'include' });
        await fetch('/api/wedding/planner/demo/reset', { method: 'POST', credentials: 'include' });
        setSeedNotice('Event Planner OS 40-household Udaipur demo wedding reset successfully.');
      } else {
        setDemoSizeForOs(activeVertical, targetSize);
        applyBranchesAndStaffForSize(activeVertical, targetSize);
        const sep = vertical.seeder.resetParam.includes('?') ? '&' : '?';
        const url = `${vertical.seeder.endpoint}${vertical.seeder.resetParam}${sep}size=${encodeURIComponent(targetSize)}`;
        try {
          await apiClient(url, { method: 'POST' });
        } catch (e) {
          console.warn(`${vertical.displayName} seeder note:`, e);
        }
        setSeedNotice(`${vertical.displayName} (${targetSize}) demo dataset loaded successfully.`);
      }
      setTimeout(() => setSeedNotice(null), 4000);
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    } catch (err: unknown) {
      setSeedNotice(err instanceof Error ? err.message : 'Failed to seed demo data.');
      setTimeout(() => setSeedNotice(null), 5000);
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const handleLaunchCampaignFromSegment = (segmentRules: any) => {
    setBroadcastDraft((prev: any) => ({
      ...prev,
      ...segmentRules
    }));
    setActiveTab('broadcast');
  };

  const suggestionsEngine = useSuggestionsEngine({
    tenant,
    activeTab,
    activeVertical,
    currentSubTab,
    currentBranchId: currentBranch?.id,
  });

  const isGuideOverlayBlocked =
    activeTab === 'suggestions' ||
    activeTab === 'profile' ||
    isNotificationOpen ||
    isProfileOpen ||
    isSettingsOpen ||
    isSystemLogsOpen ||
    isEditWidgetsOpen ||
    isPipoOpen ||
    isHoldingZeroAccess;

  const { frictionSignal, clearFrictionSignal } = usePageFrictionDetector({
    tenantId: tenant?.id,
    activeTab,
    activeVertical,
    currentSubTab,
    isBlocked: isGuideOverlayBlocked,
    engine: suggestionsEngine,
  });

  const originPageGuide = useMemo(() => {
    if (!suggestionOrigin) return undefined;
    return resolvePageGuidance({
      activeTab: suggestionOrigin.tab,
      activeVertical: suggestionOrigin.vertical,
      currentSubTab: suggestionOrigin.subTab,
    });
  }, [suggestionOrigin]);

  const handleExecuteSuggestionTarget = (target: SuggestionNavigationTarget) => {
    if (target.externalUrl && /^https?:\/\//i.test(target.externalUrl) && typeof window !== 'undefined') {
      window.open(target.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (target.customer) {
      setActiveCustomer(target.customer);
    }
    if (target.studioCommand) {
      dispatchStudioCommand(target.studioCommand);
    }
    if (target.openSettingsSection) {
      setSettingsInitialSection(target.openSettingsSection);
      setSettingsInitialAnchorId(
        target.openSettingsSection === 'integrations' ? 'integrations-routing-channels' : null
      );
      setSettingsSearchFocus(false);
      setIsSettingsOpen(true);
      return;
    }
    if (target.weddingSubTab) {
      handleNavigateWeddingSubTab(target.weddingSubTab);
      return;
    }
    if (target.verticalSubTab) {
      const explicitVerticals: IndustryVerticalId[] = [
        'salon',
        'dental',
        'developer_os',
        'broker_os',
        'real_estate',
        'wedding_os',
      ];
      const targetVert =
        target.targetTab && explicitVerticals.includes(target.targetTab as IndustryVerticalId)
          ? (target.targetTab as IndustryVerticalId)
          : activeVertical;
      navigateVerticalSubTab(targetVert, target.verticalSubTab);
      return;
    }
    if (target.targetTab) {
      handleNavigateTab(target.targetTab);
    }
  };

  // Automatically resurface floating guide after a milestone action when Auto-Show is active and popup wasn't suppressed
  useEffect(() => {
    const handleMilestone = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ type?: string }>;
      if (customEvt.detail?.type === 'message_sent') return;
      if (!suggestionsEngine.isPopupSuppressed && suggestionsEngine.autoSurfaceAfterActions) {
        setIsNextStepDismissed(false);
      }
    };
    window.addEventListener('tharo:action_completed', handleMilestone);
    return () => window.removeEventListener('tharo:action_completed', handleMilestone);
  }, [suggestionsEngine.autoSurfaceAfterActions, suggestionsEngine.isPopupSuppressed]);

  const wedNavHandlersRef = useRef({
    navigateSubTab: handleNavigateWeddingSubTab,
    navigateTab: handleNavigateTab,
  });
  wedNavHandlersRef.current = {
    navigateSubTab: handleNavigateWeddingSubTab,
    navigateTab: handleNavigateTab,
  };

  // Scoped Wedding OS deep navigation event listener (NextStepPopup & UtilitySidePanels)
  useEffect(() => {
    if (activeVertical !== 'wedding_os' || typeof window === 'undefined') return;
    const onWedNav = (evt: Event) => {
      const detail = (evt as CustomEvent<{ tab?: TabType; subTab?: string }>).detail;
      if (!detail) return;
      if (detail.subTab) {
        wedNavHandlersRef.current.navigateSubTab(detail.subTab);
      } else if (detail.tab) {
        wedNavHandlersRef.current.navigateTab(detail.tab);
      }
    };
    window.addEventListener('tharo:wedding-navigate', onWedNav);
    return () => window.removeEventListener('tharo:wedding-navigate', onWedNav);
  }, [activeVertical]);

  const handleSelectVertical = (vert: IndustryVerticalId) => {
    if (isWeddingHostLocked && vert !== 'wedding_os') {
      return;
    }
    if (
      typeof window !== 'undefined' &&
      !isLocalDevHostname(window.location.hostname) &&
      vert !== activeVertical
    ) {
      return;
    }
    const targetTab: TabType =
      vert === 'salon'
        ? 'salon'
        : vert === 'developer_os'
        ? 'developer_os'
        : vert === 'broker_os'
        ? 'broker_os'
        : vert === 'wedding_os'
        ? 'wedding_os'
        : vert === 'real_estate'
        ? 'real_estate'
        : 'dental';
    if (activeVertical !== vert || activeTab !== targetTab) {
      pushNavState(activeVertical, activeTab, getSubTabForVertical(activeVertical), activeCustomer);
    }
    setActiveVertical(vert);
    setActiveTab(targetTab);
    const currentSub = getSubTabForVertical(vert);
    syncUrlAndStorage(vert, targetTab, currentSub);

    if (vert === 'salon' && tenant?.slug === 'tharo-demo') {
      clearStoredAuth();
      setAuthUser(null);
      setActiveWorkspaces([]);
      setPendingInvites([]);
      setTenant(null);
      setIsHoldingZeroAccess(false);
    } else if (vert !== 'salon' && !tenant?.id && process.env.NODE_ENV !== 'production') {
      void fetchTenantData(false, vert);
    }
  };

  if (!authChecked || (!authUser && process.env.NODE_ENV === 'production')) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#f8fafc] dark:bg-[#0a0a0c] text-slate-600 dark:text-zinc-400">
        <div className="text-center space-y-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold">
            T
          </div>
          <p className="text-[13px] font-medium">Checking workspace session...</p>
        </div>
      </div>
    );
  }

  if (isHoldingZeroAccess && authUser) {
    return (
      <ZeroAccessHoldingView
        userEmail={authUser.email || ''}
        userName={authUser.name}
        pendingInvites={pendingInvites}
        onWorkspaceActivated={() => fetchTenantData(true)}
      />
    );
  }

  if (
    platformStatus?.downtime?.active &&
    platformStatus.downtime.mode === 'maintenance' &&
    !platformStatus.bypassed
  ) {
    return <PlatformMaintenanceScreen status={platformStatus} />;
  }

  return (
    <div className={`salon-app-viewport-root flex h-[calc(100dvh-var(--keyboard-inset,0px))] w-full overflow-hidden ${isDarkMode
      ? 'dark bg-[#0a0a0c] text-zinc-100'
      : 'bg-[#f8fafc] text-[#111b21]'
      } font-sans antialiased transition-colors duration-150 relative`}>
      {/* Persistent Red Top Banner during Active JIT Support Impersonation */}
      <SupportImpersonationBanner />

      {/* Mobile Browser Pull-Down-to-Refresh Gesture Controller */}
      <MobilePullToRefresh
        activeVertical={activeVertical}
        onRefresh={async () => {
          await fetchTenantData(true);
          if (activeVertical === 'wedding_os' && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('tharo:wedding-pull-refresh'));
          }
        }}
      />

      {/* ── Option 1: macOS Golden Gate Dual-Aura Ambient Mesh + Micro-Dot Grid Canvas ── */}
      <div className="canvas-ambient-aurora pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Top-Left Ambient Emerald Aura (Light: subtle daylight mint / Dark: quiet emerald breath) */}
        <div className="absolute -top-36 -left-20 w-[640px] h-[380px] rounded-full bg-emerald-500/5 dark:bg-emerald-500/6 blur-[130px] pointer-events-none transform-gpu" />
        {/* Bottom-Right Ambient Warm Golden-Amber Aura (Light: warm champagne / Dark: subtle warm carbon glow, ZERO blue) */}
        <div className="absolute -bottom-36 -right-20 w-[640px] h-[380px] rounded-full bg-amber-500/4 dark:bg-amber-500/4 blur-[130px] pointer-events-none transform-gpu" />
        {/* Ultra-Fine Architectural Micro-Dot Matrix */}
        <div className="absolute inset-0 canvas-dot-grid pointer-events-none opacity-90" />
      </div>

      {/* ── Column 1: Far-Left Stationary Utility Rail (Back, Profile, Edit Widgets, Appearance, Settings) ── */}
      <UtilityRail
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleTheme}
        activePanel={activeUtilityPanel}
        onTogglePanel={(panel) => {
          setIsEditWidgetsOpen(false);
          setIsProfileOpen(false);
          setIsSettingsOpen(false);
          setActiveUtilityPanel((prev) => (prev === panel ? null : panel));
        }}
        onOpenEditWidgets={() => {
          setActiveUtilityPanel(null);
          setIsProfileOpen(false);
          setIsSettingsOpen(false);
          setIsEditWidgetsOpen((prev) => !prev);
        }}
        isEditWidgetsOpen={isEditWidgetsOpen}
        canGoBack={canGoBack}
        onGoBack={handleGoBack}
      />

      {/* ── Column 2: Collapsible Pure-OS Features Drawer ── */}
      <FloatingNavRail
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleTheme}
        tenant={tenant}
        activeTab={activeTab}
        onTabChange={handleNavigateTab}
        activeVertical={activeVertical}
        onVerticalChange={handleSelectVertical}
        dentalSubTab={dentalSubTab}
        onDentalSubTabChange={handleNavigateDentalSubTab}
        salonSubTab={salonSubTab}
        onSalonSubTabChange={handleNavigateSalonSubTab}
        developerSubTab={developerSubTab}
        onDeveloperSubTabChange={handleNavigateDeveloperSubTab}
        brokerSubTab={brokerSubTab}
        onBrokerSubTabChange={handleNavigateBrokerSubTab}
        realEstateSubTab={realEstateSubTab}
        onRealEstateSubTabChange={handleNavigateRealEstateSubTab}
        weddingSubTab={weddingSubTab}
        onWeddingSubTabChange={handleNavigateWeddingSubTab}
        weddingHasActiveSlug={Boolean(activeWeddingSlug)}
        isWeddingHostLocked={isWeddingHostLocked}
        isMobileOpen={isWorkspaceOpen}
        onSeedDemo={handleSeedDemo}
        isLoadingDemo={isLoadingDemo}
        onCloseMobile={() => setIsWorkspaceOpen(false)}
        onOpenSystemLogs={() => setIsSystemLogsOpen(true)}
        onOpenEditWidgets={() => setIsEditWidgetsOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        disabledPages={Array.from(new Set([...(platformStatus?.disabledPages || []), ...salonPersonaDisabledPages]))}
        onOpenSettings={(opts) => {
          setSettingsInitialSection(null);
          setSettingsInitialAnchorId(null);
          setSettingsSearchFocus(Boolean(opts?.focusSearch));
          setIsSettingsOpen(true);
        }}
      />

      {/* ── Column 3+4 Wrapper: Slim Fixed Top Bar + Workspace / Pipo Split View ── */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative z-10">
        {/* Top Platform Bar (46px Fixed, Expands Automatically When Features Drawer Collapses) */}
        <Header
          activeTab={activeTab}
          onTabChange={handleNavigateTab}
          onBack={handleGoBack}
          tenant={tenant}
          onSeedDemo={handleSeedDemo}
          isLoadingDemo={isLoadingDemo}
          isWorkspaceOpen={isWorkspaceOpen}
          setIsWorkspaceOpen={setIsWorkspaceOpen}
          onSelectCustomer={setActiveCustomer}
          onToggleDarkMode={handleToggleTheme}
          isDarkMode={isDarkMode}
          onOpenNotifications={() => setIsNotificationOpen((prev) => !prev)}
          isNotificationOpen={isNotificationOpen}
          unreadNotificationCount={notificationManager.unreadCount}
          weddingHasActiveSlug={Boolean(activeWeddingSlug)}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenSettings={(section, opts) => {
            setSettingsInitialSection(section || null);
            setSettingsInitialAnchorId(opts?.anchorId || null);
            setSettingsSearchFocus(Boolean(opts?.focusSearch));
            setIsSettingsOpen(true);
          }}
          onOpenBilling={() => {
            setSettingsInitialSection('billing');
            setSettingsInitialAnchorId('billing-plan-wallet');
            setSettingsSearchFocus(false);
            setIsSettingsOpen(true);
          }}
          isPipoOpen={isPipoOpen}
          onTogglePipo={() => setIsPipoOpen((prev) => !prev)}
          onNavigateSubTab={(vert, subTab) => {
            if (vert === 'developer_os') handleNavigateDeveloperSubTab(subTab);
            else if (vert === 'broker_os') handleNavigateBrokerSubTab(subTab);
            else if (vert === 'salon') handleNavigateSalonSubTab(subTab);
            else if (vert === 'wedding_os') handleNavigateWeddingSubTab(subTab);
            else handleNavigateDentalSubTab(subTab);
          }}
          onHomeClick={() => {
            const currentSub = getSubTabForVertical(activeVertical);
            pushNavState(activeVertical, activeTab, currentSub, activeCustomer);
            if (activeVertical === 'salon') {
              setActiveTab('salon');
              setSalonSubTab('dashboard');
              syncUrlAndStorage('salon', 'salon', 'dashboard');
            } else if (activeVertical === 'developer_os') {
              setActiveTab('developer_os');
              setDeveloperSubTab('dashboard');
              syncUrlAndStorage('developer_os', 'developer_os', 'dashboard');
            } else if (activeVertical === 'broker_os') {
              setActiveTab('broker_os');
              setBrokerSubTab('dashboard');
              syncUrlAndStorage('broker_os', 'broker_os', 'dashboard');
            } else if (activeVertical === 'wedding_os') {
              setActiveTab('wedding_os');
              setWeddingSubTab('dashboard');
              syncUrlAndStorage('wedding_os', 'wedding_os', 'dashboard');
            } else if (activeVertical === 'real_estate') {
              setActiveTab('real_estate');
              setRealEstateSubTab('dashboard');
              syncUrlAndStorage('real_estate', 'real_estate', 'dashboard');
            } else {
              setActiveTab('dental');
              setDentalSubTab('dashboard');
              syncUrlAndStorage('dental', 'dental', 'dashboard');
            }
            setActiveCustomer(null);
          }}
        />
        <PlatformStatusBanner status={platformStatus} />

        {/* Client-Facing Actionable Resolution Banner (omitted when Event Planner OS is active) */}
        {activeVertical !== 'wedding_os' && (
          <ClientResolutionAlertBanner
            tenantId={tenant?.id || (tenant as any)?._id}
            onNavigateToTab={(tab) => handleNavigateTab(tab as TabType)}
          />
        )}

        {/* Demo Seeding Feedback Toast */}
        {seedNotice && (
          <div className="mx-4 mt-2.5 px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-medium flex items-center justify-between shadow-sm">
            <span>{seedNotice}</span>
            <button
              type="button"
              onClick={() => setSeedNotice(null)}
              className="text-emerald-700 hover:underline ml-3 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Workspace Row: Main System Canvas + Right Collapsible Pipo AI Drawer */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          <main
            id="tharo-bento-viewport"
            data-pipo-open={isPipoOpen ? 'true' : 'false'}
            onTouchStart={(e) => {
              if (typeof window === 'undefined' || window.innerWidth >= 1024 || e.touches.length !== 1) {
                swipeGestureRef.current = null;
                return;
              }
              const overlayOpen =
                isSettingsOpen ||
                isProfileOpen ||
                isNotificationOpen ||
                isSystemLogsOpen ||
                isEditWidgetsOpen ||
                isWorkspaceOpen ||
                isPipoOpen ||
                activeUtilityPanel !== null;
              const insideChatThread =
                activeTab === 'chats' &&
                (activeCustomer !== null || (activeVertical === 'wedding_os' && weddingMobileChatOpen));
              const inWeddingDockSwipe =
                activeVertical === 'wedding_os' &&
                ((activeTab === 'wedding_os' &&
                  (WEDDING_SUBTAB_SWIPE_ORDER as readonly string[]).includes(weddingSubTab)) ||
                  activeTab === 'profile');
              const inSwipeGroup =
                MOBILE_WA_SWIPE_ORDER.includes(activeTab) ||
                (activeVertical === 'wedding_os'
                  ? inWeddingDockSwipe
                  : MOBILE_DOCK_SWIPE_ORDER.includes(activeTab));

              if (overlayOpen || insideChatThread || !inSwipeGroup) {
                swipeGestureRef.current = null;
                return;
              }

              const touch = e.touches[0];
              const edgeBlocked =
                touch.clientX <= 24 || touch.clientX >= window.innerWidth - 24;

              let targetEl = e.target as HTMLElement | null;
              let ancestorBlocked = false;
              while (targetEl && targetEl !== e.currentTarget) {
                const tag = targetEl.tagName.toLowerCase();
                if (
                  tag === 'input' ||
                  tag === 'textarea' ||
                  tag === 'select' ||
                  targetEl.isContentEditable ||
                  targetEl.getAttribute('role') === 'slider' ||
                  targetEl.getAttribute('data-no-tab-swipe') === 'true'
                ) {
                  ancestorBlocked = true;
                  break;
                }
                const style = window.getComputedStyle(targetEl);
                const ox = style.overflowX;
                if (
                  (ox === 'auto' || ox === 'scroll') &&
                  targetEl.scrollWidth > targetEl.clientWidth + 6
                ) {
                  ancestorBlocked = true;
                  break;
                }
                targetEl = targetEl.parentElement;
              }

              swipeGestureRef.current = {
                startX: touch.clientX,
                startY: touch.clientY,
                startTime: Date.now(),
                blocked: edgeBlocked || ancestorBlocked
              };
            }}
            onTouchEnd={(e) => {
              const g = swipeGestureRef.current;
              swipeGestureRef.current = null;
              if (!g || g.blocked || e.changedTouches.length === 0) return;

              const touch = e.changedTouches[0];
              const dx = touch.clientX - g.startX;
              const dy = touch.clientY - g.startY;
              const dt = Date.now() - g.startTime;

              if (Math.abs(dx) < 68 || Math.abs(dx) <= Math.abs(dy) * 1.8 || dt > 750) {
                return;
              }

              if (MOBILE_WA_SWIPE_ORDER.includes(activeTab)) {
                const isBroadcastSwipeLocked =
                  (activeVertical === 'wedding_os' && !activeWeddingSlug) ||
                  (activeVertical === 'salon' &&
                    isExplicitSalonPersona &&
                    (salonPersona === 'stylist' || salonPersona === 'accountant'));
                const swipeOrder = isBroadcastSwipeLocked
                  ? MOBILE_WA_SWIPE_ORDER.filter((t) => t !== 'broadcast')
                  : MOBILE_WA_SWIPE_ORDER;
                const idx = swipeOrder.indexOf(activeTab);
                if (idx === -1) return;
                const nextIdx = dx < 0 ? idx + 1 : idx - 1;
                if (nextIdx >= 0 && nextIdx < swipeOrder.length) {
                  handleNavigateTab(swipeOrder[nextIdx], dx < 0 ? 1 : -1);
                }
                return;
              }

              if (activeVertical === 'wedding_os') {
                if (activeTab === 'profile') {
                  if (dx > 0) {
                    setTabSlideDir(-1);
                    handleNavigateWeddingSubTab(WEDDING_SUBTAB_SWIPE_ORDER[WEDDING_SUBTAB_SWIPE_ORDER.length - 1]);
                  }
                  return;
                }
                if (activeTab === 'wedding_os') {
                  const idx = (WEDDING_SUBTAB_SWIPE_ORDER as readonly string[]).indexOf(weddingSubTab);
                  if (idx === -1) return;
                  if (dx < 0 && idx === WEDDING_SUBTAB_SWIPE_ORDER.length - 1) {
                    handleNavigateTab('profile', 1);
                    return;
                  }
                  const nextIdx = dx < 0 ? idx + 1 : idx - 1;
                  if (nextIdx >= 0 && nextIdx < WEDDING_SUBTAB_SWIPE_ORDER.length) {
                    setTabSlideDir(dx < 0 ? 1 : -1);
                    handleNavigateWeddingSubTab(WEDDING_SUBTAB_SWIPE_ORDER[nextIdx]);
                  }
                }
                return;
              }

              const group = MOBILE_DOCK_SWIPE_ORDER.includes(activeTab)
                ? MOBILE_DOCK_SWIPE_ORDER
                : null;
              if (!group) return;

              const idx = group.indexOf(activeTab);
              const nextIdx = dx < 0 ? idx + 1 : idx - 1;
              if (nextIdx >= 0 && nextIdx < group.length) {
                handleNavigateTab(group[nextIdx], dx < 0 ? 1 : -1);
              }
            }}
            className={`flex-1 flex min-w-0 overflow-hidden relative ${
              isDarkMode ? 'bg-[#0c0c0f]' : 'bg-white'
            } transition-colors duration-200`}
          >
          <MaybeWeddingBundleProvider enabled={activeVertical === 'wedding_os'}>
          <motion.div
            key={
              activeVertical === 'wedding_os' && (activeTab === 'wedding_os' || activeTab === 'contacts')
                ? 'wedding_os_hub'
                : activeTab
            }
            initial={tabSlideDir !== 0 ? { opacity: 0.72, x: tabSlideDir * 28 } : { opacity: 0.88 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex min-w-0 min-h-0 h-full overflow-hidden transform-gpu will-change-transform"
          >
          {activeTab === 'chats' && (
            activeVertical === 'wedding_os' ? (
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
                <WeddingWhatsAppChatsView
                  isDarkMode={isDarkMode}
                  controlledWeddingSlug={activeWeddingSlug}
                  onWeddingSlugChange={handleSelectWeddingSlug}
                  onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                  onNavigateTab={(tab) => handleNavigateTab(tab as TabType)}
                  onMobileThreadOpenChange={setWeddingMobileChatOpen}
                />
              </div>
            ) : (
              <ChatsView
                tenant={tenant}
                activeCustomer={activeCustomer}
                onSelectCustomer={setActiveCustomer}
                onRefreshWallet={fetchTenantData}
                onOpenTemplates={() => handleNavigateTab('templates')}
                onOpenCalendar={() => handleNavigateTab('calendar')}
                isDarkMode={isDarkMode}
              />
            )
          )}

          {activeTab === 'contacts' && activeVertical !== 'wedding_os' && (
            <ContactsView
              tenant={tenant}
              isDarkMode={isDarkMode}
              onNavigateTab={handleNavigateTab}
              onLaunchCampaign={handleLaunchCampaignFromSegment}
              onOpenChat={(cust) => {
                setActiveCustomer(cust);
                handleNavigateTab('chats');
              }}
            />
          )}

          {activeTab === 'templates' && (
            activeVertical === 'wedding_os' ? (
              <WeddingTemplatesView
                isDarkMode={isDarkMode}
                onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                onSelectForBroadcast={(tplBody) => {
                  setWeddingBroadcastDraftBody(tplBody);
                  handleNavigateTab('broadcast');
                }}
              />
            ) : (
              <TemplatesView
                tenant={tenant}
                isDarkMode={isDarkMode}
                onNavigateTab={handleNavigateTab}
                activeCustomer={activeCustomer}
                onRefreshWallet={fetchTenantData}
                onSelectForBroadcast={(tplName) => {
                  setBroadcastDraft((prev: any) => ({
                    ...prev,
                    templateName: tplName
                  }));
                  handleNavigateTab('broadcast');
                }}
              />
            )
          )}

          {activeTab === 'simulator' && (
            <SimulatorView
              tenant={tenant}
              onRefreshData={fetchTenantData}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarView
              tenant={tenant}
              activeCustomer={activeCustomer}
              onRefreshWallet={fetchTenantData}
            />
          )}

          {activeTab === 'broadcast' && (
            activeVertical === 'wedding_os' ? (
              <WeddingBroadcastView
                isDarkMode={isDarkMode}
                initialTemplateBody={weddingBroadcastDraftBody}
                onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
              />
            ) : (
              <BroadcastView
                tenant={tenant}
                isDarkMode={isDarkMode}
                onNavigateTab={handleNavigateTab}
                onRefreshWallet={fetchTenantData}
                initialSegmentRules={broadcastDraft}
              />
            )
          )}

          {activeTab === 'connectors' && (
            activeVertical === 'wedding_os' ? (
              <WeddingConnectorsView
                isDarkMode={isDarkMode}
                onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
              />
            ) : (
              <ConnectorsView
                tenant={tenant}
                isDarkMode={isDarkMode}
                onNavigateTab={handleNavigateTab}
                onRefreshWallet={fetchTenantData}
              />
            )
          )}

          {activeTab === 'automation' && (
            activeVertical === 'wedding_os' ? (
              <WeddingAutomationsView
                isDarkMode={isDarkMode}
                onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
              />
            ) : (
              <AutomationView
                tenant={tenant}
                isDarkMode={isDarkMode}
                onNavigateTab={handleNavigateTab}
              />
            )
          )}

          {activeTab === 'suggestions' && (
            activeVertical === 'wedding_os' ? (
              <WeddingSuggestionsView
                isDarkMode={isDarkMode}
                tenant={tenant}
                onNavigateWeddingSubTab={handleNavigateWeddingSubTab}
                onNavigateTab={(tab) => handleNavigateTab(tab as TabType)}
                isPopupDismissed={isNextStepDismissed}
                onSetPopupDismissed={setIsNextStepDismissed}
                engine={suggestionsEngine}
                originPageGuide={originPageGuide}
                onExecuteTarget={handleExecuteSuggestionTarget}
              />
            ) : (
              <SuggestionsView
                tenant={tenant}
                onTabChange={handleNavigateTab}
                activeCustomer={activeCustomer}
                onSelectCustomer={setActiveCustomer}
                activeVertical={activeVertical}
                isPopupDismissed={isNextStepDismissed}
                onSetPopupDismissed={setIsNextStepDismissed}
                isDarkMode={isDarkMode}
                engine={suggestionsEngine}
                originPageGuide={originPageGuide}
                onExecuteTarget={handleExecuteSuggestionTarget}
              />
            )
          )}

          {activeTab === 'profile' && (
            <MobileProfileView
              isDarkMode={isDarkMode}
              onToggleDarkMode={handleToggleTheme}
              onOpenEditProfile={() => setIsProfileOpen(true)}
              onOpenSettings={(section, opts) => {
                setSettingsInitialSection(section || null);
                setSettingsInitialAnchorId(opts?.anchorId || null);
                setSettingsSearchFocus(Boolean(opts?.focusSearch));
                setIsSettingsOpen(true);
              }}
              onOpenSystemLogs={() => setIsSystemLogsOpen(true)}
              onSelectVertical={handleSelectVertical}
              canViewAuditLogs={canViewAuditLogs}
              isWeddingHostLocked={isWeddingHostLocked}
            />
          )}

          {activeTab === 'dental' && (
            <DentalHubView
              tenant={tenant}
              isDarkMode={isDarkMode}
              controlledSubTab={dentalSubTab}
              onSubTabChange={handleNavigateDentalSubTab}
              onSelectCustomer={setActiveCustomer}
              onNavigateToChats={() => handleNavigateTab('chats')}
            />
          )}

          {activeTab === 'salon' && (
            <SalonHubView
              tenant={tenant}
              isDarkMode={isDarkMode}
              controlledSubTab={salonSubTab}
              onSubTabChange={handleNavigateSalonSubTab}
              onSelectCustomer={setActiveCustomer}
              onNavigateToChats={() => handleNavigateTab('chats')}
              onOpenSettings={(section) => {
                setSettingsInitialSection((section as SettingsSectionId) || 'payments_gst');
                setIsSettingsOpen(true);
              }}
            />
          )}

          {activeTab === 'developer_os' && (
            <DeveloperOSHubView
              tenant={tenant}
              isDarkMode={isDarkMode}
              controlledSubTab={developerSubTab}
              onSubTabChange={handleNavigateDeveloperSubTab}
              onSelectCustomer={setActiveCustomer}
              onNavigateToChats={() => handleNavigateTab('chats')}
            />
          )}

          {activeTab === 'broker_os' && (
            <BrokerOSHubView
              tenant={tenant}
              isDarkMode={isDarkMode}
              controlledSubTab={brokerSubTab}
              onSubTabChange={handleNavigateBrokerSubTab}
              onSelectCustomer={setActiveCustomer}
              onNavigateToChats={() => handleNavigateTab('chats')}
            />
          )}

          {activeTab === 'real_estate' && (
            <RealEstateHubView
              tenant={tenant}
              isDarkMode={isDarkMode}
              controlledSubTab={realEstateSubTab}
              onSubTabChange={handleNavigateRealEstateSubTab}
              onSelectCustomer={setActiveCustomer}
              onNavigateToChats={() => handleNavigateTab('chats')}
              onBack={handleGoBack}
            />
          )}
          {(activeTab === 'wedding_os' || (activeVertical === 'wedding_os' && activeTab === 'contacts')) && (
            <WeddingPlannerHubView
              key="wedding-planner-hub"
              tenant={tenant}
              isDarkMode={isDarkMode}
              controlledSubTab={activeTab === 'contacts' ? 'contacts' : weddingSubTab}
              controlledWeddingSlug={activeWeddingSlug}
              onWeddingSlugChange={handleSelectWeddingSlug}
              onSubTabChange={handleNavigateWeddingSubTab}
              onNavigateToChats={() => handleNavigateTab('chats')}
              onNavigateToBroadcast={(tplBody) => {
                if (tplBody) setWeddingBroadcastDraftBody(tplBody);
                handleNavigateTab('broadcast');
              }}
              onActiveWeddingLifecycleResolved={(resolvedWedding) => {
                if (activeVertical !== 'wedding_os' || !resolvedWedding?._id) return;
                if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
                if (weddingHasExplicitSubtabRef.current) return;
                const wid = String(resolvedWedding._id);
                if (weddingMobileAutoLiveAppliedForRef.current === wid) return;
                weddingMobileAutoLiveAppliedForRef.current = wid;
                const stage = resolveWeddingLifecycleStage(resolvedWedding);
                if (stage === 'live' && weddingSubTab === 'dashboard') {
                  setWeddingSubTab('live_control');
                  syncUrlAndStorage(
                    'wedding_os',
                    activeTab,
                    'live_control',
                    resolvedWedding.subdomainSlug || null
                  );
                }
              }}
            />
          )}
          </motion.div>
          </MaybeWeddingBundleProvider>
        </main>

        {/* Right Collapsible Pipo AI Drawer (Antigravity IDE Style) */}
        <PipoAIDrawer
          isOpen={isPipoOpen}
          onClose={() => setIsPipoOpen(false)}
          onOpen={() => setIsPipoOpen(true)}
          tenantId={tenant?.id}
          vertical={activeVertical}
          activeSubTab={currentSubTab}
          onNavigateSubTab={(newSubTab) => navigateVerticalSubTab(activeVertical, newSubTab)}
          onActionComplete={fetchTenantData}
          isDarkMode={isDarkMode}
        />
        <TahoeDelegatedTooltips />
        </div>

        {/* Mobile Floating Fixed Dock (< lg): Golden Gate Optical Liquid Glass hovering over full-bleed canvas */}
        {!(activeTab === 'chats' && (activeCustomer !== null || (activeVertical === 'wedding_os' && weddingMobileChatOpen))) && (() => {
          if (activeVertical === 'wedding_os') {
            const WEDDING_DOCK_SLOTS = [
              { id: 'live_control', label: 'Live', Icon: Radio },
              { id: 'households', label: 'Guests', Icon: Users },
              { id: 'rooms', label: 'Rooms', Icon: BedDouble },
              { id: 'pickups', label: 'Pickups', Icon: Car },
            ] as const;
            const rawIdentity = (authUser?.name || authUser?.email || 'W').trim();
            const identityParts = rawIdentity.split(/[\s@._-]+/).filter(Boolean);
            const weddingAvatarInitials =
              identityParts.length >= 2
                ? `${identityParts[0][0]}${identityParts[1][0]}`.toUpperCase()
                : rawIdentity.slice(0, 2).toUpperCase() || 'W';
            const activeWedSub = weddingSubTab;
            const activeWedIdx =
              activeTab === 'profile'
                ? 4
                : activeTab === 'wedding_os'
                ? WEDDING_DOCK_SLOTS.findIndex((s) => s.id === activeWedSub)
                : -1;
            return (
              <nav
                aria-label="Wedding Mobile Navigation"
                className="fixed lg:hidden left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[460px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] h-[62px] p-[5px] rounded-full tahoe-golden-gate-dock salon-mobile-dock-shell z-30 select-none"
              >
                <div className="relative grid grid-cols-5 w-full h-full">
                  {activeWedIdx !== -1 && (
                    <div
                      aria-hidden="true"
                      style={{
                        width: '20%',
                        transform: `translate3d(${activeWedIdx * 100}%, 0, 0)`,
                      }}
                      className="pointer-events-none absolute top-0 bottom-0 left-0 z-0 h-full rounded-full bg-slate-900 dark:bg-white shadow-[0_4px_14px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.22)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    />
                  )}
                  {WEDDING_DOCK_SLOTS.map(({ id, label, Icon }) => {
                    const isSlotActive = activeTab === 'wedding_os' && activeWedSub === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleNavigateWeddingSubTab(id)}
                        data-testid={`wedding-mobile-dock-${id}`}
                        className={`relative z-10 h-full min-h-[44px] min-w-0 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                          isSlotActive
                            ? 'text-white dark:text-slate-900 font-semibold'
                            : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        <span className="text-[10px] leading-[1.15]">{label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('profile')}
                    aria-current={activeTab === 'profile' ? 'page' : undefined}
                    aria-label="Profile, Wallet & Settings"
                    data-testid="wedding-mobile-dock-profile"
                    className={`relative z-10 h-full min-h-[44px] min-w-0 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                      activeTab === 'profile'
                        ? 'text-white dark:text-slate-900 font-semibold'
                        : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-[#008069] text-white text-[9.5px] font-bold flex items-center justify-center shrink-0 ring-[1.5px] ${
                        presenceStatus === 'online'
                          ? 'ring-emerald-400/90'
                          : presenceStatus === 'inclinic'
                          ? 'ring-amber-400/90'
                          : presenceStatus === 'offline'
                          ? 'ring-rose-400/90'
                          : 'ring-slate-400/75'
                      }`}
                    >
                      {weddingAvatarInitials}
                    </span>
                    <span className="text-[10px] leading-[1.15]">Profile</span>
                  </button>
                </div>
              </nav>
            );
          }

          const activeDockIdx = MOBILE_DOCK_SWIPE_ORDER.indexOf(activeTab);
          const showDockPill = activeDockIdx !== -1;
          return (
            <nav
              aria-label="Mobile Navigation"
              className="fixed lg:hidden left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[420px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] h-[62px] p-[5px] rounded-full tahoe-golden-gate-dock salon-mobile-dock-shell z-30 select-none"
            >
              <div className="relative grid grid-cols-4 w-full h-full">
                {showDockPill && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ opacity: 0, x: `${activeDockIdx * 100}%` }}
                    animate={{ opacity: 1, x: `${activeDockIdx * 100}%` }}
                    transition={{
                      x: { type: 'spring', stiffness: 460, damping: 36, mass: 0.72 },
                      opacity: { duration: 0.14, ease: 'easeOut' },
                    }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/4 rounded-full bg-slate-900 dark:bg-white shadow-[0_4px_14px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.22)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)] will-change-transform"
                  />
                )}

                <button
                  type="button"
                  onClick={() => handleNavigateTab('automation')}
                  data-testid="mobile-dock-automate"
                  className={`relative z-10 h-full min-h-[44px] min-w-0 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                    activeTab === 'automation'
                      ? 'text-white dark:text-slate-900 font-semibold'
                      : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
                  }`}
                >
                  <Workflow className="w-[18px] h-[18px] shrink-0" />
                  <span className="text-[10.5px] leading-[1.15]">Automate</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateTab('connectors')}
                  data-testid="mobile-dock-connect"
                  className={`relative z-10 h-full min-h-[44px] min-w-0 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                    activeTab === 'connectors'
                      ? 'text-white dark:text-slate-900 font-semibold'
                      : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
                  }`}
                >
                  <Plug className="w-[18px] h-[18px] shrink-0" />
                  <span className="text-[10.5px] leading-[1.15]">Connect</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateTab('suggestions')}
                  data-testid="mobile-dock-suggestions"
                  className={`relative z-10 h-full min-h-[44px] min-w-0 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                    activeTab === 'suggestions'
                      ? 'text-white dark:text-slate-900 font-semibold'
                      : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
                  }`}
                >
                  <Sparkles className="w-[18px] h-[18px] shrink-0" />
                  <span className="text-[10.5px] leading-[1.15]">Suggestions</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateTab('profile')}
                  aria-current={activeTab === 'profile' ? 'page' : undefined}
                  aria-label="Profile, Wallet & Settings"
                  data-testid="mobile-dock-profile"
                  className={`relative z-10 h-full min-h-[44px] min-w-0 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                    activeTab === 'profile'
                      ? 'text-white dark:text-slate-900 font-semibold'
                      : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full bg-[#008069] text-white text-[9.5px] font-bold flex items-center justify-center shrink-0 ring-[1.5px] ${
                      presenceStatus === 'online'
                        ? 'ring-emerald-400/90'
                        : presenceStatus === 'inclinic'
                        ? 'ring-amber-400/90'
                        : presenceStatus === 'offline'
                        ? 'ring-rose-400/90'
                        : 'ring-slate-400/75'
                    }`}
                  >
                    {selectedPersona.avatarInitials}
                  </span>
                  <span className="text-[10.5px] leading-[1.15]">Profile</span>
                </button>
              </div>
            </nav>
          );
        })()}
      </div>

      {/* Cross-Page Optical Liquid Glass Next-Step Guide Popup */}
      <NextStepPopup
        isVisible={
          !isGuideOverlayBlocked &&
          ((suggestionsEngine.isReady && !suggestionsEngine.isPopupSuppressed && !isNextStepDismissed) ||
            Boolean(frictionSignal))
        }
        isDarkMode={isDarkMode}
        activeTab={activeTab}
        activeVertical={activeVertical}
        isMobileChat={
          activeTab === 'chats' &&
          (activeCustomer !== null || (activeVertical === 'wedding_os' && weddingMobileChatOpen))
        }
        suggestions={suggestionsEngine.popupQueue}
        pageGuide={suggestionsEngine.currentPageGuide}
        frictionSignal={frictionSignal}
        onDismissFriction={() => clearFrictionSignal()}
        onMutePageGuide={(key) => suggestionsEngine.muteGuideForPage(key)}
        onDismissPopup={(dismissedItem) => {
          setIsNextStepDismissed(true);
          suggestionsEngine.dismissSuggestion(dismissedItem.id);
          suggestionsEngine.suppressPopup();
          notificationManager.pushNotification(
            {
              type: 'system',
              sourceApp: 'suggestions',
              title: dismissedItem.title,
              body: dismissedItem.description,
              customerName: dismissedItem.customer?.name,
              phone: dismissedItem.customer?.phone,
              customerId: dismissedItem.customer?._id,
              actionTab: dismissedItem.targetTab,
              actionCustomer: dismissedItem.customer
                ? {
                    _id: dismissedItem.customer._id,
                    name: dismissedItem.customer.name,
                    phone: dismissedItem.customer.phone,
                  }
                : undefined,
              studioCommand: dismissedItem.studioCommand,
              suggestionId: dismissedItem.id,
              persist: true,
              priority: dismissedItem.phase === 'urgent' ? 'high' : 'normal',
            },
            { silent: true }
          );
        }}
        onMarkStepDone={(id) => suggestionsEngine.markSuggestionDone(id)}
        onSnoozeStep={(id, durationMs) => suggestionsEngine.snoozeSuggestion(id, durationMs)}
        onNavigateTab={handleNavigateTab}
        onSelectCustomer={setActiveCustomer}
        onExecuteTarget={handleExecuteSuggestionTarget}
      />

      {/* ── Root-Level Floating Overlays & Side-Anchored Tahoe Panels (Above Features Drawer & Workspace) ── */}
      <NotificationDrawer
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
          if (notif.sourceApp === 'salon_inventory' || notif.actionSubTab === 'inventory') {
            handleNavigateSalonSubTab('inventory');
            window.setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent('tharo:widget-drilldown', {
                  cancelable: true,
                  detail: {
                    vertical: 'salon',
                    widgetId: 'salon_retail_product_depletion',
                    targetSubTab: 'inventory',
                    payload: {
                      tab: 'inventory',
                      subPage: 'catalog',
                      stockFilter: 'risk',
                      openWatchlist: true,
                      label: 'Stock Alerts',
                    },
                  },
                })
              );
            }, 60);
            setIsNotificationOpen(false);
            return;
          }
          if (notif.actionTab) {
            if (notif.actionCustomer) {
              setActiveCustomer({
                _id:
                  notif.actionCustomer._id ||
                  (notif.actionCustomer.phone
                    ? notif.actionCustomer.phone.replace(/\D/g, '')
                    : 'c_active'),
                tenantId: tenant?.id || '',
                name: notif.actionCustomer.name || notif.title,
                phone: notif.actionCustomer.phone || '+919876543210',
                tags: ['Lead'],
                chatStatus: 'open',
                leadStage: 'Active Lead',
              } as Customer);
            }
            handleNavigateTab(notif.actionTab as TabType);
            if (notif.studioCommand) {
              dispatchStudioCommand(notif.studioCommand as StudioCommandPayload);
            }
            setIsNotificationOpen(false);
          } else if (notif.type === 'message' || notif.type === 'sla_breach') {
            handleNavigateTab('chats');
            setActiveCustomer({
              _id: notif.customerId || (notif.phone ? notif.phone.replace(/\D/g, '') : 'c_active'),
              tenantId: tenant?.id || '',
              name: notif.customerName || notif.title,
              phone: notif.phone || '+919876543210',
              tags: ['Lead'],
              chatStatus: 'open',
              leadStage: 'Active Lead'
            } as Customer);
          } else if (notif.type === 'wallet') {
            setIsWorkspaceOpen(true);
          } else if (notif.actionUrl) {
            window.location.href = notif.actionUrl;
          }
        }}
        onSelectCustomer={(idOrPhone) => {
          handleNavigateTab('chats');
          if (idOrPhone) {
            setActiveCustomer({
              _id: idOrPhone,
              tenantId: tenant?.id || '',
              name: idOrPhone,
              phone: idOrPhone,
              tags: ['Lead'],
              chatStatus: 'open',
              leadStage: 'Active Lead'
            } as Customer);
          }
        }}
        onTestNotification={() => {
          if (activeVertical === 'wedding_os') {
            notificationManager.pushNotification({
              type: 'message',
              sourceApp: 'wedding_os',
              title: 'New Wedding WhatsApp Reply',
              body: 'Verma Parivar: "Flight 6E-2045 lands at 10:15 AM, please share pickup car details."',
              customerName: 'Verma Parivar',
              phone: '+919820110000',
              actionTab: 'chats',
              priority: 'high'
            });
            return;
          }
          if (activeVertical === 'salon') {
            notificationManager.pushNotification({
              type: 'message',
              sourceApp: 'salon',
              title: 'New Salon WhatsApp Message',
              body: 'Ananya Rao: "Can we schedule my Keratin & Scalp Spa appointment for tomorrow at 4:30 PM?"',
              customerName: 'Ananya Rao',
              phone: '+919876543211',
              actionTab: 'salon',
              actionSubTab: 'schedule',
              priority: 'high'
            });
            return;
          }
          notificationManager.pushNotification({
            type: 'message',
            title: 'New WhatsApp Message',
            body: 'Riya Kapoor: "Can we schedule my consultation for tomorrow at 4:30 PM?"',
            customerName: 'Riya Kapoor',
            phone: '+919876543211',
            priority: 'high'
          });
        }}
        isDarkMode={isDarkMode}
      />

      <PersonalProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        tenant={tenant}
        isDarkMode={isDarkMode}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
          setSettingsInitialSection(null);
          setSettingsInitialAnchorId(null);
          setSettingsSearchFocus(false);
        }}
        tenant={tenant}
        isDarkMode={isDarkMode}
        initialSection={settingsInitialSection}
        initialAnchorId={settingsInitialAnchorId}
        initialSearchFocus={settingsSearchFocus}
      />

      <SystemLogsModal
        isOpen={isSystemLogsOpen && canViewAuditLogs}
        onClose={() => setIsSystemLogsOpen(false)}
        isDarkMode={isDarkMode}
        activeVertical={activeVertical}
        isSuperAdmin={isSuperAdmin}
        isPlatformDeveloper={isPlatformDeveloper}
        canEditLogs={canEditAuditLogs}
        onResolveAction={(cta) => {
          setIsSystemLogsOpen(false);
          if (cta.actionType === 'OPEN_TEMPLATES') {
            handleNavigateTab('templates');
          } else if (cta.actionType === 'RECHARGE_WALLET') {
            setSettingsInitialSection('billing');
            setIsSettingsOpen(true);
          } else if (cta.actionType === 'RETRY_CHANNEL') {
            handleNavigateTab('connectors');
          } else if (cta.actionType === 'NAVIGATE' && cta.route) {
            handleNavigateTab(cta.route as TabType);
          }
        }}
      />

      {isEditWidgetsOpen && (
        <ConnectedEditWidgetsModal
          isOpen={isEditWidgetsOpen}
          onClose={() => setIsEditWidgetsOpen(false)}
          vertical={activeVertical}
          branchId={currentBranch?.id}
          isSuperAdmin={isSuperAdmin}
          isMultiBranch={isMultiBranch}
          onOpenUpgradeModal={openUpgradeModal}
          isDarkMode={isDarkMode}
        />
      )}

      <UtilitySidePanels
        activePanel={activeUtilityPanel}
        onClose={() => setActiveUtilityPanel(null)}
        isDarkMode={isDarkMode}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenSettings={(sec) => {
          setSettingsInitialSection(sec || null);
          setSettingsInitialAnchorId(null);
          setSettingsSearchFocus(false);
          setIsSettingsOpen(true);
        }}
        onOpenSettingsSearch={() => {
          setSettingsInitialSection(null);
          setSettingsInitialAnchorId(null);
          setSettingsSearchFocus(true);
          setIsSettingsOpen(true);
        }}
        onOpenSystemLogs={() => setIsSystemLogsOpen(true)}
        onSelectVertical={handleSelectVertical}
        onSeedDemo={handleSeedDemo}
        isLoadingDemo={isLoadingDemo}
        isWeddingHostLocked={isWeddingHostLocked}
        weddingHasActiveSlug={Boolean(activeWeddingSlug)}
        workspaces={activeWorkspaces}
        activeTenantId={tenant?.id || null}
        onSwitchWorkspace={handleSwitchWorkspace}
      />

      <GlobalUpgradePlanModal />
    </div>
  );
}

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <BranchProvider>
        <HomeContent />
      </BranchProvider>
    </MotionConfig>
  );
}
