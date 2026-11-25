'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  Building2,
  X,
  Trash2,
  RefreshCw,
  AlertCircle,
  Edit2,
  Download,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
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
import { DentalKpiCard, DentalKpiStrip } from '@/components/dental/shared/DentalKpiStrip';
import { DentalConfirmDialog } from '@/components/dental/shared/DentalConfirmPopover';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarOverflowMenu,
  DentalToolbarPrimaryButton,
  DentalToolbarSearch,
  DentalViewMode,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController
} from '@/components/dental/shared/DentalToolbarPrimitives';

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
  showKpiWidgets?: boolean;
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
  onRefresh,
  showKpiWidgets = true
}) => {
  const { selectedBranchId } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'overdue' | 'submitted' | 'pre_authorized' | 'approved' | 'settled' | 'rejected'
  >('all');
  const [tpaFilter, setTpaFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc' | 'aging_desc'>('newest');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openSections, setOpenSections] = useState({
    status: true,
    insurer: true,
    month: true,
    sort: true
  });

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
  const [batchDeleteAnchorEl, setBatchDeleteAnchorEl] = useState<HTMLElement | null>(null);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  const getClaimKey = (claim: ClaimRecord): string => claim._id || claim.invoiceId;

  const uniqueTpas = useMemo(
    () => Array.from(new Set(claims.map(c => c.tpaName).filter(Boolean))),
    [claims]
  );

  const filteredClaims = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = claims.filter(c => {
      const matchesSearch =
        !q ||
        c.patientName.toLowerCase().includes(q) ||
        c.tpaName.toLowerCase().includes(q) ||
        (c.invoiceNumber || '').toLowerCase().includes(q) ||
        c.policyNumber.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'overdue' ? c.isOverdue : c.status === statusFilter);
      const matchesTpa = tpaFilter === 'all' || c.tpaName === tpaFilter;
      const matchesDate = !monthFilter || formatIsoDate(c.date).startsWith(monthFilter);
      return matchesSearch && matchesStatus && matchesTpa && matchesDate;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'amount_desc') return Number(b.claimAmount || 0) - Number(a.claimAmount || 0);
      if (sortBy === 'aging_desc') return Number(b.daysAging || 0) - Number(a.daysAging || 0);
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }, [claims, searchTerm, statusFilter, tpaFilter, monthFilter, sortBy]);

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

  const filterController = useDentalFilterController(
    'tharo_dental_insurance_rail_open',
    true,
    isNewClaimOpen || Boolean(selectedClaim)
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isNewClaimOpen || Boolean(selectedClaim),
    hasKpiRow: showKpiWidgets
  });
  const { pagedItems: pagedClaims, safePage: safeClaimsPage } = paginateDentalItems(
    filteredClaims,
    currentPage,
    dynamicPageSize
  );

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (tpaFilter !== 'all' ? 1 : 0) +
    (monthFilter !== '' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTpaFilter('all');
    setMonthFilter('');
    setSortBy('newest');
    setCurrentPage(1);
  };

  const submittedCount = claims.filter(c => c.status === 'submitted').length;
  const preAuthCount = claims.filter(c => c.status === 'pre_authorized').length;
  const approvedCount = claims.filter(c => c.status === 'approved').length;
  const settledCount = claims.filter(c => c.status === 'settled').length;
  const rejectedCount = claims.filter(c => c.status === 'rejected').length;

  const newClaimBlocks: DentalPagedFormBlock[] = [
    ...(availableInvoices.length > 0
      ? [
          {
            id: 'claim-invoice-link',
            content: (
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
            )
          }
        ]
      : []),
    {
      id: 'claim-patient',
      content: (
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
      )
    },
    {
      id: 'claim-tpa-policy',
      content: (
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
      )
    },
    {
      id: 'claim-amounts',
      content: (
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
      )
    },
    {
      id: 'claim-codes',
      content: (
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
      )
    },
    {
      id: 'claim-notes',
      content: (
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
      )
    }
  ];

  const manageClaimBlocks: DentalPagedFormBlock[] = selectedClaim
    ? [
        {
          id: 'manage-summary',
          content: (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#121216] space-y-1.5 text-xs">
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
          )
        },
        {
          id: 'manage-stepper',
          content: (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-zinc-200">
                  Claim Workflow Stage
                </span>
                <div className="flex items-center gap-1.5">
                  {activeStage !== selectedClaim.status && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={handleSaveClaimDetails}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-40"
                    >
                      Save Fields Only
                    </button>
                  )}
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
          )
        },
        ...(activeStage !== 'rejected'
          ? [
              {
                id: 'manage-utr',
                content: (
                  <div className="text-xs">
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      {activeStage === 'settled'
                        ? 'UTR / Settlement Reference'
                        : 'TPA Reference / UTR No'}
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
                )
              }
            ]
          : []),
        ...(activeStage === 'pre_authorized' || activeStage === 'approved'
          ? [
              {
                id: 'manage-preauth',
                content: (
                  <div className="text-xs">
                    <label className="font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Preauthorization Code
                    </label>
                    <input
                      type="text"
                      value={editForm.preAuthCode}
                      onChange={e =>
                        setEditForm({ ...editForm, preAuthCode: e.target.value })
                      }
                      placeholder="e.g. PA-2026-441"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                )
              }
            ]
          : []),
        ...(activeStage === 'approved' || activeStage === 'settled'
          ? [
              {
                id: 'manage-approved',
                content: (
                  <div className="text-xs">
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
                )
              }
            ]
          : []),
        ...(activeStage === 'settled'
          ? [
              {
                id: 'manage-settled',
                content: (
                  <div className="text-xs">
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
                )
              }
            ]
          : []),
        ...(activeStage === 'rejected'
          ? [
              {
                id: 'manage-rejection',
                content: (
                  <div className="text-xs">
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
                )
              }
            ]
          : []),
        {
          id: 'manage-notes',
          content: (
            <div className="text-xs">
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
          )
        }
      ]
    : [];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`mb-3 px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 shrink-0 ${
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

        {/* Collapsible Executive KPI Strip */}
        <DentalKpiStrip visible={showKpiWidgets}>
          <DentalKpiCard
            label="Total Claims Filed"
            value={`₹${totalClaimAmount.toLocaleString('en-IN')}`}
            subtext={`${claims.length} claims on file`}
            onClick={() => {
              setStatusFilter('all');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <DentalKpiCard
            label="Settled and Reconciled"
            value={`₹${settledAmount.toLocaleString('en-IN')}`}
            subtext="Direct to clinic bank"
            labelClassName="text-emerald-600 dark:text-emerald-400"
            valueClassName="text-emerald-600 dark:text-emerald-400"
            subtextClassName="text-emerald-600 dark:text-emerald-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'settled' ? 'all' : 'settled'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'settled'}
          />
          <DentalKpiCard
            label="Receivables in Flight"
            value={`₹${pendingAmount.toLocaleString('en-IN')}`}
            subtext="Awaiting TPA settlement"
            labelClassName="text-amber-600 dark:text-amber-400"
            valueClassName="text-amber-600 dark:text-amber-400"
            subtextClassName="text-amber-600 dark:text-amber-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'submitted' ? 'all' : 'submitted'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'submitted'}
          />
          <DentalKpiCard
            label="Overdue Claims (>30 Days)"
            value={`${overdueCount} Claims`}
            subtext="Requires TPA escalation"
            labelClassName="text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
            subtextClassName="text-rose-500 dark:text-rose-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'overdue' ? 'all' : 'overdue'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'overdue'}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Left Filter Rail + Toolbar/List + Right Split Inspector */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Insurance Claim Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeFilterCount > 0 || searchTerm.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={
                        filterController.mode === 'docked'
                          ? filterController.toggleFilters
                          : filterController.closeOverlay
                      }
                      title="Close Filters Sidebar"
                      aria-label="Close Filters Sidebar"
                      className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      {filterController.mode === 'docked' ? (
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      ) : (
                        <X className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <DentalToolbarSearch
                  value={searchTerm}
                  onChange={val => {
                    setSearchTerm(val);
                    setCurrentPage(1);
                  }}
                  placeholder="Search patient, TPA, policy..."
                  enableSlashShortcut={
                    filterController.isFilterVisible && filterController.mode !== 'mobile'
                  }
                  className="w-full"
                />
              </div>

              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <DentalFilterDisclosureSection
                  title="Claim Stage"
                  summary={
                    statusFilter === 'overdue'
                      ? 'Overdue'
                      : statusFilter !== 'all'
                      ? getStageLabel(statusFilter)
                      : undefined
                  }
                  isOpen={openSections.status}
                  onToggle={() => setOpenSections(prev => ({ ...prev, status: !prev.status }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'all', label: 'All Claims', count: claims.length },
                        { value: 'submitted', label: 'Submitted', count: submittedCount },
                        { value: 'overdue', label: 'Overdue (>30d)', count: overdueCount },
                        { value: 'pre_authorized', label: 'Preauthorized', count: preAuthCount },
                        { value: 'approved', label: 'Approved', count: approvedCount },
                        { value: 'settled', label: 'Settled', count: settledCount },
                        { value: 'rejected', label: 'Rejected', count: rejectedCount }
                      ] as const
                    ).map(opt => {
                      const active = statusFilter === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setStatusFilter(opt.value);
                            setCurrentPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            active
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          <span className="text-[11px] tabular-nums opacity-70">{opt.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </DentalFilterDisclosureSection>

                {uniqueTpas.length > 0 && (
                  <DentalFilterDisclosureSection
                    title="Insurer / TPA"
                    summary={tpaFilter !== 'all' ? tpaFilter : undefined}
                    isOpen={openSections.insurer}
                    onToggle={() =>
                      setOpenSections(prev => ({ ...prev, insurer: !prev.insurer }))
                    }
                  >
                    <div className="space-y-0.5">
                      {(['all', ...uniqueTpas] as const).map(tpa => {
                        const count =
                          tpa === 'all'
                            ? claims.length
                            : claims.filter(c => c.tpaName === tpa).length;
                        const active = tpaFilter === tpa;
                        return (
                          <button
                            key={tpa}
                            type="button"
                            onClick={() => {
                              setTpaFilter(tpa);
                              setCurrentPage(1);
                            }}
                            className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                              active
                                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="truncate">
                              {tpa === 'all' ? 'All Insurers / TPAs' : tpa}
                            </span>
                            <span className="text-[11px] tabular-nums opacity-70">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </DentalFilterDisclosureSection>
                )}

                <DentalFilterDisclosureSection
                  title="Claim Month"
                  summary={monthFilter || undefined}
                  isOpen={openSections.month}
                  onToggle={() => setOpenSections(prev => ({ ...prev, month: !prev.month }))}
                >
                  <div className="px-1 py-1 space-y-1.5">
                    <input
                      type="month"
                      value={monthFilter}
                      onChange={e => {
                        setMonthFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      aria-label="Filter claims by month"
                      className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 tabular-nums focus:outline-none"
                    />
                    {monthFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setMonthFilter('');
                          setCurrentPage(1);
                        }}
                        className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        All Months
                      </button>
                    )}
                  </div>
                </DentalFilterDisclosureSection>

                <DentalFilterDisclosureSection
                  title="Sort"
                  summary={
                    sortBy === 'amount_desc'
                      ? 'Amount'
                      : sortBy === 'aging_desc'
                      ? 'Aging'
                      : undefined
                  }
                  isOpen={openSections.sort}
                  onToggle={() => setOpenSections(prev => ({ ...prev, sort: !prev.sort }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'newest', label: 'Newest First' },
                        { value: 'amount_desc', label: 'Claim Amount: High to Low' },
                        { value: 'aging_desc', label: 'Aging Days: High to Low' }
                      ] as const
                    ).map(opt => {
                      const active = sortBy === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSortBy(opt.value)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            active
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </DentalFilterDisclosureSection>
              </div>
            </div>
          </DentalAdaptiveFilterDrawer>

          {/* Center Main List Column */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            <DentalToolbarBar compact={isNewClaimOpen || Boolean(selectedClaim) ? true : undefined} className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    compact={filterController.isToolbarCompact}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFilterCount}
                  />
                )}

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    value={searchTerm}
                    onChange={val => {
                      setSearchTerm(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search patient, TPA, policy..."
                    compact={filterController.isToolbarCompact}
                    enableSlashShortcut={false}
                    className="w-32 @[520px]:w-44 @[760px]:w-52 min-w-[110px] max-w-full shrink"
                  />
                )}

                {(activeFilterCount > 0 || searchTerm.trim() !== '') && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <DentalListPagination
                  totalItems={filteredClaims.length}
                  currentPage={safeClaimsPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  compact={
                    filterController.isToolbarCompact ||
                    isNewClaimOpen ||
                    Boolean(selectedClaim)
                      ? true
                      : undefined
                  }
                  items={[
                    {
                      id: 'refresh-claims',
                      label: 'Refresh Claims',
                      title: 'Refresh Claims',
                      icon: <RefreshCw className="w-4 h-4 shrink-0" />,
                      onClick: () => onRefresh?.(),
                      hidden: !onRefresh,
                    },
                    {
                      id: 'export-claims-csv',
                      label: 'Export Claims CSV',
                      title: 'Export Claims CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportCsv,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-insurance-view-mode',
                    ariaLabel: 'Claims view mode',
                    value: viewMode,
                    onChange: (next) => setViewMode(next as DentalViewMode),
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />

                <DentalToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="File New Claim"
                  mobileLabel="File"
                  compact={
                    filterController.isToolbarCompact ||
                    isNewClaimOpen ||
                    Boolean(selectedClaim)
                  }
                  onClick={handleOpenNewClaim}
                  isActive={isNewClaimOpen}
                />
              </div>
            </DentalToolbarBar>

            {/* Batch Selection Action Bar */}
            {selectedClaimIds.length > 0 && (
              <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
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
                    {isAllClaimsSelected
                      ? 'Deselect All'
                      : `Select All (${filteredClaims.length})`}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedClaimIds([])}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/[0.15] hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-zinc-300 font-medium transition cursor-pointer"
                  >
                    Clear Selection
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      setBatchDeleteAnchorEl(e.currentTarget);
                      setConfirmBatchDelete(true);
                    }}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Claims ({selectedClaimIds.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable List / Grid Body */}
            <div className="flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
              {pagedClaims.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No insurance or corporate claims matching filter
                  </p>
                  {(activeFilterCount > 0 || searchTerm.trim() !== '') && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[860px]:grid-cols-3 gap-3">
                  {pagedClaims.map(claim => {
                    const rowKey = getClaimKey(claim);
                    const isSelected = selectedClaimIds.includes(rowKey);
                    const isInspecting = selectedClaim && getClaimKey(selectedClaim) === rowKey;
                    return (
                      <div
                        key={rowKey}
                        onClick={() => handleOpenUpdateClaim(claim)}
                        className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 cursor-pointer transition ${
                          isInspecting
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-[#0f766e]/70 dark:border-teal-500/70 ring-1 ring-[#0f766e]/20'
                            : isSelected
                            ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-400 dark:border-teal-700'
                            : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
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
                              <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                {claim.patientName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5 flex items-center gap-1">
                                <Building2 className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                                <span className="truncate">{claim.tpaName}</span>
                              </div>
                              <div className="text-[11px] text-slate-400 tabular-nums truncate mt-0.5">
                                {claim.invoiceNumber || 'Standalone'} · Policy {claim.policyNumber}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                              ₹{claim.claimAmount.toLocaleString('en-IN')}
                            </div>
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                              Copay ₹{claim.patientCoPay.toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {renderStatusText(claim.status, claim.isOverdue)}
                            <span className="text-[11px] text-slate-400 tabular-nums truncate">
                              {claim.daysAging}d aging
                            </span>
                          </div>
                          <div className="inline-flex items-center gap-1.5 shrink-0">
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
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Desktop Claims Table */}
                  <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    <div className="overflow-x-auto scrollbar-none">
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
                            <th className="hidden @[720px]:table-cell py-3 px-3 font-semibold">
                              Invoice Number
                            </th>
                            <th className="py-3 px-3 font-semibold">Patient Details</th>
                            <th className="hidden @[780px]:table-cell py-3 px-3 font-semibold">
                              Insurer / TPA
                            </th>
                            <th className="hidden @[960px]:table-cell py-3 px-3 text-right font-semibold">
                              Procedure Total
                            </th>
                            <th className="hidden @[880px]:table-cell py-3 px-3 text-right font-semibold">
                              Patient Copay
                            </th>
                            <th className="py-3 px-3 text-right font-semibold">
                              Claim Amount
                            </th>
                            <th className="py-3 px-3 font-semibold">
                              Status and Aging
                            </th>
                            <th className="py-3 px-3 text-right font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {pagedClaims.map(claim => {
                            const rowKey = getClaimKey(claim);
                            const isSelected = selectedClaimIds.includes(rowKey);
                            const isInspecting =
                              selectedClaim && getClaimKey(selectedClaim) === rowKey;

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
                                <td
                                  className="py-3 pl-4 pr-1 w-9"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleSelectClaim(rowKey)}
                                    className={DENTAL_CHECKBOX_CLASS}
                                  />
                                </td>
                                <td className="hidden @[720px]:table-cell py-3 px-3 tabular-nums font-semibold text-slate-800 dark:text-zinc-200">
                                  <div>{claim.invoiceNumber || 'Standalone'}</div>
                                  <div className="text-[11px] font-normal text-slate-400 tabular-nums">
                                    {formatIsoDate(claim.date)}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 break-words leading-snug">
                                    {claim.patientName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums break-words leading-snug mt-0.5">
                                    <span>{claim.patientPhone}</span>
                                    <span className="@[720px]:hidden">
                                      {' '}
                                      · {claim.invoiceNumber || 'Standalone'}
                                    </span>
                                    <span className="@[780px]:hidden"> · {claim.tpaName}</span>
                                  </div>
                                </td>
                                <td className="hidden @[780px]:table-cell py-3 px-3">
                                  <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-start gap-1.5 min-w-0">
                                    <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                                    <span className="break-words leading-snug min-w-0">{claim.tpaName}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums break-words leading-snug mt-0.5">
                                    Policy {claim.policyNumber}
                                    {claim.preAuthCode ? ` · Code ${claim.preAuthCode}` : ''}
                                  </div>
                                </td>
                                <td className="hidden @[960px]:table-cell py-3 px-3 text-right tabular-nums text-slate-700 dark:text-zinc-300">
                                  ₹{claim.grandTotal.toLocaleString('en-IN')}
                                </td>
                                <td className="hidden @[880px]:table-cell py-3 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                                  ₹{claim.patientCoPay.toLocaleString('en-IN')}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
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
                                <td className="py-3 px-3">
                                  <div className="space-y-0.5">
                                    {renderStatusText(claim.status, claim.isOverdue)}
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums break-words">
                                      {claim.daysAging}d aging
                                      {claim.claimReferenceNumber
                                        ? ` · ${claim.claimReferenceNumber}`
                                        : ''}
                                    </div>
                                  </div>
                                </td>
                                <td
                                  className="py-3 px-3 text-right"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Mobile Claims Cards */}
                  <div className="@[560px]:hidden space-y-2.5">
                    {pagedClaims.map(claim => {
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
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Split Inspector: Paged File New TPA Claim OR Manage TPA Claim */}
          <DentalSplitInspector
            isOpen={isNewClaimOpen || Boolean(selectedClaim)}
            onClose={() => {
              setIsNewClaimOpen(false);
              setSelectedClaim(null);
            }}
            flushBody
            heightClassName="max-h-full"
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
            {isNewClaimOpen && (
              <DentalPagedForm
                blocks={newClaimBlocks}
                onSubmit={handleCreateClaim}
                onCancel={() => setIsNewClaimOpen(false)}
                resetKey="new-claim"
                submitLabel="Submit Claim"
                submittingLabel="Submitting..."
                isSubmitting={isCreatingClaim}
              />
            )}

            {selectedClaim && (
              <DentalPagedForm
                blocks={manageClaimBlocks}
                onSubmit={e => {
                  e.preventDefault();
                  if (activeStage !== selectedClaim.status) {
                    handleStatusTransition(activeStage);
                  } else {
                    handleSaveClaimDetails();
                  }
                }}
                onCancel={() => setSelectedClaim(null)}
                resetKey={getClaimKey(selectedClaim)}
                submitLabel={
                  activeStage !== selectedClaim.status
                    ? `Update to ${getStageLabel(activeStage)}`
                    : 'Save Claim Details'
                }
                submittingLabel={
                  activeStage !== selectedClaim.status ? 'Updating...' : 'Saving...'
                }
                isSubmitting={isUpdating}
              />
            )}
          </DentalSplitInspector>
        </div>

        <DentalConfirmDialog
          open={confirmBatchDelete}
          title={`Remove ${selectedClaimIds.length} Insurance Claim${selectedClaimIds.length === 1 ? '' : 's'}?`}
          description="This removes only the selected TPA claim tracking records. Underlying patient invoices remain intact."
          confirmLabel={`Remove ${selectedClaimIds.length} Claim${selectedClaimIds.length === 1 ? '' : 's'}`}
          tone="danger"
          isBusy={isSubmittingBatchDelete}
          anchorEl={batchDeleteAnchorEl}
          onConfirm={handleBatchDeleteClaims}
          onCancel={() => setConfirmBatchDelete(false)}
        />
      </div>
    </MotionConfig>
  );
};

export default InsuranceClaimTracker;
