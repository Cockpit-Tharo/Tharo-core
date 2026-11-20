'use client';

import React, { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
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
import {
  Search,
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
  FileText
} from 'lucide-react';

interface DentalPayrollViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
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
  branchId: propBranchId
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
  const pendingAndDraftCount = payrollRecords.filter(
    r => r.status === 'pending_approval' || r.status === 'draft'
  ).length;

  const filteredPayroll = payrollRecords.filter(rec => {
    const q = searchQuery.toLowerCase().trim();
    return (
      !q ||
      rec.staffName.toLowerCase().includes(q) ||
      rec.role.toLowerCase().includes(q)
    );
  });

  const inputClass = DENTAL_INPUT_CLASS;

  const activePrintNetPayout =
    inspectedPayslip?.status === 'paid' ? inspectedPayslip.netPayout : computedNetPayout;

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

          {/* Metrics Row */}
          <div className="grid grid-cols-2 @[560px]:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
                Total Net Salary Outflow
              </span>
              <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
                ₹{totalNetPayout.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-teal-600 dark:text-teal-400 block">
                Doctor Procedure Commissions
              </span>
              <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
                ₹{totalCommissions.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block">
                Disbursed Payslips
              </span>
              <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {paidCount} / {payrollRecords.length}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
                Pending & Draft
              </span>
              <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {pendingAndDraftCount}
              </div>
            </div>
          </div>

          {/* Month, Search & Export Toolbar */}
          <div className="flex flex-col @[840px]:flex-row @[840px]:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="relative flex-1 min-w-[160px] @[840px]:max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by doctor or staff name"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]"
              />
            </div>

            <div className="flex items-center justify-between @[840px]:justify-end gap-2 shrink-0">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs">
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer tabular-nums"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportPayrollCsv}
                  disabled={payrollRecords.length === 0}
                  className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-semibold items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                  <span>Export Payroll CSV</span>
                </button>

                <button
                  type="button"
                  onClick={fetchPayroll}
                  className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                  title="Refresh Payroll"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>

                <div className="@[840px]:hidden shrink-0">
                  <DentalActionMenu
                    ariaLabel="Payroll tools"
                    buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                    items={[
                      {
                        id: 'export-payroll',
                        label: 'Export Payroll CSV',
                        icon: <Download className="w-3.5 h-3.5" />,
                        disabled: payrollRecords.length === 0,
                        onClick: handleExportPayrollCsv
                      }
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Payroll Table */}
          <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                  <tr>
                    <th className="py-3 px-3 @[820px]:px-4 font-semibold">Staff or Doctor</th>
                    <th className="hidden @[820px]:table-cell py-3 px-3 @[1040px]:px-4 font-semibold whitespace-nowrap">Base Salary</th>
                    <th className="hidden @[940px]:table-cell py-3 px-3 @[1040px]:px-4 font-semibold whitespace-nowrap">Procedure Commissions</th>
                    <th className="hidden @[1040px]:table-cell py-3 px-4 font-semibold whitespace-nowrap">Bonus or Incentive</th>
                    <th className="hidden @[1040px]:table-cell py-3 px-4 font-semibold whitespace-nowrap">Deductions</th>
                    <th className="py-3 px-3 @[820px]:px-4 font-semibold whitespace-nowrap">Net Payout</th>
                    <th className="py-3 px-3 @[820px]:px-4 font-semibold whitespace-nowrap">Payout Status</th>
                    <th className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-3 px-3 @[820px]:px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                          <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="hidden @[820px]:table-cell py-3 px-3 @[1040px]:px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="hidden @[940px]:table-cell py-3 px-3 @[1040px]:px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="hidden @[1040px]:table-cell py-3 px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                        </td>
                        <td className="hidden @[1040px]:table-cell py-3 px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                        </td>
                        <td className="py-3 px-3 @[820px]:px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                        </td>
                        <td className="py-3 px-3 @[820px]:px-4">
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="py-3 pr-4 pl-2 text-right">
                          <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-10 ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : filteredPayroll.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                        No payroll records generated for {selectedMonth}
                      </td>
                    </tr>
                  ) : (
                    filteredPayroll.map(rec => {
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
                          <td className="py-3 px-3 @[820px]:px-4 min-w-0 max-w-[200px] @[940px]:max-w-none">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{rec.staffName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              {rec.role}
                            </div>
                            <div className="@[940px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums truncate">
                              <span className="@[820px]:hidden">
                                Base ₹{rec.baseSalary.toLocaleString('en-IN')} ·{' '}
                              </span>
                              <span>
                                Comm ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </td>

                          <td className="hidden @[820px]:table-cell py-3 px-3 @[1040px]:px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                            ₹{rec.baseSalary.toLocaleString('en-IN')}
                          </td>

                          <td className="hidden @[940px]:table-cell py-3 px-3 @[1040px]:px-4 tabular-nums text-teal-700 dark:text-teal-300 font-semibold whitespace-nowrap">
                            ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                          </td>

                          <td className="hidden @[1040px]:table-cell py-3 px-4 tabular-nums text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                            ₹{rec.bonus.toLocaleString('en-IN')}
                          </td>

                          <td className="hidden @[1040px]:table-cell py-3 px-4 tabular-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            -₹{rec.deductions.toLocaleString('en-IN')}
                          </td>

                          <td className="py-3 px-3 @[820px]:px-4 tabular-nums whitespace-nowrap">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">
                              ₹{rec.netPayout.toLocaleString('en-IN')}
                            </div>
                            {(rec.bonus > 0 || rec.deductions > 0) && (
                              <div className="@[1040px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                {rec.bonus > 0 ? `+₹${rec.bonus.toLocaleString('en-IN')}` : ''}
                                {rec.bonus > 0 && rec.deductions > 0 ? ' / ' : ''}
                                {rec.deductions > 0
                                  ? `-₹${rec.deductions.toLocaleString('en-IN')}`
                                  : ''}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 @[820px]:px-4 whitespace-nowrap">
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
                              <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                {formatPaymentModeLabel(rec.paymentMode)}
                              </div>
                            )}
                          </td>

                          <td
                            className="py-3 pr-4 pl-2 text-right whitespace-nowrap"
                            onClick={e => e.stopPropagation()}
                          >
                            <div className="inline-flex justify-end">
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
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Payroll Cards */}
          <div className="@[560px]:hidden space-y-2.5">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                >
                  <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-1/2" />
                  <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-2/3" />
                </div>
              ))
            ) : filteredPayroll.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                No payroll records generated for {selectedMonth}
              </div>
            ) : (
              filteredPayroll.map(rec => {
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
              })
            )}
          </div>
          </div>
        </div>

        {/* Non-blocking Split Inspector for Payslip Details, Adjustments & Disbursal */}
        <DentalSplitInspector
          isOpen={inspectedPayslip !== null}
          onClose={() => setInspectedPayslip(null)}
          title={inspectedPayslip ? `Payslip: ${inspectedPayslip.staffName}` : 'Payslip Details'}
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
            inspectedPayslip && (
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
            )
          }
        >
          {inspectedPayslip && (
            <div className="space-y-4">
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

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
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

                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                        Procedure Commissions (₹)
                      </label>
                      <div className="px-3 py-2 rounded-xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-100/70 dark:bg-[#121216] text-xs font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                        ₹{inspectedPayslip.procedureCommissions.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 block mb-1">
                        Bonus / Incentive (₹)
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

              {/* Disburse Payout Action (when unpaid) */}
              {inspectedPayslip.status !== 'paid' && (
                <form
                  onSubmit={handleDisbursePayout}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    <CreditCard className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Disburse Salary Payout</span>
                  </div>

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

                  <button
                    type="submit"
                    disabled={isSubmittingPay}
                    className="w-full py-2 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {isSubmittingPay ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Disburse Payout</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </DentalSplitInspector>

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
