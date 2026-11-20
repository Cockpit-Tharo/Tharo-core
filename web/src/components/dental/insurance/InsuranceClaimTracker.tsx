'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Plus,
  Building2,
  X,
  Trash2,
  RefreshCw,
  AlertCircle,
  Edit2,
  Download
} from 'lucide-react';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import { DentalActionMenu, DentalActionMenuItem } from '@/components/dental/shared/DentalActionPopover';

export interface ClaimRecord {
  _id?: string;
  branchId?: string;
  invoiceId: string;
  invoiceNumber: string;
  patientName: string;
  patientPhone: string;
  date: string | Date;
  grandTotal: number;
  tpaName: string;
  policyNumber: string;
  claimAmount: number;
  patientCoPay: number;
  status: 'submitted' | 'pre_authorized' | 'approved' | 'settled' | 'rejected';
  claimReferenceNumber?: string;
  preAuthCode?: string;
  approvedAmount?: number;
  settledAmount?: number;
  rejectionReason?: string;
  settledAt?: string | Date;
  daysAging: number;
  isOverdue: boolean;
  notes?: string;
}

export interface ClaimUpdateExtras {
  approvedAmount?: number;
  settledAmount?: number;
  rejectionReason?: string;
  preAuthCode?: string;
}

export interface ClaimInvoiceOption {
  _id?: string;
  id?: string;
  invoiceNumber?: string;
  patientName?: string;
  patientPhone?: string;
  grandTotal?: number;
  totalAmount?: number;
  pendingDue?: number;
}

interface InsuranceClaimTrackerProps {
  claims: ClaimRecord[];
  branchId?: string;
  invoices?: ClaimInvoiceOption[];
  onUpdateStatus: (
    id: string,
    status: string,
    refNo?: string,
    extras?: ClaimUpdateExtras
  ) => Promise<void> | void;
  onRefresh?: () => void;
}

const TPA_PROVIDERS = [
  'Star Health Dental Care',
  'Bajaj Allianz Health',
  'MediBuddy Corporate',
  'ICICI Lombard Health',
  'HDFC ERGO Health',
  'New India Assurance',
  'Corporate Tie-Up'
];

const CLINICAL_STEPS: Array<{ id: ClaimRecord['status']; label: string }> = [
  { id: 'submitted', label: 'Submitted' },
  { id: 'pre_authorized', label: 'Preauthorized' },
  { id: 'approved', label: 'Approved' },
  { id: 'settled', label: 'Settled' }
];

