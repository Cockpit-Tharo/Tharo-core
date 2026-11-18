'use client';

import React from 'react';
import { Tenant } from '@/types';
import { BrokerInspectorProvider } from './BrokerInspectorContext';
import { BrokerInspectorContainer } from './BrokerInspectorPanels';

// Dedicated Broker OS Components (Indian Real Estate Benchmark: Sell.Do + WhatsApp-First CRM + Brokerage ERP)
import { BrokerCockpitView } from './BrokerCockpitView';
import { BrokerInventoryView } from './BrokerInventoryView';
import { BrokerBuyersView } from './BrokerBuyersView';
import { BrokerDealsView } from './BrokerDealsView';
import { BrokerCommissionsView } from './BrokerCommissionsView';
import { BrokerRentalsView } from './BrokerRentalsView';
import { BrokerMarketingView } from './BrokerMarketingView';

// Reusable Shared Modules
import { RealEstateSiteVisitsView } from '../site_visits/RealEstateSiteVisitsView';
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
  const currentSubTab = controlledSubTab;

  const navigateTab = (subTab: string) => {
    onSubTabChange?.(subTab);
  };

  return (
    <BrokerInspectorProvider>
      <div className="flex-1 flex h-full overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans">
        <main className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          {currentSubTab === 'dashboard' && (
            <BrokerCockpitView onNavigateSubTab={navigateTab} />
          )}
          {currentSubTab === 'properties' && <BrokerInventoryView />}
          {currentSubTab === 'leads' && (
            <BrokerBuyersView
              onSelectCustomer={onSelectCustomer}
              onNavigateToChats={onNavigateToChats}
            />
          )}
          {currentSubTab === 'deals' && <BrokerDealsView />}
          {currentSubTab === 'site_visits' && <RealEstateSiteVisitsView />}
          {currentSubTab === 'commissions' && <BrokerCommissionsView />}
          {currentSubTab === 'rental_mgmt' && <BrokerRentalsView />}
          {currentSubTab === 'marketing' && <BrokerMarketingView />}
          {currentSubTab === 'deal_room' && <RealEstateDealRoomView />}
          {currentSubTab === 'intelligence' && <RealEstateIntelligenceView />}
        </main>
        {/* Tahoe macOS 26 Non-Blocking Right Split Inspector */}
        <BrokerInspectorContainer />
      </div>
    </BrokerInspectorProvider>
  );
};
