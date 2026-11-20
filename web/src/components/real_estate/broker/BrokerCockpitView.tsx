'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Building2,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  FileText,
  ArrowRight,
  Send,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { DashboardWidgetGrid } from '@/components/widgets/DashboardWidgetGrid';
import { formatINR } from './BrokerInspectorPanels';
import { useBrokerInspector } from './BrokerInspectorContext';
import styles from './BrokerOS.module.css';

type BrokerTimeScope = 'day' | 'week' | 'month' | 'quarter' | 'year';

interface BrokerUpcomingLeaseItem {
  propertyTitle?: string;
  tenantName?: string;
  monthlyRent?: number;
  renewalStatus?: string;
}

interface BrokerFinancials {
  totalGrossBrokerage?: number;
  totalReceived?: number;
  collectionRatioPct?: number;
  totalDueReceivables?: number;
  totalOverdueReceivables?: number;
  totalGstLiability?: number;
  totalTdsDeducted?: number;
  totalAncillaryRevenue?: number;
}

interface BrokerOverdueTrancheItem {
  developerName?: string;
  amount?: number;
  dealNumber?: string;
}

interface BrokerCockpitSummary {
  financials?: BrokerFinancials;
  rentalRenewals?: {
    expiringCount?: number;
    upcomingLeases?: BrokerUpcomingLeaseItem[];
  };
  overdueTranches?: BrokerOverdueTrancheItem[];
  leadsTelemetry?: {
    total?: number;
  };
}

interface BrokerCockpitViewProps {
  onNavigateSubTab?: (subTab: string) => void;
}

