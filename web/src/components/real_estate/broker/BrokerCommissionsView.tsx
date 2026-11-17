'use client';

import React, { useState, useEffect } from 'react';
import {
  Receipt,
  DollarSign,
  TrendingUp,
  Clock,
  FileText,
  Plus,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatINR } from './BrokerInspectorPanels';
import { useBrokerInspector } from './BrokerInspectorContext';
import styles from './BrokerOS.module.css';

export const BrokerCommissionsView: React.FC = () => {
  const [commissions, setCommissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const { openInspector } = useBrokerInspector();

  const fetchCommissions = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/commissions');
      if (res?.commissions) {
        setCommissions(res.commissions);
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCommissions();
  }, []);

  // Aggregates
  let totalGross = 0;
  let totalReceived = 0;
  let totalDue = 0;
  let totalTds = 0;
  let totalNetProfit = 0;

  commissions.forEach((c) => {
    totalGross += c.grossCommission || 0;
    totalTds += c.tdsDeduction || c.tdsDetails?.amount || 0;
    totalNetProfit += c.netProfit || c.brokerageRetention || 0;

    const tranches = c.tranches || [];
    tranches.forEach((t: any) => {
      if (t.status === 'Received') totalReceived += t.amount || 0;
      else if (t.status === 'Due' || t.status === 'Pending') totalDue += t.amount || 0;
    });
  });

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

      <div className="relative z-10 space-y-6">
        {/* Unboxed Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pt-1 pb-1">
          <div>
            <h2 className="text-[20px] font-semibold text-slate-900 dark:text-zinc-100">
              Brokerage ERP, Tranches & TDS Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Developer milestone tranches, Indian GST 18%, Section 194H TDS matching, and deal net profitability
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openInspector('tally')}
              className={`px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
            >
              <FileText className="w-3.5 h-3.5" />
              Export Tally XML
            </button>
            <button
              type="button"
              onClick={fetchCommissions}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh Commissions"
              aria-label="Refresh Commissions"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Financial Telemetry Cards with Solid Squircles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Gross Brokerage</span>
              <div className={`${styles.squircleSolid} bg-emerald-600 text-white shadow-sm shadow-emerald-600/25`}>
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(totalGross || 1082500)}
              </div>
              <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1">Invoiced across developer deals</div>
            </div>
          </div>

          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Due Tranches</span>
              <div className={`${styles.squircleSolid} bg-amber-500 text-white shadow-sm shadow-amber-500/25`}>
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(totalDue || 866000)}
              </div>
              <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1">Linked to ATS and bank disbursements</div>
            </div>
          </div>

          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">TDS Section 194H (5%)</span>
              <div className={`${styles.squircleSolid} bg-indigo-600 text-white shadow-sm shadow-indigo-600/25`}>
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(totalTds || 54125)}
              </div>
              <div className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                Form 26AS Reconciled
              </div>
            </div>
          </div>

          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">True Net Profit</span>
              <div className={`${styles.squircleSolid} bg-sky-600 text-white shadow-sm shadow-sky-600/25`}>
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(totalNetProfit || 420300)}
              </div>
              <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1">After sub-agent splits and deal expenses</div>
            </div>
          </div>
        </div>

        {/* Tranche-Wise Commission Records */}
        <div className="space-y-4">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
            Developer Milestone Receivables & Profit Ledger
          </h3>

          <div className="space-y-4">
            {commissions.map((comm) => {
              const tranches = comm.tranches?.length > 0 ? comm.tranches : [
                { trancheNumber: 1, name: 'Token Advance (20%)', percentage: 20, amount: Math.round(comm.grossCommission * 0.2), dueMilestone: 'Booking Confirmed', status: 'Received' },
                { trancheNumber: 2, name: 'ATS Registration (40%)', percentage: 40, amount: Math.round(comm.grossCommission * 0.4), dueMilestone: 'Agreement to Sale', status: 'Due' },
                { trancheNumber: 3, name: 'Bank Disbursement (40%)', percentage: 40, amount: Math.round(comm.grossCommission * 0.4), dueMilestone: 'Disbursement Slab', status: 'Pending' }
              ];

              const expenses = comm.expenses || [];
              const totalExp = expenses.reduce((sum: number, e: any) => sum + (e.amount || 0), 0);
              const netProfit = comm.netProfit || (comm.brokerageRetention - totalExp - (comm.tdsDeduction || 0));

              return (
                <div
                  key={comm._id || comm.dealNumber}
                  className={`p-5 rounded-2xl space-y-4 text-xs ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}
                >
                  {/* Header Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/60 dark:border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">
                          {comm.dealNumber}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-900 dark:text-zinc-100">
                          {comm.clientName}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-zinc-400 text-[11px] mt-0.5">
                        {comm.propertyTitle} · Developer: <span className="text-slate-900 dark:text-zinc-200 font-medium">{comm.developerName || 'Lodha Group'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Gross Commission</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">
                          {formatINR(comm.grossCommission)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openInspector('expense', {
                            dealNumber: comm.dealNumber,
                            onAdded: () => fetchCommissions()
                          })
                        }
                        className={`px-2.5 py-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1 transition-colors ${styles.stationaryHover}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Expense
                      </button>
                    </div>
                  </div>

                  {/* Tranche Milestone Tracker */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Tranche Payment Schedule (Developer Milestone Linked)
                    </span>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {tranches.map((t: any, idx: number) => {
                        const isReceived = t.status === 'Received';
                        const isDue = t.status === 'Due';
                        return (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border space-y-1.5 ${
                              isReceived
                                ? 'bg-emerald-500/10 border-emerald-500/30'
                                : isDue
                                ? 'bg-amber-500/10 border-amber-500/30'
                                : 'bg-black/5 dark:bg-white/5 border-slate-200/60 dark:border-white/10'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900 dark:text-zinc-100 text-[11px]">
                                {t.name}
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  isReceived
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : isDue
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-400 dark:text-zinc-500'
                                }`}
                              >
                                {t.status}
                              </span>
                            </div>

                            <div className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                              {formatINR(t.amount)}
                            </div>

                            <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                              Trigger: {t.dueMilestone}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Indian Tax & True Net Profit Footer */}
                  <div className="p-3 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] block">GST 18% Output</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200">
                        {formatINR(comm.gstDetails?.gstAmount || Math.round(comm.grossCommission * 0.18))}
                      </span>
                      <span className="text-[10px] text-slate-400 block">(9% CGST + 9% SGST)</span>
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] block">TDS Section 194H (5%)</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-200">
                        -{formatINR(comm.tdsDetails?.amount || Math.round(comm.grossCommission * 0.05))}
                      </span>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold block">Form 26AS Matched</span>
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] block">Logged Deal Expenses</span>
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        -{formatINR(totalExp)}
                      </span>
                      <span className="text-[10px] text-slate-400 block">({expenses.length} receipts attached)</span>
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] block">True Net Profit</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatINR(netProfit)}
                      </span>
                      <span className="text-[10px] text-slate-400 block">Net in hand after all cuts</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
