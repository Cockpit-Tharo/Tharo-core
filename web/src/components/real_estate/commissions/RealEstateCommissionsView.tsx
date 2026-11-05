'use client';

import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Calculator,
  Search,
  CheckCircle2,
  Clock,
  DollarSign,
  ArrowRight,
  TrendingUp,
  Percent,
  Download
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateCommission } from '@/types/realEstate';

export const RealEstateCommissionsView: React.FC = () => {
  const [commissions, setCommissions] = useState<RealEstateCommission[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  // Calculator Inputs
  const [calcDealValue, setCalcDealValue] = useState(50000000);
  const [calcAgencyPct, setCalcAgencyPct] = useState(2);
  const [calcAgentPct, setCalcAgentPct] = useState(55);
  const [calcOverridePct, setCalcOverridePct] = useState(5);
  const [calcTdsPct, setCalcTdsPct] = useState(5);
  const [calcResult, setCalcResult] = useState<any>(null);

  const fetchCommissions = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/commissions');
      if (res?.commissions) setCommissions(res.commissions);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCommissions();
  }, []);

  const handleComputeSplit = async () => {
    try {
      const res = await apiClient('/api/real-estate/calculate-commission', {
        method: 'POST',
        body: JSON.stringify({
          dealValue: Number(calcDealValue),
          grossCommissionPct: Number(calcAgencyPct),
          agentSharePct: Number(calcAgentPct),
          teamLeadOverridePct: Number(calcOverridePct),
          tdsPct: Number(calcTdsPct)
        })
      });
      if (res?.split) setCalcResult(res.split);
    } catch (err: any) {
      alert(`Split calculation error: ${err.message}`);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: RealEstateCommission['payoutStatus']) => {
    try {
      await apiClient(`/api/real-estate/commissions/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ payoutStatus: newStatus })
      });
      fetchCommissions();
    } catch (err: any) {
      alert(`Error updating commission status: ${err.message}`);
    }
  };

  const formatPrice = (val: number, cur: string = 'INR') => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return `₹${val.toLocaleString()}`;
  };

  const totalGrossCommission = commissions.reduce((acc, c) => acc + (c.grossCommission || 0), 0);
  const totalDisbursed = commissions
    .filter((c) => c.payoutStatus === 'Disbursed')
    .reduce((acc, c) => acc + (c.agentPayout || 0), 0);
  const totalPending = commissions
    .filter((c) => c.payoutStatus !== 'Disbursed')
    .reduce((acc, c) => acc + (c.agentPayout || 0), 0);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Brokerage Splits, Commissions & Payout Ledgers
          </h2>
          <p className="text-xs text-slate-500">
            Automated agent split computation, team leader overrides, statutory TDS deductions, and escrow reconciliation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsCalcOpen(true);
            handleComputeSplit();
          }}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Calculator className="w-4 h-4" />
          <span>Commission Calculator</span>
        </button>
      </div>

      {/* ── SUMMARY STATS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs">
          <div className="text-xs text-slate-500">Gross Brokerage Realized</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
            {formatPrice(totalGrossCommission, 'INR')}
          </div>
          <div className="text-[11px] text-emerald-600 mt-1">100% Deal verification</div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs">
          <div className="text-xs text-slate-500">Pending Agent Payouts</div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {formatPrice(totalPending, 'INR')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Awaiting Super-Admin Signoff</div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs">
          <div className="text-xs text-slate-500">Total Disbursed to Agents</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPrice(totalDisbursed, 'INR')}
          </div>
          <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-1">Escrow Wire Transfer Cleared</div>
        </div>
      </div>

      {/* ── COMMISSIONS TABLE ── */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Deal & Property</th>
                <th className="py-3 px-3">Deal Value</th>
                <th className="py-3 px-3">Gross Comm</th>
                <th className="py-3 px-3">Agent & Share %</th>
                <th className="py-3 px-3">Net Agent Payout</th>
                <th className="py-3 px-3">Firm Retention</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
              {commissions.map((comm) => (
                <tr key={comm._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900 dark:text-white">{comm.dealNumber}</div>
                    <div className="text-[11px] text-slate-500 truncate">{comm.propertyTitle}</div>
                    <div className="text-[10px] text-slate-400">Buyer: {comm.clientName}</div>
                  </td>

                  <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                    {formatPrice(comm.dealValue, comm.currency)}
                  </td>

                  <td className="py-3 px-3 font-bold text-blue-600 dark:text-blue-400">
                    {formatPrice(comm.grossCommission, comm.currency)}
                  </td>

                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900 dark:text-white">{comm.agentName}</div>
                    <div className="text-[11px] text-slate-500">{comm.agentSharePercentage}% standard split</div>
                  </td>

                  <td className="py-3 px-3">
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatPrice(comm.agentPayout, comm.currency)}
                    </div>
                    {comm.tdsDeduction > 0 && (
                      <div className="text-[10px] text-slate-400">TDS 5%: -{formatPrice(comm.tdsDeduction, comm.currency)}</div>
                    )}
                  </td>

                  <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                    {formatPrice(comm.brokerageRetention, comm.currency)}
                  </td>

                  <td className="py-3 px-3">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      comm.payoutStatus === 'Disbursed' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                      comm.payoutStatus === 'Approved' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' :
                      'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}>
                      {comm.payoutStatus}
                    </span>
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {comm.payoutStatus === 'Pending Approval' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(comm._id, 'Approved')}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] cursor-pointer shadow-2xs"
                        >
                          Approve
                        </button>
                      )}
                      {comm.payoutStatus === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(comm._id, 'Disbursed')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer shadow-2xs"
                        >
                          Disburse
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── COMMISSION CALCULATOR MODAL ── */}
      {isCalcOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Commission Split & Waterfall Calculator
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCalcOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Agreement Deal Value (₹)
                </label>
                <input
                  type="number"
                  value={calcDealValue}
                  onChange={(e) => setCalcDealValue(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Gross Agency Commission %
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={calcAgencyPct}
                  onChange={(e) => setCalcAgencyPct(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Agent Share %
                </label>
                <input
                  type="number"
                  value={calcAgentPct}
                  onChange={(e) => setCalcAgentPct(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Team Leader Override %
                </label>
                <input
                  type="number"
                  value={calcOverridePct}
                  onChange={(e) => setCalcOverridePct(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleComputeSplit}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs cursor-pointer"
              >
                Compute Waterfall
              </button>
            </div>

            {calcResult && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="font-bold text-slate-900 dark:text-white pb-1.5 border-b border-slate-200 dark:border-slate-800 flex justify-between">
                  <span>Gross Brokerage Pool:</span>
                  <span className="text-blue-600">₹{calcResult.grossCommission.toLocaleString()}</span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Agent Gross ({calcAgentPct}%):</span>
                  <span>₹{calcResult.agentPayoutBeforeTax.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>TDS Withheld ({calcTdsPct}%):</span>
                  <span>-₹{calcResult.tdsDeduction.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                  <span>Net Agent Payout:</span>
                  <span>₹{calcResult.agentNetPayout.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Team Leader Override:</span>
                  <span>₹{calcResult.teamLeadOverride.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 dark:text-white pt-1.5 border-t border-slate-200 dark:border-slate-800">
                  <span>Firm / Brokerage Retained:</span>
                  <span>₹{calcResult.brokerageRetention.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
