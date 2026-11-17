'use client';

import React, { useState } from 'react';
import { Customer, Tenant } from '@/types';
import { CountryCode } from '@/types/realEstate';
import { RealEstateDashboardView } from '../dashboard/RealEstateDashboardView';
import { RealEstateProjectsView } from '../projects/RealEstateProjectsView';
import { RealEstateInventoryView } from '../inventory/RealEstateInventoryView';
import { RealEstateLeadsView } from '../leads/RealEstateLeadsView';
import { RealEstateDealsView } from '../deals/RealEstateDealsView';
import { RealEstateSiteVisitsView } from '../site_visits/RealEstateSiteVisitsView';
import { DeveloperConstructionView } from '../construction/DeveloperConstructionView';
import { DeveloperChannelPartnersView } from '../channel_partners/DeveloperChannelPartnersView';
import { RealEstateRedevelopmentView } from '../redevelopment/RealEstateRedevelopmentView';
import { RealEstateMarketingView } from '../marketing/RealEstateMarketingView';
import { RealEstateDealRoomView } from '../deal_room/RealEstateDealRoomView';
import { RealEstateIntelligenceView } from '../intelligence/RealEstateIntelligenceView';

interface DeveloperOSHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

const SUBTAB_ALIASES: Record<string, string> = {
  milestones: 'construction',
  brokers: 'channel_partners',
  redevelopment: 'society_land',
  management: 'construction',
  rental_mgmt: 'deals'
};

export const DeveloperOSHubView: React.FC<DeveloperOSHubViewProps> = ({
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('IN');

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
        {currentSubTab === 'projects' && <RealEstateProjectsView />}
        {currentSubTab === 'inventory' && <RealEstateInventoryView />}
        {currentSubTab === 'leads' && (
          <RealEstateLeadsView
            onSelectCustomer={onSelectCustomer}
            onNavigateToChats={onNavigateToChats}
          />
        )}
        {currentSubTab === 'site_visits' && <RealEstateSiteVisitsView />}
        {currentSubTab === 'deals' && <RealEstateDealsView />}
        {currentSubTab === 'construction' && <DeveloperConstructionView />}
        {currentSubTab === 'channel_partners' && <DeveloperChannelPartnersView />}
        {currentSubTab === 'society_land' && <RealEstateRedevelopmentView />}
        {currentSubTab === 'marketing' && <RealEstateMarketingView />}
        {currentSubTab === 'deal_room' && <RealEstateDealRoomView />}
        {currentSubTab === 'intelligence' && <RealEstateIntelligenceView />}
      </main>
    </div>
  );
};
