'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import { RealEstateSubTab, RealEstateOperatingMode, CountryCode } from '@/types/realEstate';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import {
  Building2,
  LayoutDashboard,
  Users,
  CalendarDays,
  FileCheck,
  Receipt,
  Grid3X3,
  Layers,
  KeyRound,
  Hammer,
  Sparkles,
  ShieldCheck,
  BrainCircuit,
  ArrowLeft,
  Building,
  RefreshCw,
  Globe
} from 'lucide-react';

import { RealEstateDashboardView } from './dashboard/RealEstateDashboardView';
import { RealEstateLeadsView } from './leads/RealEstateLeadsView';
import { RealEstatePropertiesView } from './properties/RealEstatePropertiesView';
import { RealEstateProjectsView } from './projects/RealEstateProjectsView';
import { RealEstateInventoryView } from './inventory/RealEstateInventoryView';
import { RealEstateDealsView } from './deals/RealEstateDealsView';
import { RealEstateSiteVisitsView } from './site_visits/RealEstateSiteVisitsView';
import { RealEstateCommissionsView } from './commissions/RealEstateCommissionsView';
import { RealEstateManagementView } from './management/RealEstateManagementView';
import { RealEstateRedevelopmentView } from './redevelopment/RealEstateRedevelopmentView';
import { RealEstateMarketingView } from './marketing/RealEstateMarketingView';
import { RealEstateDealRoomView } from './deal_room/RealEstateDealRoomView';
import { RealEstateIntelligenceView } from './intelligence/RealEstateIntelligenceView';

interface RealEstateHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
  onBack?: () => void;
}

