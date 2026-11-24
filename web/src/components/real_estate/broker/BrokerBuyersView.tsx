'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  Search,
  Sparkles,
  Phone,
  Send,
  MessageSquare,
  Building2,
  RefreshCw,
  UserCheck
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatINR } from './BrokerInspectorPanels';
import { TAB_SPRING } from './BrokerInspectorContext';
import styles from './BrokerOS.module.css';

interface BrokerBuyersViewProps {
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
}

type IntentFilter = 'ALL' | 'BUY' | 'RENT';

const INTENT_CONFIG: { id: IntentFilter; label: string }[] = [
  { id: 'ALL', label: 'All Prospects' },
  { id: 'BUY', label: 'Buyers (Lakhs & Cr)' },
  { id: 'RENT', label: 'Tenants (11-Mo Rental)' }
];

export const BrokerBuyersView: React.FC<BrokerBuyersViewProps> = ({
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [intentFilter, setIntentFilter] = useState<IntentFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLead, setSelectedLead] = useState<any>(null);

  const fetchLeads = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/leads?vertical=broker_os');
      if (res?.leads) {
        setLeads(res.leads);
        if (res.leads.length > 0) setSelectedLead(res.leads[0]);
      }
    } catch {
      // Graceful fallback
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
    <div className="relative flex-1 flex flex-col h-full overflow-hidden p-6 space-y-6">
      {/* Sibling DOM Layer 1 Outer Mist Tray */}
      <div
        className={`pointer-events-none absolute -inset-2 rounded-[34px] z-0 hidden dark:block ${styles.trayGlassDark}`}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute -inset-2 rounded-[34px] z-0 block dark:hidden ${styles.trayGlassLight}`}
        aria-hidden="true"
      />

      <div className="relative z-10 flex-1 flex flex-col min-h-0 space-y-6">
        {/* Unboxed Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pt-1 pb-1">
          <div>
            <h2 className="text-[20px] font-semibold text-slate-900 dark:text-zinc-100">
              Buyers & Tenants CRM
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Requirement qualification in Lakhs/Crores, AI requirement-to-listing matchmaking, and WhatsApp outreach
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLeads}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh Leads"
              aria-label="Refresh Leads"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div
            className={`flex items-center p-1 rounded-xl flex-wrap ${styles.segmentedTrackLight} dark:${styles.segmentedTrackDark}`}
            role="tablist"
          >
            {INTENT_CONFIG.map((tab) => {
              const isSelected = intentFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setIntentFilter(tab.id)}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors select-none ${
                    isSelected
                      ? 'text-slate-900 dark:text-zinc-100 font-semibold'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="broker-buyers-intent"
                      className="absolute inset-0 bg-white dark:bg-white/15 rounded-lg shadow-sm"
                      transition={TAB_SPRING}
                    />
                  )}
                  <span className="relative z-10">
                    {tab.label}
                    {tab.id === 'ALL' && ` (${leads.length})`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search prospect name, phone..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 transition-all"
            />
          </div>
        </div>

        {/* Main Split: Leads List (Left) & Matchmaking Dossier (Right) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0 overflow-hidden">
          {/* Prospects List (Left Column) */}
          <div className="lg:col-span-5 flex flex-col h-full overflow-y-auto space-y-3 pr-1">
            {filtered.map((lead) => {
              const isSelected = selectedLead?._id === lead._id;
              const isTenant = lead.propertyTypeInterest === 'Rental' || lead.propertyTypeInterest === 'Rent';

              return (
                <div
                  key={lead._id || lead.phone}
                  onClick={() => setSelectedLead(lead)}
                  className={`p-4 rounded-2xl cursor-pointer text-xs space-y-2.5 transition-colors ${
                    isSelected
                      ? 'bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/40 shadow-sm'
                      : `${styles.cardGlassLight} dark:${styles.cardGlassDark}`
                  } ${styles.stationaryHover}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`${styles.squircleSolid} ${isTenant ? 'bg-sky-600' : 'bg-amber-500'} text-white shadow-sm`}>
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-semibold text-sm text-slate-900 dark:text-zinc-100 block">
                          {lead.fullName || lead.name}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {lead.preferredCommunity || lead.preferredLocations?.[0] || 'Unassigned'}
                          {lead.preferredCity ? `, ${lead.preferredCity}` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-amber-600 dark:text-amber-400 text-xs">
                      {formatINR(lead.budgetMax || lead.budgetMin || 45000000)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
                    <span>{lead.bedroomPreference || lead.preferredType || '—'} · Source: {lead.source || 'Direct'}</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {lead.rating ? `${lead.rating} Lead` : 'Unrated'} · Score {lead.score ?? '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Prospect AI Matchmaker & Action Dossier (Right Column) */}
          <div className={`lg:col-span-7 flex flex-col h-full overflow-y-auto rounded-2xl p-6 space-y-5 ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}>
            {selectedLead ? (
              <>
                {/* Prospect Header with Solid Squircle */}
                <div className="flex items-start justify-between pb-3">
                  <div className="flex items-start gap-3">
                    <div className={`${styles.squircleSolid} bg-indigo-600 text-white shadow-sm shadow-indigo-600/25`}>
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                          {selectedLead.fullName}
                        </h3>
                        <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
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
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCustomer?.(selectedLead);
                        onNavigateToChats?.();
                      }}
                      className={`px-3 py-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                      Open Chat
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const msg = `Hello ${selectedLead.fullName}, based on your requirement for ${selectedLead.bedroomPreference || '3 BHK'} in ${selectedLead.preferredCommunity || 'Mumbai'} within ${formatINR(selectedLead.budgetMax || 45000000)}, I have 2 verified options ready for viewing this weekend.`;
                        try {
                          const res = await apiClient('/api/real-estate/whatsapp/send', {
                            method: 'POST',
                            body: JSON.stringify({
                              clientName: selectedLead.fullName,
                              phone: selectedLead.phone,
                              text: msg,
                              sourceTag: 'Broker Buyer Outreach'
                            })
                          });
                          if (!res?.dispatchedLive) {
                            window.open(`https://wa.me/${selectedLead.phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                          }
                        } catch {
                          window.open(`https://wa.me/${selectedLead.phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                        }
                      }}
                      className={`px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      WhatsApp
                    </button>
                  </div>
                </div>

                {/* Requirement Qualification Breakdown */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    Buyer Profile & Preferences
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-0.5">
                      <span className="text-slate-400 text-[10px]">Preferred BHK</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200 block">{selectedLead.bedroomPreference || '3 BHK'}</span>
                    </div>
                    <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-0.5">
                      <span className="text-slate-400 text-[10px]">Max Budget</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200 block">{formatINR(selectedLead.budgetMax || 50000000)}</span>
                    </div>
                    <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-0.5">
                      <span className="text-slate-400 text-[10px]">Target Locality</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200 block">{selectedLead.preferredCommunity || 'Bandra / Worli'}</span>
                    </div>
                    <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-0.5">
                      <span className="text-slate-400 text-[10px]">Possession Timeline</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200 block">Within 3 Months</span>
                    </div>
                    <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-0.5">
                      <span className="text-slate-400 text-[10px]">Funding Type</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200 block">Home Loan (80%)</span>
                    </div>
                    <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-0.5">
                      <span className="text-slate-400 text-[10px]">Assigned Agent</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200 block">{selectedLead.assignedAgentName || 'Vikram S.'}</span>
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
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      2 High-Probability Matches
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="p-4 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl flex items-center justify-between text-xs">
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
                        <div className="font-semibold text-amber-600 dark:text-amber-400">
                          {formatINR(48500000)} (Within budget limit)
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          const msg = `*Property Match for ${selectedLead.fullName}*\n\n*Skyline Elysium 3BHK*\nLocation: Worli\nPrice: ₹4.85 Cr\nCarpet: 1,450 sqft\n\nWould you like to schedule a viewing this Saturday at 11:30 AM?`;
                          try {
                            const res = await apiClient('/api/real-estate/whatsapp/send', {
                              method: 'POST',
                              body: JSON.stringify({
                                clientName: selectedLead.fullName,
                                phone: selectedLead.phone,
                                text: msg,
                                sourceTag: 'Broker Property Match'
                              })
                            });
                            if (!res?.dispatchedLive) {
                              window.open(`https://wa.me/${selectedLead.phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                            }
                          } catch {
                            window.open(`https://wa.me/${selectedLead.phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                          }
                        }}
                        className={`px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
                      >
                        <Send className="w-3.5 h-3.5" /> Dispatch
                      </button>
                    </div>

                    <div className="p-4 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl flex items-center justify-between text-xs">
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
                        <div className="font-semibold text-amber-600 dark:text-amber-400">
                          {formatINR(51500000)} (Slight negotiation possible)
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          const msg = `*Co-Broking Match for ${selectedLead.fullName}*\n\n*Lodha Parkside 3BHK*\nLocation: Lower Parel\nPrice: ₹5.15 Cr Negotiable\nCarpet: 1,380 sqft\n\nCan arrange viewing with partner broker anytime.`;
                          try {
                            const res = await apiClient('/api/real-estate/whatsapp/send', {
                              method: 'POST',
                              body: JSON.stringify({
                                clientName: selectedLead.fullName,
                                phone: selectedLead.phone,
                                text: msg,
                                sourceTag: 'Broker Co-Broking Match'
                              })
                            });
                            if (!res?.dispatchedLive) {
                              window.open(`https://wa.me/${selectedLead.phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                            }
                          } catch {
                            window.open(`https://wa.me/${selectedLead.phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                          }
                        }}
                        className={`px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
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
    </div>
  );
};
