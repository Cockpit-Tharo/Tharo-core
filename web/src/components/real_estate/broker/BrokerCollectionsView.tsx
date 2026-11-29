'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Plus, RefreshCw, Search, Send, Trash2, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstatePaymentDemand } from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSplitInspector,
  CP_CONTENT_SURFACE,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  CP_TABLE_TD,
  CP_TABLE_TH,
} from './BrokerTahoePrimitives';
import { formatCompactMoney, formatMoney } from '../shared/realEstateUtils';

interface DemandSummary {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  totalOverdue: number;
  collectionRatePct: number;
}

export const BrokerCollectionsView: React.FC = () => {
  const { toast, showToast, clearToast } = useReToast();
  const [demands, setDemands] = useState<RealEstatePaymentDemand[]>([]);
  const [summary, setSummary] = useState<DemandSummary>({
    totalBilled: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    totalOverdue: 0,
    collectionRatePct: 0
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Issue Demand Modal
  const [issueOpen, setIssueOpen] = useState(false);
  const [savingDemand, setSavingDemand] = useState(false);
  const [demandForm, setDemandForm] = useState({
    projectName: '',
    unitNumber: '',
    buyerName: '',
    buyerPhone: '',
    milestoneName: '',
    baseAmount: '',
    gstRatePct: '5',
    dueDate: ''
  });

  // Record Payment Modal
  const [paymentTarget, setPaymentTarget] = useState<RealEstatePaymentDemand | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('RTGS');
  const [payRef, setPayRef] = useState('');
  const [recordingPay, setRecordingPay] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    demand: RealEstatePaymentDemand;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDemands = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await apiClient<{
        success: boolean;
        demands: RealEstatePaymentDemand[];
        summary: DemandSummary;
      }>(`/api/real-estate/cp/demands?${params.toString()}`);
      setDemands(res?.demands || []);
      if (res?.summary) setSummary(res.summary);
    } catch {
      showToast('Failed to load collections ledger.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchDemands());
  }, [fetchDemands]);

  const handleIssueDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demandForm.buyerName.trim() || Number(demandForm.baseAmount) <= 0) {
      showToast('Buyer name and base amount are required.', 'error');
      return;
    }
    try {
      setSavingDemand(true);
      await apiClient('/api/real-estate/cp/demands', {
        method: 'POST',
        body: JSON.stringify({
          ...demandForm,
          baseAmount: Number(demandForm.baseAmount),
          gstRatePct: Number(demandForm.gstRatePct || 5),
          dueDate: demandForm.dueDate || undefined
        })
      });
      showToast('Demand note issued.');
      setIssueOpen(false);
      setDemandForm({
        projectName: '',
        unitNumber: '',
        buyerName: '',
        buyerPhone: '',
        milestoneName: '',
        baseAmount: '',
        gstRatePct: '5',
        dueDate: ''
      });
      await fetchDemands();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to issue demand note.', 'error');
    } finally {
      setSavingDemand(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    try {
      setRecordingPay(true);
      await apiClient(`/api/real-estate/cp/demands/${paymentTarget._id}/record-payment`, {
        method: 'PUT',
        body: JSON.stringify({
          amount: Number(payAmount),
          paymentMode: payMode,
          transactionRef: payRef
        })
      });
      showToast(`Recorded payment against ${paymentTarget.demandNumber}.`);
      setPaymentTarget(null);
      await fetchDemands();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to record payment.', 'error');
    } finally {
      setRecordingPay(false);
    }
  };

  const handleDeleteDemand = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/cp/demands/${deleteTarget.demand._id}`, {
        method: 'DELETE'
      });
      showToast(`Deleted demand ${deleteTarget.demand.demandNumber}.`);
      setDeleteTarget(null);
      await fetchDemands();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete demand.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleWhatsAppRemind = async (d: RealEstatePaymentDemand) => {
    const rem = Math.max(0, (d.totalDue || 0) - (d.paidAmount || 0));
    const msg = `Dear ${d.buyerName}, gentle reminder for ${d.milestoneName} (${d.demandNumber}) on ${d.projectName} · Unit ${d.unitNumber}. Balance due: ${formatMoney(rem, d.currency)}.`;
    await apiClient(`/api/real-estate/cp/demands/${d._id}/remind`, { method: 'PATCH' }).catch(() => null);
    window.open(`https://wa.me/${(d.buyerPhone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
    showToast(`Reminder logged for ${d.buyerName}.`);
  };

  return (
    <div className="space-y-4">
      <ReToastBanner toast={toast} onClose={clearToast} />

      {/* Summary Strip */}
      <BrokerKpiStrip columns={4}>
        <BrokerKpiCard
          label="Total Billed"
          value={formatCompactMoney(summary.totalBilled, 'INR')}
        />
        <BrokerKpiCard
          label="Collected"
          value={`${formatCompactMoney(summary.totalCollected, 'INR')} (${summary.collectionRatePct}%)`}
          valueClassName="text-emerald-600 dark:text-emerald-400"
        />
        <BrokerKpiCard
          label="Outstanding"
          value={formatCompactMoney(summary.totalOutstanding, 'INR')}
          valueClassName="text-amber-600 dark:text-amber-400"
        />
        <BrokerKpiCard
          label="Overdue"
          value={formatCompactMoney(summary.totalOverdue, 'INR')}
          valueClassName="text-rose-600 dark:text-rose-400"
        />
      </BrokerKpiStrip>

      {/* Toolbar */}
      <div className={`${CP_CONTENT_SURFACE} p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buyer, project or demand no..."
              className={`${CP_INPUT} pl-8 pr-3`}
            />
          </div>
          <div className="w-40 shrink-0">
            <SalonSelect
              value={statusFilter}
              onValueChange={setStatusFilter}
              className={CP_INPUT}
            >
              <option value="all">All Statuses</option>
              <option value="Issued">Issued</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Overdue">Overdue</option>
              <option value="Paid">Paid</option>
            </SalonSelect>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <BrokerIconButton
            label="Refresh collections"
            onClick={() => void fetchDemands()}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </BrokerIconButton>
          <button type="button" onClick={() => setIssueOpen(true)} className={CP_PRIMARY_BTN}>
            <Plus className="w-3.5 h-3.5" />
            <span>Issue Demand Note</span>
          </button>
        </div>
      </div>

      {/* Demands Table */}
      {demands.length === 0 ? (
        <ReEmptyState
          icon={<Banknote className="w-5 h-5" />}
          title="No payment demands yet"
          description="Issue construction-linked installment demand notes directly from Channel Partner OS."
        />
      ) : (
        <div className={`${CP_CONTENT_SURFACE} overflow-x-auto`}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/[0.08]">
                <th className={CP_TABLE_TH}>Demand</th>
                <th className={CP_TABLE_TH}>Buyer & Unit</th>
                <th className={CP_TABLE_TH}>Milestone</th>
                <th className={CP_TABLE_TH}>Due / Paid</th>
                <th className={CP_TABLE_TH}>Status</th>
                <th className={`${CP_TABLE_TH} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {demands.map((d) => {
                const remaining = Math.max(0, (d.totalDue || 0) - (d.paidAmount || 0));
                return (
                  <tr key={d._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className={`${CP_TABLE_TD} font-semibold text-slate-900 dark:text-zinc-100 tabular-nums`}>
                      {d.demandNumber}
                    </td>
                    <td className={CP_TABLE_TD}>
                      <div className="font-medium text-slate-900 dark:text-zinc-100">{d.buyerName}</div>
                      <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">
                        {d.projectName} · {d.unitNumber}
                      </div>
                    </td>
                    <td className={CP_TABLE_TD}>{d.milestoneName}</td>
                    <td className={`${CP_TABLE_TD} tabular-nums`}>
                      <div className="font-semibold text-slate-900 dark:text-zinc-100">
                        {formatMoney(d.totalDue, d.currency)}
                      </div>
                      <div className="text-[11.5px] text-emerald-600 dark:text-emerald-400">
                        Paid {formatMoney(d.paidAmount, d.currency)}
                      </div>
                    </td>
                    <td className={CP_TABLE_TD}>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11.5px] font-medium ${
                          d.status === 'Paid'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : d.status === 'Overdue'
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className={`${CP_TABLE_TD} text-right`}>
                      <div className="inline-flex items-center gap-1.5">
                        {remaining > 0 && (
                          <>
                            <BrokerIconButton
                              label="Send WhatsApp reminder"
                              onClick={() => void handleWhatsAppRemind(d)}
                            >
                              <Send className="w-3.5 h-3.5" />
                            </BrokerIconButton>
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentTarget(d);
                                setPayAmount(String(remaining));
                                setPayMode('RTGS');
                                setPayRef('');
                              }}
                              className={CP_SECONDARY_BTN}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Record Payment</span>
                            </button>
                          </>
                        )}
                        <BrokerIconButton
                          label={`Delete demand ${d.demandNumber}`}
                          onClick={(e) => setDeleteTarget({ demand: d, anchorEl: e.currentTarget })}
                          className="text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </BrokerIconButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Issue Demand & Record Payment Inspectors */}
      <BrokerSplitInspector
        isOpen={issueOpen}
        panelKey="issue-demand"
        onClose={() => setIssueOpen(false)}
        ariaLabel="Issue Demand Note"
        surface="slate"
        size="standard"
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
            <div>
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">
                Issue Demand Note
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Record construction milestone demand in INR
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssueOpen(false)}
              aria-label="Close"
              className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form
            id="cp-issue-demand-form"
            onSubmit={handleIssueDemand}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Buyer Name *</label>
                <input
                  type="text"
                  required
                  value={demandForm.buyerName}
                  onChange={(e) => setDemandForm((p) => ({ ...p, buyerName: e.target.value }))}
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Buyer Phone (+91)</label>
                <input
                  type="tel"
                  value={demandForm.buyerPhone}
                  onChange={(e) => setDemandForm((p) => ({ ...p, buyerPhone: e.target.value }))}
                  placeholder="+91 98200..."
                  className={`${CP_INPUT} tabular-nums`}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Project Name</label>
                <input
                  type="text"
                  value={demandForm.projectName}
                  onChange={(e) => setDemandForm((p) => ({ ...p, projectName: e.target.value }))}
                  placeholder="Crestview Seafront"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Unit Number</label>
                <input
                  type="text"
                  value={demandForm.unitNumber}
                  onChange={(e) => setDemandForm((p) => ({ ...p, unitNumber: e.target.value }))}
                  placeholder="A-1401"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Milestone Name *</label>
                <input
                  type="text"
                  required
                  value={demandForm.milestoneName}
                  onChange={(e) => setDemandForm((p) => ({ ...p, milestoneName: e.target.value }))}
                  placeholder="Plinth Completion 15%"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Base Amount (₹) *</label>
                <input
                  type="number"
                  required
                  value={demandForm.baseAmount}
                  onChange={(e) => setDemandForm((p) => ({ ...p, baseAmount: e.target.value }))}
                  className={`${CP_INPUT} tabular-nums`}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>GST Rate</label>
                <SalonSelect
                  value={demandForm.gstRatePct}
                  onValueChange={(val) => setDemandForm((p) => ({ ...p, gstRatePct: val }))}
                  className={CP_INPUT}
                >
                  <option value="5">5% (Under Construction)</option>
                  <option value="1">1% (Affordable Housing)</option>
                  <option value="0">0% (Ready OC Exempt)</option>
                </SalonSelect>
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Due Date</label>
                <SalonDatePicker
                  value={demandForm.dueDate}
                  onValueChange={(val) => setDemandForm((p) => ({ ...p, dueDate: val }))}
                  className={CP_INPUT}
                />
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setIssueOpen(false)} className={CP_SECONDARY_BTN}>
                Cancel
              </button>
              <button type="submit" disabled={savingDemand} className={CP_PRIMARY_BTN}>
                {savingDemand ? 'Issuing' : 'Issue Demand'}
              </button>
            </div>
          </form>
        </div>
      </BrokerSplitInspector>

      <BrokerSplitInspector
        isOpen={Boolean(paymentTarget)}
        panelKey={paymentTarget?._id || 'record-pay'}
        onClose={() => setPaymentTarget(null)}
        ariaLabel="Record Collection Payment"
        surface="slate"
        size="standard"
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
            <div>
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">
                {paymentTarget ? `Record Payment · ${paymentTarget.demandNumber}` : 'Record Payment'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {paymentTarget?.buyerName} · {paymentTarget?.milestoneName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPaymentTarget(null)}
              aria-label="Close"
              className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form
            id="cp-record-pay-form"
            onSubmit={handleRecordPayment}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3"
          >
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Amount Collected (₹) *</label>
              <input
                type="number"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Payment Mode</label>
                <SalonSelect value={payMode} onValueChange={setPayMode} className={CP_INPUT}>
                  <option value="RTGS">RTGS / NEFT</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Home Loan Disbursement">Bank Loan Disbursement</option>
                  <option value="UPI">UPI / IMPS</option>
                </SalonSelect>
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>UTR / Cheque Ref</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR-9910..."
                  className={`${CP_INPUT} tabular-nums`}
                />
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setPaymentTarget(null)} className={CP_SECONDARY_BTN}>
                Cancel
              </button>
              <button type="submit" disabled={recordingPay} className={CP_PRIMARY_BTN}>
                {recordingPay ? 'Saving' : 'Confirm Collection'}
              </button>
            </div>
          </form>
        </div>
      </BrokerSplitInspector>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Demand Note"
        description={
          deleteTarget
            ? `Delete ${deleteTarget.demand.demandNumber} (${deleteTarget.demand.buyerName}) from collections?`
            : ''
        }
        confirmLabel="Delete Demand"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl || null}
        onConfirm={() => void handleDeleteDemand()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
