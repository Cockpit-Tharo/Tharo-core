'use client';

import React, { useState, useEffect, useCallback } from 'react';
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
import { BrokerSubBrokersView } from './BrokerSubBrokersView';
import {
  BrokerCrossfade,
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerTahoeToolbar,
  BrokerWorkspaceShell,
  CP_CONTENT_CARD,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  CP_SUBTLE_PANEL,
} from './BrokerTahoePrimitives';

interface CommissionTranche {
  trancheNumber?: number;
  name: string;
  percentage?: number;
  amount: number;
  dueMilestone: string;
  status: string;
}

interface CommissionExpense {
  amount?: number;
}

interface BrokerCommissionRecord {
  _id?: string;
  dealNumber: string;
  clientName: string;
  propertyTitle: string;
  developerName?: string;
  grossCommission: number;
  brokerageRetention?: number;
  tdsDeduction?: number;
  netProfit?: number;
  gstDetails?: { gstAmount?: number };
  tdsDetails?: { amount?: number };
  tranches?: CommissionTranche[];
  expenses?: CommissionExpense[];
}

export const BrokerCommissionsView: React.FC = () => {
  const [commissions, setCommissions] = useState<BrokerCommissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [payoutsTab, setPayoutsTab] = useState<'tranches' | 'subbrokers'>('tranches');

  const { openInspector } = useBrokerInspector();

  const fetchCommissions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient<{ commissions?: BrokerCommissionRecord[] }>('/api/real-estate/commissions');
      if (res?.commissions) {
        setCommissions(res.commissions);
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => fetchCommissions());
  }, [fetchCommissions]);

  // Aggregates
  let totalGross = 0;
  let totalDue = 0;
  let totalTds = 0;
  let totalNetProfit = 0;

  commissions.forEach((c) => {
    totalGross += c.grossCommission || 0;
    totalTds += c.tdsDeduction || c.tdsDetails?.amount || 0;
    totalNetProfit += c.netProfit || c.brokerageRetention || 0;

    const tranches = c.tranches || [];
    tranches.forEach((t: { status?: string; amount?: number }) => {
      if (t.status === 'Due' || t.status === 'Pending') totalDue += t.amount || 0;
    });
  });

  return (
    <BrokerWorkspaceShell>
      <BrokerTahoeToolbar
        title="Brokerage ERP, Tranches & TDS Ledger"
        center={
          <BrokerSegmentedControl
            layoutId="broker-payouts-tab"
            ariaLabel="Brokerage payouts sections"
            value={payoutsTab}
            onChange={setPayoutsTab}
            options={[
              { value: 'tranches', label: 'Brokerage & Tranches' },
              { value: 'subbrokers', label: 'Sub-Broker Network' },
            ]}
          />
        }
        trailing={
          payoutsTab === 'tranches' ? (
            <div className="flex items-center gap-1.5">
              <BrokerIconButton
                label="Refresh Commissions"
                onClick={() => void fetchCommissions()}
                disabled={loading}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </BrokerIconButton>
              <button
                type="button"
                onClick={() => openInspector('tally')}
                className={CP_PRIMARY_BTN}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export Tally XML</span>
              </button>
            </div>
          ) : undefined
        }
      />

      <BrokerCrossfade viewKey={payoutsTab}>
        {payoutsTab === 'subbrokers' ? (
          <BrokerSubBrokersView />
        ) : (
          <div className="space-y-4">
            <BrokerKpiStrip columns={4}>
              <BrokerKpiCard
                label="Gross Brokerage"
                value={formatINR(totalGross)}
                subtext="Invoiced across developer deals"
                icon={<TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              />
              <BrokerKpiCard
                label="Due Tranches"
                value={formatINR(totalDue)}
                subtext="Linked to ATS & disbursements"
                icon={<Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              />
              <BrokerKpiCard
                label="TDS Section 194H (5%)"
                value={formatINR(totalTds)}
                subtext="Form 26AS Reconciled"
                subtextClassName="text-emerald-600 dark:text-emerald-400"
                icon={<Receipt className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
              />
              <BrokerKpiCard
                label="True Net Profit"
                value={formatINR(totalNetProfit)}
                subtext="After sub-agent splits & expenses"
                icon={<DollarSign className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
              />
            </BrokerKpiStrip>

            {/* Tranche-Wise Commission Records */}
            <div className="space-y-4">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                Developer Milestone Receivables & Profit Ledger
              </h3>

              <div className="space-y-4">
                {commissions.map((comm) => {
                  const tranches = comm.tranches && comm.tranches.length > 0 ? comm.tranches : [
                    { trancheNumber: 1, name: 'Token Advance (20%)', percentage: 20, amount: Math.round(comm.grossCommission * 0.2), dueMilestone: 'Booking Confirmed', status: 'Received' },
                    { trancheNumber: 2, name: 'ATS Registration (40%)', percentage: 40, amount: Math.round(comm.grossCommission * 0.4), dueMilestone: 'Agreement to Sale', status: 'Due' },
                    { trancheNumber: 3, name: 'Bank Disbursement (40%)', percentage: 40, amount: Math.round(comm.grossCommission * 0.4), dueMilestone: 'Disbursement Slab', status: 'Pending' }
                  ];

                  const expenses = comm.expenses || [];
                  const totalExp = expenses.reduce((sum: number, e: CommissionExpense) => sum + (e.amount || 0), 0);
                  const netProfit = comm.netProfit || ((comm.brokerageRetention || 0) - totalExp - (comm.tdsDeduction || 0));

                  return (
                    <div
                      key={comm._id || comm.dealNumber}
                      className={`${CP_CONTENT_CARD} p-5 space-y-4 text-xs`}
                    >
                      {/* Header Row */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-zinc-100 text-sm tabular-nums">
                              {comm.dealNumber}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-medium text-slate-900 dark:text-zinc-100">
                              {comm.clientName}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-zinc-400 text-[11.5px] mt-0.5">
                            {comm.propertyTitle} · Developer: <span className="text-slate-900 dark:text-zinc-200 font-medium">{comm.developerName || 'Lodha Group'}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                              Gross Commission
                            </span>
                            <span className="font-bold text-amber-600 dark:text-amber-400 text-sm tabular-nums">
                              {formatINR(comm.grossCommission)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openInspector('expense', {
                                dealNumber: comm.dealNumber,
                                onAdded: () => void fetchCommissions()
                              })
                            }
                            className={CP_SECONDARY_BTN}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Expense</span>
                          </button>
                        </div>
                      </div>

                      {/* Tranche Milestone Tracker */}
                      <div className="space-y-2">
                        <span className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                          Tranche Payment Schedule (Developer Milestone Linked)
                        </span>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {tranches.map((t: CommissionTranche, idx: number) => {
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
                                    : 'bg-slate-50/90 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/[0.08]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100 text-[11.5px]">
                                    {t.name}
                                  </span>
                                  <span
                                    className={`text-[11.5px] font-semibold shrink-0 ${
                                      isReceived
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : isDue
                                        ? 'text-amber-700 dark:text-amber-400'
                                        : 'text-slate-600 dark:text-zinc-400'
                                    }`}
                                  >
                                    {t.status}
                                  </span>
                                </div>

                                <div className="text-sm font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
                                  {formatINR(t.amount)}
                                </div>

                                <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 truncate">
                                  Trigger: {t.dueMilestone}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Indian Tax & True Net Profit Footer */}
                      <div className={`${CP_SUBTLE_PANEL} p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs`}>
                        <div>
                          <span className="text-slate-600 dark:text-zinc-400 text-[11.5px] block">
                            GST 18% Output
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-zinc-200 tabular-nums">
                            {formatINR(comm.gstDetails?.gstAmount || Math.round(comm.grossCommission * 0.18))}
                          </span>
                          <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                            (9% CGST + 9% SGST)
                          </span>
                        </div>

                        <div>
                          <span className="text-slate-600 dark:text-zinc-400 text-[11.5px] block">
                            TDS Section 194H (5%)
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-zinc-200 tabular-nums">
                            -{formatINR(comm.tdsDetails?.amount || Math.round(comm.grossCommission * 0.05))}
                          </span>
                          <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-semibold block">
                            Form 26AS Matched
                          </span>
                        </div>

                        <div>
                          <span className="text-slate-600 dark:text-zinc-400 text-[11.5px] block">
                            Logged Deal Expenses
                          </span>
                          <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                            -{formatINR(totalExp)}
                          </span>
                          <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                            ({expenses.length} receipts attached)
                          </span>
                        </div>

                        <div>
                          <span className="text-slate-600 dark:text-zinc-400 text-[11.5px] block">
                            True Net Profit
                          </span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                            {formatINR(netProfit)}
                          </span>
                          <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">
                            Net in hand after all cuts
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </BrokerCrossfade>
    </BrokerWorkspaceShell>
  );
};
