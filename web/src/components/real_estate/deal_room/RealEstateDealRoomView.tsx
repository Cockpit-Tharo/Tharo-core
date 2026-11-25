'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import {
  RealEstateEscrowSummary,
  RealEstatePaymentDemand,
  RealEstateProject
} from '@/types/realEstate';
import {
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  Wallet
} from 'lucide-react';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  RE_CARD,
  RE_INPUT,
  RE_LABEL,
  RE_PILL_ACTIVE,
  RE_PILL_BAR,
  RE_PILL_IDLE,
  RE_SURFACE,
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  escapeHtml,
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney,
  formatMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';
import { ReSelect } from '../shared/ReSelect';

const LEGAL_TEMPLATES = [
  {
    id: 'allotment',
    title: 'RERA Form-A Allotment Letter',
    jurisdiction: 'India (State RERA)',
    summary: 'Formal unit reservation letter binding floor rise, PLC, RERA carpet area, parking allocation, and construction-linked payment schedule.'
  },
  {
    id: 'bba',
    title: 'Builder-Buyer Agreement (Agreement for Sale)',
    jurisdiction: 'India (Model RERA Form)',
    summary: 'Statutory tripartite/bilateral agreement defining defect liability (5 yrs), possession timeline, RERA 10% pre-BBA cap, and Section 4(2)(l)(D) escrow.'
  },
  {
    id: 'sale_deed',
    title: 'Registered Sale Deed & Key Possession Pack',
    jurisdiction: 'India (Sub-Registrar / OC Conveyance)',
    summary: 'Conveyance pack mapping Stamp Duty on Agreement vs Circle Rate valuation, Registration receipt, OC verification, and NOC/society share handover.'
  }
];