function formatIsoDate(value?: string | Date): string {
  if (!value) return '';
  if (typeof value === 'string') return value.split('T')[0];
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

function getStageLabel(status: ClaimRecord['status']): string {
  switch (status) {
    case 'submitted':
      return 'Submitted';
    case 'pre_authorized':
      return 'Preauthorized';
    case 'approved':
      return 'Approved';
    case 'settled':
      return 'Settled';
    case 'rejected':
      return 'Rejected';
    default:
      return status;
  }
}

export const InsuranceClaimTracker: React.FC<InsuranceClaimTrackerProps> = ({
  claims,
  branchId: propBranchId,
  invoices: propInvoices,
  onUpdateStatus,
  onRefresh
}) => {
  const { selectedBranchId } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'submitted' | 'pre_authorized' | 'approved' | 'settled' | 'rejected'
  >('all');
  const [tpaFilter, setTpaFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('');

  // Inline feedback banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 4200);
  }, []);

  // File New Claim Inspector State
  const [isNewClaimOpen, setIsNewClaimOpen] = useState(false);
  const [fetchedInvoices, setFetchedInvoices] = useState<ClaimInvoiceOption[]>([]);
  const availableInvoices =
    propInvoices && propInvoices.length > 0 ? propInvoices : fetchedInvoices;
  const [isCreatingClaim, setIsCreatingClaim] = useState(false);
  const [newClaimForm, setNewClaimForm] = useState({
    invoiceId: '',
    invoiceNumber: '',
    patientName: '',
    patientPhone: '',
    grandTotal: 0,
    tpaName: TPA_PROVIDERS[0],
    policyNumber: '',
    claimAmount: 0,
    patientCoPay: 0,
    preAuthCode: '',
    claimReferenceNumber: '',
    notes: ''
  });

  // Update / Manage Claim Inspector State
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null);
  const [activeStage, setActiveStage] = useState<ClaimRecord['status']>('submitted');
  const [editForm, setEditForm] = useState({
    claimReferenceNumber: '',
    preAuthCode: '',
    approvedAmount: '',
    settledAmount: '',
    rejectionReason: '',
    notes: ''
  });
  const [isUpdating, setIsUpdating] = useState(false);

  // Batch & single delete state (Claim-only, preserves invoice)
  const [selectedClaimIds, setSelectedClaimIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  const getClaimKey = (claim: ClaimRecord): string => claim._id || claim.invoiceId;

  const uniqueTpas = useMemo(
    () => Array.from(new Set(claims.map(c => c.tpaName).filter(Boolean))),
    [claims]
  );

  const filteredClaims = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return claims.filter(c => {
      const matchesSearch =
        !q ||
        c.patientName.toLowerCase().includes(q) ||
        c.tpaName.toLowerCase().includes(q) ||
        (c.invoiceNumber || '').toLowerCase().includes(q) ||
        c.policyNumber.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      const matchesTpa = tpaFilter === 'all' || c.tpaName === tpaFilter;
      const matchesDate = !monthFilter || formatIsoDate(c.date).startsWith(monthFilter);
      return matchesSearch && matchesStatus && matchesTpa && matchesDate;
    });
  }, [claims, searchTerm, statusFilter, tpaFilter, monthFilter]);

  const toggleSelectClaim = (id: string) => {
    setSelectedClaimIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllClaimsSelected =
    filteredClaims.length > 0 &&
    filteredClaims.every(c => selectedClaimIds.includes(getClaimKey(c)));
  const isSomeClaimsSelected = selectedClaimIds.length > 0 && !isAllClaimsSelected;

  const toggleSelectAllClaims = () => {
    const allIds = filteredClaims.map(getClaimKey);
    if (isAllClaimsSelected) {
      setSelectedClaimIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedClaimIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleOpenNewClaim = async () => {
    setSelectedClaim(null);
    setNewClaimForm({
      invoiceId: '',
      invoiceNumber: '',
      patientName: '',
      patientPhone: '',
      grandTotal: 0,
      tpaName: TPA_PROVIDERS[0],
      policyNumber: '',
      claimAmount: 0,
      patientCoPay: 0,
      preAuthCode: '',
      claimReferenceNumber: '',
      notes: ''
    });
    setIsNewClaimOpen(true);

    if (!propInvoices || propInvoices.length === 0) {
      try {
        const res = await apiClient<{ invoices?: ClaimInvoiceOption[] }>(
          `/api/dental/invoices?branchId=${encodeURIComponent(activeBranchId)}`
        );
        if (res && Array.isArray(res.invoices)) {
          setFetchedInvoices(res.invoices);
        }
      } catch {
        // Manual entry remains available if invoice list cannot be fetched
      }
    }
  };

  const handleSelectInvoiceForClaim = (invId: string) => {
    const inv = availableInvoices.find(i => (i._id || i.id) === invId);
    if (!inv) {
      setNewClaimForm(prev => ({ ...prev, invoiceId: invId }));
      return;
    }
    const grandTotal = Number(inv.grandTotal || inv.totalAmount || 0);
    const defaultClaim = Number(inv.pendingDue || grandTotal);
    const defaultCoPay = Math.max(0, grandTotal - defaultClaim);
    setNewClaimForm(prev => ({
      ...prev,
      invoiceId: inv._id || inv.id || '',
      invoiceNumber: inv.invoiceNumber || '',
      patientName: inv.patientName || '',
      patientPhone: inv.patientPhone || '',
      grandTotal,
      claimAmount: defaultClaim,
      patientCoPay: defaultCoPay
    }));
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClaimForm.tpaName.trim() || !newClaimForm.policyNumber.trim()) {
      showNotice('error', 'Insurer / TPA name and policy number are required');
      return;
    }
    if (!newClaimForm.patientName.trim()) {
      showNotice('error', 'Select an invoice or enter patient name');
      return;
    }

    setIsCreatingClaim(true);
    try {
      await apiClient('/api/dental/insurance-claims', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId !== 'all' ? activeBranchId : 'branch_calicut',
          invoiceId: newClaimForm.invoiceId || undefined,
          invoiceNumber: newClaimForm.invoiceNumber.trim() || undefined,
          patientName: newClaimForm.patientName.trim(),
          patientPhone: newClaimForm.patientPhone.trim(),
          grandTotal: Number(newClaimForm.grandTotal) || Number(newClaimForm.claimAmount) || 0,
          tpaName: newClaimForm.tpaName.trim(),
          policyNumber: newClaimForm.policyNumber.trim(),
          claimAmount: Number(newClaimForm.claimAmount) || 0,
          patientCoPay: Number(newClaimForm.patientCoPay) || 0,
          preAuthCode: newClaimForm.preAuthCode.trim() || undefined,
          claimReferenceNumber: newClaimForm.claimReferenceNumber.trim() || undefined,
          notes: newClaimForm.notes.trim() || undefined
        })
      });
      setIsNewClaimOpen(false);
      showNotice('success', `Filed TPA claim for ${newClaimForm.patientName}`);
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not file insurance claim';
      showNotice('error', msg);
    } finally {
      setIsCreatingClaim(false);
    }
  };

  const handleOpenUpdateClaim = (claim: ClaimRecord) => {
    setIsNewClaimOpen(false);
    setSelectedClaim(claim);
    setActiveStage(claim.status);
    setEditForm({
      claimReferenceNumber: claim.claimReferenceNumber || '',
      preAuthCode: claim.preAuthCode || '',
      approvedAmount:
        claim.approvedAmount !== undefined ? String(claim.approvedAmount) : String(claim.claimAmount),
      settledAmount:
        claim.settledAmount !== undefined ? String(claim.settledAmount) : String(claim.claimAmount),
      rejectionReason: claim.rejectionReason || '',
      notes: claim.notes || ''
    });
  };

  const buildExtras = (): ClaimUpdateExtras => ({
    preAuthCode: editForm.preAuthCode.trim() || undefined,
    approvedAmount: editForm.approvedAmount !== '' ? Number(editForm.approvedAmount) : undefined,
    settledAmount: editForm.settledAmount !== '' ? Number(editForm.settledAmount) : undefined,
    rejectionReason: editForm.rejectionReason.trim() || undefined
  });

  const handleSaveClaimDetails = async () => {
    if (!selectedClaim) return;
    const id = getClaimKey(selectedClaim);
    setIsUpdating(true);
    try {
      await apiClient(`/api/dental/insurance-claims/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          claimReferenceNumber: editForm.claimReferenceNumber.trim() || undefined,
          preAuthCode: editForm.preAuthCode.trim() || undefined,
          approvedAmount:
            editForm.approvedAmount !== '' ? Number(editForm.approvedAmount) : undefined,
          settledAmount:
            editForm.settledAmount !== '' ? Number(editForm.settledAmount) : undefined,
          rejectionReason: editForm.rejectionReason.trim() || undefined,
          notes: editForm.notes.trim() || undefined
        })
      });
      showNotice('success', `Saved claim details for ${selectedClaim.patientName}`);
      setSelectedClaim(null);
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update claim details';
      showNotice('error', msg);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleStatusTransition = async (status: ClaimRecord['status']) => {
    if (!selectedClaim) return;
    const id = getClaimKey(selectedClaim);
    setIsUpdating(true);
    try {
      const extras = buildExtras();
      await apiClient(`/api/dental/insurance-claims/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...extras,
          claimReferenceNumber:
            editForm.claimReferenceNumber.trim() || selectedClaim.claimReferenceNumber,
          notes: editForm.notes.trim() || undefined
        })
      });
      await onUpdateStatus(
        id,
        status,
        editForm.claimReferenceNumber.trim() || selectedClaim.claimReferenceNumber,
        extras
      );
      showNotice('success', `Claim updated to ${getStageLabel(status)}`);
      setSelectedClaim(null);
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update claim status';
      showNotice('error', msg);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteSingleClaim = async (claim: ClaimRecord) => {
    const id = getClaimKey(claim);
    if (!id) return;
    try {
      await apiClient(`/api/dental/insurance-claims/${id}`, { method: 'DELETE' });
      setSelectedClaimIds(prev => prev.filter(item => item !== id));
      if (selectedClaim && getClaimKey(selectedClaim) === id) {
        setSelectedClaim(null);
      }
      showNotice(
        'success',
        `Removed claim for ${claim.patientName}. Underlying invoice ${claim.invoiceNumber || ''} is preserved`
      );
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete claim';
      showNotice('error', msg);
    }
  };

  const handleBatchDeleteClaims = async () => {
    if (selectedClaimIds.length === 0) return;
    setIsSubmittingBatchDelete(true);
    try {
      await Promise.all(
        selectedClaimIds.map(id =>
          apiClient(`/api/dental/insurance-claims/${id}`, { method: 'DELETE' })
        )
      );
      const count = selectedClaimIds.length;
      setSelectedClaimIds([]);
      setConfirmBatchDelete(false);
      showNotice(
        'success',
        `Removed ${count} insurance claim${count === 1 ? '' : 's'}. Underlying invoices preserved`
      );
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete selected claims';
      showNotice('error', msg);
    } finally {
      setIsSubmittingBatchDelete(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      `dental_insurance_claims_${new Date().toISOString().split('T')[0]}.csv`,
      [
        'Invoice Number',
        'Date',
        'Patient Name',
        'Patient Phone',
        'TPA / Insurer',
        'Policy Number',
        'Preauthorization Code',
        'Procedure Total',
        'Patient Copay',
        'Claim Amount',
        'Approved Amount',
        'Settled Amount',
        'Status',
        'Aging Days',
        'UTR / Reference',
        'Notes'
      ],
      filteredClaims.map(c => [
        c.invoiceNumber || 'Standalone',
        formatIsoDate(c.date),
        c.patientName,
        c.patientPhone,
        c.tpaName,
        c.policyNumber,
        c.preAuthCode || '',
        c.grandTotal,
        c.patientCoPay,
        c.claimAmount,
        c.approvedAmount ?? '',
        c.settledAmount ?? '',
        getStageLabel(c.status),
        c.daysAging,
        c.claimReferenceNumber || '',
        c.notes || ''
      ])
    );
    showNotice('success', `Exported ${filteredClaims.length} claims to CSV`);
  };

  // Analytics totals
  const totalClaimAmount = claims.reduce((sum, c) => sum + c.claimAmount, 0);
  const settledAmount = claims
    .filter(c => c.status === 'settled')
    .reduce((sum, c) => sum + (c.settledAmount ?? c.claimAmount), 0);
  const pendingAmount = Math.max(0, totalClaimAmount - settledAmount);
  const overdueCount = claims.filter(c => c.isOverdue).length;

  const renderStatusText = (status: ClaimRecord['status'], isOverdue: boolean) => {
    switch (status) {
      case 'settled':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Settled</span>
          </span>
        );
      case 'pre_authorized':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Preauthorized</span>
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approved</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <XCircle className="w-3.5 h-3.5" />
            <span>Rejected</span>
          </span>
        );
      case 'submitted':
      default:
        return (
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              isOverdue
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{isOverdue ? 'Overdue' : 'Submitted'}</span>
          </span>
        );
    }
  };

  const renderClaimMenu = (claim: ClaimRecord): DentalActionMenuItem[] => [
    {
      id: 'manage-claim',
      label: 'Manage TPA Claim',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: () => handleOpenUpdateClaim(claim)
    },
    {
      id: 'delete-claim',
      label: 'Remove Claim Only',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requireConfirm: true,
      confirmLabel: 'Confirm Remove',
      onClick: () => handleDeleteSingleClaim(claim)
    }
  ];

  const inputClass = DENTAL_INPUT_CLASS;

  const activeStepIdx = CLINICAL_STEPS.findIndex(s => s.id === activeStage);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
          {/* Inline Notice Banner */}
          <AnimatePresence>
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
                  notice.type === 'success'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {notice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{notice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Dismiss message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 4 Summary Metric Cards */}
          <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[760px]:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Total Claims Filed
              </div>
              <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
                ₹{totalClaimAmount.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {claims.length} claims on file
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Settled and Reconciled
              </div>
              <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{settledAmount.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                Direct to clinic bank
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Receivables in Flight
              </div>
              <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                ₹{pendingAmount.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                Awaiting TPA settlement
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Overdue Claims (&gt;30 Days)
              </div>
              <div className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                {overdueCount} Claims
              </div>
              <div className="text-[11px] text-rose-500 dark:text-rose-400 mt-0.5">
                Requires TPA escalation
              </div>
            </div>
          </div>

          {/* Filter, Search, Date & File Claim Bar */}
          <div className="flex flex-col @[920px]:flex-row @[920px]:items-center justify-between gap-3 p-3.5 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search patient, TPA, invoice, or policy"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className={`${DENTAL_INPUT_CLASS} pl-9`}
                />
              </div>

              {uniqueTpas.length > 0 && (
                <DentalSelect
                  value={tpaFilter}
                  onChange={setTpaFilter}
                  ariaLabel="Filter by insurer or TPA"
                  searchable={uniqueTpas.length > 5}
                  searchPlaceholder="Filter insurer / TPA"
                  minMenuWidth={210}
                  options={[
                    { value: 'all', label: 'All Insurers / TPAs' },
                    ...uniqueTpas.map(tpa => ({ value: tpa, label: tpa }))
                  ]}
                />
              )}

              <div className="flex items-center gap-1">
                <input
                  type="month"
                  value={monthFilter}
                  onChange={e => setMonthFilter(e.target.value)}
                  aria-label="Filter claims by month"
                  className="px-2.5 py-2 text-xs rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 tabular-nums focus:outline-none"
                />
                {monthFilter && (
                  <button
                    type="button"
                    onClick={() => setMonthFilter('')}
                    className="px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between @[920px]:justify-end gap-2 min-w-0 max-w-full">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#24242B] p-1 rounded-xl max-w-full overflow-x-auto scrollbar-none">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'submitted', label: 'Submitted' },
                    { id: 'pre_authorized', label: 'Preauthorized' },
                    { id: 'approved', label: 'Approved' },
                    { id: 'settled', label: 'Settled' },
                    { id: 'rejected', label: 'Rejected' }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto @[920px]:ml-0">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="hidden @[820px]:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Claims CSV</span>
                </button>

                {onRefresh && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                    title="Refresh Claims"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}

                <div className="@[820px]:hidden shrink-0">
                  <DentalActionMenu
                    ariaLabel="More claim tools"
                    items={[
                      {
                        id: 'export-claims-csv',
                        label: 'Export Claims CSV',
                        icon: <Download className="w-3.5 h-3.5" />,
                        onClick: handleExportCsv
                      }
                    ]}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleOpenNewClaim}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>File New Claim</span>
                </button>
              </div>
            </div>
          </div>

          {/* Batch Selection Action Bar (Light and dark contrast safe) */}
          {selectedClaimIds.length > 0 && (
            <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-xs text-teal-600 dark:text-teal-400 tabular-nums">
                  {selectedClaimIds.length} Selected
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400 hidden @[560px]:inline">
                  Claim removal preserves underlying patient invoices
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAllClaims}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {isAllClaimsSelected ? 'Deselect All' : `Select All (${filteredClaims.length})`}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {confirmBatchDelete ? (
                  <>
                    <button
                      type="button"
                      disabled={isSubmittingBatchDelete}
                      onClick={handleBatchDeleteClaims}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isSubmittingBatchDelete ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>Confirm Remove Claims ({selectedClaimIds.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingBatchDelete}
                      onClick={() => setConfirmBatchDelete(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/[0.15] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedClaimIds([])}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/[0.15] hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-zinc-300 font-medium transition cursor-pointer"
                    >
                      Clear Selection
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBatchDelete(true)}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Claims ({selectedClaimIds.length})</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Desktop Claims Table */}
          <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#24242B] text-[11px] font-semibold text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.06]">
                    <th className="py-3 pl-4 pr-1 w-9">
                      <input
                        type="checkbox"
                        checked={isAllClaimsSelected}
                        ref={el => {
                          if (el) el.indeterminate = isSomeClaimsSelected;
                        }}
                        onChange={toggleSelectAllClaims}
                        className={DENTAL_CHECKBOX_CLASS}
                        title={isAllClaimsSelected ? 'Deselect all' : 'Select all'}
                      />
                    </th>
                    <th className="hidden @[720px]:table-cell py-3 px-3 font-semibold whitespace-nowrap">Invoice Number</th>
                    <th className="py-3 px-3 font-semibold">Patient Details</th>
                    <th className="hidden @[780px]:table-cell py-3 px-3 font-semibold">Insurer / TPA</th>
                    <th className="hidden @[960px]:table-cell py-3 px-3 text-right font-semibold whitespace-nowrap">Procedure Total</th>
                    <th className="hidden @[880px]:table-cell py-3 px-3 text-right font-semibold whitespace-nowrap">Patient Copay</th>
                    <th className="py-3 px-3 text-right font-semibold whitespace-nowrap">Claim Amount</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Status and Aging</th>
                    <th className="py-3 px-3 text-right font-semibold whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {filteredClaims.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-10 text-center text-slate-500 dark:text-zinc-400 text-xs"
                      >
                        No insurance or corporate claims matching filter
                      </td>
                    </tr>
                  ) : (
                    filteredClaims.map(claim => {
                      const rowKey = getClaimKey(claim);
                      const isSelected = selectedClaimIds.includes(rowKey);
                      const isInspecting = selectedClaim && getClaimKey(selectedClaim) === rowKey;

                      return (
                        <tr
                          key={rowKey}
                          onClick={() => handleOpenUpdateClaim(claim)}
                          className={`transition cursor-pointer ${
                            isInspecting
                              ? 'bg-teal-50/70 dark:bg-teal-950/30'
                              : isSelected
                              ? 'bg-teal-50/40 dark:bg-teal-950/20'
                              : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                          }`}
                        >
                          <td className="py-3 pl-4 pr-1 w-9" onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectClaim(rowKey)}
                              className={DENTAL_CHECKBOX_CLASS}
                            />
                          </td>
                          <td className="hidden @[720px]:table-cell py-3 px-3 tabular-nums font-semibold text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                            <div>{claim.invoiceNumber || 'Standalone'}</div>
                            <div className="text-[11px] font-normal text-slate-400 tabular-nums">
                              {formatIsoDate(claim.date)}
                            </div>
                          </td>
                          <td className="py-3 px-3 max-w-[220px]">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {claim.patientName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                              <span>{claim.patientPhone}</span>
                              <span className="@[720px]:hidden"> · {claim.invoiceNumber || 'Standalone'}</span>
                              <span className="@[780px]:hidden"> · {claim.tpaName}</span>
                            </div>
                          </td>
                          <td className="hidden @[780px]:table-cell py-3 px-3 max-w-[210px]">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5 min-w-0">
                              <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{claim.tpaName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                              Policy {claim.policyNumber}
                              {claim.preAuthCode ? ` · Code ${claim.preAuthCode}` : ''}
                            </div>
                          </td>
                          <td className="hidden @[960px]:table-cell py-3 px-3 text-right tabular-nums text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                            ₹{claim.grandTotal.toLocaleString('en-IN')}
                          </td>
                          <td className="hidden @[880px]:table-cell py-3 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                            ₹{claim.patientCoPay.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                            <div>₹{claim.claimAmount.toLocaleString('en-IN')}</div>
                            {claim.approvedAmount !== undefined && (
                              <div className="text-[11px] text-sky-600 dark:text-sky-400 font-normal">
                                Approved ₹{claim.approvedAmount.toLocaleString('en-IN')}
                              </div>
                            )}
                            <div className="@[880px]:hidden text-[11px] text-emerald-600 dark:text-emerald-400 font-normal">
                              Copay ₹{claim.patientCoPay.toLocaleString('en-IN')}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="space-y-0.5">
                              {renderStatusText(claim.status, claim.isOverdue)}
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                {claim.daysAging}d aging
                                {claim.claimReferenceNumber
                                  ? ` · ${claim.claimReferenceNumber}`
                                  : ''}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenUpdateClaim(claim)}
                                className={DENTAL_ROW_CTA_CLASS}
                              >
                                Manage
                              </button>
                              <DentalActionMenu
                                items={renderClaimMenu(claim)}
                                ariaLabel={`Actions for ${claim.patientName} claim`}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Claims Cards */}
          <div className="@[560px]:hidden space-y-2.5">
            {filteredClaims.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-400 dark:text-zinc-500">
                No insurance or corporate claims matching filter
              </div>
            ) : (
              filteredClaims.map(claim => {
                const rowKey = getClaimKey(claim);
                const isSelected = selectedClaimIds.includes(rowKey);
                return (
                  <div
                    key={rowKey}
                    onClick={() => handleOpenUpdateClaim(claim)}
                    className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2 cursor-pointer ${
                      isSelected
                        ? 'border-slate-400 dark:border-white/30 bg-teal-50/40 dark:bg-teal-950/20'
                        : 'border-slate-200/80 dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={e => e.stopPropagation()}
                          onChange={() => toggleSelectClaim(rowKey)}
                          className={`mt-0.5 ${DENTAL_CHECKBOX_CLASS}`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {claim.patientName}
                            </span>
                            {renderStatusText(claim.status, claim.isOverdue)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {claim.tpaName} · Policy {claim.policyNumber}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums truncate">
                            {claim.invoiceNumber || 'Standalone'} · {claim.daysAging}d aging
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          ₹{claim.claimAmount.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                          Copay ₹{claim.patientCoPay.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-end gap-1.5 pt-1"
                      onClick={e => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenUpdateClaim(claim)}
                        className={DENTAL_ROW_CTA_CLASS}
                      >
                        Manage
                      </button>
                      <DentalActionMenu
                        items={renderClaimMenu(claim)}
                        ariaLabel={`Actions for ${claim.patientName} claim`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
          </div>
        </div>

        {/* Right Split Inspector: File New TPA Claim OR Manage TPA Claim */}
        <DentalSplitInspector
          isOpen={isNewClaimOpen || Boolean(selectedClaim)}
          onClose={() => {
            setIsNewClaimOpen(false);
            setSelectedClaim(null);
          }}
          title={
            isNewClaimOpen
              ? 'File New TPA Claim'
              : selectedClaim
              ? `Manage TPA Claim: ${selectedClaim.tpaName}`
              : 'TPA Claim'
          }
          subtitle={
            isNewClaimOpen
              ? 'Link a clinic invoice or enter policy coverage details'
              : selectedClaim
              ? `${selectedClaim.patientName} · ${selectedClaim.invoiceNumber || 'Standalone'}`
              : undefined
          }
          panelKey={
            isNewClaimOpen ? 'new-claim' : selectedClaim ? getClaimKey(selectedClaim) : 'none'
          }
        >
          {/* MODE 1: FILE NEW TPA CLAIM */}
          {isNewClaimOpen && (
            <form onSubmit={handleCreateClaim} className="space-y-3 text-xs">
              {availableInvoices.length > 0 && (
                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Link Patient Invoice (Optional)
                  </label>
                  <DentalSelect
                    value={newClaimForm.invoiceId}
                    onChange={handleSelectInvoiceForClaim}
                    ariaLabel="Link patient invoice"
                    placeholder="Select invoice or enter details manually"
                    searchable
                    searchPlaceholder="Search invoice or patient"
                    className="w-full"
                    options={[
                      { value: '', label: 'Enter details manually (no linked invoice)' },
                      ...availableInvoices.map((inv: ClaimInvoiceOption) => {
                        const id = inv._id || inv.id || '';
                        return {
                          value: id,
                          label: `${inv.invoiceNumber || 'Invoice'} · ${inv.patientName || 'Patient'}`,
                          sublabel: inv.patientPhone || undefined,
                          badgeText: `₹${Number(inv.grandTotal || 0).toLocaleString('en-IN')}`
                        };
                      })
                    ]}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Patient Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newClaimForm.patientName}
                    onChange={e =>
                      setNewClaimForm({ ...newClaimForm, patientName: e.target.value })
                    }
                    placeholder="Patient full name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Patient Phone *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={newClaimForm.patientPhone}
                    onChange={e =>
                      setNewClaimForm({ ...newClaimForm, patientPhone: e.target.value })
                    }
                    placeholder="+91 98765 43210"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Insurer / TPA Name *
                  </label>
                  <input
                    type="text"
                    required
                    list="dental-tpa-options"
                    value={newClaimForm.tpaName}
                    onChange={e =>
                      setNewClaimForm({ ...newClaimForm, tpaName: e.target.value })
                    }
                    className={inputClass}
                  />
                  <datalist id="dental-tpa-options">
                    {TPA_PROVIDERS.map(tpa => (
                      <option key={tpa} value={tpa} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Policy Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={newClaimForm.policyNumber}
                    onChange={e =>
                      setNewClaimForm({ ...newClaimForm, policyNumber: e.target.value })
                    }
                    placeholder="e.g. SH-DENT-884920"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Invoice Total (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newClaimForm.grandTotal}
                    onChange={e => {
                      const nextTotal = Math.max(0, Number(e.target.value) || 0);
                      setNewClaimForm(prev => ({
                        ...prev,
                        grandTotal: nextTotal,
                        patientCoPay: Math.max(0, nextTotal - prev.claimAmount)
                      }));
                    }}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Claim Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={newClaimForm.claimAmount}
                    onChange={e => {
                      const nextClaim = Math.max(0, Number(e.target.value) || 0);
                      setNewClaimForm(prev => ({
                        ...prev,
                        claimAmount: nextClaim,
                        patientCoPay: Math.max(0, prev.grandTotal - nextClaim)
                      }));
                    }}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Patient Copay (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newClaimForm.patientCoPay}
                    onChange={e =>
                      setNewClaimForm({
                        ...newClaimForm,
                        patientCoPay: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Preauthorization Code
                  </label>
                  <input
                    type="text"
                    value={newClaimForm.preAuthCode}
                    onChange={e =>
                      setNewClaimForm({ ...newClaimForm, preAuthCode: e.target.value })
                    }
                    placeholder="e.g. PA-2026-441"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Claim Reference No
                  </label>
                  <input
                    type="text"
                    value={newClaimForm.claimReferenceNumber}
                    onChange={e =>
                      setNewClaimForm({
                        ...newClaimForm,
                        claimReferenceNumber: e.target.value
                      })
                    }
                    placeholder="e.g. CLM-SH-9921"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Clinical and TPA Notes
                </label>
                <textarea
                  rows={2}
                  value={newClaimForm.notes}
                  onChange={e => setNewClaimForm({ ...newClaimForm, notes: e.target.value })}
                  placeholder="Diagnostic justification, X-ray attachment reference, or TPA desk notes"
                  className={`${inputClass} resize-none`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewClaimOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingClaim}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isCreatingClaim ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Submit Claim</span>
                </button>
              </div>
            </form>
          )}

          {/* MODE 2: MANAGE TPA CLAIM WITH ACTIVE CLINICAL STEPPER */}
          {selectedClaim && (
            <div className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#121216] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">Policy Number</span>
                  <span className="tabular-nums font-semibold text-slate-800 dark:text-zinc-200">
                    {selectedClaim.policyNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">Claimed Amount</span>
                  <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                    ₹{selectedClaim.claimAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">Patient Copay</span>
                  <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    ₹{selectedClaim.patientCoPay.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Active-Highlighted Clinical Claim Stepper */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Claim Workflow Stage
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveStage('rejected')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      activeStage === 'rejected'
                        ? 'bg-rose-600 text-white'
                        : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                    }`}
                  >
                    Mark Rejected
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {CLINICAL_STEPS.map((step, idx) => {
                    const isActive = activeStage === step.id;
                    const isPassed = activeStage !== 'rejected' && activeStepIdx > idx;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => setActiveStage(step.id)}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-semibold transition text-center cursor-pointer border ${
                          isActive
                            ? 'bg-teal-600 border-teal-600 text-white shadow-2xs'
                            : isPassed
                            ? 'bg-teal-50 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800/60 text-teal-700 dark:text-teal-300'
                            : 'bg-slate-50 dark:bg-[#24242B] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/25'
                        }`}
                      >
                        <div className="truncate">{step.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stage-Relevant Inputs */}
              <div className="space-y-3">
                {activeStage !== 'rejected' && (
                  <div>
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      {activeStage === 'settled' ? 'UTR / Settlement Reference' : 'TPA Reference / UTR No'}
                    </label>
                    <input
                      type="text"
                      value={editForm.claimReferenceNumber}
                      onChange={e =>
                        setEditForm({ ...editForm, claimReferenceNumber: e.target.value })
                      }
                      placeholder="e.g. TPA-UTR-9849204"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                )}

                {(activeStage === 'pre_authorized' || activeStage === 'approved') && (
                  <div>
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Preauthorization Code
                    </label>
                    <input
                      type="text"
                      value={editForm.preAuthCode}
                      onChange={e => setEditForm({ ...editForm, preAuthCode: e.target.value })}
                      placeholder="e.g. PA-2026-441"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                )}

                {(activeStage === 'approved' || activeStage === 'settled') && (
                  <div>
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Approved Amount (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editForm.approvedAmount}
                      onChange={e =>
                        setEditForm({ ...editForm, approvedAmount: e.target.value })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                )}

                {activeStage === 'settled' && (
                  <div>
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Settled Amount (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editForm.settledAmount}
                      onChange={e =>
                        setEditForm({ ...editForm, settledAmount: e.target.value })
                      }
                      className={`${inputClass} tabular-nums font-semibold`}
                    />
                  </div>
                )}

                {activeStage === 'rejected' && (
                  <div>
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Rejection or Short Settlement Reason
                    </label>
                    <input
                      type="text"
                      value={editForm.rejectionReason}
                      onChange={e =>
                        setEditForm({ ...editForm, rejectionReason: e.target.value })
                      }
                      placeholder="Specify TPA deduction or rejection note"
                      className={inputClass}
                    />
                  </div>
                )}

                <div>
                  <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Clinical and TPA Notes
                  </label>
                  <textarea
                    rows={3}
                    value={editForm.notes}
                    onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                    placeholder="TPA follow-up logs, missing radiograph notes, or settlement details"
                    className={`${inputClass} resize-none`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {activeStage !== selectedClaim.status ? (
                  <>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={handleSaveClaimDetails}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-40"
                    >
                      Save Fields Only
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleStatusTransition(activeStage)}
                      className={`px-4 py-2 rounded-xl text-white font-semibold cursor-pointer disabled:opacity-40 ${
                        activeStage === 'rejected'
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-teal-600 hover:bg-teal-700'
                      }`}
                    >
                      {isUpdating ? 'Updating...' : `Update to ${getStageLabel(activeStage)}`}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={handleSaveClaimDetails}
                    className="w-full py-2 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-40"
                  >
                    {isUpdating ? 'Saving...' : 'Save Claim Details'}
                  </button>
                )}
              </div>
            </div>
          )}
        </DentalSplitInspector>
      </div>
    </MotionConfig>
  );
};

export default InsuranceClaimTracker;
