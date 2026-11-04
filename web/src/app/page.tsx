'use client';

import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient, getAuthToken, setStoredTenantId } from '@/lib/api';
import { Header } from '@/components/layout/Header';
import { FloatingNavRail } from '@/components/layout/FloatingNavRail';
import { ChatsView } from '@/components/chats/ChatsView';
import { SegmentsView } from '@/components/segments/SegmentsView';
import { TemplatesView } from '@/components/templates/TemplatesView';
import { SimulatorView } from '@/components/simulator/SimulatorView';
import { CalendarView } from '@/components/calendar/CalendarView';
import { BroadcastView } from '@/components/broadcast/BroadcastView';
import { ConnectorsView } from '@/components/connectors/ConnectorsView';
import { AutomationView } from '@/components/automation/AutomationView';
import { SuggestionsView } from '@/components/suggestions/SuggestionsView';
import { DentalHubView } from '@/components/dental/DentalHubView';
import { SalonHubView } from '@/components/salon/SalonHubView';
import { PipoFloatingMic } from '@/components/pipo/PipoFloatingMic';
import { useNotificationManager } from '@/hooks/useNotificationManager';
import { NotificationDrawer } from '@/components/notifications/NotificationDrawer';
import { UserProfileModal, SectionId } from '@/components/profile/UserProfileModal';
import { SystemLogsModal } from '@/components/admin/SystemLogsModal';
import { ClientResolutionAlertBanner } from '@/components/notifications/ClientResolutionAlertBanner';
import { useMobileKeyboardViewport } from '@/hooks/useMobileKeyboardViewport';
import { BranchProvider, useBranch } from '@/context/BranchContext';
import { UpgradePlanModal } from '@/components/profile/UpgradePlanModal';
import { getVerticalConfig } from '@/config/verticals';
import { IndustryVerticalId } from '@/config/verticals/types';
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
  Receipt
} from 'lucide-react';

function GlobalUpgradePlanModal() {
  const { isUpgradeModalOpen, closeUpgradeModal } = useBranch();
  return <UpgradePlanModal isOpen={isUpgradeModalOpen} onClose={closeUpgradeModal} />;
}

