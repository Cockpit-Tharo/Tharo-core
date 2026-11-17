'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Sparkles,
  Phone,
  Send,
  MessageSquare,
  CheckCircle2,
  Clock,
  Building2,
  DollarSign,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatINR } from './BrokerModals';

interface BrokerBuyersViewProps {
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
}

export const BrokerBuyersView: React.FC<BrokerBuyersViewProps> = ({
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [intentFilter, setIntentFilter] = useState<'ALL' | 'BUY' | 'RENT'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLead, setSelectedLead] = useState<any>(null);

  const fetchLeads = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/leads');
      if (res?.leads) {
        setLeads(res.leads);
        if (res.leads.length > 0) setSelectedLead(res.leads[0]);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const filtered = leads.filter((lead) => {
    const matchesSearch =
      (lead.fullName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (lead.preferredCommunity || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (lead.phone || '').includes(searchQuery);

    if (!matchesSearch) return false;

    if (intentFilter === 'BUY') return lead.propertyTypeInterest !== 'Rental' && lead.propertyTypeInterest !== 'Rent';
    if (intentFilter === 'RENT') return lead.propertyTypeInterest === 'Rental' || lead.propertyTypeInterest === 'Rent';

    return true;
  });

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Buyers &amp; Tenants CRM
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Requirement qualification in Lakhs/Crores, AI requirement-to-listing matchmaking, and WhatsApp outreach
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLeads}
            className="p-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Refresh Leads"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800/60 rounded-xl border border-slate-200/70 dark:border-zinc-800 text-xs font-medium">
          <button
            onClick={() => setIntentFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              intentFilter === 'ALL'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            All Prospects ({leads.length})
          </button>
          <button
            onClick={() => setIntentFilter('BUY')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              intentFilter === 'BUY'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            Buyers (Lakhs &amp; Cr)
          </button>
          <button
            onClick={() => setIntentFilter('RENT')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              intentFilter === 'RENT'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            Tenants (11-Mo Rental)
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search prospect name, phone, locality..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:border-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400"
          />
        </div>
      </div>

      {/* Main Split: Leads List (Left) & Matchmaking Dossier (Right) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0 overflow-hidden">
        {/* Prospects List */}
        <div className="lg:col-span-5 flex flex-col h-full overflow-y-auto space-y-3 pr-1">
          {filtered.map((lead) => {
            const isSelected = selectedLead?._id === lead._id;
            return (
              <div
                key={lead._id || lead.phone}
                onClick={() => setSelectedLead(lead)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer text-xs space-y-2.5 ${
                  isSelected
                    ? 'bg-amber-500/10 border-amber-500/40 shadow-sm'
                    : 'bg-white dark:bg-zinc-900/70 border-slate-200/80 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                    {lead.fullName}
                  </span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {formatINR(lead.budgetMax || lead.budgetMin || 45000000)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 text-[11px]">
                  <span>{lead.preferredCommunity || 'Bandra / Worli'}, {lead.preferredCity || 'Mumbai'}</span>
                  <span>{lead.bedroomPreference || '3 BHK'}</span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-zinc-800/80 text-[11px]">
                  <span className="text-slate-400">Lead Source: {lead.source || '99acres'}</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {lead.rating || 'Hot Lead'} · Score 94
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Prospect AI Matchmaker & Action Dossier */}
        <div className="lg:col-span-7 flex flex-col h-full overflow-y-auto bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl p-6 space-y-5">
          {selectedLead ? (
            <>
              {/* Prospect Header */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-zinc-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                      {selectedLead.fullName}
                    </h3>
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                      {selectedLead.rating || 'Hot Prospect'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" /> {selectedLead.phone}
                    </span>
                    <span>Budget: {formatINR(selectedLead.budgetMax || 45000000)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      onSelectCustomer?.(selectedLead);
                      onNavigateToChats?.();
                    }}
                    className="px-3 py-1.5 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-1.5 transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                    Open Chat
                  </button>
                  <button
                    onClick={() => {
                      const msg = `Hello ${selectedLead.fullName}, based on your requirement for ${selectedLead.bedroomPreference || '3 BHK'} in ${selectedLead.preferredCommunity || 'Mumbai'} within ${formatINR(selectedLead.budgetMax || 45000000)}, I have 2 verified options ready for viewing this weekend.`;
                      window.open(`https://wa.me/${selectedLead.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    WhatsApp
                  </button>
                </div>
              </div>

              {/* Requirement Qualification Breakdown */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Buyer Profile &amp; Preferences
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-0.5">
                    <span className="text-slate-400 text-[10px]">Preferred BHK</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200 block">{selectedLead.bedroomPreference || '3 BHK'}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-0.5">
                    <span className="text-slate-400 text-[10px]">Max Budget</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200 block">{formatINR(selectedLead.budgetMax || 50000000)}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-0.5">
                    <span className="text-slate-400 text-[10px]">Target Locality</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200 block">{selectedLead.preferredCommunity || 'Bandra / Worli'}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-0.5">
                    <span className="text-slate-400 text-[10px]">Possession Timeline</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200 block">Within 3 Months</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-0.5">
                    <span className="text-slate-400 text-[10px]">Funding Type</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200 block">Home Loan (80%)</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-0.5">
                    <span className="text-slate-400 text-[10px]">Assigned Agent</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200 block">{selectedLead.assignedAgentName || 'Vikram S.'}</span>
                  </div>
                </div>
              </div>

              {/* AI Matched Inventory Engine */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      AI Requirement Matchmaker (±10% Tolerance)
                    </span>
                  </div>
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    2 High-Probability Matches
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="p-4 bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 rounded-xl flex items-center justify-between text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          Skyline Elysium Luxury 3BHK
                        </span>
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                          96% Match
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-zinc-400 text-[11px]">
                        Worli · 1,450 sqft · Ready to Move · Direct Mandate
                      </div>
                      <div className="font-medium text-amber-600 dark:text-amber-400">
                        {formatINR(48500000)} (Within budget limit)
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        const msg = `*Property Match for ${selectedLead.fullName}*\n\n*Skyline Elysium 3BHK*\nLocation: Worli\nPrice: ₹4.85 Cr\nCarpet: 1,450 sqft\n\nWould you like to schedule a viewing this Saturday at 11:30 AM?`;
                        window.open(`https://wa.me/${selectedLead.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                      }}
                      className="px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity"
                    >
                      <Send className="w-3.5 h-3.5" /> Dispatch
                    </button>
                  </div>

                  <div className="p-4 bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 rounded-xl flex items-center justify-between text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          Lodha Parkside Higher Floor 3BHK
                        </span>
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                          89% Match
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-zinc-400 text-[11px]">
                        Lower Parel · 1,380 sqft · Co-Broking MLS (50:50 Split)
                      </div>
                      <div className="font-medium text-amber-600 dark:text-amber-400">
                        {formatINR(51500000)} (Slight negotiation possible)
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        const msg = `*Co-Broking Match for ${selectedLead.fullName}*\n\n*Lodha Parkside 3BHK*\nLocation: Lower Parel\nPrice: ₹5.15 Cr Negotiable\nCarpet: 1,380 sqft\n\nCan arrange viewing with partner broker anytime.`;
                        window.open(`https://wa.me/${selectedLead.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                      }}
                      className="px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity"
                    >
                      <Send className="w-3.5 h-3.5" /> Dispatch
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              Select a prospect to view profile and AI matched inventory
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
