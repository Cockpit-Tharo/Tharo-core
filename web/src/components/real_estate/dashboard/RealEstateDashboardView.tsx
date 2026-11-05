'use client';

import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Users,
  Building2,
  Receipt,
  CalendarDays,
  KeyRound,
  Hammer,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Plus,
  ArrowRight,
  Filter
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateKPIs, RealEstateLead, RealEstateDeal, CountryCode } from '@/types/realEstate';

interface RealEstateDashboardViewProps {
  onNavigateSubTab: (subTab: string) => void;
  selectedCountry: CountryCode;
  onSelectCountry: (country: CountryCode) => void;
}

export const RealEstateDashboardView: React.FC<RealEstateDashboardViewProps> = ({
  onNavigateSubTab,
  selectedCountry,
  onSelectCountry
}) => {
  const [kpis, setKpis] = useState<RealEstateKPIs | null>(null);
  const [recentLeads, setRecentLeads] = useState<RealEstateLead[]>([]);
  const [activeDeals, setActiveDeals] = useState<RealEstateDeal[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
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
    fetchDashboardData();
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-blue-900/10 via-indigo-900/10 to-teal-900/10 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-teal-950/30 border border-blue-200/80 dark:border-blue-800/80">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-blue-600 text-white shadow-xs">
              Enterprise Cockpit
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Unified Brokerage · Developer · Portfolio Engine
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Real Estate Operations Command Center
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Real-time pipeline analytics, unit inventory hold states, and RERA/DLD compliance workflows.
          </p>
        </div>

        {/* Quick Country Switcher & Refresh */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="inline-flex rounded-xl p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <button
              type="button"
              onClick={() => onSelectCountry('GLOBAL')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                selectedCountry === 'GLOBAL'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Regions
            </button>
            <button
              type="button"
              onClick={() => onSelectCountry('IN')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                selectedCountry === 'IN'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              India (RERA)
            </button>
            <button
              type="button"
              onClick={() => onSelectCountry('AE')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                selectedCountry === 'AE'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Dubai (DLD/Trakheesi)
            </button>
          </div>

          <button
            type="button"
            onClick={fetchDashboardData}
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-2xs cursor-pointer"
            title="Refresh Metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── BENTO METRICS GRID ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Pipeline Value */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Pipeline Value</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {formatCurrency(kpis?.totalPipelineValue || 108300000)}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>+18.4% MoM velocity</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span>Active Deals</span>
            <span className="font-semibold text-slate-900 dark:text-white">{activeDeals.length} deals in flight</span>
          </div>
        </div>

        {/* Metric 2: Active Leads */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Active CRM Inquiries</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {kpis?.activeLeadsCount || 24} Leads
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Avg SLA Response: 4.2 mins</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span>High Intent (&gt;80)</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">8 Hot Buyers</span>
          </div>
        </div>

        {/* Metric 3: Developer Unit Inventory */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Developer Units</span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {kpis?.unitsAvailableCount || 142} Avail
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-slate-500">
              <span>{kpis?.unitsBookedCount || 98} Booked / Sold</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span>Absorption Rate</span>
            <span className="font-semibold text-teal-600 dark:text-teal-400">14.5 units / mo</span>
          </div>
        </div>

        {/* Metric 4: Gross Commission */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Gross Brokerage Revenue</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {formatCurrency(kpis?.grossCommissionEarned || 2165000)}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <span>85% Payout clearance</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span>Site Visits Tour</span>
            <span className="font-semibold text-slate-900 dark:text-white">{kpis?.siteVisitsThisMonth || 12} this month</span>
          </div>
        </div>
      </div>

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
            className="p-4 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 hover:border-blue-500/50 dark:hover:border-blue-500/50 transition text-left group shadow-2xs cursor-pointer"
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
            className="p-4 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 hover:border-indigo-500/50 dark:hover:border-indigo-500/50 transition text-left group shadow-2xs cursor-pointer"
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

          {/* Tile 3: Property Management */}
          <button
            type="button"
            onClick={() => onNavigateSubTab('management')}
            className="p-4 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/50 dark:hover:border-teal-500/50 transition text-left group shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <KeyRound className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span>Property Management</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition -translate-x-1 group-hover:translate-x-0" />
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Ejari/Tenancy agreements, automated rent collections, arrears ledgers & work orders.
            </p>
          </button>

          {/* Tile 4: Redevelopment & Land */}
          <button
            type="button"
            onClick={() => onNavigateSubTab('redevelopment')}
            className="p-4 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 hover:border-amber-500/50 dark:hover:border-amber-500/50 transition text-left group shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Hammer className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span>Society & Land (JDA)</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition -translate-x-1 group-hover:translate-x-0" />
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Member consent register, carpet area entitlement, FSI viability & JDA sharing.
            </p>
          </button>
        </div>
      </div>

      {/* ── SPLIT VIEW: RECENT HOT LEADS & ACTIVE DEALS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent High Intent Leads */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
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
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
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
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          • <strong>Expired Hold Reallocation:</strong> Unit A-1002 hold duration expired 15 mins ago. Re-open to waiting list buyers?
          <br />
          • <strong>UAE Golden Visa Alignment:</strong> 2 leads inquiring in Downtown Dubai qualify for 10-year investor visa off-plan thresholds (AED 2M+).
          <br />
          • <strong>RERA Price Benchmark:</strong> Average realization in BKC increased by 4.2% this quarter. Recommend updating Tower B floor rise index.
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
