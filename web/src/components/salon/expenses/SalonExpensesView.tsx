'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  Receipt,
  Search,
  Filter,
  Download,
  Plus,
  RefreshCw,
  TrendingUp,
  Coins,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  CreditCard,
  Building,
  Edit2,
  Trash2,
  ExternalLink,
  ChevronRight,
  PieChart,
  Tag,
  Calendar,
  Layers,
  ArrowUpDown,
  Sparkles,
  ShieldCheck,
  Check
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonExpense, SalonExpenseCategory, SalonExpenseStats } from '@/types/salon';
import { apiClient } from '@/lib/api';

interface SalonExpensesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
}

const CATEGORY_COLORS: Record<SalonExpenseCategory, { bg: string; text: string; border: string; dot: string }> = {
  'Rent & Lease': {
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200/80 dark:border-indigo-800/80',
    dot: 'bg-indigo-500'
  },
  'Utilities & Electricity': {
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-700 dark:text-amber-300',
    border: 'border-amber-200/80 dark:border-amber-800/80',
    dot: 'bg-amber-500'
  },
  'Salon Supplies & Products': {
    bg: 'bg-teal-50 dark:bg-teal-950/40',
    text: 'text-teal-700 dark:text-teal-300',
    border: 'border-teal-200/80 dark:border-teal-800/80',
    dot: 'bg-teal-500'
  },
  'Staff Advance & Petty Cash': {
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200/80 dark:border-emerald-800/80',
    dot: 'bg-emerald-500'
  },
  'Marketing & Ads': {
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    text: 'text-rose-700 dark:text-rose-300',
    border: 'border-rose-200/80 dark:border-rose-800/80',
    dot: 'bg-rose-500'
  },
  'Maintenance & Repairs': {
    bg: 'bg-orange-50 dark:bg-orange-950/40',
    text: 'text-orange-700 dark:text-orange-300',
    border: 'border-orange-200/80 dark:border-orange-800/80',
    dot: 'bg-orange-500'
  },
  'Laundry & Towel Service': {
    bg: 'bg-cyan-50 dark:bg-cyan-950/40',
    text: 'text-cyan-700 dark:text-cyan-300',
    border: 'border-cyan-200/80 dark:border-cyan-800/80',
    dot: 'bg-cyan-500'
  },
  'Miscellaneous': {
    bg: 'bg-slate-50 dark:bg-slate-800/40',
    text: 'text-slate-700 dark:text-slate-300',
    border: 'border-slate-200/80 dark:border-slate-700',
    dot: 'bg-slate-500'
  }
};