export function RealEstateDealRoomView({ onOpenSettings }: { onOpenSettings?: () => void } = {}) {
  const { toast, showToast, clearToast } = useReToast();
  const [demands, setDemands] = useState<RealEstatePaymentDemand[]>([]);
  const [escrow, setEscrow] = useState<RealEstateEscrowSummary>({
    totalBilled: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    protectedEscrow70: 0,
    developerOperating30: 0,
    collectionEfficiencyPct: 0
  });
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'ledger' | 'approvals' | 'templates'>('ledger');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [savingApprovals, setSavingApprovals] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Demand Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [demandForm, setDemandForm] = useState({
    projectName: 'Skyline Elysium Towers',
    unitNumber: '',
    buyerName: '',
    buyerPhone: '',
    milestoneName: 'Plinth & Podium Completion Call',
    baseAmount: 2500000,
    currency: 'INR' as 'INR' | 'AED',
    dueDate: ''
  });

  // Collect Payment Modal
  const [collectTarget, setCollectTarget] = useState<RealEstatePaymentDemand | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: 0,
    paymentMode: 'RTGS / NEFT',
    transactionRef: ''
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstatePaymentDemand;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [demRes, prjRes] = await Promise.all([
        apiClient<{
          success: boolean;
          demands: RealEstatePaymentDemand[];
          escrowSummary: RealEstateEscrowSummary;
        }>('/api/real-estate/demands'),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>('/api/real-estate/projects').catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        }))
      ]);
      if (demRes?.demands) setDemands(demRes.demands);
      if (demRes?.escrowSummary) setEscrow(demRes.escrowSummary);
      if (prjRes?.projects) setProjects(prjRes.projects);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load escrow & demand ledger.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
  }, [fetchData]);

  const filteredDemands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demands.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (q) {
        const hay = `${d.demandNumber} ${d.buyerName} ${d.unitNumber} ${d.projectName} ${d.milestoneName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [demands, statusFilter, searchQuery]);

  const handleCreateDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demandForm.unitNumber.trim() || !demandForm.buyerName.trim()) {
      showToast('Unit number and buyer name are required.', 'error');
      return;
    }
    try {
      setCreating(true);
      const res = await apiClient<{ success: boolean; complianceWarnings?: string[] }>('/api/real-estate/demands', {
        method: 'POST',
        body: JSON.stringify(demandForm)
      });
      setCreateOpen(false);
      if (res?.complianceWarnings && res.complianceWarnings.length > 0) {
        showToast(`Issued RERA demand with warning: ${res.complianceWarnings[0]}`, 'info');
      } else {
        showToast('Issued RERA demand notice & updated escrow receivables.');
      }
      await fetchData();
    } catch (err) {
      const apiErr = err as { status?: number; code?: string; data?: { complianceWarnings?: string[]; error?: string } };
      if (apiErr.status === 422 || apiErr.code === 'COMPLIANCE_BLOCKED') {
        const msg = apiErr.data?.complianceWarnings?.[0] || extractErrorMessage(err, 'Compliance rule blocked demand issuance.');
        showToast(msg, 'error');
      } else {
        showToast(extractErrorMessage(err, 'Failed to issue demand notice.'), 'error');
      }
    } finally {
      setCreating(false);
    }
  };

  const openCollectModal = (d: RealEstatePaymentDemand) => {
    const outstanding = Math.max(0, d.totalDue - d.paidAmount);
    setCollectTarget(d);
    setPaymentForm({
      amount: outstanding,
      paymentMode: 'RTGS / NEFT',
      transactionRef: `UTR-${d.demandNumber.replace(/[^A-Z0-9]/gi, '').slice(-6) || '001'}`
    });
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    try {
      setCollecting(true);
      await apiClient(`/api/real-estate/demands/${collectTarget._id}/record-payment`, {
        method: 'PUT',
        body: JSON.stringify(paymentForm)
      });
      showToast(`Recorded receipt for ${collectTarget.demandNumber} (${formatMoney(paymentForm.amount, collectTarget.currency)}).`);
      setCollectTarget(null);
      await fetchData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Payment recording failed.'), 'error');
    } finally {
      setCollecting(false);
    }
  };

  const handleDeleteDemand = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/demands/${target._id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      showToast(`Deleted demand ${target.demandNumber}.`);
      await fetchData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to remove demand notice.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handlePrintDemand = (d: RealEstatePaymentDemand) => {
    const balance = Math.max(0, d.totalDue - d.paidAmount);
    const escrowSlice = Math.round(d.totalDue * 0.7);
    const opSlice = d.totalDue - escrowSlice;
    const ok = openPrintableHtml(
      `Demand Notice · ${d.demandNumber}`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">DEMAND NOTICE &amp; TAX INVOICE</div>
          <div class="doc-sub">Ref: ${escapeHtml(d.demandNumber)} · ${escapeHtml(d.projectName)}</div>
        </div>
        <div class="doc-meta">
          <div>Status: <span class="badge">${escapeHtml(d.status)}</span></div>
          <div>Due Date: ${escapeHtml(new Date(d.dueDate).toLocaleDateString())}</div>
        </div>
      </div>
      <div class="grid-2">
        <div><strong>Allottee:</strong> ${escapeHtml(d.buyerName)}</div>
        <div><strong>Unit:</strong> ${escapeHtml(d.unitNumber)}</div>
        <div><strong>Stage Called:</strong> ${escapeHtml(d.milestoneName)}</div>
        <div><strong>Phone:</strong> ${escapeHtml(d.buyerPhone)}</div>
      </div>
      <table>
        <thead><tr><th>Charge Component</th><th class="text-right">Amount (${escapeHtml(d.currency)})</th></tr></thead>
        <tbody>
          <tr><td>Base Stage Demand</td><td class="text-right">${escapeHtml(formatMoney(d.baseAmount, d.currency))}</td></tr>
          <tr><td>Statutory GST / Tax</td><td class="text-right">${escapeHtml(formatMoney(d.gstAmount, d.currency))}</td></tr>
          <tr class="total-row"><td>Total Demand Payable</td><td class="text-right">${escapeHtml(formatMoney(d.totalDue, d.currency))}</td></tr>
          <tr><td>Amount Collected To Date</td><td class="text-right">${escapeHtml(formatMoney(d.paidAmount, d.currency))}</td></tr>
          <tr><td><strong>Balance Receivable</strong></td><td class="text-right"><strong>${escapeHtml(formatMoney(balance, d.currency))}</strong></td></tr>
        </tbody>
      </table>
      <div class="section-title">RERA Section 4(2)(l)(D) Designated Escrow Routing</div>
      <div class="grid-2">
        <div><strong>70% RERA Construction Escrow A/c:</strong> ${escapeHtml(formatMoney(escrowSlice, d.currency))}</div>
        <div><strong>30% Developer Operating A/c:</strong> ${escapeHtml(formatMoney(opSlice, d.currency))}</div>
      </div>
      ${d.transactionRef ? `<div class="footer-note">Latest Payment Ref: ${escapeHtml(d.paymentMode)} · ${escapeHtml(d.transactionRef)}</div>` : ''}`
    );
    if (!ok) showToast('Popup blocked — enable popups to print invoice.', 'info');
  };

  const handlePrintTemplate = (tpl: (typeof LEGAL_TEMPLATES)[number]) => {
    const ok = openPrintableHtml(
      tpl.title,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">${escapeHtml(tpl.title)}</div>
          <div class="doc-sub">Jurisdiction: ${escapeHtml(tpl.jurisdiction)}</div>
        </div>
        <div class="doc-meta"><div>Standard Executed Draft</div></div>
      </div>
      <p style="font-size:13px;">${escapeHtml(tpl.summary)}</p>
      <div class="section-title">Key Statutory Covenants</div>
      <ol style="font-size:12px; color:#374151; line-height:1.7;">
        <li>All customer collections under this instrument are mandatorily split 70% into the Designated Construction Escrow Account and 30% into the Operating Account pursuant to statutory RERA Section 4(2)(l)(D) Escrow Account regulations.</li>
        <li>Possession schedule is linked transparently to certified Architect Form-1 slab milestones.</li>
        <li>Structural defect liability period of 5 years from handover certificate applies unconditionally.</li>
      </ol>
      <div class="grid-2" style="margin-top:32px;">
        <div><strong>Authorised Signatory (Developer)</strong><br/><br/>__________________________</div>
        <div><strong>Allottee / Co-Purchaser</strong><br/><br/>__________________________</div>
      </div>`
    );
    if (!ok) showToast('Popup blocked — enable popups to preview legal draft.', 'info');
  };

  const handleExportCsv = () => {
    exportSafeCsv(
      'rera-escrow-demand-ledger',
      ['Demand #', 'Project', 'Unit', 'Buyer', 'Stage', 'Base', 'GST', 'Total Due', 'Paid', 'Outstanding', 'Status', 'Ref'],
      filteredDemands.map((d) => [
        d.demandNumber,
        d.projectName,
        d.unitNumber,
        d.buyerName,
        d.milestoneName,
        d.baseAmount,
        d.gstAmount,
        d.totalDue,
        d.paidAmount,
        Math.max(0, d.totalDue - d.paidAmount),
        d.status,
        d.transactionRef || ''
      ])
    );
    showToast('Exported RERA 70/30 Escrow ledger CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Landmark className="w-6 h-6 text-emerald-500 shrink-0" />
            RERA 70/30 Escrow Vault, Demand Notices &amp; Deal Room
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Designated 70% Construction Escrow Split · Live Buyer Demand Collection · Statutory Contracts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={RE_PILL_BAR}>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'ledger' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Demand &amp; Escrow Ledger ({demands.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('approvals')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'approvals' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Approvals &amp; FSI (30/70)
            </button>
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'templates' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Statutory Agreement Pack
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onOpenSettings) {
                onOpenSettings();
              } else {
                window.dispatchEvent(new CustomEvent('tharo:open-re-compliance-settings'));
              }
            }}
            className={RE_BTN_SECONDARY}
          >
            Compliance &amp; Tax Rules
          </button>
          <button type="button" onClick={handleExportCsv} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => {
              if (projects[0]) setDemandForm((f) => ({ ...f, projectName: projects[0].name }));
              setCreateOpen(true);
            }}
            className={RE_BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" /> Issue Demand Notice
          </button>
        </div>
      </div>

      {/* Live 70/30 Escrow Vault Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Total Collections Cleared
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {formatCompactMoney(escrow.totalCollected, 'INR')}
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
            {escrow.collectionEfficiencyPct}% Collection Efficiency
          </p>
        </div>

        <div className={`${RE_CARD} p-4 border-emerald-500/30`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> 70% Protected RERA Escrow
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            {formatCompactMoney(escrow.protectedEscrow70, 'INR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Ring-fenced for construction &amp; land</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            30% Developer Operating Pool
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {formatCompactMoney(escrow.developerOperating30, 'INR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Available for marketing &amp; ops</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Pending Receivables
          </p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1.5">
            {formatCompactMoney(escrow.totalOutstanding, 'INR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
            Of {formatCompactMoney(escrow.totalBilled, 'INR')} total billed
          </p>
        </div>
      </div>

      {tab === 'ledger' ? (
        <>
          <div className={`${RE_SURFACE} p-3.5 flex flex-col sm:flex-row gap-3`}>
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search demand #, buyer name, unit, project or milestone..."
                className={`${RE_INPUT} pl-9`}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${RE_INPUT} sm:w-44`}
            >
              <option value="all">All Demand Statuses</option>
              <option value="Issued">Issued</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Paid">Paid</option>
              <option value="Overdue">Overdue</option>
            </select>
          </div>

          {loading ? (
            <div className={`${RE_CARD} h-56 animate-pulse`} />
          ) : filteredDemands.length === 0 ? (
            <ReEmptyState
              icon={<Receipt className="w-5 h-5" />}
              title="No demand notices found"
              description="Issue construction-linked demand notes or trigger batch demands directly from Civil Milestones."
              action={
                <button type="button" onClick={() => setCreateOpen(true)} className={RE_BTN_PRIMARY}>
                  <Plus className="w-3.5 h-3.5" /> Issue Demand Notice
                </button>
              }
            />
          ) : (
            <div className={`${RE_CARD} overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold whitespace-nowrap">Demand #</th>
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold">Buyer &amp; Unit</th>
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold">Milestone Called</th>
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold text-right whitespace-nowrap">Total Due</th>
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold text-right whitespace-nowrap">Collected</th>
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold text-center">Status</th>
                      <th className="py-2.5 px-3 lg:py-3 lg:px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {filteredDemands.map((d) => {
                      const remaining = Math.max(0, d.totalDue - d.paidAmount);
                      return (
                        <tr key={d._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4 whitespace-nowrap">
                            <p className="font-mono font-bold text-slate-900 dark:text-white">{d.demandNumber}</p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                              Due {new Date(d.dueDate).toLocaleDateString()}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4">
                            <p className="font-bold text-slate-800 dark:text-zinc-100 whitespace-nowrap">{d.buyerName}</p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 max-w-[160px] truncate">
                              Unit {d.unitNumber} · {d.projectName}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4 text-slate-600 dark:text-zinc-300 max-w-[130px] lg:max-w-[200px] truncate">
                            {d.milestoneName}
                          </td>
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {formatMoney(d.totalDue, d.currency)}
                          </td>
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {formatMoney(d.paidAmount, d.currency)}
                          </td>
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4 text-center whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                d.status === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                  : d.status === 'Overdue'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                              }`}
                            >
                              {d.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 lg:py-3 lg:px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {remaining > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openCollectModal(d)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold cursor-pointer"
                                >
                                  <Wallet className="w-3 h-3" /> Collect
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePrintDemand(d)}
                                title="Print Demand Invoice"
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => setDeleteTarget({ item: d, anchorEl: e.currentTarget })}
                                title="Delete Demand"
                                className="p-1.5 rounded-lg border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : tab === 'approvals' ? (
        (() => {
          const activeProj = projects.find((p) => p._id === selectedProjectId) || projects[0];
          const app = activeProj?.statutoryApprovals || {};
          const taxOvr = activeProj?.taxOverrides || {};
          const updateLocalProject = (patch: Partial<typeof activeProj>) => {
            if (!activeProj) return;
            setProjects((prev) =>
              prev.map((p) => (p._id === activeProj._id ? { ...p, ...patch } : p))
            );
          };
          const handleSaveApprovals = async (e: React.FormEvent) => {
            e.preventDefault();
            if (!activeProj) return;
            try {
              setSavingApprovals(true);
              const res = await apiClient<{ success: boolean; project: typeof activeProj }>(
                `/api/real-estate/projects/${activeProj._id}/statutory-approvals`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({
                    permissibleFsi: activeProj.permissibleFsi ?? 2.5,
                    buildableLandPct: activeProj.buildableLandPct ?? 30,
                    openSpacePct: activeProj.openSpacePct ?? 70,
                    statutoryApprovals: activeProj.statutoryApprovals || {},
                    taxOverrides: activeProj.taxOverrides || {}
                  })
                }
              );
              if (res?.project) {
                setProjects((prev) =>
                  prev.map((p) => (p._id === activeProj._id ? { ...p, ...res.project } : p))
                );
              }
              showToast(`Saved statutory approvals & FSI ratios for ${activeProj.name}.`);
            } catch (err) {
              showToast(extractErrorMessage(err, 'Failed to save statutory approvals.'), 'error');
            } finally {
              setSavingApprovals(false);
            }
          };

          if (!activeProj) {
            return (
              <ReEmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No developer projects loaded"
                description="Launch a project under Portfolio & Feasibility first to configure FSI, CC, OC, and Ready Reckoner rates."
              />
            );
          }

          return (
            <form onSubmit={handleSaveApprovals} className={`${RE_CARD} p-5 space-y-5`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-white/[0.06]">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Statutory Project Approvals &amp; FSI Land-Use (30/70 Default)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Sanctioned Layout, Commencement Certificate (CC), Occupancy Certificate (OC 0% GST trigger), and project-level tax overrides
                  </p>
                </div>
                <div className="sm:w-72">
                  <ReSelect
                    value={activeProj._id}
                    onChange={(val) => setSelectedProjectId(val)}
                    options={projects.map((p) => ({
                      value: p._id,
                      label: `${p.name} (${p.projectCode})`
                    }))}
                    placeholder="Select project"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={RE_LABEL}>Permissible FSI</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    max={25}
                    value={activeProj.permissibleFsi ?? 2.5}
                    onChange={(e) => updateLocalProject({ permissibleFsi: Number(e.target.value) })}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Buildable Footprint (%)</label>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={activeProj.buildableLandPct ?? 30}
                    onChange={(e) => {
                      const v = Math.max(5, Math.min(95, Number(e.target.value)));
                      updateLocalProject({ buildableLandPct: v, openSpacePct: 100 - v });
                    }}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Open &amp; Amenity Space (%)</label>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={activeProj.openSpacePct ?? 70}
                    onChange={(e) => {
                      const v = Math.max(5, Math.min(95, Number(e.target.value)));
                      updateLocalProject({ openSpacePct: v, buildableLandPct: 100 - v });
                    }}
                    className={RE_INPUT}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(app.reraVerified)}
                      onChange={(e) =>
                        updateLocalProject({
                          statutoryApprovals: { ...app, reraVerified: e.target.checked }
                        })
                      }
                    />
                    State RERA &amp; Layout Verified
                  </label>
                  <input
                    type="text"
                    placeholder="Layout approval number"
                    value={app.layoutApprovalNo || ''}
                    onChange={(e) =>
                      updateLocalProject({
                        statutoryApprovals: { ...app, layoutApprovalNo: e.target.value }
                      })
                    }
                    className={RE_INPUT}
                  />
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(app.ccVerified)}
                      onChange={(e) =>
                        updateLocalProject({
                          statutoryApprovals: { ...app, ccVerified: e.target.checked }
                        })
                      }
                    />
                    Commencement Certificate (CC)
                  </label>
                  <input
                    type="text"
                    placeholder="CC number"
                    value={app.commencementCertNo || ''}
                    onChange={(e) =>
                      updateLocalProject({
                        statutoryApprovals: { ...app, commencementCertNo: e.target.value }
                      })
                    }
                    className={RE_INPUT}
                  />
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(app.ocVerified)}
                      onChange={(e) =>
                        updateLocalProject({
                          statutoryApprovals: { ...app, ocVerified: e.target.checked }
                        })
                      }
                    />
                    Occupancy Certificate (OC, 0% GST)
                  </label>
                  <input
                    type="text"
                    placeholder="OC number"
                    value={app.occupancyCertNo || ''}
                    onChange={(e) =>
                      updateLocalProject({
                        statutoryApprovals: { ...app, occupancyCertNo: e.target.value }
                      })
                    }
                    className={RE_INPUT}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className={RE_LABEL}>Project State Tax Preset</label>
                  <ReSelect
                    value={taxOvr.statePreset || 'MH'}
                    onChange={(val) =>
                      updateLocalProject({ taxOverrides: { ...taxOvr, statePreset: val } })
                    }
                    options={[
                      { value: 'MH', label: 'Maharashtra (MH)' },
                      { value: 'KA', label: 'Karnataka (KA)' },
                      { value: 'DL', label: 'Delhi NCT (DL)' },
                      { value: 'HR', label: 'Haryana (HR)' },
                      { value: 'UP', label: 'Uttar Pradesh (UP)' },
                      { value: 'GJ', label: 'Gujarat (GJ)' },
                      { value: 'TN', label: 'Tamil Nadu (TN)' },
                      { value: 'KL', label: 'Kerala (KL)' }
                    ]}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Circle Rate / Sq.Ft (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={taxOvr.circleRatePerSqFt ?? 0}
                    onChange={(e) =>
                      updateLocalProject({
                        taxOverrides: { ...taxOvr, circleRatePerSqFt: Number(e.target.value) }
                      })
                    }
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Custom Stamp Duty %</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    max={25}
                    placeholder="Inherit state"
                    value={taxOvr.stampDutyPct ?? ''}
                    onChange={(e) =>
                      updateLocalProject({
                        taxOverrides: {
                          ...taxOvr,
                          stampDutyPct: e.target.value === '' ? undefined : Number(e.target.value)
                        }
                      })
                    }
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Custom Registration %</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    max={10}
                    placeholder="Inherit state"
                    value={taxOvr.registrationPct ?? ''}
                    onChange={(e) =>
                      updateLocalProject({
                        taxOverrides: {
                          ...taxOvr,
                          registrationPct: e.target.value === '' ? undefined : Number(e.target.value)
                        }
                      })
                    }
                    className={RE_INPUT}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => updateLocalProject({ buildableLandPct: 30, openSpacePct: 70 })}
                  className={RE_BTN_SECONDARY}
                >
                  Reset 30/70 Split
                </button>
                <button type="submit" disabled={savingApprovals} className={RE_BTN_PRIMARY}>
                  {savingApprovals ? 'Saving...' : 'Save Approvals & FSI'}
                </button>
              </div>
            </form>
          );
        })()
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LEGAL_TEMPLATES.map((tpl) => (
            <div key={tpl.id} className={`${RE_CARD} p-5 flex flex-col justify-between gap-4`}>
              <div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                  {tpl.jurisdiction}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-2 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                  {tpl.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">{tpl.summary}</p>
              </div>
              <button type="button" onClick={() => handlePrintTemplate(tpl)} className={RE_BTN_SECONDARY}>
                <Printer className="w-3.5 h-3.5" /> Preview &amp; Print Pack
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Issue Demand Modal */}
      <ReModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Issue Payment Demand Notice"
        subtitle="Generates GST-compliant demand & tracks 70% RERA escrow allocation"
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="demand-create-form" disabled={creating} className={RE_BTN_PRIMARY}>
              {creating ? 'Issuing...' : 'Issue Demand Notice'}
            </button>
          </>
        }
      >
        <form id="demand-create-form" onSubmit={handleCreateDemand} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Project Name</label>
              <input
                type="text"
                value={demandForm.projectName}
                onChange={(e) => setDemandForm({ ...demandForm, projectName: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Unit Number</label>
              <input
                type="text"
                placeholder="e.g. A-2401"
                value={demandForm.unitNumber}
                onChange={(e) => setDemandForm({ ...demandForm, unitNumber: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Allottee / Buyer Name</label>
              <input
                type="text"
                value={demandForm.buyerName}
                onChange={(e) => setDemandForm({ ...demandForm, buyerName: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Buyer Phone</label>
              <input
                type="text"
                placeholder="+91 98200 11122"
                value={demandForm.buyerPhone}
                onChange={(e) => setDemandForm({ ...demandForm, buyerPhone: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Milestone Description</label>
            <input
              type="text"
              value={demandForm.milestoneName}
              onChange={(e) => setDemandForm({ ...demandForm, milestoneName: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Base Call Amount</label>
              <input
                type="number"
                min={1000}
                value={demandForm.baseAmount}
                onChange={(e) => setDemandForm({ ...demandForm, baseAmount: Number(e.target.value) })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Currency</label>
              <select
                value={demandForm.currency}
                onChange={(e) => setDemandForm({ ...demandForm, currency: e.target.value as 'INR' | 'AED' })}
                className={RE_INPUT}
              >
                <option value="INR">INR (₹) Auto RERA GST (0% on OC)</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Due Date</label>
              <input
                type="date"
                value={demandForm.dueDate}
                onChange={(e) => setDemandForm({ ...demandForm, dueDate: e.target.value })}
                className={RE_INPUT}
              />
            </div>
          </div>
        </form>
      </ReModal>

      {/* Collect Payment Modal */}
      <ReModal
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        title={`Record Collection · ${collectTarget?.demandNumber}`}
        subtitle={collectTarget ? `${collectTarget.buyerName} · Unit ${collectTarget.unitNumber}` : undefined}
        footer={
          <>
            <button type="button" onClick={() => setCollectTarget(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="collect-payment-form" disabled={collecting} className={RE_BTN_PRIMARY}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {collecting ? 'Posting Receipt...' : 'Post Payment & Split 70/30'}
            </button>
          </>
        }
      >
        <form id="collect-payment-form" onSubmit={handleRecordPayment} className="space-y-3">
          <div>
            <label className={RE_LABEL}>Receipt Amount ({collectTarget?.currency})</label>
            <input
              type="number"
              min={1}
              max={collectTarget ? Math.max(1, collectTarget.totalDue - collectTarget.paidAmount) : undefined}
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
              className={RE_INPUT}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Payment Mode</label>
              <select
                value={paymentForm.paymentMode}
                onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                className={RE_INPUT}
              >
                <option value="RTGS / NEFT">RTGS / NEFT</option>
                <option value="Escrow Cheque">Escrow Account Cheque</option>
                <option value="SWIFT Wire">SWIFT International Wire</option>
                <option value="UPI / Online">Virtual Escrow Account UPI</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>UTR / Cheque Ref #</label>
              <input
                type="text"
                value={paymentForm.transactionRef}
                onChange={(e) => setPaymentForm({ ...paymentForm, transactionRef: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Demand Notice"
        description={`Remove demand notice "${deleteTarget?.item.demandNumber}" for ${deleteTarget?.item.buyerName}?`}
        confirmLabel="Delete Demand"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteDemand}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
}
