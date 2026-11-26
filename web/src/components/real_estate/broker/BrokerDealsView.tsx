'use client';

import React, { useState, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  Building2,
  FileCheck,
  Search,
  DollarSign,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  XCircle
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DeveloperStaffMember, RealEstateDeal, RealEstateLead } from '@/types/realEstate';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { ToolbarCompactProvider } from '@/components/shared/ToolbarCompactContext';
import { ReConfirmDialog } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { formatINR } from './BrokerInspectorPanels';
import { useBrokerInspector } from './BrokerInspectorContext';
import { BrokerCollectionsView } from './BrokerCollectionsView';
import { BrokerCreateDealFormPanel } from './BrokerExplorerPagedPanels';
import { BrokerPostBookingDrawer } from './BrokerPostBookingDrawer';
import {
  BrokerCrossfade,
  BrokerIconButton,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  BrokerTahoeToolbar,
  CP_CONTENT_CARD,
  CP_INPUT,
  CP_PRIMARY_BTN,
} from './BrokerTahoePrimitives';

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
  const [leads, setLeads] = useState<RealEstateLead[]>([]);
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState('all');
  const [dealsTab, setDealsTab] = useState<'pipeline' | 'collections'>('pipeline');
  const [newDealOpen, setNewDealOpen] = useState(false);
  const [postBookingDeal, setPostBookingDeal] = useState<BrokerDealRecord | null>(null);
  const [convertingAssetId, setConvertingAssetId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [markLostTarget, setMarkLostTarget] = useState<{
    deal: BrokerDealRecord;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [markingLost, setMarkingLost] = useState(false);

  const { openInspector } = useBrokerInspector();
  const [complianceNotice, setComplianceNotice] = useState<{
    deal: BrokerDealRecord;
    nextStage: string;
    warnings: string[];
  } | null>(null);

  const fetchDeals = async () => {
    try {
      setLoading(true);
      const [dealsRes, leadsRes, staffRes] = await Promise.all([
        apiClient<{ deals?: BrokerDealRecord[] }>('/api/real-estate/deals?vertical=broker_os'),
        apiClient<{ leads?: RealEstateLead[] }>('/api/real-estate/leads?vertical=broker_os&recordType=database&limit=100').catch(() => null),
        apiClient<{ staff?: DeveloperStaffMember[] }>('/api/real-estate/leads/staff?vertical=broker_os').catch(() => null),
      ]);
      if (dealsRes?.deals) {
        setDeals(dealsRes.deals);
      }
      if (leadsRes?.leads) {
        setLeads(leadsRes.leads);
      }
      if (staffRes?.staff) {
        setStaffList(staffRes.staff);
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

  const handleConvertDealToAsset = async (deal: BrokerDealRecord) => {
    try {
      setConvertingAssetId(deal._id);
      const res = await apiClient<{ success: boolean; alreadyExisted?: boolean; asset?: { assetCode?: string } }>(
        `/api/real-estate/cp/managed-assets/from-deal/${deal._id}`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setActionBanner(
        res?.alreadyExisted
          ? `Asset ${res?.asset?.assetCode || ''} already linked to ${deal.dealNumber}.`
          : `Converted ${deal.dealNumber} into Managed Asset ${res?.asset?.assetCode || ''}.`
      );
      await fetchDeals();
    } catch (err) {
      setActionBanner(err instanceof Error ? err.message : 'Unable to convert deal to asset.');
    } finally {
      setConvertingAssetId(null);
    }
  };

  const handleConfirmMarkLost = async () => {
    if (!markLostTarget) return;
    try {
      setMarkingLost(true);
      const res = await apiClient<{ deal?: BrokerDealRecord }>(`/api/real-estate/deals/${markLostTarget.deal._id}`, {
        method: 'PUT',
        body: JSON.stringify({ stage: 'Closed Lost', confirmOverride: true })
      });
      if (res?.deal) {
        setDeals((prev) => prev.map((item) => (item._id === markLostTarget.deal._id ? res.deal! : item)));
      }
      setActionBanner(`Marked ${markLostTarget.deal.dealNumber} as Closed Lost and released any unit hold.`);
      setMarkLostTarget(null);
    } catch (err) {
      setActionBanner(err instanceof Error ? err.message : 'Unable to mark deal closed lost.');
    } finally {
      setMarkingLost(false);
    }
  };

  const agentOptions = Array.from(
    new Set(deals.map((d) => d.agentName).filter((n): n is string => Boolean(n && n.trim())))
  ).sort();

  const filteredDeals = deals.filter((d) => {
    if (agentFilter !== 'all' && d.agentName !== agentFilter) return false;
    return (
      (d.clientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.propertyOrUnitTitle || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.dealNumber || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const layout = useAdaptiveWorkspaceLayout('broker-os-workspace');

  return (
    <MotionConfig reducedMotion="user">
      <ToolbarCompactProvider value={{ isCompact: layout.isToolbarCompact }}>
        <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden px-5 sm:px-6 pt-3 pb-6 space-y-4 @container">
          <BrokerTahoeToolbar
            title="Deals, Negotiations & CP Tagging"
            className="!static shrink-0"
            center={
              <BrokerSegmentedControl
                layoutId="broker-deals-tab"
                ariaLabel="Deals workspace sections"
                value={dealsTab}
                onChange={setDealsTab}
                options={[
                  { value: 'pipeline', label: 'Pipeline' },
                  { value: 'collections', label: 'Collections & Demands' },
                ]}
              />
            }
            trailing={
              dealsTab === 'pipeline' ? (
                <div className="flex items-center gap-2 min-w-0">
                  {agentOptions.length > 0 && (
                    <div className="w-36 hidden md:block">
                      <ReSelect
                        value={agentFilter}
                        onChange={setAgentFilter}
                        options={[
                          { value: 'all', label: 'All Advisors' },
                          ...agentOptions.map((a) => ({ value: a, label: a }))
                        ]}
                      />
                    </div>
                  )}
                  <div className="relative w-36 sm:w-48 min-w-0 shrink">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search deal or buyer..."
                      className={`${CP_INPUT} pl-8 pr-3`}
                    />
                  </div>
                  <BrokerIconButton label="Refresh Deals" onClick={fetchDeals} disabled={loading}>
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </BrokerIconButton>
                  <button
                    type="button"
                    onClick={() => setNewDealOpen(true)}
                    className={CP_PRIMARY_BTN}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">New Deal</span>
                  </button>
                </div>
              ) : undefined
            }
          />

          {actionBanner && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-200 shrink-0">
              <span>{actionBanner}</span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <BrokerCrossfade viewKey={dealsTab} className="flex-1 flex flex-col min-h-0">
            {dealsTab === 'collections' ? (
              <div className="flex-1 overflow-y-auto pb-4 pr-0.5">
                <BrokerCollectionsView />
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0 space-y-3">
                {/* Kanban Pipeline Columns */}
                {complianceNotice && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0">
                    <div className="space-y-0.5 text-amber-900 dark:text-amber-200">
                      <p className="font-semibold">
                        Compliance Guard Blocked Stage Transition ({complianceNotice.deal.dealNumber} to {complianceNotice.nextStage})
                      </p>
                      <p className="text-[11.5px]">{complianceNotice.warnings.join(' · ')}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setComplianceNotice(null)}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-medium cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAdvanceDealStage(complianceNotice.deal, true)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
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
                        className="w-80 shrink-0 flex flex-col bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl p-3 space-y-3 overflow-hidden"
                      >
                        {/* Column Header */}
                        <div className="flex items-center justify-between pb-1 text-xs px-1">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                            <span>{stage}</span>
                            <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 font-normal">
                              ({stageDeals.length})
                            </span>
                          </div>
                          <span className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400 tabular-nums">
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
                                className={`${CP_CONTENT_CARD} p-4 space-y-3 text-xs`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-indigo-600 text-white shadow-2xs">
                                      <FileCheck className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block tabular-nums">
                                        {deal.dealNumber}
                                      </span>
                                      <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-xs truncate">
                                        {deal.clientName}
                                      </h4>
                                    </div>
                                  </div>
                                  <span className="font-bold text-amber-600 dark:text-amber-400 text-xs tabular-nums shrink-0">
                                    {formatINR(deal.dealValue)}
                                  </span>
                                </div>

                                <div className="text-slate-600 dark:text-zinc-300 text-[11.5px] px-0.5">
                                  {deal.propertyOrUnitTitle}
                                </div>

                                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1.5 text-[11.5px]">
                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-600 dark:text-zinc-400">
                                      Gross Brokerage ({deal.commissionPercentage || 2}%)
                                    </span>
                                    <span className="font-semibold text-slate-900 dark:text-zinc-200 tabular-nums">
                                      {formatINR(deal.grossCommission || Math.round(deal.dealValue * 0.02))}
                                    </span>
                                  </div>

                                  {/* Developer CP Tagging Record */}
                                  <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400">
                                    <span>Developer Protection</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                      CP Tag Active
                                    </span>
                                  </div>

                                  {/* Co-Broking Split Status */}
                                  {isCoBrokered ? (
                                    <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg space-y-0.5 text-[11.5px]">
                                      <div className="flex items-center justify-between font-semibold text-amber-800 dark:text-amber-300">
                                        <span>Co-Broking Split Lock</span>
                                        <span>{deal.coBroker?.splitRatio || '50:50'}</span>
                                      </div>
                                      <div className="text-slate-600 dark:text-zinc-400 truncate">
                                        Partner: {deal.coBroker?.partnerBrokerName}
                                      </div>
                                    </div>
                                  ) : null}

                                  {(preBbaWarn || tokenDays !== null || legalTotal > 0 || deal.homeLoan?.stage || deal.subBrokerName) && (
                                    <div className="pt-1 space-y-0.5 text-[11.5px] text-slate-600 dark:text-zinc-400">
                                      {deal.homeLoan?.stage && deal.homeLoan.stage !== 'Not Started' && (
                                        <div className="text-sky-600 dark:text-sky-400 font-medium">
                                          Home Loan: {deal.homeLoan.stage}
                                          {deal.homeLoan.bankName ? ` · ${deal.homeLoan.bankName}` : ''}
                                        </div>
                                      )}
                                      {deal.subBrokerName && (
                                        <div>
                                          Sub-Broker: {deal.subBrokerName} ({deal.subBrokerSplitPct ?? 50}%)
                                        </div>
                                      )}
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

                                {/* Card Action Row */}
                                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-1 text-[11.5px]">
                                  <button
                                    type="button"
                                    onClick={() => setPostBookingDeal(deal)}
                                    className="px-2 py-1 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-lg transition-colors flex items-center gap-1 font-medium cursor-pointer"
                                  >
                                    <SlidersHorizontal className="w-3 h-3 text-sky-500" />
                                    Post-Booking
                                  </button>
                                  {(stage === 'Agreement Executed' || stage === 'Closed Won') && (
                                    <button
                                      type="button"
                                      disabled={convertingAssetId === deal._id}
                                      onClick={() => void handleConvertDealToAsset(deal)}
                                      className="px-2 py-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-colors flex items-center gap-1 font-medium cursor-pointer"
                                    >
                                      <Building2 className="w-3 h-3" />
                                      {deal.managedAssetId ? 'Asset Active' : convertingAssetId === deal._id ? 'Converting...' : 'Convert to Asset'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openInspector('split_lock', {
                                        deal,
                                        onLocked: () => fetchDeals()
                                      })
                                    }
                                    className="px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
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
                                    className="px-2 py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                  >
                                    <DollarSign className="w-3 h-3 text-indigo-500" />
                                    Expense
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const phoneDigits = (deal.clientPhone || '').replace(/[^0-9]/g, '');
                                      const msg = `Hi ${deal.clientName}, quick update on ${deal.dealNumber} (${deal.propertyOrUnitTitle}) — current stage: ${deal.stage}. Let me know if you need the latest cost sheet or milestone note.`;
                                      const target = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/';
                                      window.open(`${target}?text=${encodeURIComponent(msg)}`, '_blank');
                                    }}
                                    className="px-2 py-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    WhatsApp
                                  </button>
                                  {stage !== 'Closed Won' && stage !== 'Closed Lost' && (
                                    <button
                                      type="button"
                                      onClick={(e) => setMarkLostTarget({ deal, anchorEl: e.currentTarget })}
                                      className="px-2 py-1 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                      <XCircle className="w-3 h-3" />
                                      Lost
                                    </button>
                                  )}
                                  {stage !== 'Closed Won' && (
                                    <button
                                      type="button"
                                      onClick={() => void handleAdvanceDealStage(deal)}
                                      className="px-2 py-1 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-lg transition-colors font-medium cursor-pointer"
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
            )}
          </BrokerCrossfade>

          <BrokerPostBookingDrawer
            deal={postBookingDeal}
            onClose={() => setPostBookingDeal(null)}
            onUpdated={(updated) => {
              setDeals((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
              setPostBookingDeal(updated);
            }}
          />

          <BrokerSplitInspector
            isOpen={newDealOpen}
            panelKey={newDealOpen ? 'deals-new-deal' : null}
            onClose={() => setNewDealOpen(false)}
            ariaLabel="Create Channel Partner Deal"
            size="standard"
          >
            {newDealOpen && (
              <BrokerCreateDealFormPanel
                leads={leads}
                staffList={staffList}
                onClose={() => setNewDealOpen(false)}
                onCreated={fetchDeals}
                showToast={(msg) => setActionBanner(msg)}
              />
            )}
          </BrokerSplitInspector>

          <ReConfirmDialog
            open={Boolean(markLostTarget)}
            title={`Mark ${markLostTarget?.deal.dealNumber || 'Deal'} Lost`}
            description="Marks this deal Closed Lost and unlocks any held or reserved unit back to Available inventory."
            confirmLabel="Mark Lost"
            destructive
            loading={markingLost}
            anchorEl={markLostTarget?.anchorEl ?? null}
            onCancel={() => setMarkLostTarget(null)}
            onConfirm={handleConfirmMarkLost}
          />
        </div>
      </ToolbarCompactProvider>
    </MotionConfig>
  );
};
