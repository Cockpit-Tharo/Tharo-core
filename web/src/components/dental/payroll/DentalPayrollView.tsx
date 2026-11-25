'use client';

import React, { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalPayrollRecord } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  DENTAL_INPUT_CLASS,
  downloadCsvFile,
  printDentalDocument
} from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import { DentalKpiCard, DentalKpiStrip } from '../shared/DentalKpiStrip';
import { DentalSegmentedControl } from '../shared/DentalSegmentedControl';
import { DentalPagedForm, DentalPagedFormBlock } from '../shared/DentalPagedForm';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarOverflowMenu,
  DentalToolbarSearch,
  DentalViewMode,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController
} from '../shared/DentalToolbarPrimitives';
import {
  Calendar,
  CreditCard,
  CheckCircle2,
  X,
  RefreshCw,
  Printer,
  User,
  AlertCircle,
  Download,
  Save,
  FileText,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';

interface DentalPayrollViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
  showKpiWidgets?: boolean;
}

type PayrollRecordWithNotes = DentalPayrollRecord & {
  notes?: string;
};

type PayrollPaymentMode = 'bank_transfer' | 'upi' | 'cash' | 'cheque';

function formatPayrollStatus(status: string): string {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'pending_approval':
      return 'Pending Approval';
    case 'draft':
    default:
      return 'Draft';
  }
}

function formatPaymentModeLabel(mode?: string): string {
  switch (mode) {
    case 'upi':
      return 'UPI Transfer';
    case 'cash':
      return 'Cash Voucher';
    case 'cheque':
      return 'Bank Cheque';
    case 'bank_transfer':
    default:
      return 'Bank Transfer (NEFT / IMPS)';
  }
}

