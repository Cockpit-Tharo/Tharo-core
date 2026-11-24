'use client';

import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  Search,
  DollarSign,
  Lock,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateDeal } from '@/types/realEstate';
import { formatINR } from './BrokerInspectorPanels';
import { useBrokerInspector } from './BrokerInspectorContext';
import styles from './BrokerOS.module.css';

type BrokerDealRecord = RealEstateDeal & {
  coBroker?: {
    isCoBrokered?: boolean;
    splitRatio?: string;
    partnerBrokerName?: string;
  };
};

const STAGES = [
  'Qualified',
  'Proposal',
  'Negotiation',
  'Token Received',
  'Agreement Executed',
  'Closed Won'
];

export const BrokerDealsView: React.FC = () => {
  const [deals, setDeals] = useState<BrokerDealRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const { openInspector } = useBrokerInspector();
  const [complianceNotice, setComplianceNotice] = useState<{
    deal: BrokerDealRecord;
    nextStage: string;
    warnings: string[];
  } | null>(null);

  const fetchDeals = async () => {
    try {
      setLoading(true);
      const res = await apiClient<{ deals?: BrokerDealRecord[] }>('/api/real-estate/deals?vertical=broker_os');
      if (res?.deals) {
        setDeals(res.deals);
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => fetchDeals());
  }, []);

  const handleAdvanceDealStage = async (deal: BrokerDealRecord, confirmOverride = false) => {
    const idx = STAGES.indexOf(deal.stage || 'Qualified');
    if (idx < 0 || idx >= STAGES.length - 1) return;
    const nextStage = STAGES[idx + 1];
    try {
      const res = await apiClient<{ deal?: BrokerDealRecord }>(`/api/real-estate/deals/${deal._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          stage: nextStage,
          ...(confirmOverride ? { confirmOverride: true } : {})
        })
      });
      if (res?.deal) {
        setDeals((prev) => prev.map((item) => (item._id === deal._id ? res.deal! : item)));
      }
      setComplianceNotice(null);
    } catch (err) {
      const apiErr = err as { status?: number; code?: string; data?: { complianceWarnings?: string[] } };
      if (apiErr.status === 422 || apiErr.code === 'COMPLIANCE_BLOCKED') {
        const warnings = apiErr.data?.complianceWarnings?.length
          ? apiErr.data.complianceWarnings
          : [(err as Error).message || 'Compliance rules blocked stage advance.'];
        setComplianceNotice({ deal, nextStage, warnings });
      }
    }
  };

  const filteredDeals = deals.filter((d) => {
    return (
      (d.clientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.propertyOrUnitTitle || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.dealNumber || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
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
              Deals, Negotiations & CP Tagging
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Milestone progress, developer lead protection certificates, and digital co-broking commission locks
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search deal or client..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 transition-all"
              />
            </div>
            <button
              type="button"
              onClick={fetchDeals}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh Deals"
              aria-label="Refresh Deals"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Kanban Pipeline Columns */}
        {complianceNotice && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5 text-amber-900 dark:text-amber-200">
              <p className="font-semibold">
                Compliance Guard Blocked Stage Transition ({complianceNotice.deal.dealNumber} to {complianceNotice.nextStage})
              </p>
              <p className="text-[11px]">{complianceNotice.warnings.join(' · ')}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setComplianceNotice(null)}
                className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-medium"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => void handleAdvanceDealStage(complianceNotice.deal, true)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
              >
                Override &amp; Advance
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 flex gap-4 overflow-x-auto min-h-0 pb-2">
          {STAGES.map((stage) => {
            const stageDeals = filteredDeals.filter((d) => (d.stage || 'Qualified') === stage);
            const stageTotal = stageDeals.reduce((sum, d) => sum + (d.dealValue || 0), 0);

            return (
              <div
                key={stage}
                className="w-80 shrink-0 flex flex-col bg-black/5 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-2xl p-3 space-y-3 overflow-hidden"
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-1 text-xs px-1">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                    <span>{stage}</span>
                    <span className="text-[11px] text-slate-400 font-normal">({stageDeals.length})</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    {formatINR(stageTotal)}
                  </span>
                </div>

                {/* Deal Cards Container */}
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                  {stageDeals.map((deal) => {
                    const isCoBrokered = deal.coBroker?.isCoBrokered;
                    const paidPct = deal.dealValue > 0 ? ((deal.totalPaid || 0) / deal.dealValue) * 100 : 0;
                    const preBbaWarn = deal.bbaStatus !== 'Executed' && paidPct > 10;
                    const tokenDays = deal.tokenExpiresAt
                      ? Math.ceil((new Date(deal.tokenExpiresAt).getTime() - Date.now()) / 86400000)
                      : null;
                    const legalVerified = deal.legalClearanceSummary?.verifiedCount ?? 0;
                    const legalTotal = deal.legalClearanceSummary?.totalRequired ?? 0;
                    return (
                      <div
                        key={deal._id || deal.dealNumber}
                        className={`p-4 rounded-xl space-y-3 text-xs ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className={`${styles.squircleSolid} bg-indigo-600 text-white shadow-sm shadow-indigo-600/25`}>
                              <FileCheck className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 dark:text-zinc-500 block">
                                {deal.dealNumber}
                              </span>
                              <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-xs">
                                {deal.clientName}
                              </h4>
                            </div>
                          </div>
                          <span className="font-bold text-amber-600 dark:text-amber-400 text-xs">
                            {formatINR(deal.dealValue)}
                          </span>
                        </div>

                        <div className="text-slate-600 dark:text-zinc-300 text-[11.5px] px-0.5">
                          {deal.propertyOrUnitTitle}
                        </div>

                        <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 dark:text-zinc-500">Gross Brokerage ({deal.commissionPercentage || 2}%):</span>
                            <span className="font-semibold text-slate-900 dark:text-zinc-200">
                              {formatINR(deal.grossCommission || Math.round(deal.dealValue * 0.02))}
                            </span>
                          </div>

                          {/* Developer CP Tagging Record */}
                          <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400">
                            <span>Developer Protection:</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[10.5px]">
                              CP Tag Active
                            </span>
                          </div>

                          {/* Co-Broking Split Status */}
                          {isCoBrokered ? (
                            <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg space-y-0.5 text-[10.5px]">
                              <div className="flex items-center justify-between font-semibold text-amber-800 dark:text-amber-300">
                                <span>Co-Broking Split Lock</span>
                                <span>{deal.coBroker?.splitRatio || '50:50'}</span>
                              </div>
                              <div className="text-slate-500 dark:text-zinc-400 truncate">
                                Partner: {deal.coBroker?.partnerBrokerName}
                              </div>
                            </div>
                          ) : null}

                          {(preBbaWarn || tokenDays !== null || legalTotal > 0) && (
                            <div className="pt-1 space-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400">
                              {preBbaWarn && (
                                <div className="font-semibold text-amber-600 dark:text-amber-400">
                                  RERA 10% Pre-BBA Cap Alert ({paidPct.toFixed(1)}% paid)
                                </div>
                              )}
                              {tokenDays !== null && (
                                <div className={tokenDays < 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : ''}>
                                  {tokenDays < 0
                                    ? `Token expired ${Math.abs(tokenDays)}d ago`
                                    : `Token hold: ${tokenDays}d remaining`}
                                </div>
                              )}
                              {legalTotal > 0 && (
                                <div>
                                  Legal Vault: {legalVerified}/{legalTotal} verified
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Card Action Row (0px transform jump on hover) */}
                        <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              openInspector('split_lock', {
                                deal,
                                onLocked: () => fetchDeals()
                              })
                            }
                            className={`px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/5 rounded-md transition-colors flex items-center gap-1 ${styles.stationaryHover}`}
                          >
                            <Lock className="w-3 h-3 text-amber-500" />
                            Split Lock
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openInspector('expense', {
                                dealNumber: deal.dealNumber,
                                onAdded: () => fetchDeals()
                              })
                            }
                            className={`px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/5 rounded-md transition-colors flex items-center gap-1 ${styles.stationaryHover}`}
                          >
                            <DollarSign className="w-3 h-3 text-indigo-500" />
                            Expense
                          </button>
                          {stage !== 'Closed Won' && (
                            <button
                              type="button"
                              onClick={() => void handleAdvanceDealStage(deal)}
                              className={`px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/5 rounded-md transition-colors font-medium ${styles.stationaryHover}`}
                            >
                              Advance
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
