'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronUp, LayoutGrid } from 'lucide-react';
import { Customer, Tenant } from '@/types';
import { BrokerInspectorProvider, useBrokerInspector } from './BrokerInspectorContext';
import { BrokerInspectorContainer } from './BrokerInspectorPanels';
import { RealEstateComplianceDrawer } from '../shared/RealEstateComplianceDrawer';
import { DesktopFolderExplorer } from '../shared/DesktopFolderExplorer';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import type { RealEstateProperty } from '@/types/realEstate';

const BROKER_PROPERTIES_WIDGETS_KEY = 'tharo_broker_properties_widgets_visible';
const BROKER_PROPERTIES_WIDGETS_EVENT = 'tharo-broker-properties-widgets-change';

const subscribeWidgetsStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(BROKER_PROPERTIES_WIDGETS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(BROKER_PROPERTIES_WIDGETS_EVENT, callback);
  };
};

// Dedicated Broker OS Components (Indian Real Estate Benchmark: Sell.Do + WhatsApp-First CRM + Brokerage ERP)
import { MotionConfig } from 'framer-motion';
import { BrokerCockpitView } from './BrokerCockpitView';

const BrokerPropertiesWorkspace: React.FC<{
  showKpiWidgets: boolean;
  onDealCreated?: () => void;
  onOpenDeals?: () => void;
}> = ({ showKpiWidgets, onDealCreated, onOpenDeals }) => {
  const { openInspector } = useBrokerInspector();

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4">
      <DesktopFolderExplorer
        scope="broker"
        showKpiWidgets={showKpiWidgets}
        onOpenWhatsAppParser={() => openInspector('parser')}
        onOpenBrochure={(property: RealEstateProperty) =>
          openInspector('brochure', { property })
        }
        onDealCreated={onDealCreated}
        onOpenDeals={onOpenDeals}
      />
    </div>
  );
};
import { DeveloperClientsView } from '../clients/DeveloperClientsView';
import { BrokerDealsView } from './BrokerDealsView';
import { BrokerCommissionsView } from './BrokerCommissionsView';
import { BrokerRentalsView } from './BrokerRentalsView';
import { BrokerMarketingView } from './BrokerMarketingView';
import { BrokerLegalRoomView } from './BrokerLegalRoomView';

// Reusable Shared Modules
import { RealEstateSiteVisitsView } from '../site_visits/RealEstateSiteVisitsView';

const HEADERED_SUBTAB_TITLES: Record<string, string> = {
  properties: 'Properties & Mandates',
  leads: 'Clients',
  rental_mgmt: 'Assets & Leases',
  marketing: 'Growth & Portals',
};

interface BrokerOSHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

export const BrokerOSHubView: React.FC<BrokerOSHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [complianceDrawerOpen, setComplianceDrawerOpen] = useState(false);
  const currentSubTab = controlledSubTab === 'intelligence' ? 'dashboard' : controlledSubTab;
  const pageHeaderTitle = HEADERED_SUBTAB_TITLES[currentSubTab];
  const { isPipoOpen } = useAdaptiveWorkspaceLayout('broker-os-workspace');
  useTenantRealtimeEvents(tenant?.id);
  const showKpiWidgets = useSyncExternalStore(
    subscribeWidgetsStorage,
    () => {
      try {
        return window.localStorage.getItem(BROKER_PROPERTIES_WIDGETS_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );
  const toggleKpiWidgets = () => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(BROKER_PROPERTIES_WIDGETS_KEY, String(next));
      window.dispatchEvent(new Event(BROKER_PROPERTIES_WIDGETS_EVENT));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const onOpenCompliance = () => setComplianceDrawerOpen(true);
    window.addEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
    return () => window.removeEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
  }, []);

  const navigateTab = (subTab: string) => {
    onSubTabChange?.(subTab);
  };

  return (
    <MotionConfig reducedMotion="user">
      <BrokerInspectorProvider>
        <div
          id="broker-os-workspace"
          data-tahoe-tooltip-scope="true"
          className="@container relative flex-1 flex h-full overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans"
        >
          <TahoeDelegatedTooltips />
          <main
            className={`flex-1 flex flex-col min-h-0 ${
              pageHeaderTitle
                ? 'overflow-y-auto lg:overflow-hidden'
                : currentSubTab === 'dashboard'
                ? 'overflow-hidden'
                : 'overflow-y-auto'
            }`}
          >
          {pageHeaderTitle && (
            <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-row items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0">
              <div className="min-w-0 flex-1 py-0.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
                  {pageHeaderTitle}
                </h1>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={toggleKpiWidgets}
                  aria-pressed={showKpiWidgets}
                  data-tahoe-tooltip={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                  aria-label={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                  className={`h-8 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0 ${
                    showKpiWidgets
                      ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      : 'border-slate-300 dark:border-white/20 bg-slate-100/90 dark:bg-white/[0.08] hover:bg-slate-200/70 dark:hover:bg-white/[0.12] text-slate-800 dark:text-zinc-100'
                  }`}
                >
                  <LayoutGrid
                    className={`w-3.5 h-3.5 shrink-0 ${
                      showKpiWidgets
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                  {!isPipoOpen && (
                    <span className="hidden md:inline whitespace-nowrap">
                      {showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                    </span>
                  )}
                  {showKpiWidgets ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
              </div>
            </header>
          )}
          {currentSubTab === 'dashboard' && (
            <BrokerCockpitView
              tenant={tenant}
              isDarkMode={isDarkMode}
              onNavigateSubTab={navigateTab}
            />
          )}
          {currentSubTab === 'properties' && (
            <BrokerPropertiesWorkspace
              showKpiWidgets={showKpiWidgets}
              onDealCreated={() => navigateTab('deals')}
              onOpenDeals={() => navigateTab('deals')}
            />
          )}
          {currentSubTab === 'leads' && (
            <DeveloperClientsView
              tenant={tenant}
              vertical="broker_os"
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              onSelectCustomer={onSelectCustomer}
              onNavigateToChats={onNavigateToChats}
            />
          )}
          {currentSubTab === 'deals' && <BrokerDealsView />}
          {currentSubTab === 'site_visits' && <RealEstateSiteVisitsView vertical="broker_os" />}
          {currentSubTab === 'commissions' && <BrokerCommissionsView />}
          {currentSubTab === 'rental_mgmt' && (
            <BrokerRentalsView showKpiWidgets={showKpiWidgets} />
          )}
          {currentSubTab === 'marketing' && (
            <BrokerMarketingView showKpiWidgets={showKpiWidgets} />
          )}
          {currentSubTab === 'deal_room' && (
            <BrokerLegalRoomView onOpenSettings={() => setComplianceDrawerOpen(true)} />
          )}
        </main>
        {/* Tahoe macOS 26 Non-Blocking Right Split Inspector */}
        <BrokerInspectorContainer />
        <RealEstateComplianceDrawer
          open={complianceDrawerOpen}
          onClose={() => setComplianceDrawerOpen(false)}
        />
      </div>
    </BrokerInspectorProvider>
    </MotionConfig>
  );
};
