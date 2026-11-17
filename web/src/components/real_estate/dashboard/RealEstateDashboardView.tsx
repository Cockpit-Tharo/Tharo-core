'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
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

  const formatCurrency = useCallback((val: number, cur: 'AED' | 'INR' = 'INR') => {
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
  }, []);

  const realEstateLiveWidgetData = useMemo(() => {
    const out: Record<string, Record<string, unknown>> = {};

    const scopedLeads =
      selectedCountry === 'GLOBAL'
        ? recentLeads
        : recentLeads.filter((lead) => lead.country === selectedCountry);

    const mappedLeads = scopedLeads.map((lead) => ({
      name: lead.name,
      requirement: `${lead.preferredType} · ${lead.preferredLocations.join(', ')}`,
      budget: formatCurrency(lead.budgetMax, lead.currency),
      score: lead.score,
      stage: lead.stage,
      country: lead.country,
    }));

    const leadTotal =
      selectedCountry === 'GLOBAL'
        ? (kpis?.activeLeadsCount ?? mappedLeads.length)
        : mappedLeads.length;

    if (kpis || recentLeads.length > 0) {
      out.dev_active_crm_inquiries = {
        total: leadTotal,
        formatted: `${leadTotal} Inquiries`,
        ...(mappedLeads.length > 0 ? { leads: mappedLeads } : {}),
      };
      out.broker_active_leads = {
        total: leadTotal,
        formatted: `${leadTotal} Buyers`,
        ...(mappedLeads.length > 0 ? { leads: mappedLeads } : {}),
      };
    }

    if (activeDeals.length > 0) {
      const mappedDeals = activeDeals.map((deal) => ({
        dealNumber: deal.dealNumber,
        project: deal.propertyOrUnitTitle,
        buyer: deal.clientName,
        value: formatCurrency(deal.dealValue, deal.currency),
        offer: formatCurrency(deal.dealValue, deal.currency),
        commission: `${formatCurrency(deal.grossCommission, deal.currency)} split`,
        stage: deal.stage,
        dealType: deal.dealType,
      }));
      out.dev_booking_deals_bba = {
        formatted: `${mappedDeals.length} Allotments`,
        deals: mappedDeals,
      };
      out.broker_live_deal_negotiations = {
        dealCount: mappedDeals.length,
        formatted: `${mappedDeals.length} Deals`,
        deals: mappedDeals,
      };
    }

    if (kpis) {
      const totalTracked = Math.max(1, kpis.unitsAvailableCount + kpis.unitsBookedCount);
      const sellThroughPct = Math.min(100, Math.round((kpis.unitsBookedCount / totalTracked) * 100));

      out.dev_developer_units = {
        totalAvailable: kpis.unitsAvailableCount,
        formatted: `${kpis.unitsAvailableCount} Available`,
        booked: kpis.unitsBookedCount,
        totalInventory: totalTracked,
        absorptionRate: `${kpis.salesVelocityUnitsPerMonth} units / mo`,
      };
      out.dev_absorption_velocity = {
        percentage: sellThroughPct,
        formatted: `${kpis.salesVelocityUnitsPerMonth} / mo`,
        velocity: `${sellThroughPct}% Portfolio Sell-Through`,
      };
      out.dev_site_visits_tour = {
        totalVisits: kpis.siteVisitsThisMonth,
        formatted: `${kpis.siteVisitsThisMonth} Tours`,
        confirmedToday: Math.max(1, Math.round(kpis.siteVisitsThisMonth / 10)),
      };
      out.dev_pipo_ai_insights = {
        formatted: '3 Signals',
        headline: `${kpis.salesVelocityUnitsPerMonth} units/mo absorption across tracked towers`,
        insights: [
          {
            label: 'Inventory Absorption',
            detail: `${kpis.unitsBookedCount} units booked out of ${totalTracked} tracked (${kpis.salesVelocityUnitsPerMonth} units/mo absorption).`,
          },
          {
            label: 'CRM & Site Tour Pipeline',
            detail: `${kpis.activeLeadsCount} qualified buyer inquiries active with ${kpis.siteVisitsThisMonth} site tours logged.`,
          },
          {
            label: 'Escrow & Snags',
            detail: `${kpis.openSnagsCount ?? 0} open quality snag(s); ${kpis.verifiedChannelPartners ?? 0} verified Channel Partners empaneled.`,
          },
        ],
      };
      out.broker_pipo_ai_insights = {
        formatted: '3 Signals',
        headline: `${leadTotal} active buyers · ${kpis.siteVisitsThisMonth} showings`,
        insights: [
          {
            label: 'Buyer Pipeline',
            detail: `${leadTotal} qualified buyer inquiries active${selectedCountry !== 'GLOBAL' ? ` (${selectedCountry})` : ''}.`,
          },
          {
            label: 'Closing Momentum',
            detail: `${activeDeals.length} active deal negotiations with ${kpis.siteVisitsThisMonth} showings logged.`,
          },
          {
            label: 'Partner Network',
            detail: `${kpis.verifiedChannelPartners ?? 0} verified Channel Partners · ${kpis.unitsAvailableCount} open units.`,
          },
        ],
      };
    }

    return out;
  }, [kpis, recentLeads, activeDeals, selectedCountry, formatCurrency]);

  const realEstateHandlers = useMemo(
    () => ({ onNavigateSubTab }),
    [onNavigateSubTab]
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
      {/* ── TOP BANNER & OPERATIONAL OVERVIEW ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl glass-card">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
            Unified Brokerage · Developer · Portfolio Engine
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

      {/* ── MODULAR APPLE-GRADE DASHBOARD WIDGET ENGINE (S/M/L/XL, STACKS & GALLERY) ── */}
      <DashboardWidgetGrid
        vertical={vertical === 'broker_os' ? 'broker_os' : 'developer_os'}
        isSuperAdmin={true}
        liveData={realEstateLiveWidgetData}
        handlers={realEstateHandlers}
      />
    </div>
  );
};
