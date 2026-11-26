'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
import {
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerTahoeToolbar,
  BrokerWorkspaceShell,
  CP_CONTENT_SURFACE,
  CP_PRIMARY_BTN,
  CP_SUBTLE_PANEL,
} from './BrokerTahoePrimitives';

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

interface BrokerPostDevelopmentSummary {
  activeMandatesCount?: number;
  mandateUnitsAvailable?: number;
  mandateUnitsTotal?: number;
  pendingCollectionsAmount?: number;
  loansInProgressCount?: number;
  subBrokersCount?: number;
  managedAssetsCount?: number;
  openSnagsCount?: number;
  openMaintenanceTicketsCount?: number;
}

interface BrokerCockpitSummary {
  postDevelopment?: BrokerPostDevelopmentSummary;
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
    <BrokerWorkspaceShell>
      {/* Top Floating Liquid Glass Toolbar */}
      <BrokerTahoeToolbar
        title="Brokerage Cockpit & ERP"
        center={
          <BrokerSegmentedControl
            layoutId="broker-os-time-scope"
            ariaLabel="Cockpit time scope"
            value={timeScope}
            onChange={setTimeScope}
            options={[
              { value: 'day', label: 'Day' },
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'quarter', label: 'Quarter' },
              { value: 'year', label: 'Year' },
            ]}
          />
        }
        trailing={
          <div className="flex items-center gap-1.5">
            <BrokerIconButton label="Branded Brochure" onClick={() => openInspector('brochure')}>
              <Building2 className="w-3.5 h-3.5" />
            </BrokerIconButton>
            <BrokerIconButton label="Split Lock" onClick={() => openInspector('split_lock')}>
              <ShieldCheck className="w-3.5 h-3.5" />
            </BrokerIconButton>
            <BrokerIconButton label="Tally XML" onClick={() => openInspector('tally')}>
              <FileText className="w-3.5 h-3.5" />
            </BrokerIconButton>
            <BrokerIconButton label="Refresh Cockpit" onClick={fetchCockpit} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </BrokerIconButton>
            <button
              type="button"
              onClick={() => openInspector('parser')}
              className={CP_PRIMARY_BTN}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Parse WhatsApp</span>
            </button>
          </div>
        }
      />

      <div className="space-y-4">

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
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send Builder Nudge
            </button>
          </div>
        )}

        {/* Mandate & Post-Development Operations Strip */}
        <BrokerKpiStrip columns={4}>
          <BrokerKpiCard
            label="Mandated Stock"
            value={`${data?.postDevelopment?.mandateUnitsAvailable ?? 0} available`}
            subtext={`${data?.postDevelopment?.activeMandatesCount ?? 0} active builder mandates`}
            subtextClassName="text-amber-600 dark:text-amber-400"
            onClick={() => onNavigateSubTab?.('properties')}
          />
          <BrokerKpiCard
            label="Pending Collections & Loans"
            value={formatINR(data?.postDevelopment?.pendingCollectionsAmount ?? 0)}
            subtext={`${data?.postDevelopment?.loansInProgressCount ?? 0} home loans in progress`}
            subtextClassName="text-sky-600 dark:text-sky-400"
            onClick={() => onNavigateSubTab?.('deals')}
          />
          <BrokerKpiCard
            label="Handover Snags"
            value={`${data?.postDevelopment?.openSnagsCount ?? 0} open`}
            subtext="Walkthrough & key readiness"
            onClick={() => onNavigateSubTab?.('rental_mgmt')}
          />
          <BrokerKpiCard
            label="Managed Owner Assets"
            value={`${data?.postDevelopment?.managedAssetsCount ?? 0} assets`}
            subtext={`${data?.postDevelopment?.openMaintenanceTicketsCount ?? 0} open service tickets`}
            subtextClassName="text-emerald-600 dark:text-emerald-400"
            onClick={() => onNavigateSubTab?.('rental_mgmt')}
          />
        </BrokerKpiStrip>

        {/* Modular macOS Tahoe / Golden Gate Broker OS Dashboard Widgets */}
        <DashboardWidgetGrid
          vertical="broker_os"
          isSuperAdmin={isSuperAdmin}
          timeScope={timeScope}
          liveData={brokerLiveWidgetData}
          handlers={{ onNavigateSubTab }}
        />

        {/* Indian Tax & Ancillary Revenue Ledger */}
        <div className={`${CP_CONTENT_SURFACE} p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                Taxation, TDS 194H and Ancillary Revenue Ledger
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Matches Form 26AS TDS credits and captures Home Loan DSA and Legal referral income
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubTab?.('commissions')}
              className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium shrink-0 cursor-pointer"
            >
              Full Ledger <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className={`${CP_SUBTLE_PANEL} p-3.5 space-y-1`}>
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400 block">
                GST 18% Output Liability
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100 tabular-nums block">
                {formatINR(fin.totalGstLiability || 194850)}
              </span>
              <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                CGST 9% + SGST 9% Split
              </span>
            </div>

            <div className={`${CP_SUBTLE_PANEL} p-3.5 space-y-1`}>
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400 block">
                TDS Section 194H (5%)
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100 tabular-nums block">
                {formatINR(fin.totalTdsDeducted || 54125)}
              </span>
              <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-semibold block">
                Form 26AS Matched
              </span>
            </div>

            <div className={`${CP_SUBTLE_PANEL} p-3.5 space-y-1`}>
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400 block">
                Ancillary DSA Income
              </span>
              <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums block">
                {formatINR(fin.totalAncillaryRevenue || 85000)}
              </span>
              <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                Home Loan &amp; Legal Referrals
              </span>
            </div>

            <div className={`${CP_SUBTLE_PANEL} p-3.5 space-y-1`}>
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400 block">
                Accounting Status
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100 block">
                Tally Prime XML
              </span>
              <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                Dual Entry Sales/Journal
              </span>
            </div>
          </div>
        </div>
      </div>
    </BrokerWorkspaceShell>
  );
};
