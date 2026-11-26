'use client';

import React, { useEffect, useState } from 'react';
import { Customer, Tenant } from '@/types';
import { CountryCode } from '@/types/realEstate';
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

  useEffect(() => {
    const onOpenCompliance = () => setComplianceDrawerOpen(true);
    window.addEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
    return () => window.removeEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
  }, []);

  const currentSubTab = SUBTAB_ALIASES[controlledSubTab] || controlledSubTab;

  const navigateTab = (subTab: string) => {
    const normalized = SUBTAB_ALIASES[subTab] || subTab;
    onSubTabChange?.(normalized);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans">
      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto">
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
  );
};
