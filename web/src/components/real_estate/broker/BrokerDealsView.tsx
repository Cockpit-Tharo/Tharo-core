'use client';

import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  Search,
  Plus,
  ShieldCheck,
  DollarSign,
  Clock,
  CheckCircle2,
  Lock,
  Send,
  RefreshCw,
  Building2,
  FileText
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  formatINR,
  DigitalSplitLockModal,
  DealExpenseModal
} from './BrokerModals';

const STAGES = [
  'Qualified',
  'Proposal',
  'Negotiation',
  'Token Received',
  'Agreement Executed',
  'Closed Won'
];

export const BrokerDealsView: React.FC = () => {
  const [deals, setDeals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [selectedDealForSplit, setSelectedDealForSplit] = useState<any>(null);
  const [selectedDealNumberForExpense, setSelectedDealNumberForExpense] = useState<string | null>(null);

  const fetchDeals = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/deals');
      if (res?.deals) {
        setDeals(res.deals);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeals();
  }, []);

  const filteredDeals = deals.filter((d) => {
    return (
      (d.clientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.propertyOrUnitTitle || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.dealNumber || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Deals, Negotiations &amp; CP Tagging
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
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:border-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400"
            />
          </div>
          <button
            onClick={fetchDeals}
            className="p-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Refresh Deals"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Kanban Pipeline Columns */}
      <div className="flex-1 flex gap-4 overflow-x-auto min-h-0 pb-2">
        {STAGES.map((stage) => {
          const stageDeals = filteredDeals.filter((d) => (d.stage || 'Qualified') === stage);
          const stageTotal = stageDeals.reduce((sum, d) => sum + (d.dealValue || 0), 0);

          return (
            <div
              key={stage}
              className="w-80 shrink-0 flex flex-col bg-slate-50/70 dark:bg-zinc-900/40 border border-slate-200/70 dark:border-zinc-800/80 rounded-2xl p-3 space-y-3 overflow-hidden"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-zinc-800/80 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                  <span>{stage}</span>
                  <span className="text-[11px] text-slate-400">({stageDeals.length})</span>
                </div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {formatINR(stageTotal)}
                </span>
              </div>

              {/* Deal Cards Container */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {stageDeals.map((deal) => {
                  const isCoBrokered = deal.coBroker?.isCoBrokered;
                  return (
                    <div
                      key={deal._id || deal.dealNumber}
                      className="p-4 bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 rounded-xl shadow-xs space-y-3 text-xs hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            {deal.dealNumber}
                          </span>
                          <h4 className="font-semibold text-slate-900 dark:text-zinc-100">
                            {deal.clientName}
                          </h4>
                        </div>
                        <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">
                          {formatINR(deal.dealValue)}
                        </span>
                      </div>

                      <div className="text-slate-600 dark:text-zinc-300 text-[11px]">
                        {deal.propertyOrUnitTitle}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Gross Brokerage ({deal.commissionPercentage || 2}%):</span>
                          <span className="font-semibold text-slate-900 dark:text-zinc-200">
                            {formatINR(deal.grossCommission || Math.round(deal.dealValue * 0.02))}
                          </span>
                        </div>

                        {/* Developer CP Tagging Record */}
                        <div className="flex items-center justify-between text-slate-500">
                          <span>Developer Protection:</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">
                            CPTAG-ACTIVE
                          </span>
                        </div>

                        {/* Co-Broking Split Status */}
                        {isCoBrokered ? (
                          <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg space-y-0.5 text-[10px]">
                            <div className="flex items-center justify-between font-medium text-amber-800 dark:text-amber-300">
                              <span>Co-Broking Split Lock</span>
                              <span>{deal.coBroker?.splitRatio || '50:50'}</span>
                            </div>
                            <div className="text-slate-500 truncate">
                              Partner: {deal.coBroker?.partnerBrokerName}
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Card Action Row */}
                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-1 text-[11px]">
                        <button
                          onClick={() => setSelectedDealForSplit(deal)}
                          className="px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-md transition-colors flex items-center gap-1"
                        >
                          <Lock className="w-3 h-3 text-amber-500" />
                          Split Lock
                        </button>
                        <button
                          onClick={() => setSelectedDealNumberForExpense(deal.dealNumber)}
                          className="px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-md transition-colors flex items-center gap-1"
                        >
                          <DollarSign className="w-3 h-3 text-indigo-500" />
                          Expense
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modals */}
      <DigitalSplitLockModal
        isOpen={!!selectedDealForSplit}
        onClose={() => setSelectedDealForSplit(null)}
        deal={selectedDealForSplit}
        onLocked={() => fetchDeals()}
      />
      <DealExpenseModal
        isOpen={!!selectedDealNumberForExpense}
        onClose={() => setSelectedDealNumberForExpense(null)}
        dealNumber={selectedDealNumberForExpense || ''}
        onAdded={() => fetchDeals()}
      />
    </div>
  );
};
