'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalExpenseRecord } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  Receipt,
  Plus,
  Search,
  CheckCircle2,
  X,
  Trash2,
  RefreshCw,
  AlertCircle
} from 'lucide-react';

interface DentalExpensesViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
}

const EXPENSE_CATEGORIES = [
  'All',
  'lab_bills',
  'materials_stock',
  'equipment_maintenance',
  'rent_utilities',
  'staff_refreshments',
  'marketing',
  'other'
];

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

function formatLabel(value: string): string {
  if (value === 'All') return 'All Categories';
  if (value === 'upi') return 'UPI';
  return value
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const DentalExpensesView: React.FC<DentalExpensesViewProps> = ({
  branchId: propBranchId
}) => {
  const { selectedBranchId, branches } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [expenses, setExpenses] = useState<DentalExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Inline notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  // Modal & Delete State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    category: 'materials_stock' as DentalExpenseRecord['category'],
    amount: 0,
    vendorName: '',
    date: new Date().toISOString().split('T')[0],
    paymentMode: 'upi' as DentalExpenseRecord['paymentMode'],
    invoiceRef: '',
    isRecurring: false,
    notes: ''
  });

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/expenses?branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.expenses)) {
        setExpenses(res.expenses);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch clinic expenses';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, showNotice]);

  useEffect(() => {
    let active = true;
    apiClient(`/api/dental/expenses?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        if (active && res && Array.isArray(res.expenses)) {
          setExpenses(res.expenses);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch clinic expenses';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeBranchId, showNotice]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  const handleOpenAddModal = () => {
    setFormData({
      title: '',
      category: 'materials_stock',
      amount: 0,
      vendorName: '',
      date: new Date().toISOString().split('T')[0],
      paymentMode: 'upi',
      invoiceRef: '',
      isRecurring: false,
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || formData.amount <= 0) {
      showNotice('error', 'Enter a valid expense title and amount');
      return;
    }

    const writeBranchId =
      activeBranchId !== 'all'
        ? activeBranchId
        : branches[0]?.id || branches[0]?.branchId || 'branch_calicut';

    setIsSubmitting(true);
    try {
      await apiClient('/api/dental/expenses', {
        method: 'POST',
        body: JSON.stringify({
          ...formData,
          branchId: writeBranchId
        })
      });
      setIsModalOpen(false);
      showNotice('success', `Recorded expense "${formData.title.trim()}"`);
      fetchExpenses();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save expense';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteExpense = async (exp: DentalExpenseRecord) => {
    try {
      await apiClient(`/api/dental/expenses/${exp._id}`, {
        method: 'DELETE'
      });
      setConfirmDeleteId(null);
      showNotice('success', `Deleted expense "${exp.title}"`);
      fetchExpenses();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete expense';
      showNotice('error', msg);
    }
  };

  // Metrics
  const totalSpend = expenses.reduce((sum, e) => sum + e.amount, 0);
  const labBillsTotal = expenses
    .filter(e => e.category === 'lab_bills')
    .reduce((sum, e) => sum + e.amount, 0);
  const materialsTotal = expenses
    .filter(e => e.category === 'materials_stock')
    .reduce((sum, e) => sum + e.amount, 0);
  const maintenanceTotal = expenses
    .filter(e => e.category === 'equipment_maintenance')
    .reduce((sum, e) => sum + e.amount, 0);

  const filteredExpenses = expenses.filter(exp => {
    const matchesCat = selectedCategory === 'All' || exp.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      exp.title.toLowerCase().includes(q) ||
      (exp.vendorName && exp.vendorName.toLowerCase().includes(q)) ||
      (exp.invoiceRef && exp.invoiceRef.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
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
              Total Outflow
            </span>
            <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
              ₹{totalSpend.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-teal-600 dark:text-teal-400 block">
              Dental Lab Dues
            </span>
            <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
              ₹{labBillsTotal.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 block">
              Consumables and Stock
            </span>
            <div className="text-xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-300 mt-1">
              ₹{materialsTotal.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
              Equipment Maintenance
            </span>
            <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              ₹{maintenanceTotal.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Action & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search expenses by vendor, reference, or description"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none"
            >
              {EXPENSE_CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {formatLabel(c)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={fetchExpenses}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Expenses"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Record Expense</span>
            </button>
          </div>
        </div>

        {/* Expenses Table */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                <tr>
                  <th className="py-3 px-4 font-semibold">Expense and Vendor</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Amount</th>
                  <th className="py-3 px-4 font-semibold">Payment Mode</th>
                  <th className="py-3 px-4 font-semibold">Invoice Ref</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-36 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-8 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                      No expense records found.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map(exp => {
                    const isConfirmingDelete = confirmDeleteId === exp._id;
                    return (
                      <tr
                        key={exp._id}
                        className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                            <span>{exp.title}</span>
                            {exp.isRecurring && (
                              <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                                Recurring
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {exp.vendorName || 'General Clinic Overhead'}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-slate-600 dark:text-zinc-300">
                          {formatLabel(exp.category)}
                        </td>

                        <td className="py-3 px-4 tabular-nums text-slate-500 dark:text-zinc-400">
                          {new Date(exp.date).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </td>

                        <td className="py-3 px-4 tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                          ₹{exp.amount.toLocaleString('en-IN')}
                        </td>

                        <td className="py-3 px-4 text-xs font-medium text-slate-600 dark:text-zinc-300">
                          {formatLabel(exp.paymentMode)}
                        </td>

                        <td className="py-3 px-4 tabular-nums text-slate-500 dark:text-zinc-400 text-[11px]">
                          {exp.invoiceRef || 'Not recorded'}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteExpense(exp)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(exp._id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                              title="Delete Expense"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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

        {/* Record Expense Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsModalOpen(false);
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
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        Record Clinic Expense
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Log lab invoices, maintenance charges, and consumable bills
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="px-5 pb-5 overflow-y-auto space-y-3 flex-1">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Expense Title / Purpose *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.title}
                      onChange={e => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. Lab Bill for Zirconia Crowns"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Category *
                      </label>
                      <select
                        value={formData.category}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            category: e.target.value as DentalExpenseRecord['category']
                          })
                        }
                        className={`${inputClass} cursor-pointer`}
                      >
                        {EXPENSE_CATEGORIES.filter(c => c !== 'All').map(c => (
                          <option key={c} value={c}>
                            {formatLabel(c)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Amount (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={formData.amount || ''}
                        onChange={e => setFormData({ ...formData, amount: Number(e.target.value) })}
                        placeholder="0"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Vendor / Payee Name
                      </label>
                      <input
                        type="text"
                        value={formData.vendorName}
                        onChange={e => setFormData({ ...formData, vendorName: e.target.value })}
                        placeholder="e.g. DentCare Dental Lab"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Date of Payment
                      </label>
                      <input
                        type="date"
                        required
                        value={formData.date}
                        onChange={e => setFormData({ ...formData, date: e.target.value })}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Payment Mode
                      </label>
                      <select
                        value={formData.paymentMode}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            paymentMode: e.target.value as DentalExpenseRecord['paymentMode']
                          })
                        }
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="upi">UPI (GPay / PhonePe)</option>
                        <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
                        <option value="card">Credit / Debit Card</option>
                        <option value="cash">Petty Cash</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Invoice / Receipt Ref No
                      </label>
                      <input
                        type="text"
                        value={formData.invoiceRef}
                        onChange={e => setFormData({ ...formData, invoiceRef: e.target.value })}
                        placeholder="e.g. INV-99210"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Notes / Breakdown
                    </label>
                    <textarea
                      rows={2}
                      value={formData.notes}
                      onChange={e => setFormData({ ...formData, notes: e.target.value })}
                      placeholder="Additional remarks"
                      className={`${inputClass} resize-none`}
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.isRecurring}
                        onChange={e => setFormData({ ...formData, isRecurring: e.target.checked })}
                        className="w-4 h-4 rounded accent-teal-600"
                      />
                      <span>Mark as monthly recurring expense</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                    >
                      {isSubmitting ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Save Expense</span>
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