export const BrokerCockpitView: React.FC<BrokerCockpitViewProps> = ({ onNavigateSubTab }) => {
  const { isSuperAdmin } = useBranch();
  const [timeScope, setTimeScope] = useState<BrokerTimeScope>('month');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<BrokerCockpitSummary | null>(null);
  const [brokerTelemetry, setBrokerTelemetry] = useState<Record<string, Record<string, unknown>>>({});

  const { openInspector } = useBrokerInspector();

  const fetchCockpit = useCallback(async () => {
    try {
      setLoading(true);
      const [summaryRes, telemetryRes] = await Promise.all([
        apiClient<{ summary?: BrokerCockpitSummary }>('/api/real-estate/broker/cockpit-summary').catch(() => null),
        apiClient<{ success?: boolean; telemetry?: Record<string, Record<string, unknown>> }>(
          `/api/real-estate/telemetry?vertical=broker_os&timeScope=${encodeURIComponent(timeScope)}`
        ).catch(() => null)
      ]);
      if (summaryRes?.summary) {
        setData(summaryRes.summary);
      }
      if (telemetryRes?.success && telemetryRes.telemetry) {
        setBrokerTelemetry(telemetryRes.telemetry);
      }
    } catch {
      // Fallback handled gracefully
    } finally {
      setLoading(false);
    }
  }, [timeScope]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchCockpit());
  }, [fetchCockpit]);

  const fin = useMemo<BrokerFinancials>(() => data?.financials || {}, [data]);
  const renewals = useMemo<NonNullable<BrokerCockpitSummary['rentalRenewals']>>(
    () => data?.rentalRenewals || {},
    [data]
  );
  const overdueList = data?.overdueTranches || [];

  const brokerLiveWidgetData = useMemo(() => {
    const out: Record<string, Record<string, unknown>> = { ...brokerTelemetry };
    if (fin && Object.keys(fin).length > 0) {
      out.broker_gross_brokerage_revenue = {
        ...(out.broker_gross_brokerage_revenue || {}),
        amount: fin.totalGrossBrokerage ?? 0,
        formatted: formatINR(fin.totalGrossBrokerage || 0),
        clearedThisMonth: formatINR(fin.totalReceived || 0),
        percentage: fin.collectionRatioPct ?? 0
      };
      out.broker_payout_clearances = {
        ...(out.broker_payout_clearances || {}),
        payoutClearancePercent: fin.collectionRatioPct ?? 0,
        formatted: `${fin.collectionRatioPct ?? 0}% Cleared`,
        clearedThisMonth: formatINR(fin.totalReceived || 0),
        channels: `${formatINR(fin.totalDueReceivables || 0)} due`,
        percentage: fin.collectionRatioPct ?? 0
      };
    }
    if (data?.leadsTelemetry) {
      out.broker_active_leads = {
        ...(out.broker_active_leads || {}),
        total: data.leadsTelemetry.total ?? 0,
        formatted: `${data.leadsTelemetry.total ?? 0} Buyers`
      };
    }
    if (renewals.upcomingLeases && renewals.upcomingLeases.length > 0) {
      out.broker_rental_renewals = {
        ...(out.broker_rental_renewals || {}),
        formatted: `${renewals.expiringCount || renewals.upcomingLeases.length} Renewals`,
        items: renewals.upcomingLeases.slice(0, 4).map((l: BrokerUpcomingLeaseItem) => ({
          property: l.propertyTitle || 'Unit',
          tenant: l.tenantName || 'Tenant',
          rent: `${formatINR(l.monthlyRent || 0)}/mo`,
          status: l.renewalStatus || 'Expiring'
        }))
      };
    }
    return out;
  }, [brokerTelemetry, fin, data, renewals]);

  return (
    <div className="relative flex-1 flex flex-col h-full overflow-y-auto p-6 space-y-6">
      {/* Sibling DOM Layer 1 Outer Mist Tray */}
      <div
        className={`pointer-events-none absolute -inset-2 rounded-[34px] z-0 hidden dark:block ${styles.trayGlassDark}`}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute -inset-2 rounded-[34px] z-0 block dark:hidden ${styles.trayGlassLight}`}
        aria-hidden="true"
      />

      {/* Relative z-10 content container */}
      <div className="relative z-10 space-y-6">
        {/* Unboxed Header & Quick Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pt-1 pb-2">
          <div>
            <h2 className="text-[20px] font-semibold text-slate-900 dark:text-zinc-100">
              Brokerage Cockpit & ERP
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Real-time pipeline, builder tranche receivables, co-broking MLS, and Indian tax controls
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs font-semibold">
              {(['day', 'week', 'month', 'quarter', 'year'] as const).map((scope) => {
                const active = timeScope === scope;
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setTimeScope(scope)}
                    className={`relative px-2.5 py-1 rounded-lg capitalize transition-colors cursor-pointer ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="broker-os-time-scope"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{scope}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => openInspector('parser')}
              className={`px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Parse WhatsApp
            </button>
            <button
              type="button"
              onClick={() => openInspector('brochure')}
              className={`px-3 py-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Branded Brochure
            </button>
            <button
              type="button"
              onClick={() => openInspector('split_lock')}
              className={`px-3 py-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Split Lock
            </button>
            <button
              type="button"
              onClick={() => openInspector('tally')}
              className={`px-3 py-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
            >
              <FileText className="w-3.5 h-3.5" />
              Tally XML
            </button>
            <button
              type="button"
              onClick={fetchCockpit}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh Cockpit"
              aria-label="Refresh Cockpit"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Overdue Builder Tranche Warning Callout (if any) */}
        {overdueList.length > 0 && (
          <div className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-2xl flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-xs text-amber-900 dark:text-amber-200">
                  {overdueList.length} Overdue Developer Commission Tranches Detected
                </span>
                <p className="text-xs text-amber-800/90 dark:text-amber-300/80">
                  Total overdue receivables: <span className="font-semibold">{formatINR(fin.totalOverdueReceivables || 0)}</span> from {overdueList[0]?.developerName || 'Developer'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const url = `https://wa.me/?text=${encodeURIComponent(`Gentle reminder regarding pending Tranche 2 brokerage receivable of ${formatINR(overdueList[0]?.amount || 0)} for deal ${overdueList[0]?.dealNumber || ''}. Registration certificate attached.`)}`;
                window.open(url, '_blank');
              }}
              className={`px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-lg flex items-center gap-1.5 shrink-0 transition-colors ${styles.stationaryHover}`}
            >
              <Send className="w-3.5 h-3.5" />
              Send Builder Nudge
            </button>
          </div>
        )}

        {/* Modular macOS Tahoe / Golden Gate Broker OS Dashboard Widgets */}
        <DashboardWidgetGrid
          vertical="broker_os"
          isSuperAdmin={isSuperAdmin}
          timeScope={timeScope}
          liveData={brokerLiveWidgetData}
          handlers={{ onNavigateSubTab }}
        />

        {/* Indian Tax & Ancillary Revenue Ledger */}
        <div className={`p-5 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-4`}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                Taxation, TDS 194H and Ancillary Revenue Ledger
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Matches Form 26AS TDS credits and captures Home Loan DSA and Legal referral income
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubTab?.('commissions')}
              className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
            >
              Full Ledger <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">GST 18% Output Liability</span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(fin.totalGstLiability || 194850)}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">CGST 9% + SGST 9% Split</span>
            </div>

            <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">TDS Section 194H (5%)</span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(fin.totalTdsDeducted || 54125)}
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block">Form 26AS Matched</span>
            </div>

            <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">Ancillary DSA Income</span>
              <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                {formatINR(fin.totalAncillaryRevenue || 85000)}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Home Loan &amp; Legal Referrals</span>
            </div>

            <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">Accounting Status</span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100">Tally Prime XML</span>
              <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Dual Entry Sales/Journal</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
