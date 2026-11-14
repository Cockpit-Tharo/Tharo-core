'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import { CountryCode } from '@/types/realEstate';

import { RealEstateDashboardView } from '../dashboard/RealEstateDashboardView';
import { RealEstateProjectsView } from '../projects/RealEstateProjectsView';
import { RealEstateInventoryView } from '../inventory/RealEstateInventoryView';
import { RealEstateLeadsView } from '../leads/RealEstateLeadsView';
import { RealEstateDealsView } from '../deals/RealEstateDealsView';
import { RealEstateRedevelopmentView } from '../redevelopment/RealEstateRedevelopmentView';
import { RealEstateMarketingView } from '../marketing/RealEstateMarketingView';
import { RealEstateDealRoomView } from '../deal_room/RealEstateDealRoomView';
import { RealEstateIntelligenceView } from '../intelligence/RealEstateIntelligenceView';

import {
  HardHat,
  Network,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building,
  Users,
  Percent,
  MessageCircle,
  FileText,
  Calendar,
  Layers,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  Search
} from 'lucide-react';

interface DeveloperOSHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
}

export const DeveloperOSHubView: React.FC<DeveloperOSHubViewProps> = ({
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
      {/* Zero Upper Bar - Full Height Subtab Rendering */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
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

/* ── SUB-VIEW: CIVIL CONSTRUCTION MILESTONES & SNAGGING ── */
const DeveloperConstructionView: React.FC = () => {
  const [activeProject, setActiveProject] = useState('Skyline Celestia');
  const milestones = [
    { id: 'm1', name: 'Excavation & Piling', targetDate: 'March 2024', status: 'Completed', progress: 100, architectCert: 'CERT-ARCH-01' },
    { id: 'm2', name: 'Basement & Plinth Level', targetDate: 'June 2024', status: 'Completed', progress: 100, architectCert: 'CERT-ARCH-02' },
    { id: 'm3', name: 'Podium 1 & 2 Slabs', targetDate: 'September 2024', status: 'Completed', progress: 100, architectCert: 'CERT-ARCH-03' },
    { id: 'm4', name: 'Tower A: Floors 1 to 15 Slabs', targetDate: 'January 2025', status: 'Completed', progress: 100, architectCert: 'CERT-ARCH-04' },
    { id: 'm5', name: 'Tower A: Floors 16 to 32 (Terrace)', targetDate: 'June 2025', status: 'In Progress', progress: 72, architectCert: 'Pending Final Pour' },
    { id: 'm6', name: 'Internal Brickwork & MEP Services', targetDate: 'October 2025', status: 'In Progress', progress: 48, architectCert: 'MEP Phase 2' },
    { id: 'm7', name: 'External Glazing & Elevation Façade', targetDate: 'February 2026', status: 'Scheduled', progress: 15, architectCert: 'Awaiting Materials' },
    { id: 'm8', name: 'Snagging Inspection & Occupancy (OC)', targetDate: 'June 2026', status: 'Scheduled', progress: 0, architectCert: 'Pre-OC Audit' }
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <HardHat className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Civil Construction Milestones & Key Handover
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track structural phases, architect Form-1 certifications, escrow demand triggers, and quality snagging.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeProject}
            onChange={(e) => setActiveProject(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="Skyline Celestia">Skyline Celestia (BKC, Mumbai)</option>
            <option value="Marina Crown Suites">Marina Crown Suites (Dubai Marina)</option>
          </select>
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Issue Demand Notice</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Overall Civil Progress</div>
          <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">68.5%</div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-2 overflow-hidden">
            <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: '68.5%' }} />
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Target Completion</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">June 2026</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">On Schedule (0 days delay)</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Milestone Demands Billed</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">₹142.8 Cr</div>
          <div className="text-[11px] text-slate-400 mt-1">72% collected into Escrow</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Open Snagging Defects</div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">14</div>
          <div className="text-[11px] text-slate-400 mt-1">Pre-handover audit in Tower A</div>
        </div>
      </div>

      {/* Milestones Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 font-bold text-xs uppercase tracking-wider text-slate-500">
          Construction Stage Breakdown & Architect Sign-Off
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {milestones.map((m) => (
            <div key={m.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${m.status === 'Completed' ? 'bg-emerald-500' : m.status === 'In Progress' ? 'bg-blue-500 animate-pulse' : 'bg-slate-300'}`} />
                  <span className="font-bold text-sm text-slate-900 dark:text-white">{m.name}</span>
                </div>
                <div className="text-xs text-slate-400 mt-1 flex items-center gap-3">
                  <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {m.targetDate}</span>
                  <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> {m.architectCert}</span>
                </div>
              </div>

              <div className="w-48">
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-500">{m.status}</span>
                  <span className="text-slate-900 dark:text-white">{m.progress}%</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-1.5 rounded-full ${m.status === 'Completed' ? 'bg-emerald-500' : 'bg-blue-600'}`}
                    style={{ width: `${m.progress}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── SUB-VIEW: CHANNEL PARTNER (CP) SOURCING NETWORK ── */
const DeveloperChannelPartnersView: React.FC = () => {
  const [search, setSearch] = useState('');
  const channelPartners = [
    { id: 'cp1', name: 'Apex Premier Realty LLP', rera: 'MH-RERA-A51800012345', slab: '3.0%', bookingsCount: 14, bookedValue: '₹58.2 Cr', status: 'Platinum CP', contact: '+91 98200 44110' },
    { id: 'cp2', name: 'Knight Frank India Desk', rera: 'MH-RERA-A51800000892', slab: '2.5%', bookingsCount: 8, bookedValue: '₹34.5 Cr', status: 'Gold CP', contact: '+91 98199 00221' },
    { id: 'cp3', name: 'Jones Lang LaSalle Sourcing', rera: 'MH-RERA-A51800099412', slab: '2.5%', bookingsCount: 6, bookedValue: '₹26.0 Cr', status: 'Gold CP', contact: '+91 98210 33441' },
    { id: 'cp4', name: 'Square Yards Partner Desk', rera: 'MH-RERA-A51800088190', slab: '2.0%', bookingsCount: 11, bookedValue: '₹21.4 Cr', status: 'Silver CP', contact: '+91 98110 55662' },
    { id: 'cp5', name: 'Better Homes Dubai CP Desk', rera: 'DLD-ORN-10294', slab: '2.5%', bookingsCount: 5, bookedValue: 'AED 18.2 M', status: 'International CP', contact: '+971 4 456 9900' }
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Network className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Channel Partner (CP) Sourcing & Broker Network
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage registered CP brokers, commission slab tiers, WhatsApp broadcast kits, and payout ledgers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs hover:bg-slate-50"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>Broadcast Collateral to CPs</span>
          </button>
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <Network className="w-3.5 h-3.5" />
            <span>+ Register New CP</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Active Channel Partners</div>
          <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">128 CPs</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">100% RERA Verified</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">CP Sourced Bookings</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">₹158.3 Cr</div>
          <div className="text-[11px] text-slate-400 mt-1">64% of total project sales</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Commission Disbursed</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">₹3.82 Cr</div>
          <div className="text-[11px] text-slate-400 mt-1">Average payout turnaround: 7 days</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Top Tier Slab</div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">3.0% + Escalator</div>
          <div className="text-[11px] text-slate-400 mt-1">Unlocked at ₹50 Cr volume</div>
        </div>
      </div>

      {/* CP Directory Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="font-bold text-xs uppercase tracking-wider text-slate-500">
            Registered Channel Partner Directory
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search CP name or RERA..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {channelPartners.map((cp) => (
            <div key={cp.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">{cp.name}</span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60">
                    {cp.status}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-1 flex items-center gap-3">
                  <span>RERA: {cp.rera}</span>
                  <span>Contact: {cp.contact}</span>
                </div>
              </div>

              <div className="flex items-center gap-6 text-xs">
                <div>
                  <div className="text-slate-400">Commission Slab</div>
                  <div className="font-bold text-blue-600 dark:text-blue-400">{cp.slab}</div>
                </div>
                <div>
                  <div className="text-slate-400">Units Booked</div>
                  <div className="font-bold text-slate-900 dark:text-white">{cp.bookingsCount}</div>
                </div>
                <div>
                  <div className="text-slate-400">Total Sourced Value</div>
                  <div className="font-bold text-emerald-600">{cp.bookedValue}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

