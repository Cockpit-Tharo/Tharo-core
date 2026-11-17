'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalPayrollRecord } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  Search,
  Calendar,
  CreditCard,
  CheckCircle2,
  X,
  RefreshCw,
  Printer,
  User,
  AlertCircle
} from 'lucide-react';

interface DentalPayrollViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
}

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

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
  const [payrollRecords, setPayrollRecords] = useState<DentalPayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Inline notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  // Payslip & Disburse Modal State
  const [selectedPayslip, setSelectedPayslip] = useState<DentalPayrollRecord | null>(null);
  const [isMarkPaidModalOpen, setIsMarkPaidModalOpen] = useState(false);
  const [payingRecord, setPayingRecord] = useState<DentalPayrollRecord | null>(null);
  const [paymentMode, setPaymentMode] = useState<'bank_transfer' | 'upi' | 'cash' | 'cheque'>(
    'bank_transfer'
  );
  const [txRef, setTxRef] = useState('');
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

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

  useEffect(() => {
    if (!selectedPayslip && !isMarkPaidModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPayslip(null);
        setIsMarkPaidModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPayslip, isMarkPaidModalOpen]);

  const handleOpenPayModal = (rec: DentalPayrollRecord) => {
    setPayingRecord(rec);
    setPaymentMode('bank_transfer');
    setTxRef('');
    setIsMarkPaidModalOpen(true);
  };

  const handleConfirmPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;

    setIsSubmittingPay(true);
    try {
      await apiClient(
        `/api/dental/payroll/${payingRecord._id}/status?branchId=${encodeURIComponent(activeBranchId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
            status: 'paid',
            paymentMode,
            transactionRef: txRef.trim()
          })
        }
      );
      setIsMarkPaidModalOpen(false);
      showNotice('success', `Disbursed salary for ${payingRecord.staffName}`);
      fetchPayroll();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not mark payroll as paid';
      showNotice('error', msg);
    } finally {
      setIsSubmittingPay(false);
    }
  };

  // Metrics
  const totalNetPayout = payrollRecords.reduce((sum, r) => sum + r.netPayout, 0);
  const totalCommissions = payrollRecords.reduce((sum, r) => sum + r.procedureCommissions, 0);
  const paidCount = payrollRecords.filter(r => r.status === 'paid').length;
  const pendingCount = payrollRecords.filter(r => r.status !== 'paid').length;

  const filteredPayroll = payrollRecords.filter(rec => {
    const q = searchQuery.toLowerCase().trim();
    return (
      !q ||
      rec.staffName.toLowerCase().includes(q) ||
      rec.role.toLowerCase().includes(q)
    );
  });

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
              {paidCount} / {payrollRecords.length} Paid
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
              Pending Approval
            </span>
            <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {pendingCount} Pending
            </div>
          </div>
        </div>

        {/* Month & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by doctor or staff name"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs">
              <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={fetchPayroll}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Payroll"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Payroll Table */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                <tr>
                  <th className="py-3 px-4 font-semibold">Staff or Doctor</th>
                  <th className="py-3 px-4 font-semibold">Base Salary</th>
                  <th className="py-3 px-4 font-semibold">Procedure Commissions</th>
                  <th className="py-3 px-4 font-semibold">Bonus or Incentive</th>
                  <th className="py-3 px-4 font-semibold">Deductions</th>
                  <th className="py-3 px-4 font-semibold">Net Payout</th>
                  <th className="py-3 px-4 font-semibold">Payout Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-24 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredPayroll.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                      No payroll records generated for {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  filteredPayroll.map(rec => (
                    <tr
                      key={rec._id || rec.staffId}
                      className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span>{rec.staffName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {rec.role}
                        </div>
                      </td>

                      <td className="py-3 px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200">
                        ₹{rec.baseSalary.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4 tabular-nums text-teal-700 dark:text-teal-300 font-semibold">
                        ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-zinc-400">
                        ₹{rec.bonus.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4 tabular-nums text-rose-600 dark:text-rose-400">
                        -₹{rec.deductions.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4 tabular-nums font-semibold text-slate-900 dark:text-zinc-100 text-sm">
                        ₹{rec.netPayout.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4">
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
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedPayslip(rec)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 font-medium text-[11px] cursor-pointer flex items-center gap-1"
                            title="View Payslip"
                          >
                            <Printer className="w-3 h-3 text-slate-400" />
                            <span>Payslip</span>
                          </button>

                          {rec.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleOpenPayModal(rec)}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] cursor-pointer"
                            >
                              Disburse
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payslip Preview & Print Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {selectedPayslip && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setSelectedPayslip(null);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full p-6 space-y-4 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-base text-slate-900 dark:text-zinc-100">
                      Salary Slip: {selectedMonth}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {tenant?.name || activeBranchName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPayslip(null)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3.5 bg-slate-50 dark:bg-[#24242B] rounded-2xl border border-slate-200/70 dark:border-white/[0.08] text-xs flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-zinc-100">
                      {selectedPayslip.staffName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {selectedPayslip.role}
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-xs font-semibold ${
                        selectedPayslip.status === 'paid'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {formatPayrollStatus(selectedPayslip.status)}
                    </span>
                    {selectedPayslip.transactionRef && (
                      <div className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400 mt-0.5">
                        {selectedPayslip.transactionRef}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="font-semibold text-slate-800 dark:text-zinc-200">
                    Earnings and Commissions
                  </div>
                  <div className="space-y-2 p-3.5 rounded-2xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-50/50 dark:bg-[#121216] text-slate-600 dark:text-zinc-300">
                    <div className="flex items-center justify-between">
                      <span>Base Monthly Salary</span>
                      <span className="tabular-nums font-semibold">
                        ₹{selectedPayslip.baseSalary.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-teal-600 dark:text-teal-400">
                      <span>Clinical Procedure Commissions</span>
                      <span className="tabular-nums font-semibold">
                        +₹{selectedPayslip.procedureCommissions.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Performance Incentive / Bonus</span>
                      <span className="tabular-nums font-semibold">
                        +₹{selectedPayslip.bonus.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.06]">
                      <span>Deductions (TDS and Statutory PF)</span>
                      <span className="tabular-nums font-semibold">
                        -₹{selectedPayslip.deductions.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-teal-900 dark:text-teal-200 block">
                      Net Disbursed Amount
                    </span>
                    <span className="text-[11px] text-teal-700 dark:text-teal-400 block">
                      Bank Transfer to registered salary account
                    </span>
                  </div>
                  <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                    ₹{selectedPayslip.netPayout.toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedPayslip(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Salary Slip</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Disburse / Mark Paid Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isMarkPaidModalOpen && payingRecord && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsMarkPaidModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-sm w-full p-5 space-y-4 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        Disburse Salary: {payingRecord.staffName}
                      </h3>
                      <p className="text-xs text-teal-600 dark:text-teal-400 tabular-nums font-semibold">
                        ₹{payingRecord.netPayout.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMarkPaidModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleConfirmPayout} className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={paymentMode}
                      onChange={e =>
                        setPaymentMode(
                          e.target.value as 'bank_transfer' | 'upi' | 'cash' | 'cheque'
                        )
                      }
                      className={`${inputClass} cursor-pointer`}
                    >
                      <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
                      <option value="upi">UPI Transfer</option>
                      <option value="cheque">Bank Cheque</option>
                      <option value="cash">Cash Voucher</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Transaction / UTR Reference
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

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsMarkPaidModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingPay}
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                    >
                      {isSubmittingPay ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Confirm Disbursal</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
