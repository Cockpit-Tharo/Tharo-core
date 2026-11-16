'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  Building2,
  KeyRound,
  Hammer,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateKPIs, RealEstateLead, RealEstateDeal, CountryCode } from '@/types/realEstate';
import { DashboardWidgetGrid } from '@/components/widgets/DashboardWidgetGrid';

interface RealEstateDashboardViewProps {
  onNavigateSubTab: (subTab: string) => void;
  selectedCountry: CountryCode;
  onSelectCountry: (country: CountryCode) => void;
  vertical?: 'developer_os' | 'broker_os' | 'real_estate';
}

export const RealEstateDashboardView: React.FC<RealEstateDashboardViewProps> = ({
  onNavigateSubTab,
  selectedCountry,
  onSelectCountry,
  vertical = 'developer_os'
}) => {
  const [kpis, setKpis] = useState<RealEstateKPIs | null>(null);
  const [recentLeads, setRecentLeads] = useState<RealEstateLead[]>([]);
  const [activeDeals, setActiveDeals] = useState<RealEstateDeal[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [kpiRes, leadRes, dealRes] = await Promise.all([
        apiClient('/api/real-estate/kpis').catch(() => ({ success: true, kpis: null })),
        apiClient('/api/real-estate/leads').catch(() => ({ success: true, leads: [] })),
        apiClient('/api/real-estate/deals').catch(() => ({ success: true, deals: [] }))
      ]);

      if (kpiRes?.kpis) setKpis(kpiRes.kpis);
      if (leadRes?.leads) setRecentLeads(leadRes.leads.slice(0, 5));
      if (dealRes?.deals) setActiveDeals(dealRes.deals.slice(0, 4));
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => fetchDashboardData(false));
  }, []);

  const formatCurrency = (val: number, cur: 'AED' | 'INR' = 'INR') => {
    if (cur === 'AED') {
      return `AED ${val.toLocaleString()}`;
    }
    if (val >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)} L`;
    }
    return `₹${val.toLocaleString()}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
      {/* ── TOP BANNER & OPERATIONAL OVERVIEW ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl glass-card">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-teal-600 dark:bg-teal-500 text-white shadow-xs">
              Enterprise Cockpit
            </span>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Unified Brokerage · Developer · Portfolio Engine
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Real Estate Operations Command Center
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Real-time pipeline analytics, unit inventory hold states, and RERA/DLD compliance workflows.
          </p>
        </div>

        {/* Quick Country Switcher & Refresh */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="inline-flex rounded-xl p-1 glass-pill">
            <button
              type="button"
              onClick={() => onSelectCountry('GLOBAL')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                selectedCountry === 'GLOBAL'
                  ? 'glass-pill-active font-bold'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Regions
            </button>
            <button
              type="button"
              onClick={() => onSelectCountry('IN')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                selectedCountry === 'IN'
                  ? 'glass-pill-active font-bold'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              India (RERA)
            </button>
            <button
              type="button"
              onClick={() => onSelectCountry('AE')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                selectedCountry === 'AE'
                  ? 'glass-pill-active font-bold'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Dubai (DLD/Trakheesi)
            </button>
          </div>

          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            className="p-2 rounded-xl glass-pill text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            title="Refresh Metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── MODULAR APPLE-GRADE DASHBOARD WIDGET ENGINE (S/M/L, STACKS & CUSTOMIZE) ── */}
      <DashboardWidgetGrid
        vertical={vertical === 'broker_os' ? 'broker_os' : 'developer_os'}
        isSuperAdmin={true}
      />

      {/* ── 4 OPERATING MODES QUICK NAVIGATION TILES ── */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
          Specialist Real Estate Operating Systems
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Tile 1: Brokerage OS */}
          <button
            type="button"
            onClick={() => onNavigateSubTab('leads')}
            className="p-4 rounded-xl glass-card text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Users className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span>Brokerage OS</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition -translate-x-1 group-hover:translate-x-0" />
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Buyer CRM, Lead SLAs, 99acres & Bayut syndication, Site tours & Agent splits.
            </p>
          </button>

          {/* Tile 2: Developer OS */}
          <button
            type="button"
            onClick={() => onNavigateSubTab('inventory')}
            className="p-4 rounded-xl glass-card text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Building2 className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span>Developer OS</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition -translate-x-1 group-hover:translate-x-0" />
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Phases, unit stacking plan, 15-min transactional holds, dynamic cost sheets.
            </p>
          </button>

          {/* Tile 3: Deals / Rental Management */}
          <button
            type="button"
            onClick={() => onNavigateSubTab(vertical === 'broker_os' ? 'rental_mgmt' : 'deals')}
            className="p-4 rounded-xl glass-card text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <KeyRound className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span>{vertical === 'broker_os' ? 'Property Management' : 'Booking Deals & BBA'}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition -translate-x-1 group-hover:translate-x-0" />
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              {vertical === 'broker_os'
                ? 'Ejari/Tenancy agreements, automated rent collections, arrears ledgers & work orders.'
                : 'Kanban booking pipeline, Builder-Buyer Agreement status, Allotment Letters & milestone receipts.'}
            </p>
          </button>

          {/* Tile 4: Construction / Society & Land */}
          <button
            type="button"
            onClick={() => onNavigateSubTab(vertical === 'broker_os' ? 'commissions' : 'construction')}
            className="p-4 rounded-xl glass-card text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Hammer className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span>{vertical === 'broker_os' ? 'Commission Splits' : 'Construction & Snags'}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition -translate-x-1 group-hover:translate-x-0" />
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              {vertical === 'broker_os'
                ? 'Co-broking split ledger, RERA brokerage tax invoices & payout tracking.'
                : 'Form-1 slab milestones, automated buyer demand triggering & handover quality snagging.'}
            </p>
          </button>
        </div>
      </div>

      {/* ── SPLIT VIEW: RECENT HOT LEADS & ACTIVE DEALS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent High Intent Leads */}
        <div className="p-5 rounded-2xl glass-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">Active Buyer Inquiries</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSubTab('leads')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                View all CRM →
              </button>
            </div>

            <div className="space-y-3">
              {recentLeads.map((lead) => (
                <div
                  key={lead._id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{lead.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-semibold">
                        Score: {lead.score}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {lead.country === 'AE' ? 'Dubai' : 'India'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {lead.preferredType} · {lead.preferredLocations.join(', ')} · Budget: {formatCurrency(lead.budgetMax, lead.currency)}
                    </p>
                  </div>

                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    lead.stage === 'Negotiation' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                    lead.stage === 'Site Visit Scheduled' ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' :
                    lead.stage === 'Booked' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                    'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
                  }`}>
                    {lead.stage}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Active Deals & Negotiations */}
        <div className="p-5 rounded-2xl glass-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">Live Deal Negotiations</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSubTab('deals')}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Open Kanban →
              </button>
            </div>

            <div className="space-y-3">
              {activeDeals.map((deal) => (
                <div
                  key={deal._id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{deal.dealNumber}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold">
                        {deal.dealType}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium mt-0.5 truncate">
                      {deal.propertyOrUnitTitle} · Client: {deal.clientName}
                    </p>
                    <p className="text-[10.5px] text-slate-500">
                      Value: {formatCurrency(deal.dealValue, deal.currency)} · Broker Split: {formatCurrency(deal.grossCommission, deal.currency)}
                    </p>
                  </div>

                  <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200/60 shrink-0">
                    {deal.stage}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── PIPO AI REAL ESTATE COPILOT RECOMMENDATIONS ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-violet-900/10 via-purple-900/10 to-indigo-900/10 dark:from-violet-950/40 dark:via-purple-950/30 dark:to-indigo-950/30 border border-violet-200/80 dark:border-violet-800/80">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-7 h-7 rounded-lg bg-violet-600 text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            Pipo AI Revenue Recovery & Pipeline Insights
          </h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
          • <strong>Live Inventory Absorption:</strong> {kpis ? `${kpis.unitsBookedCount} units booked out of ${kpis.unitsAvailableCount + kpis.unitsBookedCount} tracked (${kpis.salesVelocityUnitsPerMonth} units/mo absorption).` : 'Syncing live tower unit absorption rates...'}
          <br />
          • <strong>Active CRM &amp; Site Tour Pipeline:</strong> {kpis ? `${kpis.activeLeadsCount} qualified buyer inquiries active with ${kpis.siteVisitsThisMonth} site tours logged.` : 'Evaluating active inquiry SLA timers...'}
          <br />
          • <strong>Escrow &amp; Snag Telemetry:</strong> {kpis ? `${kpis.openSnagsCount ?? 0} open quality snag(s); ${kpis.verifiedChannelPartners ?? 0} verified Channel Partners empaneled.` : 'Aggregating RERA 70/30 escrow and construction telemetry...'}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateSubTab('intelligence')}
            className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
          >
            Launch Pipo AI Studio
          </button>
        </div>
      </div>
    </div>
  );
};