function HomeContent() {
  const { activeVertical, setActiveVertical } = useBranch();
  const [activeTab, setActiveTab] = useState<TabType>('dental');
  const [dentalSubTab, setDentalSubTab] = useState<string>('appointments');
  const [salonSubTab, setSalonSubTab] = useState<string>('dashboard');
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [initialSegmentRules, setInitialSegmentRules] = useState<any>(null);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileInitialSection, setProfileInitialSection] = useState<SectionId | null>(null);
  const [isSystemLogsOpen, setIsSystemLogsOpen] = useState(false);
  const [isNextStepDismissed, setIsNextStepDismissed] = useState(false);
  const modalHistoryPushedRef = useRef(false);

  // Native back navigation handling (Android back gesture & browser back button)
  useEffect(() => {
    const isAnyModalOpen = isProfileOpen || isWorkspaceOpen || isNotificationOpen || isSystemLogsOpen;
    if (isAnyModalOpen && !modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = true;
      try {
        window.history.pushState({ modalOpen: true }, '');
      } catch {}
    } else if (!isAnyModalOpen) {
      modalHistoryPushedRef.current = false;
    }

    const handlePopState = () => {
      if (isProfileOpen) {
        setIsProfileOpen(false);
        setProfileInitialSection(null);
      } else if (isWorkspaceOpen) {
        setIsWorkspaceOpen(false);
      } else if (isNotificationOpen) {
        setIsNotificationOpen(false);
      } else if (isSystemLogsOpen) {
        setIsSystemLogsOpen(false);
      }
      modalHistoryPushedRef.current = false;
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isProfileOpen, isWorkspaceOpen, isNotificationOpen, isSystemLogsOpen]);

  // In-App Navigation History Stack (for small back buttons across all views)
  const [navHistory, setNavHistory] = useState<Array<{
    tab: TabType;
    dentalSubTab?: string;
    activeCustomer?: Customer | null;
  }>>([]);

  const syncUrlAndStorage = (
    vert: IndustryVerticalId,
    tab: TabType,
    subTab?: string
  ) => {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem('tharo_active_vertical', vert);
      localStorage.setItem('tharo_active_tab', tab);
      if (vert === 'salon' && subTab) {
        localStorage.setItem('tharo_salon_subtab', subTab);
      } else if (vert === 'dental' && subTab) {
        localStorage.setItem('tharo_dental_subtab', subTab);
      }

      const url = new URL(window.location.href);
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
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Safe fallback
    }
  };

  const pushNavState = (currentTab: TabType, currentSubTab?: string, currentCustomer?: Customer | null) => {
    setNavHistory((prev) => {
      const last = prev[prev.length - 1];
      if (
        last &&
        last.tab === currentTab &&
        last.dentalSubTab === currentSubTab &&
        last.activeCustomer?._id === currentCustomer?._id
      ) {
        return prev;
      }
      return [...prev.slice(-30), { tab: currentTab, dentalSubTab: currentSubTab, activeCustomer: currentCustomer }];
    });
  };

  const handleNavigateTab = (newTab: TabType) => {
    if (newTab === activeTab) return;
    const currentSub = activeVertical === 'salon' ? salonSubTab : dentalSubTab;
    pushNavState(activeTab, currentSub, activeCustomer);
    setActiveTab(newTab);
    const vert: IndustryVerticalId = newTab === 'salon' ? 'salon' : (newTab === 'dental' ? 'dental' : activeVertical);
    if (newTab === 'salon' || newTab === 'dental') {
      setActiveVertical(vert);
    }
    syncUrlAndStorage(vert, newTab, vert === 'salon' ? salonSubTab : dentalSubTab);
    if (newTab !== 'broadcast') {
      setInitialSegmentRules(null);
    }
  };

  const handleNavigateDentalSubTab = (newSubTab: string) => {
    if (newSubTab === dentalSubTab && activeTab === 'dental') return;
    pushNavState(activeTab, dentalSubTab, activeCustomer);
    setDentalSubTab(newSubTab);
    setActiveTab('dental');
    setActiveVertical('dental');
    syncUrlAndStorage('dental', 'dental', newSubTab);
  };

  const handleNavigateSalonSubTab = (newSubTab: string) => {
    if (newSubTab === salonSubTab && activeTab === 'salon') return;
    pushNavState(activeTab, salonSubTab, activeCustomer);
    setSalonSubTab(newSubTab);
    setActiveTab('salon');
    setActiveVertical('salon');
    syncUrlAndStorage('salon', 'salon', newSubTab);
  };

  const handleGoBack = () => {
    if (navHistory.length > 0) {
      const previous = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveTab(previous.tab);
      const vert: IndustryVerticalId = previous.tab === 'salon' ? 'salon' : (previous.tab === 'dental' ? 'dental' : activeVertical);
      setActiveVertical(vert);
      if (previous.dentalSubTab) {
        if (vert === 'salon') {
          setSalonSubTab(previous.dentalSubTab);
        } else {
          setDentalSubTab(previous.dentalSubTab);
        }
      }
      if (previous.activeCustomer !== undefined) {
        setActiveCustomer(previous.activeCustomer);
      }
      syncUrlAndStorage(vert, previous.tab, previous.dentalSubTab);
    } else {
      // If history is empty, return to the active vertical dashboard
      if (activeVertical === 'salon') {
        if (activeTab !== 'salon' || salonSubTab !== 'dashboard') {
          setActiveTab('salon');
          setSalonSubTab('dashboard');
          setActiveCustomer(null);
          syncUrlAndStorage('salon', 'salon', 'dashboard');
        } else if (typeof window !== 'undefined' && window.history.length > 1) {
          window.history.back();
        }
      } else {
        if (activeTab !== 'dental' || dentalSubTab !== 'dashboard') {
          setActiveTab('dental');
          setDentalSubTab('dashboard');
          setActiveCustomer(null);
          syncUrlAndStorage('dental', 'dental', 'dashboard');
        } else if (typeof window !== 'undefined' && window.history.length > 1) {
          window.history.back();
        }
      }
    }
  };

  const notificationManager = useNotificationManager();
  useMobileKeyboardViewport();

  // Hydrate theme and active vertical, tab, and subtabs on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('tharo_theme');
      if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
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

        const storedVertical = localStorage.getItem('tharo_active_vertical') as IndustryVerticalId | null;
        const storedTab = localStorage.getItem('tharo_active_tab') as TabType | null;
        const storedSalonSubTab = localStorage.getItem('tharo_salon_subtab');
        const storedDentalSubTab = localStorage.getItem('tharo_dental_subtab');

        // Determine effective vertical: URL param > localStorage > default ('dental')
        let effectiveVertical: IndustryVerticalId = 'dental';
        if (urlVertical === 'salon' || (!urlVertical && storedVertical === 'salon') || (!urlVertical && !storedVertical && storedTab === 'salon')) {
          effectiveVertical = 'salon';
        } else if (urlVertical === 'real_estate' || (!urlVertical && storedVertical === 'real_estate') || (!urlVertical && !storedVertical && storedTab === 'real_estate')) {
          effectiveVertical = 'real_estate';
        } else if (urlVertical === 'dental' || (!urlVertical && storedVertical === 'dental')) {
          effectiveVertical = 'dental';
        }

        setActiveVertical(effectiveVertical);

        // Determine effective active tab: URL tab > stored tab > effectiveVertical
        let effectiveTab: TabType = effectiveVertical;
        if (urlTab) {
          effectiveTab = urlTab;
        } else if (storedTab) {
          if (storedTab === 'salon' || storedTab === 'dental' || storedTab === 'real_estate') {
            effectiveTab = effectiveVertical;
          } else {
            effectiveTab = storedTab;
          }
        } else {
          effectiveTab = effectiveVertical;
        }

        setActiveTab(effectiveTab);

        // Restore active subtabs
        let effectiveSubTab = 'dashboard';
        if (effectiveVertical === 'salon' || effectiveTab === 'salon') {
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setSalonSubTab(urlSubTab);
          } else if (storedSalonSubTab) {
            effectiveSubTab = storedSalonSubTab;
            setSalonSubTab(storedSalonSubTab);
          }
        } else {
          if (urlSubTab) {
            effectiveSubTab = urlSubTab;
            setDentalSubTab(urlSubTab);
          } else if (storedDentalSubTab) {
            effectiveSubTab = storedDentalSubTab;
            setDentalSubTab(storedDentalSubTab);
          }
        }

        // Keep URL and localStorage in sync
        syncUrlAndStorage(effectiveVertical, effectiveTab, effectiveSubTab);
      }
    } catch {
      // Safe fallback
    }
  }, []);

  // 45° Diagonal Slide Transition with W3C View Transitions API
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
    // Fallback if browser doesn't support View Transitions or user prefers reduced motion
    if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme();
      return;
    }

    doc.startViewTransition(() => {
      flushSync(() => {
        applyTheme();
      });
    });
  };

  // Load tenant metadata & authentication
  const fetchTenantData = async (forceRefresh = false) => {
    try {
      if (forceRefresh) {
        await getAuthToken(true);
      } else {
        await getAuthToken();
      }
      // Fetch tenant metadata
      let res;
      try {
        res = await apiClient('/api/tenants/tharo-demo/metadata');
      } catch (err: any) {
        const isAuthOrMissing =
          err.message?.includes('Tenant not found') ||
          err.message?.includes('404') ||
          err.message?.includes('Access denied') ||
          err.message?.includes('Not authenticated') ||
          err.message?.includes('token');

        if (isAuthOrMissing) {
          console.log('Bootstrapping demo tenant on fresh run...');
          await getAuthToken(true);
          try {
            await apiClient('/api/dev/seed-demo', { method: 'POST' });
          } catch {
            // Safe fallback if already initialized
          }
          await getAuthToken(true);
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
        });
      }
    } catch (err) {
      console.warn('Could not load tenant metadata:', err);
    }
  };

  useEffect(() => {
    fetchTenantData();
  }, []);

  const handleSeedDemo = async () => {
    setIsLoadingDemo(true);
    try {
      await getAuthToken(true);
      await apiClient('/api/dev/seed-demo', { method: 'POST' });
      await getAuthToken(true);
      await fetchTenantData(true);

      const vertical = getVerticalConfig(activeVertical);
      try {
        await apiClient(`${vertical.seeder.endpoint}${vertical.seeder.resetParam}`, { method: 'POST' });
      } catch (e) {
        console.warn(`${vertical.displayName} seeder note:`, e);
      }
      setSeedNotice(`${vertical.displayName} demo data loaded successfully. All mock data, templates and conversations ready.`);
      setTimeout(() => setSeedNotice(null), 4000);
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    } catch (err: any) {
      setSeedNotice(err.message || 'Failed to seed demo data.');
      setTimeout(() => setSeedNotice(null), 5000);
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const handleLaunchCampaignFromSegment = (segmentRules: any) => {
    setInitialSegmentRules(segmentRules);
    setActiveTab('broadcast');
  };

  // Contextual step suggestion for the current active tab
  const getContextualStepInfo = () => {
    switch (activeTab) {
      case 'chats':
        return {
          title: 'Active Inquiries',
          hint: 'Amit Verma awaiting consultation slot. 24h care window active (₹0 Meta fee).',
          cta: 'Book Slot or Dispatch',
          action: () => setActiveTab('templates')
        };
      case 'templates':
        return {
          title: '4 Templates Approved',
          hint: 'Meta-approved templates ready for broadcast dispatches or composer.',
          cta: 'Filter Audience in Segments',
          action: () => setActiveTab('segments')
        };
      case 'segments':
        return {
          title: '428 Audience Contacts Ready',
          hint: 'Criteria filtered. Ready to schedule outbound WhatsApp campaign.',
          cta: 'Launch in Broadcast',
          action: () => setActiveTab('broadcast')
        };
      case 'broadcast':
        return {
          title: 'Tier 10K Headroom Free (95.7%)',
          hint: 'Dispatches automatically paced at a safe 80 msg/sec to protect your WhatsApp number.',
          cta: 'View All Playbooks',
          action: () => setActiveTab('suggestions')
        };
      case 'automation':
        return {
          title: 'CTWA Lead Bot Active',
          hint: 'Lead bot qualification ready. Test execution in Flow Simulator.',
          cta: 'Open Flow Simulator',
          action: () => setActiveTab('simulator')
        };
      case 'calendar':
        return {
          title: 'Appointment Sync Active',
          hint: 'Booked consultations synced with Dental EHR domain adapter.',
          cta: 'Review Connectors',
          action: () => setActiveTab('connectors')
        };
      case 'connectors':
        return {
          title: 'Graph v21.0 Connected',
          hint: 'Meta webhook verified with HMAC SHA256 signature check.',
          cta: 'Explore Playbooks',
          action: () => setActiveTab('suggestions')
        };
      case 'dental':
        return {
          title: 'Dental Practice ERP Active',
          hint: '15 appointments scheduled today, 2 checked into lobby. Real-time chair queue active.',
          cta: 'View Live Queue',
          action: () => setActiveTab('dental')
        };
      default:
        return null;
    }
  };

  const currentStep = getContextualStepInfo();

  return (
    <div className={`flex h-[calc(100dvh-var(--keyboard-inset,0px))] w-full overflow-hidden ${
      isDarkMode 
        ? 'dark bg-[#090d16] text-slate-100' 
        : 'bg-[#f8fafc] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-50 via-[#f8fafc] to-[#eef2f7] text-[#111b21]'
    } font-sans antialiased transition-colors duration-300 relative`}>
      {/* Subtle Studio UI Ambient Diffusion Lighting (Tactile Clean / Studio UI) */}
      <div className="pointer-events-none absolute -top-32 left-1/4 w-[500px] h-[250px] rounded-full bg-emerald-500/4 dark:bg-emerald-500/8 blur-[100px]" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 w-[500px] h-[250px] rounded-full bg-indigo-500/4 dark:bg-indigo-500/8 blur-[100px]" />

      {/* ── Left Floating Expandable Workspace Hub Sidebar (Dental Clinic Operations & Base Platform) ── */}
      <FloatingNavRail
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleTheme}
        tenant={tenant}
        activeTab={activeTab}
        onTabChange={handleNavigateTab}
        activeVertical={activeVertical}
        onVerticalChange={(vert) => {
          setActiveVertical(vert);
          const targetTab: TabType = vert === 'salon' ? 'salon' : (vert === 'dental' ? 'dental' : 'real_estate');
          setActiveTab(targetTab);
          const currentSub = vert === 'salon' ? salonSubTab : dentalSubTab;
          syncUrlAndStorage(vert, targetTab, currentSub);
        }}
        dentalSubTab={dentalSubTab}
        onDentalSubTabChange={handleNavigateDentalSubTab}
        salonSubTab={salonSubTab}
        onSalonSubTabChange={handleNavigateSalonSubTab}
        onSeedDemo={handleSeedDemo}
        isLoadingDemo={isLoadingDemo}
        isMobileOpen={isWorkspaceOpen}
        onCloseMobile={() => setIsWorkspaceOpen(false)}
        onOpenSystemLogs={() => setIsSystemLogsOpen(true)}
      />

      {/* ── Main Viewport Column with Floating Top Bar & Bento Container ── */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative z-10">
        {/* Top Header */}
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
          onOpenNotifications={() => setIsNotificationOpen(true)}
          unreadNotificationCount={notificationManager.unreadCount}
          onOpenProfile={(section) => {
            setProfileInitialSection(section || null);
            setIsProfileOpen(true);
          }}
          onOpenBilling={() => {
            setProfileInitialSection('billing');
            setIsProfileOpen(true);
          }}
          onHomeClick={() => {
            const currentSub = activeVertical === 'salon' ? salonSubTab : dentalSubTab;
            pushNavState(activeTab, currentSub, activeCustomer);
            if (activeVertical === 'salon') {
              setActiveTab('salon');
              setSalonSubTab('dashboard');
              syncUrlAndStorage('salon', 'salon', 'dashboard');
            } else {
              setActiveTab('dental');
              setDentalSubTab('dashboard');
              syncUrlAndStorage('dental', 'dental', 'dashboard');
            }
            setActiveCustomer(null);
          }}
        />

        {/* Client-Facing Actionable Resolution Banner */}
        <ClientResolutionAlertBanner
          tenantId={tenant?.id || (tenant as any)?._id}
          onNavigateToTab={(tab) => handleNavigateTab(tab as TabType)}
        />



      {/* Floating System Toast Notice */}
      {seedNotice && (
        <div className="fixed top-16 right-4 z-50 bg-[#111b21] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 border border-white/10 animate-fade-in">
          <span>{seedNotice}</span>
          <button onClick={() => setSeedNotice(null)} className="text-white/60 hover:text-white font-bold ml-2">x</button>
        </div>
      )}

        {/* Main Bento View Shell with Depth-of-Field Rack Focus Entrance */}
        <main 
          key={activeTab}
          className={`flex-1 flex overflow-hidden relative mr-0 lg:mr-3 mb-0 lg:mb-3 rounded-none lg:rounded-3xl border-0 lg:border border-slate-200/70 dark:border-slate-800/80 shadow-bento ${
            isDarkMode ? 'bg-[#0f172a]' : 'bg-white'
          } transition-all duration-300 animate-rack-focus`}
        >
          {activeTab === 'chats' && (
            <ChatsView
              tenant={tenant}
              activeCustomer={activeCustomer}
              onSelectCustomer={setActiveCustomer}
              onRefreshWallet={fetchTenantData}
              onOpenTemplates={() => handleNavigateTab('templates')}
              onOpenCalendar={() => handleNavigateTab('calendar')}
              isDarkMode={isDarkMode}
            />
          )}

          {activeTab === 'segments' && (
            <SegmentsView
              tenant={tenant}
              onLaunchCampaign={handleLaunchCampaignFromSegment}
            />
          )}

          {activeTab === 'templates' && (
            <TemplatesView
              tenant={tenant}
              activeCustomer={activeCustomer}
              onRefreshWallet={fetchTenantData}
              onSelectForBroadcast={(_tplName) => {
                handleNavigateTab('broadcast');
              }}
            />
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
            <BroadcastView
              tenant={tenant}
              onRefreshWallet={fetchTenantData}
              initialSegmentRules={initialSegmentRules}
            />
          )}

          {activeTab === 'connectors' && (
            <ConnectorsView tenant={tenant} />
          )}

          {activeTab === 'automation' && (
            <AutomationView tenant={tenant} isDarkMode={isDarkMode} />
          )}

          {activeTab === 'suggestions' && (
            <SuggestionsView
              tenant={tenant}
              onTabChange={handleNavigateTab}
              activeCustomer={activeCustomer}
              onSelectCustomer={setActiveCustomer}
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
              onBack={handleGoBack}
            />
          )}
        </main>

        {/* Mobile Navigation Dock (Strictly hidden on Laptop & Desktop to prevent duplicate navigation) */}
        {!(activeTab === 'chats' && activeCustomer !== null) && (
          <nav className="lg:hidden mx-3 mb-3 h-14 bg-white/95 dark:bg-[#0b141a]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/90 rounded-full flex items-center justify-around text-[#54656f] dark:text-slate-400 shrink-0 z-30 select-none shadow-xl px-2">
            {activeTab === 'salon' ? (
              /* ── SALON & WELLNESS DEDICATED MOBILE DOCK ── */
              <>
                <button
                  onClick={() => handleNavigateSalonSubTab('dashboard')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    salonSubTab === 'dashboard'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Salon</span>
                </button>

                <button
                  onClick={() => handleNavigateSalonSubTab('schedule')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    salonSubTab === 'schedule'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Schedule</span>
                </button>

                <button
                  onClick={() => handleNavigateSalonSubTab('pos')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    salonSubTab === 'pos'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">POS</span>
                </button>

                <button
                  onClick={() => handleNavigateSalonSubTab('clients')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    salonSubTab === 'clients'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Clients</span>
                </button>

                <button
                  onClick={() => handleNavigateSalonSubTab('invoices')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    salonSubTab === 'invoices' || salonSubTab === 'expenses'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Billing</span>
                </button>

                <button
                  onClick={() => setIsWorkspaceOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  title="More salon operations"
                >
                  <Menu className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Menu</span>
                </button>
              </>
            ) : activeTab === 'dental' ? (
              /* ── DENTAL CLINIC ERP DEDICATED MOBILE DOCK ── */
              <>
                <button
                  onClick={() => handleNavigateDentalSubTab('dashboard')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    dentalSubTab === 'dashboard'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Clinic</span>
                </button>

                <button
                  onClick={() => handleNavigateDentalSubTab('appointments')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    dentalSubTab === 'appointments'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Schedule</span>
                </button>

                <button
                  onClick={() => handleNavigateDentalSubTab('patients')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    dentalSubTab === 'patients'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Patients</span>
                </button>

                <button
                  onClick={() => handleNavigateDentalSubTab('treatments')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    dentalSubTab === 'treatments'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Treatments</span>
                </button>

                <button
                  onClick={() => handleNavigateDentalSubTab('invoices')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 ${
                    dentalSubTab === 'invoices'
                      ? 'text-white bg-teal-600 px-3 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-teal-600 dark:hover:text-white'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Billing</span>
                </button>

                <button
                  onClick={() => setIsWorkspaceOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 transition py-1 px-2 rounded-full min-w-0 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  title="More clinic operations"
                >
                  <Menu className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Menu</span>
                </button>
              </>
            ) : (
              /* ── WHATSAPP MARKETING & CAMPAIGNS MOBILE DOCK ── */
              <>
                <button
                  onClick={() => handleNavigateTab('chats')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'chats' ? 'text-white bg-[#111b21] dark:bg-emerald-600 px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Chats</span>
                </button>

                <button
                  onClick={() => handleNavigateTab('automation')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'automation' ? 'text-white bg-[#008069] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <Workflow className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Studio</span>
                </button>

                <button
                  onClick={() => handleNavigateTab('segments')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'segments' ? 'text-white bg-[#111b21] dark:bg-white dark:text-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Audience</span>
                </button>

                <button
                  onClick={() => handleNavigateTab('templates')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'templates' ? 'text-white bg-[#111b21] dark:bg-white dark:text-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Templates</span>
                </button>

                <button
                  onClick={() => handleNavigateTab('broadcast')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'broadcast' ? 'text-white bg-[#111b21] dark:bg-white dark:text-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Campaigns</span>
                </button>

                <button
                  onClick={() => handleNavigateTab('connectors')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'connectors' ? 'text-white bg-[#111b21] dark:bg-white dark:text-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <Plug className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[9px] truncate">Connect</span>
                </button>

                <button
                  onClick={() => handleNavigateTab('suggestions')}
                  className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                    activeTab === 'suggestions' ? 'text-white bg-amber-500 px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21] dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span className="text-[9px] truncate">Tips</span>
                </button>
              </>
            )}
          </nav>
        )}

        {/* Real-time Notification Flyout Drawer */}
        <NotificationDrawer
          isOpen={isNotificationOpen}
          onClose={() => setIsNotificationOpen(false)}
          notifications={notificationManager.notifications}
          unreadCount={notificationManager.unreadCount}
          permission={notificationManager.permission}
          isSoundEnabled={notificationManager.isSoundEnabled}
          onRequestPermission={notificationManager.requestDesktopPermission}
          onToggleSound={notificationManager.toggleSound}
          onMarkAsRead={notificationManager.markAsRead}
          onMarkAllAsRead={notificationManager.markAllAsRead}
          onClearAll={notificationManager.clearAll}
          onSelectCustomer={(_idOrPhone) => {
            setActiveTab('chats');
          }}
          onTestNotification={() => {
            notificationManager.pushNotification({
              type: 'message',
              title: 'New WhatsApp Message',
              body: 'Dr. Priya Mehta: "Can we schedule the dental consultation for tomorrow at 4:30 PM?"',
              customerName: 'Dr. Priya Mehta',
              phone: '+919876543210',
              priority: 'high'
            });
          }}
          isDarkMode={isDarkMode}
        />

        {/* Valid & Filled Operator/Business Profile Modal */}
        <UserProfileModal
          isOpen={isProfileOpen}
          onClose={() => {
            setIsProfileOpen(false);
            setProfileInitialSection(null);
          }}
          tenant={tenant}
          isDarkMode={isDarkMode}
          initialSection={profileInitialSection}
        />

        {/* Super Admin System Audit & Resolution Logs Modal */}
        <SystemLogsModal
          isOpen={isSystemLogsOpen}
          onClose={() => setIsSystemLogsOpen(false)}
          isDarkMode={isDarkMode}
          initialVertical={activeVertical}
        />

        {/* Pipo AI: Silent Voice-to-Action Copilot (Alt+V) */}
        <PipoFloatingMic
          tenantId={tenant?.id}
          onActionComplete={fetchTenantData}
          isMobileChat={activeTab === 'chats' && activeCustomer !== null}
        />

        {/* Global Multi-Branch Upgrade Plan Modal */}
        <GlobalUpgradePlanModal />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <BranchProvider>
      <HomeContent />
    </BranchProvider>
  );
}
