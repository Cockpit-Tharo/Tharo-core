'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { DentalPayrollRecord } from '@/types/dental';
import { apiClient } from '@/lib/api';
import {
  Banknote,
  Search,
  Calendar,
  CreditCard,
  CheckCircle2,
  X,
  RefreshCw,
  Printer,
  FileText,
  DollarSign,
  TrendingUp,
  User,
  Check,
  Percent
} from 'lucide-react';

interface DentalPayrollViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
}

export const DentalPayrollView: React.FC<DentalPayrollViewProps> = ({
  tenant,
  isDarkMode
}) => {
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [payrollRecords, setPayrollRecords] = useState<DentalPayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Payslip Modal
  const [selectedPayslip, setSelectedPayslip] = useState<DentalPayrollRecord | null>(null);

  // Mark Paid Modal
  const [isMarkPaidModalOpen, setIsMarkPaidModalOpen] = useState(false);
  const [payingRecord, setPayingRecord] = useState<DentalPayrollRecord | null>(null);
  const [paymentMode, setPaymentMode] = useState<'bank_transfer' | 'upi' | 'cash' | 'cheque'>('bank_transfer');
  const [txRef, setTxRef] = useState('');
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

  const fetchPayroll = async () => {
    setLoading(true);
    try {
      const res = await apiClient(`/api/dental/payroll?month=${selectedMonth}`);
      if (res && res.records) {
        setPayrollRecords(res.records);
      }
    } catch (err: any) {
      console.warn('Could not fetch payroll records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayroll();
  }, [selectedMonth]);

  const handleOpenPayModal = (rec: DentalPayrollRecord) => {
    setPayingRecord(rec);
    setPaymentMode('bank_transfer');
    setTxRef(`NEFT-${Date.now().toString().slice(-6)}`);
    setIsMarkPaidModalOpen(true);
  };

  const handleConfirmPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;

    setIsSubmittingPay(true);
    try {
      await apiClient(`/api/dental/payroll/${payingRecord._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'paid',
          paymentMode,
          transactionRef: txRef
        })
      });
      setIsMarkPaidModalOpen(false);
      fetchPayroll();
    } catch (err: any) {
      alert(`Could not mark payroll as paid: ${err.message || 'Error'}`);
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

  return (
    <div className="space-y-4">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Total Net Salary Outflow
          </span>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            ₹{totalNetPayout.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-teal-600 dark:text-teal-400 block">
            Doctor Procedure Commissions
          </span>
          <div className="text-xl font-bold font-mono text-teal-700 dark:text-teal-300 mt-1">
            ₹{totalCommissions.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block">
            Disbursed Payslips
          </span>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {paidCount} / {payrollRecords.length} Paid
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
            Pending Approval
          </span>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {pendingCount} Pending
          </div>
        </div>
      </div>

      {/* Month & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by doctor or staff name..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-xs">
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            <input
              type="month"
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={fetchPayroll}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition cursor-pointer"
            title="Refresh Payroll"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Payroll Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold">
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
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-28 mb-1" />
                      <div className="h-2.5 bg-slate-100 dark:bg-slate-850 rounded w-16" />
                    </td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-16" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-16" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-12" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-12" /></td>
                    <td className="py-3 px-4"><div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-20" /></td>
                    <td className="py-3 px-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-16" /></td>
                    <td className="py-3 px-4 text-right"><div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-24 ml-auto" /></td>
                  </tr>
                ))
              ) : filteredPayroll.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No payroll records generated for {selectedMonth}.
                  </td>
                </tr>
              ) : (
                filteredPayroll.map(rec => (
                  <tr
                    key={rec._id || rec.staffId}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>{rec.staffName}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        {rec.role}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-mono font-medium text-slate-800 dark:text-slate-200">
                      ₹{rec.baseSalary.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4 font-mono text-teal-700 dark:text-teal-300 font-semibold">
                      ₹{rec.procedureCommissions.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                      ₹{rec.bonus.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4 font-mono text-rose-600 dark:text-rose-400">
                      -₹{rec.deductions.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white text-sm">
                      ₹{rec.netPayout.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${
                          rec.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : rec.status === 'pending_approval'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {rec.status.replace('_', ' ')}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPayslip(rec)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium text-[11px] cursor-pointer flex items-center gap-1"
                          title="View Payslip"
                        >
                          <Printer className="w-3 h-3 text-slate-400" />
                          <span>Payslip</span>
                        </button>

                        {rec.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => handleOpenPayModal(rec)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] cursor-pointer shadow-xs"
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

      {/* ── PAYSLIP PREVIEW & PRINT MODAL ── */}
      {selectedPayslip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl overflow-hidden">
            {/* Payslip Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Salary Slip: {selectedMonth}
                </h3>
                <p className="text-xs text-slate-400">{tenant?.name || 'ABC Dental Clinic & Implant Center'}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayslip(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Employee Info */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">{selectedPayslip.staffName}</div>
                <div className="text-[11px] text-slate-400">{selectedPayslip.role}</div>
              </div>
              <div className="text-right">
                <span className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${selectedPayslip.status === 'paid' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'}`}>
                  {selectedPayslip.status.replace('_', ' ')}
                </span>
                {selectedPayslip.transactionRef && (
                  <div className="text-[10px] font-mono text-slate-400 mt-1">{selectedPayslip.transactionRef}</div>
                )}
              </div>
            </div>

            {/* Earnings Breakdown */}
            <div className="space-y-2 text-xs">
              <div className="font-bold text-slate-800 dark:text-slate-200">Earnings & Commissions</div>
              <div className="space-y-1.5 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Base Monthly Salary:</span>
                  <span className="font-mono font-semibold">₹{selectedPayslip.baseSalary.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between text-teal-600 dark:text-teal-400">
                  <span>Clinical Procedure Commissions:</span>
                  <span className="font-mono font-bold">+₹{selectedPayslip.procedureCommissions.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Performance Incentive / Bonus:</span>
                  <span className="font-mono font-semibold">+₹{selectedPayslip.bonus.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between text-rose-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Deductions (TDS & Statutory PF):</span>
                  <span className="font-mono font-semibold">-₹{selectedPayslip.deductions.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Net Salary Total */}
            <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/80 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-teal-900 dark:text-teal-200">Net Disbursed Amount</span>
                <span className="text-[10.5px] text-teal-600 dark:text-teal-400 block">Bank Transfer to registered salary account</span>
              </div>
              <div className="text-xl font-bold font-mono text-teal-700 dark:text-teal-300">
                ₹{selectedPayslip.netPayout.toLocaleString('en-IN')}
              </div>
            </div>

            {/* Print CTA */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedPayslip(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Salary Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── DISBURSE / MARK PAID MODAL ── */}
      {isMarkPaidModalOpen && payingRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Disburse Salary: {payingRecord.staffName}
                </h3>
                <p className="text-xs text-teal-600 font-mono font-bold">₹{payingRecord.netPayout.toLocaleString('en-IN')}</p>
              </div>
            </div>

            <form onSubmit={handleConfirmPayout} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Mode
                </label>
                <select
                  value={paymentMode}
                  onChange={e => setPaymentMode(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
                  <option value="upi">UPI Transfer</option>
                  <option value="cheque">Bank Cheque</option>
                  <option value="cash">Cash Voucher</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Transaction / UTR Reference
                </label>
                <input
                  type="text"
                  required
                  value={txRef}
                  onChange={e => setTxRef(e.target.value)}
                  placeholder="e.g. NEFT-HDFC-992144"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsMarkPaidModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPay}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isSubmittingPay ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Confirm Disbursal</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

