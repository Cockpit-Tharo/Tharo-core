'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import { CountryCode } from '@/types/realEstate';

import { RealEstateDashboardView } from '../dashboard/RealEstateDashboardView';
import { RealEstatePropertiesView } from '../properties/RealEstatePropertiesView';
import { RealEstateLeadsView } from '../leads/RealEstateLeadsView';
import { RealEstateDealsView } from '../deals/RealEstateDealsView';
import { RealEstateSiteVisitsView } from '../site_visits/RealEstateSiteVisitsView';
import { RealEstateCommissionsView } from '../commissions/RealEstateCommissionsView';
import { RealEstateManagementView } from '../management/RealEstateManagementView';
import { RealEstateMarketingView } from '../marketing/RealEstateMarketingView';
import { RealEstateDealRoomView } from '../deal_room/RealEstateDealRoomView';
import { RealEstateIntelligenceView } from '../intelligence/RealEstateIntelligenceView';

interface BrokerOSHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: any) => void;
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
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('IN');
  const currentSubTab = controlledSubTab;

  const navigateTab = (subTab: string) => {
    onSubTabChange?.(subTab);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/60 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans">
      {/* Zero Upper Bar - Full Height Subtab Rendering for Broker OS */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {currentSubTab === 'dashboard' && (
          <RealEstateDashboardView
            vertical="broker_os"
            onNavigateSubTab={navigateTab}
            selectedCountry={selectedCountry}
            onSelectCountry={setSelectedCountry}
          />
        )}
        {currentSubTab === 'properties' && <RealEstatePropertiesView />}
        {currentSubTab === 'leads' && (
          <RealEstateLeadsView
            onSelectCustomer={onSelectCustomer}
            onNavigateToChats={onNavigateToChats}
          />
        )}
        {currentSubTab === 'deals' && <RealEstateDealsView />}
        {currentSubTab === 'site_visits' && <RealEstateSiteVisitsView />}
        {currentSubTab === 'commissions' && <RealEstateCommissionsView />}
        {currentSubTab === 'rental_mgmt' && <RealEstateManagementView />}
        {currentSubTab === 'marketing' && <RealEstateMarketingView />}
        {currentSubTab === 'deal_room' && <RealEstateDealRoomView />}
        {currentSubTab === 'intelligence' && <RealEstateIntelligenceView />}
      </main>
    </div>
  );
};

