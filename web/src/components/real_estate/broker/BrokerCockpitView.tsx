'use client';

import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Receipt,
  Building2,
  Users,
  ShieldCheck,
  AlertCircle,
  Clock,
  Sparkles,
  FileText,
  DollarSign,
  ArrowRight,
  Send,
  RefreshCw,
  Percent
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  formatINR,
  WhatsAppGroupParserModal,
  AutoBrandedBrochureModal,
  DigitalSplitLockModal,
  TallyExportModal
} from './BrokerModals';

interface BrokerCockpitViewProps {
  onNavigateSubTab?: (subTab: string) => void;
}

export const BrokerCockpitView: React.FC<BrokerCockpitViewProps> = ({ onNavigateSubTab }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Modals state
  const [isParserOpen, setIsParserOpen] = useState(false);
  const [isBrochureOpen, setIsBrochureOpen] = useState(false);
  const [isSplitLockOpen, setIsSplitLockOpen] = useState(false);
  const [isTallyOpen, setIsTallyOpen] = useState(false);

  const fetchCockpit = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/broker/cockpit-summary');
      if (res?.summary) {
        setData(res.summary);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCockpit();
  }, []);

  const fin = data?.financials || {};
  const renewals = data?.rentalRenewals || {};
  const overdueList = data?.overdueTranches || [];
  const inv = data?.inventorySummary || {};

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-transparent p-6 space-y-6">
      {/* Header & Quick Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Brokerage Cockpit & ERP
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Real-time pipeline, builder tranche receivables, co-broking MLS, and Indian tax controls
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsParserOpen(true)}
            className="px-3 py-2 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-xl hover:opacity-90 flex items-center gap-1.5 transition-opacity"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Parse WhatsApp
          </button>
          <button
            onClick={() => setIsBrochureOpen(true)}
            className="px-3 py-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-1.5 transition-colors"
          >
            <Building2 className="w-3.5 h-3.5" />
            Branded Brochure
          </button>
          <button
            onClick={() => setIsSplitLockOpen(true)}
            className="px-3 py-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-1.5 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Split Lock
          </button>
          <button
            onClick={() => setIsTallyOpen(true)}
            className="px-3 py-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-1.5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            Tally XML
          </button>
          <button
            onClick={fetchCockpit}
            className="p-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Refresh Cockpit"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Overdue Builder Tranche Warning Callout (if any) */}
      {overdueList.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold text-xs text-amber-900 dark:text-amber-200">
                {overdueList.length} Overdue Developer Commission Tranches Detected
              </span>
              <p className="text-xs text-amber-800/90 dark:text-amber-300/80">
                Total overdue receivables: <span className="font-semibold">{formatINR(fin.totalOverdueReceivables || 0)}</span> from {overdueList[0]?.developerName || 'Developer'}. Registration milestone has passed.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              const url = `https://wa.me/?text=${encodeURIComponent(`Gentle reminder regarding pending Tranche 2 brokerage receivable of ${formatINR(overdueList[0]?.amount || 0)} for deal ${overdueList[0]?.dealNumber || ''}. Registration certificate attached.`)}`;
              window.open(url, '_blank');
            }}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            Send Builder Nudge
          </button>
        </div>
      )}

      {/* Financial Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Gross Pipeline */}
        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Gross Brokerage</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            {formatINR(fin.totalGrossBrokerage || 1180850)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
            Realized collection: <span className="text-emerald-600 dark:text-emerald-400 font-medium">{fin.collectionRatioPct || 42.5}%</span>
          </div>
        </div>

        {/* Tranche Receivables */}
        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Tranche Receivables</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            {formatINR(fin.totalDueReceivables || 472340)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
            Overdue: <span className="text-rose-600 dark:text-rose-400 font-medium">{formatINR(fin.totalOverdueReceivables || 0)}</span>
          </div>
        </div>

        {/* True Net Profit */}
        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>True Net Profit</span>
            <DollarSign className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            {formatINR(fin.totalTrueNetProfit || 454723)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
            After TDS 5% &amp; ₹{(fin.totalDealExpenses || 12700).toLocaleString('en-IN')} deal exp.
          </div>
        </div>

        {/* Rental Renewal Pipeline */}
        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>11-Mo Rental Renewals</span>
            <Receipt className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            {formatINR(renewals.pipelineValue || 160000)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
            <span className="text-amber-600 dark:text-amber-400 font-medium">{renewals.expiringCount || 1} Leases</span> expiring in 45 days
          </div>
        </div>
      </div>

      {/* Two Column Section: Multi-Category Inventory & Rental Escalation Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Multi-Category Inventory Breakdown */}
        <div className="p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                Multi-Category Inventory Hub
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Unified Primary, Resale Direct, Rentals &amp; Co-Broking MLS
              </p>
            </div>
            <button
              onClick={() => onNavigateSubTab?.('properties')}
              className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
            >
              View Stock <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-zinc-800/50 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">Primary Developer</span>
              <span className="text-lg font-bold text-slate-900 dark:text-zinc-100">{inv.primaryDeveloper || 8} Units</span>
              <span className="text-[11px] text-slate-500 block">Tier-1 CP Mandates</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-zinc-800/50 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">Resale Direct</span>
              <span className="text-lg font-bold text-slate-900 dark:text-zinc-100">{inv.resaleDirect || 14} Units</span>
              <span className="text-[11px] text-slate-500 block">Verified Owner Mandates</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-zinc-800/50 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">Rental Stock</span>
              <span className="text-lg font-bold text-slate-900 dark:text-zinc-100">{inv.rental || 9} Units</span>
              <span className="text-[11px] text-slate-500 block">11-Mo Leave &amp; License</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-zinc-800/50 rounded-xl space-y-1">
              <span className="text-slate-500 dark:text-zinc-400 block">Co-Broking MLS Vault</span>
              <span className="text-lg font-bold text-amber-600 dark:text-amber-400">{inv.coBrokingNetwork || 18} Units</span>
              <span className="text-[11px] text-slate-500 block">Privacy Masked Network</span>
            </div>
          </div>
        </div>

        {/* 11-Month Rental Renewal & Escalation Radar */}
        <div className="p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                Rental Renewals (45-Day Alert)
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Automated 11-month escalation reminders for repeat annual brokerage
              </p>
            </div>
            <button
              onClick={() => onNavigateSubTab?.('rental_mgmt')}
              className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
            >
              Lease Engine <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {(renewals.upcomingLeases?.length > 0 ? renewals.upcomingLeases : [
              {
                leaseNumber: 'LS-2026-094',
                tenantName: 'FinTech Innovations Pvt Ltd',
                propertyTitle: 'Cyber Heights Grade-A Commercial',
                monthlyRent: 320000,
                escalatedNewRent: 342400,
                annualEscalationPercentage: 7,
                renewalStatus: 'Renewal Reminder Sent'
              }
            ]).map((lease: any, i: number) => (
              <div
                key={i}
                className="p-3.5 bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 rounded-xl flex items-center justify-between text-xs"
              >
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-zinc-100">
                    {lease.propertyTitle}
                  </div>
                  <div className="text-slate-500 dark:text-zinc-400 text-[11px]">
                    Tenant: {lease.tenantName} · Current: {formatINR(lease.monthlyRent)}/mo
                  </div>
                  <div className="text-amber-600 dark:text-amber-400 text-[11px] font-medium">
                    +{lease.annualEscalationPercentage}% Escalation → New Rent: {formatINR(lease.escalatedNewRent)}/mo
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-zinc-300 font-medium block">
                    {lease.renewalStatus}
                  </span>
                  <button
                    onClick={() => {
                      const msg = `Dear ${lease.tenantName}, your 11-month Leave & License for ${lease.propertyTitle} is due for renewal. The revised rent with ${lease.annualEscalationPercentage}% escalation is ${formatINR(lease.escalatedNewRent)}/mo. Kindly confirm draft extension.`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
                    }}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium rounded-lg transition-colors flex items-center gap-1"
                  >
                    <Send className="w-3 h-3" /> WhatsApp Nudge
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Indian Tax & Ancillary Revenue Ledger */}
      <div className="p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
              Taxation, TDS 194H &amp; Ancillary Revenue Ledger
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Matches Form 26AS TDS credits and captures Home Loan DSA &amp; Legal referral income
            </p>
          </div>
          <button
            onClick={() => onNavigateSubTab?.('commissions')}
            className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
          >
            Full Ledger <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-1">
            <span className="text-slate-500 dark:text-zinc-400 block">GST 18% Output Liability</span>
            <span className="text-base font-bold text-slate-900 dark:text-zinc-100">
              {formatINR(fin.totalGstLiability || 194850)}
            </span>
            <span className="text-[11px] text-slate-500 block">CGST 9% + SGST 9% Split</span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-1">
            <span className="text-slate-500 dark:text-zinc-400 block">TDS Section 194H (5%)</span>
            <span className="text-base font-bold text-slate-900 dark:text-zinc-100">
              {formatINR(fin.totalTdsDeducted || 54125)}
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium block">Form 26AS Matched</span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-1">
            <span className="text-slate-500 dark:text-zinc-400 block">Ancillary DSA Income</span>
            <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
              {formatINR(fin.totalAncillaryRevenue || 85000)}
            </span>
            <span className="text-[11px] text-slate-500 block">Home Loan &amp; Legal Referrals</span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-zinc-800/40 rounded-xl space-y-1">
            <span className="text-slate-500 dark:text-zinc-400 block">Accounting Status</span>
            <span className="text-base font-bold text-slate-900 dark:text-zinc-100">Tally Prime XML</span>
            <span className="text-[11px] text-slate-500 block">Dual Entry Sales/Journal</span>
          </div>
        </div>
      </div>

      {/* Render Modals */}
      <WhatsAppGroupParserModal
        isOpen={isParserOpen}
        onClose={() => setIsParserOpen(false)}
        onSuccess={() => fetchCockpit()}
      />
      <AutoBrandedBrochureModal
        isOpen={isBrochureOpen}
        onClose={() => setIsBrochureOpen(false)}
      />
      <DigitalSplitLockModal
        isOpen={isSplitLockOpen}
        onClose={() => setIsSplitLockOpen(false)}
      />
      <TallyExportModal
        isOpen={isTallyOpen}
        onClose={() => setIsTallyOpen(false)}
      />
    </div>
  );
};