const PAYMENT_METHOD_LABELS: Record<string, { label: string; badge: string }> = {
  bank_transfer: { label: 'Bank Transfer', badge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/80' },
  upi: { label: 'UPI / QR', badge: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/80' },
  card: { label: 'Card Swipe', badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/80' },
  petty_cash: { label: 'Petty Cash', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80' },
  cash: { label: 'Cash', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80' }
};

const EXPENSE_CATEGORIES: SalonExpenseCategory[] = [
  'Rent & Lease',
  'Utilities & Electricity',
  'Salon Supplies & Products',
  'Staff Advance & Petty Cash',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Laundry & Towel Service',
  'Miscellaneous'
];

export const SalonExpensesView: React.FC<SalonExpensesViewProps> = ({
  tenant,
  isDarkMode,
  onBack
}) => {
  // State
  const [expenses, setExpenses] = useState<SalonExpense[]>([]);
  const [stats, setStats] = useState<SalonExpenseStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<SalonExpense | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    title: string;
    category: SalonExpenseCategory;
    amount: string;
    paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'petty_cash';
    paidTo: string;
    invoiceRefNumber: string;
    expenseDate: string;
    status: 'paid' | 'pending' | 'cancelled';
    notes: string;
  }>({
    title: '',
    category: 'Salon Supplies & Products',
    amount: '',
    paymentMethod: 'upi',
    paidTo: '',
    invoiceRefNumber: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    status: 'paid',
    notes: ''
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Expenses & Stats
  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [expRes, statRes] = await Promise.all([
        apiClient<{ success: boolean; expenses: SalonExpense[] }>('/api/salon/expenses', { method: 'GET' }),
        apiClient<{ success: boolean; stats: SalonExpenseStats }>('/api/salon/expenses/stats', { method: 'GET' })
      ]);

      if (expRes && expRes.success) {
        setExpenses(expRes.expenses);
      }
      if (statRes && statRes.success) {
        setStats(statRes.stats);
      }
    } catch (err: any) {
      console.error('[SalonExpensesView] Fetch error:', err);
      showToast(err.message || 'Error loading salon operational expenses.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const handleInventorySync = () => fetchData();
    window.addEventListener('salon-inventory-updated', handleInventorySync);
    return () => window.removeEventListener('salon-inventory-updated', handleInventorySync);
  }, [tenant]);

  // Filtered List
  const filteredExpenses = useMemo(() => {
    return expenses.filter(exp => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = exp.title.toLowerCase().includes(q);
        const matchesId = exp.expenseId.toLowerCase().includes(q);
        const matchesVendor = (exp.paidTo || '').toLowerCase().includes(q);
        const matchesRef = (exp.invoiceRefNumber || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesId && !matchesVendor && !matchesRef) return false;
      }

      // Category
      if (selectedCategory !== 'all' && exp.category !== selectedCategory) {
        return false;
      }

      // Status
      if (selectedStatus !== 'all' && exp.status !== selectedStatus) {
        return false;
      }

      // Payment Method
      if (selectedPaymentMethod !== 'all' && exp.paymentMethod !== selectedPaymentMethod) {
        return false;
      }

      return true;
    });
  }, [expenses, searchQuery, selectedCategory, selectedStatus, selectedPaymentMethod]);

  // Modal Open Handlers (toggle-to-close)
  const handleOpenAddModal = () => {
    if (isModalOpen && !editingExpense) {
      setIsModalOpen(false);
      return;
    }
    setEditingExpense(null);
    setFormData({
      title: '',
      category: 'Salon Supplies & Products',
      amount: '',
      paymentMethod: 'upi',
      paidTo: '',
      invoiceRefNumber: '',
      expenseDate: new Date().toISOString().slice(0, 10),
      status: 'paid',
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (expense: SalonExpense) => {
    setEditingExpense(expense);
    setFormData({
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      paymentMethod: expense.paymentMethod,
      paidTo: expense.paidTo || '',
      invoiceRefNumber: expense.invoiceRefNumber || '',
      expenseDate: new Date(expense.expenseDate).toISOString().slice(0, 10),
      status: expense.status,
      notes: expense.notes || ''
    });
    setIsModalOpen(true);
  };

  // Form Submit
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      showToast('Please enter an expense title.');
      return;
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      showToast('Please enter a valid amount.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingExpense) {
        // PUT update
        const res = await apiClient<{ success: boolean; expense: SalonExpense }>(
          `/api/salon/expenses/${editingExpense._id}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              title: formData.title.trim(),
              category: formData.category,
              amount: Number(formData.amount),
              paymentMethod: formData.paymentMethod,
              paidTo: formData.paidTo.trim(),
              invoiceRefNumber: formData.invoiceRefNumber.trim(),
              expenseDate: formData.expenseDate,
              status: formData.status,
              notes: formData.notes.trim()
            })
          }
        );

        if (res && res.success) {
          showToast(`Expense ${res.expense.expenseId} updated successfully.`);
          setIsModalOpen(false);
          fetchData();
        }
      } else {
        // POST create
        const res = await apiClient<{ success: boolean; expense: SalonExpense }>(
          '/api/salon/expenses',
          {
            method: 'POST',
            body: JSON.stringify({
              title: formData.title.trim(),
              category: formData.category,
              amount: Number(formData.amount),
              paymentMethod: formData.paymentMethod,
              paidTo: formData.paidTo.trim(),
              invoiceRefNumber: formData.invoiceRefNumber.trim(),
              expenseDate: formData.expenseDate,
              status: formData.status,
              notes: formData.notes.trim()
            })
          }
        );

        if (res && res.success) {
          showToast(`Logged new expense ${res.expense.expenseId} (₹${res.expense.amount.toLocaleString('en-IN')})`);
          setIsModalOpen(false);
          fetchData();
        }
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to save expense.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status Quick Toggle
  const handleToggleStatus = async (expense: SalonExpense) => {
    const nextStatus = expense.status === 'paid' ? 'pending' : 'paid';
    try {
      const res = await apiClient<{ success: boolean; expense: SalonExpense }>(
        `/api/salon/expenses/${expense._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus })
        }
      );
      if (res && res.success) {
        showToast(`Expense #${expense.expenseId} marked as ${nextStatus.toUpperCase()}!`);
        setExpenses(prev => prev.map(e => (e._id === expense._id ? res.expense : e)));
        fetchData();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to toggle status.');
    }
  };

  // Delete Expense
  const handleDeleteExpense = async (expense: SalonExpense) => {
    if (!confirm(`Are you sure you want to delete ${expense.expenseId} ("${expense.title}")?`)) {
      return;
    }
    try {
      const res = await apiClient<{ success: boolean; message: string }>(
        `/api/salon/expenses/${expense._id}`,
        { method: 'DELETE' }
      );
      if (res && res.success) {
        showToast(`Expense #${expense.expenseId} removed.`);
        setExpenses(prev => prev.filter(e => e._id !== expense._id));
        fetchData();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to delete expense.');
    }
  };

  // CSV Export
  const handleExportCSV = () => {
    if (filteredExpenses.length === 0) {
      showToast('No expenses to export.');
      return;
    }

    const headers = [
      'Expense ID',
      'Date',
      'Title / Description',
      'Category',
      'Vendor / Paid To',
      'Invoice / Bill Ref',
      'Payment Mode',
      'Amount (INR)',
      'Status',
      'Notes'
    ];

    const rows = filteredExpenses.map(e => [
      `"${e.expenseId}"`,
      `"${new Date(e.expenseDate).toLocaleDateString('en-IN')}"`,
      `"${e.title.replace(/"/g, '""')}"`,
      `"${e.category}"`,
      `"${(e.paidTo || '').replace(/"/g, '""')}"`,
      `"${(e.invoiceRefNumber || '').replace(/"/g, '""')}"`,
      `"${e.paymentMethod}"`,
      e.amount,
      `"${e.status}"`,
      `"${(e.notes || '').replace(/"/g, '""')}"`
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `salon_expenses_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Exported expense ledger CSV successfully!');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-teal-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-white" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Split Layout: Expenses Ledger (Left) + Right Split Inspector / Mobile Sheet */}
      <div className="flex items-start min-w-0">
      <div className="flex-1 min-w-0 space-y-5">

      {/* ── 4 KPI PULSE CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Monthly Total Expenses */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[105px]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
            <span>This Month Outflow</span>
            <Receipt className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            ₹{(stats?.monthlyTotal || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 flex items-center justify-between">
            <span>All-time: ₹{(stats?.totalExpenses || 0).toLocaleString('en-IN')}</span>
            <span className="font-semibold text-rose-600 dark:text-rose-400">{stats?.totalCount || 0} Bills</span>
          </div>
        </div>

        {/* Card 2: Top Expense Category */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[105px]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
            <span>Top Cost Driver</span>
            <TrendingUp className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-1 truncate" title={stats?.topCategory || 'N/A'}>
            {stats?.topCategory || 'Rent & Lease'}
          </div>
          <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
            ₹{(stats?.topCategoryAmount || 0).toLocaleString('en-IN')}{' '}
            <span className="text-slate-400 font-normal">
              ({stats?.totalExpenses ? Math.round(((stats.topCategoryAmount || 0) / stats.totalExpenses) * 100) : 0}% of spend)
            </span>
          </div>
        </div>

        {/* Card 3: Petty Cash Outflow */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[105px]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
            <span>Petty Cash Drawer</span>
            <Coins className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            ₹{(stats?.pettyCashSpent || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
            Hospitality, laundry & cash tips
          </div>
        </div>

        {/* Card 4: Pending Vendor Bills */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[105px]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
            <span>Pending Invoices</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            ₹{(stats?.pendingExpenses || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
            {stats?.pendingCount || 0} Bills due for vendor clearance
          </div>
        </div>
      </div>

      {/* ── TOP ACTION BAR & CONTROLS ── */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          {/* Left: Search Bar */}
          <div className="relative flex-1 w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by expense, vendor, bill #..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 font-sans"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={fetchData}
              className="p-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-2xs cursor-pointer"
              title="Refresh expenses"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Expense</span>
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium mr-1">
            <Filter className="w-3 h-3" />
            <span>Filters:</span>
          </div>

          {/* Category Dropdown */}
          <SalonSelect
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
          >
            <option value="all">All Categories</option>
            {EXPENSE_CATEGORIES.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </SalonSelect>

          {/* Status Dropdown */}
          <SalonSelect
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
          </SalonSelect>

          {/* Payment Method Dropdown */}
          <SalonSelect
            value={selectedPaymentMethod}
            onChange={e => setSelectedPaymentMethod(e.target.value)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
          >
            <option value="all">All Payment Modes</option>
            <option value="upi">UPI / QR</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="card">Card Swipe</option>
            <option value="petty_cash">Petty Cash</option>
            <option value="cash">Cash</option>
          </SalonSelect>

          {/* Reset Filters */}
          {(selectedCategory !== 'all' || selectedStatus !== 'all' || selectedPaymentMethod !== 'all' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedStatus('all');
                setSelectedPaymentMethod('all');
                setSearchQuery('');
              }}
              className="px-2 py-1 rounded-lg text-[11px] text-teal-600 dark:text-teal-400 hover:underline font-semibold cursor-pointer ml-auto"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* ── CATEGORY DISTRIBUTION PROGRESS BAR ── */}
      {stats && stats.categoryBreakdown && Object.keys(stats.categoryBreakdown).length > 0 && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Salon Outflow Distribution by Category
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Click category to filter list</span>
          </div>

          {/* Segmented Bar */}
          <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
            {Object.entries(stats.categoryBreakdown).map(([cat, amt]) => {
              const pct = stats.totalExpenses > 0 ? (amt / stats.totalExpenses) * 100 : 0;
              if (pct < 1) return null;
              const color = CATEGORY_COLORS[cat as SalonExpenseCategory] || CATEGORY_COLORS['Miscellaneous'];
              return (
                <div
                  key={cat}
                  style={{ width: `${pct}%` }}
                  className={`h-full ${color.dot} transition-all duration-300 hover:opacity-85 cursor-pointer`}
                  title={`${cat}: ₹${amt.toLocaleString('en-IN')} (${pct.toFixed(1)}%)`}
                  onClick={() => setSelectedCategory(selectedCategory === cat ? 'all' : cat)}
                />
              );
            })}
          </div>

          {/* Legend Badges */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {Object.entries(stats.categoryBreakdown).map(([cat, amt]) => {
              const color = CATEGORY_COLORS[cat as SalonExpenseCategory] || CATEGORY_COLORS['Miscellaneous'];
              const isSelected = selectedCategory === cat;
              const pct = stats.totalExpenses > 0 ? Math.round((amt / stats.totalExpenses) * 100) : 0;

              return (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setSelectedCategory(isSelected ? 'all' : cat)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-teal-500 shadow-xs ' + color.bg + ' ' + color.text + ' ' + color.border
                      : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${color.dot}`} />
                  <span>{cat}</span>
                  <span className="font-mono text-slate-400 dark:text-slate-500">₹{amt.toLocaleString('en-IN')}</span>
                  <span className="text-[10px] text-slate-400">({pct}%)</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── EXPENSES DATA TABLE ── */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Expense Ledger Records</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold font-mono">
              {filteredExpenses.length}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">Tax & operational outgoings ledger</span>
        </div>

        {isLoading ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-teal-600" />
            <span className="text-xs">Loading operational expenses ledger...</span>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <Receipt className="w-8 h-8 text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No matching salon expenses found</p>
            <p className="text-[11px] text-slate-400 max-w-xs">
              Try adjusting your search criteria or log a new operational cost using the button above.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table View */}
            <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/75 dark:bg-slate-900/40 text-slate-500 dark:text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Expense & Bill Ref</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Vendor / Paid To</th>
                  <th className="py-3 px-4">Payment Mode</th>
                  <th className="py-3 px-4">Expense Date</th>
                  <th className="py-3 px-4 text-right">Amount (₹)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredExpenses.map(expense => {
                  const catStyle = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Miscellaneous'];
                  const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                    label: expense.paymentMethod,
                    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  };

                  return (
                    <tr
                      key={expense._id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      {/* Expense & Ref */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white text-xs">
                          {expense.title}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                            {expense.expenseId}
                          </span>
                          {expense.invoiceRefNumber && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                              Ref: {expense.invoiceRefNumber}
                            </span>
                          )}
                        </div>
                        {expense.notes && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 line-clamp-1 italic">
                            {expense.notes}
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${catStyle.dot}`} />
                          {expense.category}
                        </span>
                      </td>

                      {/* Vendor / Paid To */}
                      <td className="py-3 px-4">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {expense.paidTo || '—'}
                        </span>
                      </td>

                      {/* Payment Mode */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${methodStyle.badge}`}
                        >
                          {methodStyle.label}
                        </span>
                      </td>

                      {/* Expense Date */}
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-sans">
                        {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-4 text-right">
                        <span className="font-mono font-black text-slate-900 dark:text-white text-sm">
                          ₹{expense.amount.toLocaleString('en-IN')}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(expense)}
                          title="Click to toggle Paid/Pending"
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                            expense.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800 hover:bg-emerald-100'
                              : expense.status === 'pending'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/80 dark:border-amber-800 hover:bg-amber-100'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200'
                          }`}
                        >
                          {expense.status === 'paid' && <Check className="w-2.5 h-2.5" />}
                          {expense.status === 'pending' && <Clock className="w-2.5 h-2.5" />}
                          <span className="capitalize">{expense.status}</span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(expense)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
                            title="Edit expense details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(expense)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete expense"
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

          {/* Mobile Touch-Friendly Card View */}
          <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredExpenses.map(expense => {
              const catStyle = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Miscellaneous'];
              const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                label: expense.paymentMethod,
                badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              };

              return (
                <div
                  key={`mob_exp_${expense._id}`}
                  className="p-4 space-y-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition"
                >
                  {/* Header: Title, Category Badge & Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 dark:text-white text-xs truncate">
                        {expense.title}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${catStyle.dot}`} />
                          <span>{expense.category}</span>
                        </span>

                        {expense.invoiceRefNumber && (
                          <span className="text-[10px] font-mono text-slate-400">
                            #{expense.invoiceRefNumber}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(expense)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition cursor-pointer shrink-0 ${
                        expense.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800'
                          : expense.status === 'pending'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/80 dark:border-amber-800'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200'
                      }`}
                    >
                      {expense.status === 'paid' && <Check className="w-2.5 h-2.5" />}
                      {expense.status === 'pending' && <Clock className="w-2.5 h-2.5" />}
                      <span className="capitalize">{expense.status}</span>
                    </button>
                  </div>

                  {/* Middle Info Row */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[11px]">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Vendor / Recipient</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {expense.paidTo || 'Internal Store'}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-slate-400 text-[10px] block">Payment Mode</span>
                      <span
                        className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-semibold ${methodStyle.badge}`}
                      >
                        {methodStyle.label}
                      </span>
                    </div>
                  </div>

                  {/* Footer Row: Date, Amount & Actions */}
                  <div className="flex items-center justify-between pt-0.5 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </div>
                      <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">
                        ₹{expense.amount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(expense)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3 text-teal-600" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(expense)}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      </div>

      {/* Close Left Expenses Ledger */}
      </div>

      {/* ── LOG / EDIT EXPENSE INSPECTOR / MOBILE SHEET ── */}
      <SalonSplitInspector
        isOpen={isModalOpen}
        panelKey={`expense-form-${editingExpense?._id || 'new'}`}
        onClose={() => setIsModalOpen(false)}
        ariaLabel="Expense Form Inspector"
      >
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingExpense ? `Edit Expense (#${editingExpense.expenseId})` : 'Log Salon Operational Expense'}
                  </h3>
                  <p className="text-[11px] text-slate-400">Track supplies, commercial power, rent, and petty cash</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveExpense} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
              {/* Title */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Expense Title / Purpose *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Commercial 3-Phase Electric, L'Oréal Restock"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              {/* Category & Amount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Category *
                  </label>
                  <SalonSelect
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value as SalonExpenseCategory })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
                  >
                    {EXPENSE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </SalonSelect>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={formData.amount}
                    onChange={e => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="e.g. 18500"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Vendor & Bill Ref */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Paid To / Vendor Name
                  </label>
                  <input
                    type="text"
                    value={formData.paidTo}
                    onChange={e => setFormData({ ...formData, paidTo: e.target.value })}
                    placeholder="e.g. L'Oréal Distributor, MSEDCL"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Invoice / Receipt Ref #
                  </label>
                  <input
                    type="text"
                    value={formData.invoiceRefNumber}
                    onChange={e => setFormData({ ...formData, invoiceRefNumber: e.target.value })}
                    placeholder="e.g. LOR-DIST-7721"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Payment Method, Date & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Payment Mode
                  </label>
                  <SalonSelect
                    value={formData.paymentMethod}
                    onChange={e => setFormData({ ...formData, paymentMethod: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
                  >
                    <option value="upi">UPI / QR</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card Swipe</option>
                    <option value="petty_cash">Petty Cash</option>
                    <option value="cash">Cash</option>
                  </SalonSelect>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Expense Date
                  </label>
                  <input
                    type="date"
                    value={formData.expenseDate}
                    onChange={e => setFormData({ ...formData, expenseDate: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Payment Status
                  </label>
                  <SalonSelect
                    value={formData.status}
                    onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="cancelled">Cancelled</option>
                  </SalonSelect>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Notes / Audit Remarks
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Optional details, terms, vendor agreement notes..."
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 resize-none"
                />
              </div>
              </div>

              {/* Modal Actions */}
              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{editingExpense ? 'Update Expense' : 'Save Expense'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
      </SalonSplitInspector>
      </div>
    </div>
  );
};

export default SalonExpensesView;
