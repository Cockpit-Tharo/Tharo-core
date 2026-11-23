'use client';

import React, { useEffect, useState } from 'react';
import { Customer, Tenant } from '@/types';
import { BrokerInspectorProvider, useBrokerInspector } from './BrokerInspectorContext';
import { BrokerInspectorContainer } from './BrokerInspectorPanels';
import { RealEstateComplianceDrawer } from '../shared/RealEstateComplianceDrawer';
import { DesktopFolderExplorer } from '../shared/DesktopFolderExplorer';
import type { RealEstateProperty } from '@/types/realEstate';

// Dedicated Broker OS Components (Indian Real Estate Benchmark: Sell.Do + WhatsApp-First CRM + Brokerage ERP)
import { BrokerCockpitView } from './BrokerCockpitView';

const BrokerPropertiesWorkspace: React.FC = () => {
  const { openInspector } = useBrokerInspector();
  return (
    <DesktopFolderExplorer
      scope="broker"
      onOpenWhatsAppParser={() => openInspector('parser')}
      onOpenBrochure={(property: RealEstateProperty) =>
        openInspector('brochure', { property })
      }
    />
  );
};
import { BrokerBuyersView } from './BrokerBuyersView';
import { BrokerDealsView } from './BrokerDealsView';
import { BrokerCommissionsView } from './BrokerCommissionsView';
import { BrokerRentalsView } from './BrokerRentalsView';
import { BrokerMarketingView } from './BrokerMarketingView';
import { BrokerLegalRoomView } from './BrokerLegalRoomView';

// Reusable Shared Modules
import { RealEstateSiteVisitsView } from '../site_visits/RealEstateSiteVisitsView';
import { RealEstateIntelligenceView } from '../intelligence/RealEstateIntelligenceView';

interface BrokerOSHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

export const BrokerOSHubView: React.FC<BrokerOSHubViewProps> = ({
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [complianceDrawerOpen, setComplianceDrawerOpen] = useState(false);
  const currentSubTab = controlledSubTab;

  useEffect(() => {
    const onOpenCompliance = () => setComplianceDrawerOpen(true);
    window.addEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
    return () => window.removeEventListener('tharo:open-re-compliance-settings', onOpenCompliance);
  }, []);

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
          {currentSubTab === 'properties' && <BrokerPropertiesWorkspace />}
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
          {currentSubTab === 'deal_room' && (
            <BrokerLegalRoomView onOpenSettings={() => setComplianceDrawerOpen(true)} />
          )}
          {currentSubTab === 'intelligence' && <RealEstateIntelligenceView />}
        </main>
        {/* Tahoe macOS 26 Non-Blocking Right Split Inspector */}
        <BrokerInspectorContainer />
        <RealEstateComplianceDrawer
          open={complianceDrawerOpen}
          onClose={() => setComplianceDrawerOpen(false)}
        />
      </div>
    </BrokerInspectorProvider>
  );
};