export const DentalPayrollView: React.FC<DentalPayrollViewProps> = ({
  tenant,
  branchId: propBranchId,
  showKpiWidgets = true
}) => {
  const { selectedBranchId, branches } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';
  const activeBranchName =
    branches.find(b => b.id === activeBranchId || b.branchId === activeBranchId)?.name ||
    tenant?.name ||
    'Dental Clinic';

  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecordWithNotes[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'paid' | 'pending_approval' | 'draft'
  >('all');
  const [sortBy, setSortBy] = useState<'net_desc' | 'comm_desc' | 'name_az'>('net_desc');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [inspectorTab, setInspectorTab] = useState<'payslip' | 'disburse'>('payslip');
  const [openSections, setOpenSections] = useState({
    month: true,
    status: true,
    sort: true
  });
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Inline notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  // Split Inspector State (Payslip Details, Edit Adjustments & Disburse)
  const [inspectedPayslip, setInspectedPayslip] = useState<PayrollRecordWithNotes | null>(null);
  const [editForm, setEditForm] = useState<{
    baseSalary: number;
    bonus: number;
    deductions: number;
    paymentMode: PayrollPaymentMode;
    notes: string;
  }>({
    baseSalary: 0,
    bonus: 0,
    deductions: 0,
    paymentMode: 'bank_transfer',
    notes: ''
  });
  const [txRef, setTxRef] = useState('');
  const [isSavingEdits, setIsSavingEdits] = useState(false);
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

  const syncInspectorFromRecord = useCallback((rec: PayrollRecordWithNotes) => {
    setInspectedPayslip(rec);
    setInspectorTab('payslip');
    setEditForm({
      baseSalary: rec.baseSalary || 0,
      bonus: rec.bonus || 0,
      deductions: rec.deductions || 0,
      paymentMode: (rec.paymentMode as PayrollPaymentMode) || 'bank_transfer',
      notes: rec.notes || ''
    });
    setTxRef(rec.transactionRef || '');
  }, []);

  const fetchPayroll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/payroll?month=${encodeURIComponent(selectedMonth)}&branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.records)) {
        setPayrollRecords(res.records);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch payroll records';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, activeBranchId, showNotice]);

  useEffect(() => {
    let active = true;
    apiClient(
      `/api/dental/payroll?month=${encodeURIComponent(selectedMonth)}&branchId=${encodeURIComponent(activeBranchId)}`
    )
      .then(res => {
        if (active && res && Array.isArray(res.records)) {
          setPayrollRecords(res.records);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch payroll records';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth, activeBranchId, showNotice]);

  const hasUnsavedChanges = Boolean(
    inspectedPayslip &&
      inspectedPayslip.status !== 'paid' &&
      (editForm.baseSalary !== inspectedPayslip.baseSalary ||
        editForm.bonus !== inspectedPayslip.bonus ||
        editForm.deductions !== inspectedPayslip.deductions ||
        editForm.paymentMode !== (inspectedPayslip.paymentMode || 'bank_transfer') ||
        editForm.notes.trim() !== (inspectedPayslip.notes || '').trim())
  );

  const computedNetPayout = inspectedPayslip
    ? Math.max(
        0,
        (Number(editForm.baseSalary) || 0) +
          (inspectedPayslip.procedureCommissions || 0) +
          (Number(editForm.bonus) || 0) -
          (Number(editForm.deductions) || 0)
      )
    : 0;

  const handleSaveAdjustments = async () => {
    if (!inspectedPayslip || inspectedPayslip.status === 'paid') return;
    setIsSavingEdits(true);
    try {
      const res = await apiClient<{ payroll?: PayrollRecordWithNotes }>(
        `/api/dental/payroll/${inspectedPayslip._id}?branchId=${encodeURIComponent(activeBranchId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            baseSalary: Math.max(0, Number(editForm.baseSalary) || 0),
            bonus: Math.max(0, Number(editForm.bonus) || 0),
            deductions: Math.max(0, Number(editForm.deductions) || 0),
            paymentMode: editForm.paymentMode,
            notes: editForm.notes.trim()
          })
        }
      );
      if (res?.payroll) {
        syncInspectorFromRecord(res.payroll);
        setPayrollRecords(prev =>
          prev.map(r => (r._id === res.payroll!._id ? res.payroll! : r))
        );
      } else {
        await fetchPayroll();
      }
      showNotice('success', `Saved payroll adjustments for ${inspectedPayslip.staffName}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update payroll adjustments';
      showNotice('error', msg);
    } finally {
      setIsSavingEdits(false);
    }
  };

  const handleDisbursePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedPayslip || inspectedPayslip.status === 'paid') return;
    if (!txRef.trim()) {
      showNotice('error', 'Enter a transaction or voucher reference before disbursing');
      return;
    }

    setIsSubmittingPay(true);
    try {
      if (hasUnsavedChanges) {
        await apiClient(
          `/api/dental/payroll/${inspectedPayslip._id}?branchId=${encodeURIComponent(activeBranchId)}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              baseSalary: Math.max(0, Number(editForm.baseSalary) || 0),
              bonus: Math.max(0, Number(editForm.bonus) || 0),
              deductions: Math.max(0, Number(editForm.deductions) || 0),
              paymentMode: editForm.paymentMode,
              notes: editForm.notes.trim()
            })
          }
        );
      }

      const res = await apiClient<{ payroll?: PayrollRecordWithNotes }>(
        `/api/dental/payroll/${inspectedPayslip._id}/status?branchId=${encodeURIComponent(activeBranchId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
            status: 'paid',
            paymentMode: editForm.paymentMode,
            transactionRef: txRef.trim()
          })
        }
      );
      if (res?.payroll) {
        syncInspectorFromRecord(res.payroll);
        setPayrollRecords(prev =>
          prev.map(r => (r._id === res.payroll!._id ? res.payroll! : r))
        );
      } else {
        await fetchPayroll();
      }
      showNotice('success', `Disbursed salary for ${inspectedPayslip.staffName}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not mark payroll as paid';
      showNotice('error', msg);
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const handlePrintRecord = (rec: PayrollRecordWithNotes) => {
    syncInspectorFromRecord(rec);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          printDentalDocument();
        });
      });
    }
  };

  const handleExportPayrollCsv = () => {
    if (payrollRecords.length === 0) return;
    const headers = [
      'Staff Name',
      'Role',
      'Month',
      'Base Salary (INR)',
      'Procedure Commissions (INR)',
      'Bonus (INR)',
      'Deductions (INR)',
      'Net Payout (INR)',
      'Status',
      'Payment Mode',
      'Transaction Ref',
      'Notes'
    ];
    const rows = payrollRecords.map(r => [
      r.staffName,
      r.role,
      r.month || selectedMonth,
      r.baseSalary,
      r.procedureCommissions,
      r.bonus,
      r.deductions,
      r.netPayout,
      formatPayrollStatus(r.status),
      formatPaymentModeLabel(r.paymentMode),
      r.transactionRef || '',
      r.notes || ''
    ]);
    downloadCsvFile(
      `dental_payroll_${selectedMonth}_${activeBranchId}.csv`,
      headers,
      rows
    );
    showNotice('success', `Exported ${payrollRecords.length} payroll slips to CSV`);
  };

  // Metrics
  const totalNetPayout = payrollRecords.reduce((sum, r) => sum + r.netPayout, 0);
  const totalCommissions = payrollRecords.reduce((sum, r) => sum + r.procedureCommissions, 0);
  const paidCount = payrollRecords.filter(r => r.status === 'paid').length;
  const pendingApprovalCount = payrollRecords.filter(
    r => r.status === 'pending_approval'
  ).length;
  const draftCount = payrollRecords.filter(r => r.status === 'draft').length;
  const pendingAndDraftCount = pendingApprovalCount + draftCount;

  const filteredPayroll = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = payrollRecords.filter(rec => {
      const matchesSearch =
        !q ||
        rec.staffName.toLowerCase().includes(q) ||
        rec.role.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || rec.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'comm_desc') return b.procedureCommissions - a.procedureCommissions;
      if (sortBy === 'name_az') return a.staffName.localeCompare(b.staffName);
      return b.netPayout - a.netPayout;
    });
  }, [payrollRecords, searchQuery, statusFilter, sortBy]);

  const filterController = useDentalFilterController(
    'tharo_dental_payroll_rail_open',
    true,
    inspectedPayslip !== null
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectedPayslip !== null,
    hasKpiRow: showKpiWidgets
  });
  const { pagedItems: pagedPayroll, safePage: safePayrollPage } = paginateDentalItems(
    filteredPayroll,
    currentPage,
    dynamicPageSize
  );

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (sortBy !== 'net_desc' ? 1 : 0);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSortBy('net_desc');
    setCurrentPage(1);
  };

  const inputClass = DENTAL_INPUT_CLASS;

  const activePrintNetPayout =
    inspectedPayslip?.status === 'paid' ? inspectedPayslip.netPayout : computedNetPayout;

  const disburseBlocks: DentalPagedFormBlock[] = inspectedPayslip
    ? [
        {
          id: 'disburse-summary',
          content: (
            <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-teal-900 dark:text-teal-200 block">
                  Net Disbursement Amount
                </span>
                <span className="text-[11px] text-teal-700 dark:text-teal-400 block truncate">
                  Mode: {formatPaymentModeLabel(editForm.paymentMode)}
                </span>
              </div>
              <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
                ₹{activePrintNetPayout.toLocaleString('en-IN')}
              </div>
            </div>
          )
        },
        {
          id: 'disburse-txref',
          content: (
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                Transaction / UTR Reference *
              </label>
              <input
                type="text"
                required
                value={txRef}
                onChange={e => setTxRef(e.target.value)}
                placeholder="e.g. NEFT-HDFC-992144"
                className={`${inputClass} tabular-nums`}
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
            label="Total Net Salary Outflow"
            value={`₹${totalNetPayout.toLocaleString('en-IN')}`}
            subtext={`${payrollRecords.length} slips in ${selectedMonth}`}
            onClick={() => {
              setStatusFilter('all');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <DentalKpiCard
            label="Doctor Procedure Commissions"
            value={`₹${totalCommissions.toLocaleString('en-IN')}`}
            subtext={sortBy === 'comm_desc' ? 'Sorted by top commission' : 'Sort by commission'}
            labelClassName="text-teal-600 dark:text-teal-400"
            valueClassName="text-teal-700 dark:text-teal-300"
            onClick={() => {
              setSortBy(prev => (prev === 'comm_desc' ? 'net_desc' : 'comm_desc'));
              setCurrentPage(1);
            }}
            isActive={sortBy === 'comm_desc'}
          />
          <DentalKpiCard
            label="Disbursed Payslips"
            value={`${paidCount} / ${payrollRecords.length}`}
            labelClassName="text-emerald-600 dark:text-emerald-400"
            valueClassName="text-emerald-600 dark:text-emerald-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'paid' ? 'all' : 'paid'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'paid'}
          />
          <DentalKpiCard
            label="Pending and Draft"
            value={pendingAndDraftCount}
            labelClassName="text-amber-600 dark:text-amber-400"
            valueClassName="text-amber-600 dark:text-amber-400"
            onClick={() => {
              setStatusFilter(prev =>
                prev === 'pending_approval' ? 'all' : 'pending_approval'
              );
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'pending_approval'}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Left Filter Rail + Toolbar/List + Right Split Inspector */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Payroll Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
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
                  value={searchQuery}
                  onChange={val => {
                    setSearchQuery(val);
                    setCurrentPage(1);
                  }}
                  placeholder="Search doctor or staff..."
                  enableSlashShortcut={
                    filterController.isFilterVisible && filterController.mode !== 'mobile'
                  }
                  className="w-full"
                />
              </div>

              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <DentalFilterDisclosureSection
                  title="Payout Month"
                  summary={selectedMonth}
                  isOpen={openSections.month}
                  onToggle={() => setOpenSections(prev => ({ ...prev, month: !prev.month }))}
                >
                  <div className="px-1 py-1">
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B] text-xs">
                      <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <input
                        type="month"
                        value={selectedMonth}
                        onChange={e => {
                          setSelectedMonth(e.target.value);
                          setCurrentPage(1);
                        }}
                        aria-label="Select payroll month"
                        className="w-full bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer tabular-nums"
                      />
                    </div>
                  </div>
                </DentalFilterDisclosureSection>

                <DentalFilterDisclosureSection
                  title="Payout Status"
                  summary={
                    statusFilter !== 'all' ? formatPayrollStatus(statusFilter) : undefined
                  }
                  isOpen={openSections.status}
                  onToggle={() => setOpenSections(prev => ({ ...prev, status: !prev.status }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'all', label: 'All Payslips', count: payrollRecords.length },
                        { value: 'paid', label: 'Paid', count: paidCount },
                        {
                          value: 'pending_approval',
                          label: 'Pending Approval',
                          count: pendingApprovalCount
                        },
                        { value: 'draft', label: 'Draft', count: draftCount }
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

                <DentalFilterDisclosureSection
                  title="Sort"
                  summary={
                    sortBy === 'comm_desc'
                      ? 'Commissions'
                      : sortBy === 'name_az'
                      ? 'Name A–Z'
                      : undefined
                  }
                  isOpen={openSections.sort}
                  onToggle={() => setOpenSections(prev => ({ ...prev, sort: !prev.sort }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'net_desc', label: 'Net Payout: High to Low' },
                        { value: 'comm_desc', label: 'Commissions: High to Low' },
                        { value: 'name_az', label: 'Staff Name (A–Z)' }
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
            <DentalToolbarBar className="shrink-0">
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
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search doctor or staff..."
                    compact={filterController.isToolbarCompact}
                    enableSlashShortcut={false}
                    className="w-32 @[520px]:w-44 @[760px]:w-52 min-w-[110px] max-w-full shrink"
                  />
                )}

                {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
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
                  totalItems={filteredPayroll.length}
                  currentPage={safePayrollPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-payroll',
                      label: 'Refresh Payroll',
                      title: 'Refresh Payroll',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                        />
                      ),
                      onClick: fetchPayroll,
                    },
                    {
                      id: 'export-payroll',
                      label: 'Export Payroll CSV',
                      title: 'Export Payroll CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: payrollRecords.length === 0,
                      onClick: handleExportPayrollCsv,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-payroll-view-mode',
                    ariaLabel: 'Payroll view mode',
                    value: viewMode,
                    onChange: (next) => setViewMode(next as DentalViewMode),
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />
              </div>
            </DentalToolbarBar>

            {/* Scrollable List / Grid Body */}
            <div className="flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
              {loading ? (
                <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[880px]:grid-cols-3 gap-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5 animate-pulse"
                    >
                      <div className="h-4 w-36 bg-slate-200 dark:bg-[#24242B] rounded" />
                      <div className="h-3 w-28 bg-slate-100 dark:bg-[#24242B] rounded" />
                      <div className="h-6 w-20 bg-slate-100 dark:bg-[#24242B] rounded" />
                    </div>
                  ))}
                </div>
              ) : pagedPayroll.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No payroll records generated for {selectedMonth}
                  </p>
                  {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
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
                  {pagedPayroll.map(rec => {
                    const isSelected = inspectedPayslip?._id === rec._id;
                    return (
                      <div
                        key={rec._id || rec.staffId}
                        onClick={() => syncInspectorFromRecord(rec)}
                        className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 cursor-pointer transition ${
                          isSelected
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-[#0f766e]/70 dark:border-teal-500/70 ring-1 ring-[#0f766e]/20'
                            : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{rec.staffName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              {rec.role}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              rec.status === 'paid'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : rec.status === 'pending_approval'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-zinc-400'
                            }`}
                          >
                            {formatPayrollStatus(rec.status)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
                          <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                            <span>Base</span>
                            <span className="font-medium text-slate-800 dark:text-zinc-200">
                              ₹{rec.baseSalary.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                            <span>Comm</span>
                            <span className="font-semibold text-teal-700 dark:text-teal-300">
                              ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                            <span>Bonus</span>
                            <span className="font-medium text-slate-700 dark:text-zinc-300">
                              +₹{rec.bonus.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                            <span>Deductions</span>
                            <span className="font-medium text-rose-600 dark:text-rose-400">
                              -₹{rec.deductions.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="min-w-0">
                            <span className="text-[11px] text-slate-400 block truncate">
                              {formatPaymentModeLabel(rec.paymentMode)}
                            </span>
                            <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                              ₹{rec.netPayout.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <DentalActionMenu
                            ariaLabel={`Payroll actions for ${rec.staffName}`}
                            items={[
                              {
                                id: 'inspect',
                                label: 'Payslip & Edit Adjustments',
                                icon: <FileText className="w-3.5 h-3.5" />,
                                onClick: () => syncInspectorFromRecord(rec)
                              },
                              {
                                id: 'print',
                                label: 'Print Salary Slip',
                                icon: <Printer className="w-3.5 h-3.5" />,
                                onClick: () => handlePrintRecord(rec)
                              }
                            ]}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Desktop Payroll Table */}
                  <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    <div className="overflow-x-auto scrollbar-none">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                          <tr>
                            <th className="py-3 px-3 @[820px]:px-4 font-semibold">
                              Staff or Doctor
                            </th>
                            <th className="hidden @[820px]:table-cell py-3 px-3 @[1040px]:px-4 font-semibold">
                              Base Salary
                            </th>
                            <th className="hidden @[940px]:table-cell py-3 px-3 @[1040px]:px-4 font-semibold">
                              Procedure Commissions
                            </th>
                            <th className="hidden @[1040px]:table-cell py-3 px-4 font-semibold">
                              Bonus or Incentive
                            </th>
                            <th className="hidden @[1040px]:table-cell py-3 px-4 font-semibold">
                              Deductions
                            </th>
                            <th className="py-3 px-3 @[820px]:px-4 font-semibold">
                              Net Payout
                            </th>
                            <th className="py-3 px-3 @[820px]:px-4 font-semibold">
                              Payout Status
                            </th>
                            <th className="py-3 pr-4 pl-2 text-right font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                          {pagedPayroll.map(rec => {
                            const isSelected = inspectedPayslip?._id === rec._id;

                            return (
                              <tr
                                key={rec._id || rec.staffId}
                                onClick={() => syncInspectorFromRecord(rec)}
                                className={`transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                    : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                                }`}
                              >
                                <td className="py-3 px-3 @[820px]:px-4 min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-start gap-1.5 min-w-0">
                                    <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                                    <span className="break-words leading-snug min-w-0">{rec.staffName}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                                    {rec.role}
                                  </div>
                                  <div className="@[940px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums break-words leading-snug">
                                    <span className="@[820px]:hidden">
                                      Base ₹{rec.baseSalary.toLocaleString('en-IN')} ·{' '}
                                    </span>
                                    <span>
                                      Comm ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                </td>

                                <td className="hidden @[820px]:table-cell py-3 px-3 @[1040px]:px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200">
                                  ₹{rec.baseSalary.toLocaleString('en-IN')}
                                </td>

                                <td className="hidden @[940px]:table-cell py-3 px-3 @[1040px]:px-4 tabular-nums text-teal-700 dark:text-teal-300 font-semibold">
                                  ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                                </td>

                                <td className="hidden @[1040px]:table-cell py-3 px-4 tabular-nums text-slate-600 dark:text-zinc-400">
                                  ₹{rec.bonus.toLocaleString('en-IN')}
                                </td>

                                <td className="hidden @[1040px]:table-cell py-3 px-4 tabular-nums text-rose-600 dark:text-rose-400">
                                  -₹{rec.deductions.toLocaleString('en-IN')}
                                </td>

                                <td className="py-3 px-3 @[820px]:px-4 tabular-nums">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">
                                    ₹{rec.netPayout.toLocaleString('en-IN')}
                                  </div>
                                  {(rec.bonus > 0 || rec.deductions > 0) && (
                                    <div className="@[1040px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                      {rec.bonus > 0
                                        ? `+₹${rec.bonus.toLocaleString('en-IN')}`
                                        : ''}
                                      {rec.bonus > 0 && rec.deductions > 0 ? ' / ' : ''}
                                      {rec.deductions > 0
                                        ? `-₹${rec.deductions.toLocaleString('en-IN')}`
                                        : ''}
                                    </div>
                                  )}
                                </td>

                                <td className="py-3 px-3 @[820px]:px-4">
                                  <span
                                    className={`text-xs font-semibold ${
                                      rec.status === 'paid'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : rec.status === 'pending_approval'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-slate-500 dark:text-zinc-400'
                                    }`}
                                  >
                                    {formatPayrollStatus(rec.status)}
                                  </span>
                                  {rec.paymentMode && (
                                    <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 break-words leading-snug">
                                      {formatPaymentModeLabel(rec.paymentMode)}
                                    </div>
                                  )}
                                </td>

                                <td
                                  className="py-3 pr-4 pl-2 text-right"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-wrap justify-end">
                                    <DentalActionMenu
                                      ariaLabel={`Payroll actions for ${rec.staffName}`}
                                      items={[
                                        {
                                          id: 'inspect',
                                          label: 'Payslip & Edit Adjustments',
                                          icon: <FileText className="w-3.5 h-3.5" />,
                                          onClick: () => syncInspectorFromRecord(rec)
                                        },
                                        {
                                          id: 'print',
                                          label: 'Print Salary Slip',
                                          icon: <Printer className="w-3.5 h-3.5" />,
                                          onClick: () => handlePrintRecord(rec)
                                        }
                                      ]}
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

                  {/* Mobile Payroll Cards */}
                  <div className="@[560px]:hidden space-y-2.5">
                    {pagedPayroll.map(rec => {
                      const isSelected = inspectedPayslip?._id === rec._id;

                      return (
                        <div
                          key={rec._id || rec.staffId}
                          onClick={() => syncInspectorFromRecord(rec)}
                          className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2.5 cursor-pointer ${
                            isSelected
                              ? 'border-slate-400 dark:border-white/30 bg-slate-50/70 dark:bg-white/[0.04]'
                              : 'border-slate-200/80 dark:border-white/[0.08]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                <span className="truncate">{rec.staffName}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                                {rec.role}
                              </div>
                            </div>

                            <div
                              className="flex items-center gap-2 shrink-0"
                              onClick={e => e.stopPropagation()}
                            >
                              <span
                                className={`text-xs font-semibold ${
                                  rec.status === 'paid'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : rec.status === 'pending_approval'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-zinc-400'
                                }`}
                              >
                                {formatPayrollStatus(rec.status)}
                              </span>

                              <DentalActionMenu
                                ariaLabel={`Payroll actions for ${rec.staffName}`}
                                items={[
                                  {
                                    id: 'inspect',
                                    label: 'Payslip & Edit Adjustments',
                                    icon: <FileText className="w-3.5 h-3.5" />,
                                    onClick: () => syncInspectorFromRecord(rec)
                                  },
                                  {
                                    id: 'print',
                                    label: 'Print Salary Slip',
                                    icon: <Printer className="w-3.5 h-3.5" />,
                                    onClick: () => handlePrintRecord(rec)
                                  }
                                ]}
                              />
                            </div>
                          </div>

                          <div className="flex items-baseline justify-between gap-2 pt-0.5">
                            <div>
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                                Net Payout
                              </span>
                              <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-zinc-100">
                                ₹{rec.netPayout.toLocaleString('en-IN')}
                              </span>
                            </div>
                            {rec.paymentMode && (
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {formatPaymentModeLabel(rec.paymentMode)}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                              <span>Base</span>
                              <span className="font-medium text-slate-800 dark:text-zinc-200">
                                ₹{rec.baseSalary.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                              <span>Comm</span>
                              <span className="font-semibold text-teal-700 dark:text-teal-300">
                                ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                              <span>Bonus</span>
                              <span className="font-medium text-slate-700 dark:text-zinc-300">
                                +₹{rec.bonus.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                              <span>Deductions</span>
                              <span className="font-medium text-rose-600 dark:text-rose-400">
                                -₹{rec.deductions.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Non-blocking Split Inspector for Payslip Details, Adjustments & Paged Disbursal */}
          <DentalSplitInspector
            isOpen={inspectedPayslip !== null}
            onClose={() => setInspectedPayslip(null)}
            flushBody={inspectedPayslip !== null}
            heightClassName="max-h-full"
            title={
              inspectedPayslip ? `Payslip: ${inspectedPayslip.staffName}` : 'Payslip Details'
            }
            subtitle={`${selectedMonth} · ${tenant?.name || activeBranchName}`}
            panelKey={inspectedPayslip ? `payroll-${inspectedPayslip._id}` : 'payroll-empty'}
            headerActions={
              inspectedPayslip && (
                <button
                  type="button"
                  onClick={() => printDentalDocument()}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                  title="Print Salary Slip"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              )
            }
            footer={
              inspectedPayslip &&
              (inspectedPayslip.status === 'paid' || inspectorTab === 'payslip') ? (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectedPayslip(null)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                  >
                    Close
                  </button>
                  <div className="flex items-center gap-2">
                    {inspectedPayslip.status !== 'paid' && (
                      <button
                        type="button"
                        onClick={handleSaveAdjustments}
                        disabled={isSavingEdits || !hasUnsavedChanges}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#24242B] text-xs font-semibold text-slate-700 dark:text-zinc-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        {isSavingEdits ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        )}
                        <span>Save Adjustments</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => printDentalDocument()}
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Slip</span>
                    </button>
                  </div>
                </div>
              ) : undefined
            }
          >
            {inspectedPayslip && (
              <div className="flex flex-col flex-1 min-h-0">
                {inspectedPayslip.status !== 'paid' && (
                  <div className="px-4 pt-3 pb-2.5 border-b border-slate-200/70 dark:border-white/[0.06] shrink-0">
                    <DentalSegmentedControl
                      equalWidth
                      layoutId="dental-payroll-inspector-mode"
                      ariaLabel="Payroll inspector view"
                      value={inspectorTab}
                      onChange={setInspectorTab}
                      options={[
                        { value: 'payslip', label: 'Adjustments & Slip' },
                        { value: 'disburse', label: 'Disburse Payout' }
                      ]}
                    />
                  </div>
                )}

                {inspectedPayslip.status === 'paid' || inspectorTab === 'payslip' ? (
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-4">
                    {/* Staff Summary */}
                    <div className="p-3.5 bg-slate-50 dark:bg-[#121216] rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-xs flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {inspectedPayslip.staffName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {inspectedPayslip.role}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            inspectedPayslip.status === 'paid'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : inspectedPayslip.status === 'pending_approval'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {formatPayrollStatus(inspectedPayslip.status)}
                        </span>
                        {inspectedPayslip.transactionRef && (
                          <div className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400 mt-0.5">
                            Ref: {inspectedPayslip.transactionRef}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Earnings, Deductions & Adjustments */}
                    {inspectedPayslip.status === 'paid' ? (
                      <div className="space-y-2 text-xs">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200">
                          Earnings & Deductions
                        </div>
                        <div className="space-y-2 p-3.5 rounded-xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-50/50 dark:bg-[#121216] text-slate-600 dark:text-zinc-300">
                          <div className="flex items-center justify-between">
                            <span>Base Monthly Salary</span>
                            <span className="tabular-nums font-semibold">
                              ₹{inspectedPayslip.baseSalary.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-teal-600 dark:text-teal-400">
                            <span>Clinical Procedure Commissions</span>
                            <span className="tabular-nums font-semibold">
                              +₹{inspectedPayslip.procedureCommissions.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Performance Incentive / Bonus</span>
                            <span className="tabular-nums font-semibold">
                              +₹{inspectedPayslip.bonus.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.06]">
                            <span>Deductions (TDS & Statutory PF)</span>
                            <span className="tabular-nums font-semibold">
                              -₹{inspectedPayslip.deductions.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                        {inspectedPayslip.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            Notes: {inspectedPayslip.notes}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200">
                          Edit Salary & Adjustments
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 items-end">
                          <div className="flex flex-col justify-end">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                              Base Salary (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editForm.baseSalary}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  baseSalary: Math.max(0, Number(e.target.value) || 0)
                                })
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>

                          <div className="flex flex-col justify-end">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                              Commissions (₹)
                            </label>
                            <div className="px-3 py-2 rounded-xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-100/70 dark:bg-[#121216] text-xs font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                              ₹{inspectedPayslip.procedureCommissions.toLocaleString('en-IN')}
                            </div>
                          </div>

                          <div className="flex flex-col justify-end">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                              Bonus (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editForm.bonus}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  bonus: Math.max(0, Number(e.target.value) || 0)
                                })
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                              Deductions (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editForm.deductions}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  deductions: Math.max(0, Number(e.target.value) || 0)
                                })
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                            Payment Mode
                          </label>
                          <DentalSelect
                            value={editForm.paymentMode}
                            onChange={val =>
                              setEditForm({
                                ...editForm,
                                paymentMode: val as PayrollPaymentMode
                              })
                            }
                            searchable={false}
                            className="w-full"
                            options={[
                              { value: 'bank_transfer', label: 'Bank Transfer (NEFT / IMPS)' },
                              { value: 'upi', label: 'UPI Transfer' },
                              { value: 'cheque', label: 'Bank Cheque' },
                              { value: 'cash', label: 'Cash Voucher' }
                            ]}
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                            Payroll Notes
                          </label>
                          <textarea
                            rows={2}
                            value={editForm.notes}
                            onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                            placeholder="Bonus reason, TDS note, or advance recovery details"
                            className={`${inputClass} resize-none`}
                          />
                        </div>
                      </div>
                    )}

                    {/* Net Payout Summary */}
                    <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-teal-900 dark:text-teal-200 block">
                          {inspectedPayslip.status === 'paid'
                            ? 'Net Disbursed Amount'
                            : 'Calculated Net Payout'}
                        </span>
                        <span className="text-[11px] text-teal-700 dark:text-teal-400 block truncate">
                          {inspectedPayslip.status === 'paid'
                            ? `Paid via ${formatPaymentModeLabel(inspectedPayslip.paymentMode)}`
                            : `Configured mode: ${formatPaymentModeLabel(editForm.paymentMode)}`}
                        </span>
                      </div>
                      <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
                        ₹{activePrintNetPayout.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <DentalPagedForm
                    blocks={disburseBlocks}
                    onSubmit={handleDisbursePayout}
                    onCancel={() => setInspectorTab('payslip')}
                    resetKey={`disburse-${inspectedPayslip._id}`}
                    submitLabel="Disburse Payout"
                    submittingLabel="Disbursing..."
                    isSubmitting={isSubmittingPay}
                    submitIcon={<CreditCard className="w-3.5 h-3.5" />}
                  />
                )}
              </div>
            )}
          </DentalSplitInspector>
        </div>

        {/* Portaled Isolated Print Sheet for A4 Salary Slip */}
        {isMounted &&
          inspectedPayslip &&
          typeof document !== 'undefined' &&
          createPortal(
            <div className="hidden print:block dental-print-sheet text-slate-900 bg-white space-y-5">
              <div className="flex items-start justify-between border-b border-slate-300 pb-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    {tenant?.name || activeBranchName}
                  </h1>
                  <p className="text-xs text-slate-600 mt-1">
                    Salary & Clinical Commission Slip · {selectedMonth}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div>Branch: {activeBranchName}</div>
                  <div>Status: {formatPayrollStatus(inspectedPayslip.status)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 rounded-xl p-4">
                <div>
                  <div className="text-slate-500">Staff / Clinician Name</div>
                  <div className="font-bold text-sm text-slate-900 mt-0.5">
                    {inspectedPayslip.staffName}
                  </div>
                  <div className="text-slate-600 mt-0.5">{inspectedPayslip.role}</div>
                </div>
                <div className="text-right">
                  <div className="text-slate-500">Payment Mode</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {formatPaymentModeLabel(
                      inspectedPayslip.status === 'paid'
                        ? inspectedPayslip.paymentMode
                        : editForm.paymentMode
                    )}
                  </div>
                  {inspectedPayslip.transactionRef && (
                    <div className="text-slate-600 tabular-nums mt-0.5">
                      Ref: {inspectedPayslip.transactionRef}
                    </div>
                  )}
                </div>
              </div>

              <table className="w-full text-xs border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="py-2.5 px-3 text-left border-b border-slate-200">Component</th>
                    <th className="py-2.5 px-3 text-right border-b border-slate-200">Amount (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  <tr>
                    <td className="py-2.5 px-3">Base Monthly Salary</td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      ₹
                      {(inspectedPayslip.status === 'paid'
                        ? inspectedPayslip.baseSalary
                        : editForm.baseSalary
                      ).toLocaleString('en-IN')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3">Clinical Procedure Commissions</td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      +₹{inspectedPayslip.procedureCommissions.toLocaleString('en-IN')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3">Performance Incentive / Bonus</td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      +₹
                      {(inspectedPayslip.status === 'paid'
                        ? inspectedPayslip.bonus
                        : editForm.bonus
                      ).toLocaleString('en-IN')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-rose-700">Deductions (TDS & Statutory PF)</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-rose-700">
                      -₹
                      {(inspectedPayslip.status === 'paid'
                        ? inspectedPayslip.deductions
                        : editForm.deductions
                      ).toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold text-sm">
                    <td className="py-3 px-3 border-t border-slate-300">
                      {inspectedPayslip.status === 'paid'
                        ? 'Net Disbursed Salary'
                        : 'Net Payable Salary'}
                    </td>
                    <td className="py-3 px-3 text-right border-t border-slate-300 tabular-nums">
                      ₹{activePrintNetPayout.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {(inspectedPayslip.status === 'paid' ? inspectedPayslip.notes : editForm.notes) && (
                <div className="text-xs text-slate-600 border-t border-slate-200 pt-3">
                  Notes:{' '}
                  {inspectedPayslip.status === 'paid' ? inspectedPayslip.notes : editForm.notes}
                </div>
              )}
            </div>,
            document.body
          )}
      </div>
    </MotionConfig>
  );
};
