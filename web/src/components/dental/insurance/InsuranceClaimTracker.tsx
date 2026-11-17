'use client';

import React, { useState, useEffect, useCallback } from 'react';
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
  Edit2
} from 'lucide-react';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';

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

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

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

  // Inline feedback banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  // File New Claim Drawer State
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

  // Update / Edit Claim Drawer State
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null);
  const [editForm, setEditForm] = useState({
    claimReferenceNumber: '',
    preAuthCode: '',
    approvedAmount: '',
    settledAmount: '',
    rejectionReason: '',
    notes: ''
  });
  const [isUpdating, setIsUpdating] = useState(false);

  // Two-step inline delete & batch delete state (Claim-only, preserves invoice)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedClaimIds, setSelectedClaimIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  useEffect(() => {
    if (!isNewClaimOpen && !selectedClaim) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNewClaimOpen(false);
        setSelectedClaim(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNewClaimOpen, selectedClaim]);

  const getClaimKey = (claim: ClaimRecord): string => claim._id || claim.invoiceId;

  const uniqueTpas = Array.from(new Set(claims.map(c => c.tpaName).filter(Boolean)));

  const filteredClaims = claims.filter(c => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      c.patientName.toLowerCase().includes(q) ||
      c.tpaName.toLowerCase().includes(q) ||
      c.invoiceNumber.toLowerCase().includes(q) ||
      c.policyNumber.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchesTpa = tpaFilter === 'all' || c.tpaName === tpaFilter;
    return matchesSearch && matchesStatus && matchesTpa;
  });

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
        const res = await apiClient(
          `/api/dental/invoices?branchId=${encodeURIComponent(activeBranchId)}`
        );
        if (res && Array.isArray(res.invoices)) {
          setFetchedInvoices(res.invoices);
        }
      } catch {
        // Allow manual entry cleanly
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
    setSelectedClaim(claim);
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
      if (
        extras.preAuthCode !== undefined ||
        extras.approvedAmount !== undefined ||
        extras.settledAmount !== undefined ||
        extras.rejectionReason !== undefined ||
        editForm.notes.trim()
      ) {
        await apiClient(`/api/dental/insurance-claims/${id}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...extras,
            claimReferenceNumber:
              editForm.claimReferenceNumber.trim() || selectedClaim.claimReferenceNumber,
            notes: editForm.notes.trim() || undefined
          })
        }).catch(() => undefined);
      }
      await onUpdateStatus(
        id,
        status,
        editForm.claimReferenceNumber.trim() || selectedClaim.claimReferenceNumber,
        extras
      );
      showNotice('success', `Claim updated to ${status.replace('_', ' ')}`);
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
    setDeletingId(id);
    try {
      await apiClient(`/api/dental/insurance-claims/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setSelectedClaimIds(prev => prev.filter(item => item !== id));
      showNotice(
        'success',
        `Removed claim for ${claim.patientName}. Underlying invoice ${claim.invoiceNumber} is preserved`
      );
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete claim';
      showNotice('error', msg);
    } finally {
      setDeletingId(null);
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
        `Removed ${count} insurance claim${count === 1 ? '' : 's'}. All underlying patient invoices were preserved`
      );
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete selected claims';
      showNotice('error', msg);
    } finally {
      setIsSubmittingBatchDelete(false);
    }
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
            <span>Pre-Authorized</span>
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

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4 h-full flex flex-col">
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
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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

        {/* Filter, Search & File Claim Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by patient, TPA, invoice, or policy number"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
              />
            </div>

            {uniqueTpas.length > 0 && (
              <select
                value={tpaFilter}
                onChange={e => setTpaFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 focus:outline-none cursor-pointer"
              >
                <option value="all">All Insurers / TPAs</option>
                {uniqueTpas.map(tpa => (
                  <option key={tpa} value={tpa}>
                    {tpa}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#24242B] p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'submitted', label: 'Submitted' },
                  { id: 'pre_authorized', label: 'Pre-Auth' },
                  { id: 'approved', label: 'Approved' },
                  { id: 'settled', label: 'Settled' },
                  { id: 'rejected', label: 'Rejected' }
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
                title="Refresh Claims"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenNewClaim}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>File New Claim</span>
            </button>
          </div>
        </div>

        {/* Batch Selection Action Bar (Safe Claim-Only Removal with Two-Step Confirm) */}
        {selectedClaimIds.length > 0 && (
          <div className="p-3 bg-[#1C1C22] text-zinc-100 rounded-2xl border border-white/[0.1] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-xs text-teal-400">
                {selectedClaimIds.length} Selected
              </span>
              <span className="text-xs text-zinc-400 hidden sm:inline">
                Claim-only deletion preserves underlying patient invoices
              </span>
              <button
                type="button"
                onClick={toggleSelectAllClaims}
                className="text-xs font-semibold text-teal-400 hover:text-teal-300 underline cursor-pointer"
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
                    className="px-3 py-1.5 rounded-xl border border-white/[0.15] text-xs text-zinc-300 font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedClaimIds([])}
                    className="px-3 py-1.5 rounded-xl border border-white/[0.15] hover:bg-[#24242B] text-xs text-zinc-300 font-medium transition cursor-pointer"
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

        {/* Main Claims Table */}
        <div className="flex-1 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden flex flex-col">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#24242B] text-xs font-semibold text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <th className="py-3 pl-4 pr-1 w-10">
                    <input
                      type="checkbox"
                      checked={isAllClaimsSelected}
                      ref={el => {
                        if (el) el.indeterminate = isSomeClaimsSelected;
                      }}
                      onChange={toggleSelectAllClaims}
                      className="w-4 h-4 rounded accent-teal-600 cursor-pointer"
                      title={isAllClaimsSelected ? 'Deselect all' : 'Select all'}
                    />
                  </th>
                  <th className="py-3 px-3 font-semibold">Invoice Number</th>
                  <th className="py-3 px-3 font-semibold">Patient Details</th>
                  <th className="py-3 px-3 font-semibold">Insurer / TPA</th>
                  <th className="py-3 px-3 text-right font-semibold">Procedure Total</th>
                  <th className="py-3 px-3 text-right font-semibold">Patient Co-Pay</th>
                  <th className="py-3 px-3 text-right font-semibold">Claim Amount</th>
                  <th className="py-3 px-3 font-semibold">Status and Aging</th>
                  <th className="py-3 px-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-8 text-center text-slate-500 dark:text-zinc-400 text-xs"
                    >
                      No insurance or corporate claims matching filter.
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map(claim => {
                    const rowKey = getClaimKey(claim);
                    const isSelected = selectedClaimIds.includes(rowKey);
                    const isConfirmingDelete = confirmDeleteId === rowKey;

                    return (
                      <tr
                        key={rowKey}
                        className={`transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-950/25'
                            : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectClaim(rowKey)}
                            className="w-4 h-4 rounded accent-teal-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-3 tabular-nums font-semibold text-slate-800 dark:text-zinc-200">
                          {claim.invoiceNumber || 'Standalone'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900 dark:text-zinc-100">
                            {claim.patientName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {claim.patientPhone}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>{claim.tpaName}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            Policy {claim.policyNumber}
                            {claim.preAuthCode ? ` · Pre-Auth ${claim.preAuthCode}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-zinc-300">
                          ₹{claim.grandTotal.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                          ₹{claim.patientCoPay.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                          <div>₹{claim.claimAmount.toLocaleString('en-IN')}</div>
                          {claim.approvedAmount !== undefined && (
                            <div className="text-[10.5px] text-sky-600 dark:text-sky-400 font-normal">
                              Approved ₹{claim.approvedAmount.toLocaleString('en-IN')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-0.5">
                            {renderStatusText(claim.status, claim.isOverdue)}
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {claim.daysAging} days in system
                              {claim.claimReferenceNumber
                                ? ` · Ref ${claim.claimReferenceNumber}`
                                : ''}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {isConfirmingDelete ? (
                            <div className="flex flex-col items-end gap-1">
                              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                Invoice stays intact
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingId === rowKey}
                                  onClick={() => handleDeleteSingleClaim(claim)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {deletingId === rowKey ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenUpdateClaim(claim)}
                                className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-950/80 text-teal-700 dark:text-teal-300 font-semibold text-[11px] transition cursor-pointer inline-flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Manage</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rowKey)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                title="Remove Claim Only (Invoice Preserved)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* File New Claim Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isNewClaimOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsNewClaimOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        File New TPA Insurance Claim
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Link an existing clinic invoice or enter patient policy coverage details
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNewClaimOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  onSubmit={handleCreateClaim}
                  className="px-5 pb-5 overflow-y-auto space-y-3 flex-1"
                >
                  {availableInvoices.length > 0 && (
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Link Patient Invoice (Optional)
                      </label>
                      <select
                        value={newClaimForm.invoiceId}
                        onChange={e => handleSelectInvoiceForClaim(e.target.value)}
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="">Select invoice or enter details manually</option>
                        {availableInvoices.map((inv: ClaimInvoiceOption) => {
                          const id = inv._id || inv.id || '';
                          return (
                            <option key={id} value={id}>
                              {inv.invoiceNumber} · {inv.patientName} (₹
                              {Number(inv.grandTotal || 0).toLocaleString('en-IN')})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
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
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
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
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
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
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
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

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Procedure Total (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newClaimForm.grandTotal}
                        onChange={e =>
                          setNewClaimForm({
                            ...newClaimForm,
                            grandTotal: Number(e.target.value)
                          })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Claim Amount (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={newClaimForm.claimAmount}
                        onChange={e =>
                          setNewClaimForm({
                            ...newClaimForm,
                            claimAmount: Number(e.target.value)
                          })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Patient Co-Pay (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newClaimForm.patientCoPay}
                        onChange={e =>
                          setNewClaimForm({
                            ...newClaimForm,
                            patientCoPay: Number(e.target.value)
                          })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Pre-Auth Code (Optional)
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
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Claim Reference No (Optional)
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
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Clinical / TPA Notes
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
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isCreatingClaim}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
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
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Manage / Edit Claim Status & Settlement Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {selectedClaim && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setSelectedClaim(null);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                      Manage TPA Claim: {selectedClaim.tpaName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {selectedClaim.patientName} · Invoice #{selectedClaim.invoiceNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedClaim(null)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-5 pb-5 overflow-y-auto space-y-3.5 flex-1">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/[0.08] text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-400">Claimed Amount</span>
                      <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                        ₹{selectedClaim.claimAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-400">Patient Co-Pay</span>
                      <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        ₹{selectedClaim.patientCoPay.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        TPA Reference / UTR No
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

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Pre-Auth Code
                      </label>
                      <input
                        type="text"
                        value={editForm.preAuthCode}
                        onChange={e => setEditForm({ ...editForm, preAuthCode: e.target.value })}
                        placeholder="e.g. PA-2026-441"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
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

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Settled Amount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editForm.settledAmount}
                        onChange={e =>
                          setEditForm({ ...editForm, settledAmount: e.target.value })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Rejection / Short-Settlement Reason
                    </label>
                    <input
                      type="text"
                      value={editForm.rejectionReason}
                      onChange={e =>
                        setEditForm({ ...editForm, rejectionReason: e.target.value })
                      }
                      placeholder="Specify TPA deduction or rejection note if applicable"
                      className={inputClass}
                    />
                  </div>

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={handleSaveClaimDetails}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer disabled:opacity-40"
                    >
                      Save Claim Fields
                    </button>
                  </div>

                  {/* TPA Status Transition Controls */}
                  <div className="pt-2 space-y-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
                      Update Claim Stage
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition('submitted')}
                        className="py-2 px-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-950/60 transition cursor-pointer"
                      >
                        Submitted
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition('pre_authorized')}
                        className="py-2 px-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950/60 transition cursor-pointer"
                      >
                        Pre-Auth
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition('approved')}
                        className="py-2 px-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 text-xs font-semibold hover:bg-sky-100 dark:hover:bg-sky-950/60 transition cursor-pointer"
                      >
                        Approved
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition('settled')}
                        className="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        Settled
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition('rejected')}
                        className="py-2 px-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/60 transition cursor-pointer"
                      >
                        Rejected
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default InsuranceClaimTracker;
