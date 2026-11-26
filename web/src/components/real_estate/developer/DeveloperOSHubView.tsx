'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronUp, LayoutGrid } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { Customer, Tenant } from '@/types';
import { CountryCode } from '@/types/realEstate';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { RealEstateComplianceDrawer } from '../shared/RealEstateComplianceDrawer';
import { RealEstateDashboardView } from '../dashboard/RealEstateDashboardView';
import { DesktopFolderExplorer } from '../shared/DesktopFolderExplorer';
import { DeveloperClientsView } from '../clients/DeveloperClientsView';
import { RealEstateDealsView } from '../deals/RealEstateDealsView';
import { RealEstateSiteVisitsView } from '../site_visits/RealEstateSiteVisitsView';
import { DeveloperConstructionView } from '../construction/DeveloperConstructionView';
import { DeveloperChannelPartnersView } from '../channel_partners/DeveloperChannelPartnersView';
import { RealEstateRedevelopmentView } from '../redevelopment/RealEstateRedevelopmentView';
import { RealEstateDealRoomView } from '../deal_room/RealEstateDealRoomView';

const DEV_WIDGETS_KEY = 'tharo_developer_widgets_visible';
const DEV_WIDGETS_EVENT = 'tharo-developer-widgets-change';

const subscribeDevWidgetsStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(DEV_WIDGETS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(DEV_WIDGETS_EVENT, callback);
  };
};

const HEADERED_DEV_SUBTABS: Record<string, string> = {
  leads: 'Clients',
};

interface DeveloperOSHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

const SUBTAB_ALIASES: Record<string, string> = {
  clients: 'leads',
  milestones: 'construction',
  brokers: 'channel_partners',
  redevelopment: 'society_land',
  management: 'construction',
  rental_mgmt: 'deals',
  marketing: 'leads',
  intelligence: 'dashboard',
};

export const DeveloperOSHubView: React.FC<DeveloperOSHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('IN');
  const [complianceDrawerOpen, setComplianceDrawerOpen] = useState(false);
  const { isPipoOpen } = useAdaptiveWorkspaceLayout('developer-os-workspace');
  const showKpiWidgets = useSyncExternalStore(
    subscribeDevWidgetsStorage,
    () => {
      try {
        return window.localStorage.getItem(DEV_WIDGETS_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );
  const toggleKpiWidgets = () => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(DEV_WIDGETS_KEY, String(next));
      window.dispatchEvent(new Event(DEV_WIDGETS_EVENT));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const onOpenCompliance = () => setComplianceDrawerOpen(true);
    window.addEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
    return () => window.removeEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
  }, []);

  const currentSubTab = SUBTAB_ALIASES[controlledSubTab] || controlledSubTab;
  const pageHeaderTitle = HEADERED_DEV_SUBTABS[currentSubTab];

  const navigateTab = (subTab: string) => {
    const normalized = SUBTAB_ALIASES[subTab] || subTab;
    onSubTabChange?.(normalized);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="developer-os-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans"
      >
        <main
          className={`flex-1 flex flex-col min-h-0 ${
            pageHeaderTitle ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'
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
            <RealEstateDashboardView
              vertical="developer_os"
              onNavigateSubTab={navigateTab}
              selectedCountry={selectedCountry}
              onSelectCountry={setSelectedCountry}
            />
          )}
          {(currentSubTab === 'projects' || currentSubTab === 'inventory') && (
            <DesktopFolderExplorer
              scope="developer"
              initialFlatMode={currentSubTab === 'inventory'}
              onOpenDeals={() => navigateTab('deals')}
            />
          )}
          {currentSubTab === 'leads' && (
            <DeveloperClientsView
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              onSelectCustomer={onSelectCustomer}
              onNavigateToChats={onNavigateToChats}
            />
          )}
          {currentSubTab === 'site_visits' && <RealEstateSiteVisitsView vertical="developer_os" />}
          {currentSubTab === 'deals' && <RealEstateDealsView />}
          {currentSubTab === 'construction' && <DeveloperConstructionView />}
          {currentSubTab === 'channel_partners' && <DeveloperChannelPartnersView />}
          {currentSubTab === 'society_land' && <RealEstateRedevelopmentView />}
          {currentSubTab === 'deal_room' && (
            <RealEstateDealRoomView onOpenSettings={() => setComplianceDrawerOpen(true)} />
          )}
        </main>
        <RealEstateComplianceDrawer
          open={complianceDrawerOpen}
          onClose={() => setComplianceDrawerOpen(false)}
        />
      </div>
    </MotionConfig>
  );
};