export const RealEstateHubView: React.FC<RealEstateHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats,
  onBack
}) => {
  const currentSubTab = (controlledSubTab || 'dashboard') as RealEstateSubTab;
  const { currentBranch } = useBranch();
  const [operatingMode, setOperatingMode] = useState<RealEstateOperatingMode>('brokerage');
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('GLOBAL');
  const [isSeeding, setIsSeeding] = useState(false);

  const handleSeedDemo = async () => {
    try {
      setIsSeeding(true);
      await apiClient('/api/real-estate/seed-mock?reset=true');
      alert('Real Estate demo dataset refreshed with Dubai and India portfolios!');
      window.location.reload();
    } catch (err: any) {
      alert(`Error seeding demo: ${err.message}`);
    } finally {
      setIsSeeding(false);
    }
  };

  const navigateTab = (subTab: string) => {
    onSubTabChange?.(subTab);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/60 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans">
      {/* ── UNIFIED REAL ESTATE ACTION HEADER BAR ── */}
      <header className="px-4 sm:px-6 py-2.5 bg-white/95 dark:bg-[#0f172a]/95 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Active Module Identity */}
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 sm:px-2 sm:py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition flex items-center gap-1 text-xs font-semibold shrink-0 cursor-pointer shadow-2xs group"
              title="Go back"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}

          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-2xs">
            {currentSubTab === 'dashboard' && <LayoutDashboard className="w-4 h-4" />}
            {currentSubTab === 'leads' && <Users className="w-4 h-4" />}
            {currentSubTab === 'properties' && <Building2 className="w-4 h-4" />}
            {currentSubTab === 'projects' && <Layers className="w-4 h-4" />}
            {currentSubTab === 'inventory' && <Grid3X3 className="w-4 h-4" />}
            {currentSubTab === 'deals' && <FileCheck className="w-4 h-4" />}
            {currentSubTab === 'site_visits' && <CalendarDays className="w-4 h-4" />}
            {currentSubTab === 'commissions' && <Receipt className="w-4 h-4" />}
            {currentSubTab === 'management' && <KeyRound className="w-4 h-4" />}
            {currentSubTab === 'redevelopment' && <Hammer className="w-4 h-4" />}
            {currentSubTab === 'marketing' && <Sparkles className="w-4 h-4" />}
            {currentSubTab === 'deal_room' && <ShieldCheck className="w-4 h-4" />}
            {currentSubTab === 'intelligence' && <BrainCircuit className="w-4 h-4" />}
          </div>

          <div className="min-w-0">
            <h1 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {currentSubTab === 'dashboard' && 'Real Estate Command Cockpit'}
              {currentSubTab === 'leads' && 'Buyer CRM & Lead Ingestion'}
              {currentSubTab === 'properties' && 'Property Catalog & Listings'}
              {currentSubTab === 'projects' && 'Developer Master Projects'}
              {currentSubTab === 'inventory' && 'Unit Inventory & Cost Sheets'}
              {currentSubTab === 'deals' && 'Deals, Offers & Negotiations'}
              {currentSubTab === 'site_visits' && 'Site Visits & Logistics'}
              {currentSubTab === 'commissions' && 'Brokerage Splits & Payouts'}
              {currentSubTab === 'management' && 'Property Management & Leases'}
              {currentSubTab === 'redevelopment' && 'Society Redevelopment & Land'}
              {currentSubTab === 'marketing' && 'Campaigns & Attribution'}
              {currentSubTab === 'deal_room' && 'Deal Room & Compliance-as-Code'}
              {currentSubTab === 'intelligence' && 'Pipo AI Revenue Recovery'}
            </h1>
          </div>
        </div>

        {/* Center: Real Estate Internal Operating Mode Switcher Pills */}
        <div className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => {
              setOperatingMode('brokerage');
              navigateTab('leads');
            }}
            className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
              operatingMode === 'brokerage'
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Brokerage OS
          </button>
          <button
            type="button"
            onClick={() => {
              setOperatingMode('developer');
              navigateTab('inventory');
            }}
            className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
              operatingMode === 'developer'
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Developer OS
          </button>
          <button
            type="button"
            onClick={() => {
              setOperatingMode('management');
              navigateTab('management');
            }}
            className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
              operatingMode === 'management'
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Property Mgmt
          </button>
          <button
            type="button"
            onClick={() => {
              setOperatingMode('redevelopment');
              navigateTab('redevelopment');
            }}
            className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
              operatingMode === 'redevelopment'
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Redevelopment & Land
          </button>
        </div>

        {/* Right: Branch Info & Seed Demo Action */}
        <div className="flex items-center gap-2">
          {/* Branch Badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
            <Building className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="truncate max-w-[150px]">
              {currentBranch?.name || 'Skyline Realty BKC'}
            </span>
          </div>

          {/* Seed Demo Action Button */}
          <button
            type="button"
            onClick={handleSeedDemo}
            disabled={isSeeding}
            className="px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-semibold text-xs transition flex items-center gap-1 cursor-pointer shadow-2xs"
            title="Reload Demo Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSeeding ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Load Demo</span>
          </button>
        </div>
      </header>

      {/* ── ACTIVE SUBTAB VIEW BODY ── */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {currentSubTab === 'dashboard' && (
          <RealEstateDashboardView
            onNavigateSubTab={navigateTab}
            selectedCountry={selectedCountry}
            onSelectCountry={setSelectedCountry}
          />
        )}
        {currentSubTab === 'leads' && (
          <RealEstateLeadsView
            onSelectCustomer={onSelectCustomer}
            onNavigateToChats={onNavigateToChats}
          />
        )}
        {currentSubTab === 'properties' && <RealEstatePropertiesView />}
        {currentSubTab === 'projects' && <RealEstateProjectsView />}
        {currentSubTab === 'inventory' && <RealEstateInventoryView />}
        {currentSubTab === 'deals' && <RealEstateDealsView />}
        {currentSubTab === 'site_visits' && <RealEstateSiteVisitsView />}
        {currentSubTab === 'commissions' && <RealEstateCommissionsView />}
        {currentSubTab === 'management' && <RealEstateManagementView />}
        {currentSubTab === 'redevelopment' && <RealEstateRedevelopmentView />}
        {currentSubTab === 'marketing' && <RealEstateMarketingView />}
        {currentSubTab === 'deal_room' && <RealEstateDealRoomView />}
        {currentSubTab === 'intelligence' && <RealEstateIntelligenceView />}
      </main>
    </div>
  );
};
