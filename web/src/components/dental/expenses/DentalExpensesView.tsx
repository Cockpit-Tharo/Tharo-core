'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalExpenseRecord } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  downloadCsvFile
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import { DentalActionMenu, DentalActionMenuItem } from '@/components/dental/shared/DentalActionPopover';
import { DentalKpiCard, DentalKpiStrip } from '@/components/dental/shared/DentalKpiStrip';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarIconButton,
  DentalToolbarPrimaryButton,
  DentalToolbarSearch,
  DentalViewMode,
  DentalViewModeToggle,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController,
} from '@/components/dental/shared/DentalToolbarPrimitives';
import { BulkCsvImporterModal } from '@/components/dental/migration/BulkCsvImporterModal';
import {
  Plus,
  CheckCircle2,
  X,
  Trash2,
  RefreshCw,
  AlertCircle,
  Edit2,
  Download,
  Upload,
  ExternalLink,
  Eye,
  PanelLeftClose,
} from 'lucide-react';

interface DentalExpensesViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
  showKpiWidgets?: boolean;
}

type ExpenseCategoryKey = DentalExpenseRecord['category'];
type ExpenseInspectorMode = 'view' | 'create' | 'edit' | null;

const EXPENSE_CATEGORIES: Array<'All' | ExpenseCategoryKey> = [
  'All',
  'lab_bills',
  'materials_stock',
  'equipment_maintenance',
  'rent_utilities',
  'staff_refreshments',
  'marketing',
  'other'
];

const CATEGORY_COLORS: Record<ExpenseCategoryKey, string> = {
  lab_bills: 'bg-teal-500',
  materials_stock: 'bg-indigo-500',
  equipment_maintenance: 'bg-amber-500',
  rent_utilities: 'bg-sky-500',
  staff_refreshments: 'bg-rose-500',
  marketing: 'bg-violet-500',
  other: 'bg-slate-400'
};

function formatLabel(value: string): string {
  if (value === 'All') return 'All Categories';
  if (value === 'upi') return 'UPI';
  return value
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatIsoDate(value?: string | Date): string {
  if (!value) return '';
  if (typeof value === 'string') return value.split('T')[0];
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

export const DentalExpensesView: React.FC<DentalExpensesViewProps> = ({
  branchId: propBranchId,
  showKpiWidgets = true
}) => {
  const { selectedBranchId, branches } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [expenses, setExpenses] = useState<DentalExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ExpenseCategoryKey>('All');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc' | 'title_asc'>('newest');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openSections, setOpenSections] = useState({
    category: true,
    month: true,
    sort: true
  });
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Inline notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Split Inspector & Delete State
  const [inspectorMode, setInspectorMode] = useState<ExpenseInspectorMode>(null);
  const [activeExpense, setActiveExpense] = useState<DentalExpenseRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmInspectorDelete, setConfirmInspectorDelete] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    category: 'materials_stock' as ExpenseCategoryKey,
    amount: 0,
    vendorName: '',
    date: new Date().toISOString().split('T')[0],
    paymentMode: 'upi' as DentalExpenseRecord['paymentMode'],
    invoiceRef: '',
    receiptUrl: '',
    isRecurring: false,
    notes: ''
  });

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient<{ expenses?: DentalExpenseRecord[] }>(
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
    apiClient<{ expenses?: DentalExpenseRecord[] }>(
      `/api/dental/expenses?branchId=${encodeURIComponent(activeBranchId)}`
    )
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

  const populateFormFromExpense = (exp: DentalExpenseRecord) => {
    setFormData({
      title: exp.title || '',
      category: exp.category || 'materials_stock',
      amount: Number(exp.amount || 0),
      vendorName: exp.vendorName || '',
      date: formatIsoDate(exp.date) || new Date().toISOString().split('T')[0],
      paymentMode: exp.paymentMode || 'upi',
      invoiceRef: exp.invoiceRef || '',
      receiptUrl: exp.receiptUrl || '',
      isRecurring: Boolean(exp.isRecurring),
      notes: exp.notes || ''
    });
  };

  const handleOpenCreate = () => {
    setActiveExpense(null);
    setConfirmInspectorDelete(false);
    setFormData({
      title: '',
      category: 'materials_stock',
      amount: 0,
      vendorName: '',
      date: new Date().toISOString().split('T')[0],
      paymentMode: 'upi',
      invoiceRef: '',
      receiptUrl: '',
      isRecurring: false,
      notes: ''
    });
    setInspectorMode('create');
  };

  const handleOpenView = (exp: DentalExpenseRecord) => {
    setActiveExpense(exp);
    setConfirmInspectorDelete(false);
    populateFormFromExpense(exp);
    setInspectorMode('view');
  };

  const handleOpenEdit = (exp: DentalExpenseRecord) => {
    setActiveExpense(exp);
    setConfirmInspectorDelete(false);
    populateFormFromExpense(exp);
    setInspectorMode('edit');
  };

  const closeInspector = () => {
    setInspectorMode(null);
    setActiveExpense(null);
    setConfirmInspectorDelete(false);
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
      const payload = {
        ...formData,
        title: formData.title.trim(),
        vendorName: formData.vendorName.trim() || undefined,
        invoiceRef: formData.invoiceRef.trim() || undefined,
        receiptUrl: formData.receiptUrl.trim() || undefined,
        notes: formData.notes.trim() || undefined,
        branchId: writeBranchId
      };

      if (inspectorMode === 'edit' && activeExpense?._id) {
        const res = await apiClient<{ expense?: DentalExpenseRecord }>(
          `/api/dental/expenses/${activeExpense._id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload)
          }
        );
        if (res?.expense) {
          setActiveExpense(res.expense);
        }
        setInspectorMode('view');
        showNotice('success', `Updated expense "${payload.title}"`);
      } else {
        await apiClient('/api/dental/expenses', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        closeInspector();
        showNotice('success', `Recorded expense "${payload.title}"`);
      }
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
      if (activeExpense?._id === exp._id) {
        closeInspector();
      }
      showNotice('success', `Deleted expense "${exp.title}"`);
      fetchExpenses();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete expense';
      showNotice('error', msg);
    }
  };

  // Filtered Lists
  const monthExpenses = useMemo(() => {
    if (!selectedMonth) return expenses;
    return expenses.filter(exp => formatIsoDate(exp.date).startsWith(selectedMonth));
  }, [expenses, selectedMonth]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = monthExpenses.filter(exp => {
      const matchesCat = selectedCategory === 'All' || exp.category === selectedCategory;
      const matchesSearch =
        !q ||
        exp.title.toLowerCase().includes(q) ||
        (exp.vendorName && exp.vendorName.toLowerCase().includes(q)) ||
        (exp.invoiceRef && exp.invoiceRef.toLowerCase().includes(q)) ||
        (exp.notes && exp.notes.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'amount_desc') return Number(b.amount || 0) - Number(a.amount || 0);
      if (sortBy === 'title_asc') return a.title.localeCompare(b.title);
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }, [monthExpenses, selectedCategory, searchQuery, sortBy]);

  const filterController = useDentalFilterController(
    'tharo_dental_expenses_rail_open',
    true,
    inspectorMode !== null
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorMode !== null,
    hasKpiRow: showKpiWidgets,
    extraTopOffset: 44
  });
  const { pagedItems: pagedExpenses, safePage: safeExpensesPage } = paginateDentalItems(
    filteredExpenses,
    currentPage,
    dynamicPageSize
  );
  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (selectedMonth !== '' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedMonth('');
    setSortBy('newest');
    setCurrentPage(1);
  };

  // Metrics & Category Breakdown (computed over active month scope)
  const totalSpend = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [monthExpenses]
  );
  const labBillsTotal = useMemo(
    () =>
      monthExpenses
        .filter(e => e.category === 'lab_bills')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [monthExpenses]
  );
  const materialsTotal = useMemo(
    () =>
      monthExpenses
        .filter(e => e.category === 'materials_stock')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [monthExpenses]
  );
  const maintenanceTotal = useMemo(
    () =>
      monthExpenses
        .filter(e => e.category === 'equipment_maintenance')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [monthExpenses]
  );

  const categoryBreakdown = useMemo(() => {
    const keys = EXPENSE_CATEGORIES.filter((c): c is ExpenseCategoryKey => c !== 'All');
    return keys
      .map(cat => {
        const amount = monthExpenses
          .filter(e => e.category === cat)
          .reduce((sum, e) => sum + Number(e.amount || 0), 0);
        const percentage = totalSpend > 0 ? (amount / totalSpend) * 100 : 0;
        return { category: cat, amount, percentage };
      })
      .filter(item => item.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [monthExpenses, totalSpend]);

  const handleExportCsv = () => {
    const suffix = selectedMonth || 'all';
    downloadCsvFile(
      `dental_expenses_${suffix}_${new Date().toISOString().split('T')[0]}.csv`,
      [
        'Title',
        'Category',
        'Date',
        'Amount',
        'Vendor',
        'Payment Mode',
        'Invoice Ref',
        'Receipt URL',
        'Recurring',
        'Notes'
      ],
      filteredExpenses.map(exp => [
        exp.title,
        formatLabel(exp.category),
        formatIsoDate(exp.date),
        exp.amount,
        exp.vendorName || '',
        formatLabel(exp.paymentMode),
        exp.invoiceRef || '',
        exp.receiptUrl || '',
        exp.isRecurring ? 'Yes' : 'No',
        exp.notes || ''
      ])
    );
    showNotice('success', `Exported ${filteredExpenses.length} expenses to CSV`);
  };

  const renderExpenseMenu = (exp: DentalExpenseRecord): DentalActionMenuItem[] => [
    {
      id: 'view-expense',
      label: 'View Details',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: () => handleOpenView(exp)
    },
    {
      id: 'edit-expense',
      label: 'Edit Expense',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: () => handleOpenEdit(exp)
    },
    {
      id: 'delete-expense',
      label: 'Delete Expense',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requireConfirm: true,
      confirmLabel: 'Confirm Delete',
      onClick: () => handleDeleteExpense(exp)
    }
  ];

  const inputClass = DENTAL_INPUT_CLASS;

  const renderExpenseFormBlocks = (): DentalPagedFormBlock[] => [
    {
      id: 'expense-purpose',
      content: (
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
      )
    },
    {
      id: 'expense-cat-amt',
      content: (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Category *
            </label>
            <DentalSelect
              value={formData.category}
              required
              onChange={val =>
                setFormData({
                  ...formData,
                  category: val as ExpenseCategoryKey
                })
              }
              ariaLabel="Expense category"
              searchable={false}
              className="w-full"
              options={EXPENSE_CATEGORIES.filter(c => c !== 'All').map(c => ({
                value: c,
                label: formatLabel(c)
              }))}
            />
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
      )
    },
    {
      id: 'expense-vendor-date',
      content: (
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
              Date of Payment *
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
      )
    },
    {
      id: 'expense-payment-ref',
      content: (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Payment Mode
            </label>
            <DentalSelect
              value={formData.paymentMode}
              onChange={val =>
                setFormData({
                  ...formData,
                  paymentMode: val as DentalExpenseRecord['paymentMode']
                })
              }
              ariaLabel="Payment mode"
              searchable={false}
              className="w-full"
              options={[
                { value: 'upi', label: 'UPI (GPay / PhonePe)' },
                { value: 'bank_transfer', label: 'Bank Transfer (NEFT / IMPS)' },
                { value: 'card', label: 'Credit / Debit Card' },
                { value: 'cash', label: 'Petty Cash' }
              ]}
            />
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
      )
    },
    {
      id: 'expense-receipt-url',
      content: (
        <div>
          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
            Receipt / Bill URL
          </label>
          <input
            type="url"
            value={formData.receiptUrl}
            onChange={e => setFormData({ ...formData, receiptUrl: e.target.value })}
            placeholder="https://... (optional cloud receipt or invoice PDF link)"
            className={inputClass}
          />
        </div>
      )
    },
    {
      id: 'expense-notes-recurring',
      content: (
        <div className="space-y-2.5">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Notes / Breakdown
            </label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={e => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Additional remarks or itemized expense breakdown"
              className={`${inputClass} resize-none`}
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={formData.isRecurring}
              onChange={e => setFormData({ ...formData, isRecurring: e.target.checked })}
              className={DENTAL_CHECKBOX_CLASS}
            />
            <span>Mark as monthly recurring expense</span>
          </label>
        </div>
      )
    }
  ];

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
            label={selectedMonth ? `Outflow (${selectedMonth})` : 'Total Outflow'}
            value={`₹${totalSpend.toLocaleString('en-IN')}`}
            subtext={`${monthExpenses.length} entries`}
            onClick={() => {
              setSelectedCategory('All');
              setCurrentPage(1);
            }}
            isActive={selectedCategory === 'All'}
          />
          <DentalKpiCard
            label="Dental Lab Dues"
            value={`₹${labBillsTotal.toLocaleString('en-IN')}`}
            valueClassName="text-teal-700 dark:text-teal-300"
            onClick={() => {
              setSelectedCategory(prev => (prev === 'lab_bills' ? 'All' : 'lab_bills'));
              setCurrentPage(1);
            }}
            isActive={selectedCategory === 'lab_bills'}
          />
          <DentalKpiCard
            label="Consumables and Stock"
            value={`₹${materialsTotal.toLocaleString('en-IN')}`}
            valueClassName="text-indigo-700 dark:text-indigo-300"
            onClick={() => {
              setSelectedCategory(prev => (prev === 'materials_stock' ? 'All' : 'materials_stock'));
              setCurrentPage(1);
            }}
            isActive={selectedCategory === 'materials_stock'}
          />
          <DentalKpiCard
            label="Equipment Maintenance"
            value={`₹${maintenanceTotal.toLocaleString('en-IN')}`}
            valueClassName="text-amber-600 dark:text-amber-400"
            onClick={() => {
              setSelectedCategory(prev =>
                prev === 'equipment_maintenance' ? 'All' : 'equipment_maintenance'
              );
              setCurrentPage(1);
            }}
            isActive={selectedCategory === 'equipment_maintenance'}
          />
        </DentalKpiStrip>

        {/* Category Breakdown Strip (collapses cleanly with Show/Hide Widgets) */}
        <AnimatePresence initial={false}>
          {showKpiWidgets && categoryBreakdown.length > 0 && (
            <motion.div
              key="expense-cat-breakdown"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0 overflow-hidden"
            >
              <div className="mb-3 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200">
                    Spend Breakdown by Category
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {monthExpenses.length} entries
                  </span>
                </div>

                <div className="h-2 w-full rounded-lg overflow-hidden bg-slate-100 dark:bg-[#24242B] flex">
                  {categoryBreakdown.map(item => (
                    <div
                      key={item.category}
                      style={{ width: `${Math.max(2, item.percentage)}%` }}
                      className={`${CATEGORY_COLORS[item.category]} transition-all`}
                      title={`${formatLabel(item.category)}: ₹${item.amount.toLocaleString('en-IN')} (${item.percentage.toFixed(1)}%)`}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                  {categoryBreakdown.map(item => (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(prev =>
                          prev === item.category ? 'All' : item.category
                        );
                        setCurrentPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 cursor-pointer transition ${
                        selectedCategory === item.category
                          ? 'font-bold text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-xs ${CATEGORY_COLORS[item.category]}`} />
                      <span>{formatLabel(item.category)}</span>
                      <span className="tabular-nums text-slate-400">
                        {item.percentage.toFixed(0)}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Split Workspace: Adaptive Left Filter Rail + Toolbar/List + Right Split Inspector */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Expense Filters"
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
                      onClick={filterController.toggleFilters}
                      title="Close Filters Sidebar"
                      aria-label="Close Filters Sidebar"
                      className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <DentalToolbarSearch
                  value={searchQuery}
                  onChange={val => {
                    setSearchQuery(val);
                    setCurrentPage(1);
                  }}
                  placeholder="Search vendor, ref, title..."
                  enableSlashShortcut={
                    filterController.isFilterVisible && filterController.mode !== 'mobile'
                  }
                  className="w-full"
                />
              </div>

              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <DentalFilterDisclosureSection
                  title="Category"
                  summary={selectedCategory !== 'All' ? formatLabel(selectedCategory) : undefined}
                  isOpen={openSections.category}
                  onToggle={() => setOpenSections(prev => ({ ...prev, category: !prev.category }))}
                >
                  <div className="space-y-0.5">
                    {EXPENSE_CATEGORIES.map(cat => {
                      const count =
                        cat === 'All'
                          ? monthExpenses.length
                          : monthExpenses.filter(e => e.category === cat).length;
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat);
                            setCurrentPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            active
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{formatLabel(cat)}</span>
                          <span className="text-[11px] tabular-nums opacity-70">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </DentalFilterDisclosureSection>

                <DentalFilterDisclosureSection
                  title="Month"
                  summary={selectedMonth || undefined}
                  isOpen={openSections.month}
                  onToggle={() => setOpenSections(prev => ({ ...prev, month: !prev.month }))}
                >
                  <div className="px-1 py-1 space-y-1.5">
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={e => {
                        setSelectedMonth(e.target.value);
                        setCurrentPage(1);
                      }}
                      aria-label="Filter expenses by month"
                      className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 tabular-nums focus:outline-none"
                    />
                    {selectedMonth && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMonth('');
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
                      : sortBy === 'title_asc'
                      ? 'Title A–Z'
                      : undefined
                  }
                  isOpen={openSections.sort}
                  onToggle={() => setOpenSections(prev => ({ ...prev, sort: !prev.sort }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'newest', label: 'Newest First' },
                        { value: 'amount_desc', label: 'Amount: High to Low' },
                        { value: 'title_asc', label: 'Title (A–Z)' }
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
            <DentalToolbarBar className="shrink-0 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                <DentalFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  compact={filterController.isToolbarCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFilterCount}
                />

                {!filterController.isInlineDocked && (
                  <DentalToolbarSearch
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search vendor, ref, title..."
                    compact={filterController.isToolbarCompact}
                    enableSlashShortcut={false}
                    className="w-32 @[520px]:w-44 @[760px]:w-52 min-w-[110px] max-w-full shrink"
                  />
                )}

                <span className="hidden @[720px]:inline text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                  {filteredExpenses.length}{' '}
                  {filteredExpenses.length === 1 ? 'expense' : 'expenses'}
                </span>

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
                  totalItems={filteredExpenses.length}
                  currentPage={safeExpensesPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarIconButton
                  icon={
                    <RefreshCw
                      className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                    />
                  }
                  label="Refresh"
                  title="Refresh Expenses"
                  onClick={fetchExpenses}
                />

                <DentalViewModeToggle
                  layoutId="dental-expenses-view-mode"
                  value={viewMode}
                  onChange={setViewMode}
                />

                <DentalActionMenu
                  ariaLabel="Expense CSV tools"
                  items={[
                    {
                      id: 'export-expenses-csv',
                      label: 'Export Expenses CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportCsv
                    },
                    {
                      id: 'import-expenses-csv',
                      label: 'Import Expenses CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true)
                    }
                  ]}
                />

                <DentalToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Record Expense"
                  mobileLabel="Add"
                  compact={filterController.isToolbarCompact || inspectorMode !== null}
                  onClick={handleOpenCreate}
                  isActive={inspectorMode === 'create'}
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
              ) : pagedExpenses.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No expense records found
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
                  {pagedExpenses.map(exp => {
                    const isInspecting = activeExpense?._id === exp._id;
                    return (
                      <div
                        key={exp._id}
                        onClick={() => handleOpenView(exp)}
                        className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 cursor-pointer transition ${
                          isInspecting
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-[#0f766e]/70 dark:border-teal-500/70 ring-1 ring-[#0f766e]/20'
                            : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                {exp.title}
                              </span>
                              {exp.isRecurring && (
                                <span className="text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                                  Recurring
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {exp.vendorName || 'General Clinic Overhead'} ·{' '}
                              {formatLabel(exp.category)}
                            </div>
                          </div>
                          <span className="tabular-nums font-bold text-sm text-slate-900 dark:text-white shrink-0">
                            ₹{exp.amount.toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1.5 border-t border-slate-100 dark:border-white/[0.06]"
                          onClick={e => e.stopPropagation()}
                        >
                          <span className="tabular-nums truncate">
                            {formatIsoDate(exp.date)} · {formatLabel(exp.paymentMode)}
                            {exp.invoiceRef ? ` · ${exp.invoiceRef}` : ''}
                          </span>
                          <DentalActionMenu
                            items={renderExpenseMenu(exp)}
                            ariaLabel={`Actions for ${exp.title}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Desktop Expenses Table */}
                  <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    <div className="overflow-x-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-[11px] font-semibold">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Expense and Vendor</th>
                            <th className="hidden @[800px]:table-cell py-3 px-4 font-semibold">
                              Category
                            </th>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">Date</th>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold text-right">
                              Amount
                            </th>
                            <th className="hidden @[880px]:table-cell py-3 px-4 font-semibold">
                              Payment Mode
                            </th>
                            <th className="hidden @[960px]:table-cell py-3 px-4 font-semibold">
                              Invoice Ref
                            </th>
                            <th className="py-3 px-3 @[760px]:px-4 text-right font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                          {pagedExpenses.map(exp => {
                            const isInspecting = activeExpense?._id === exp._id;
                            return (
                              <tr
                                key={exp._id}
                                onClick={() => handleOpenView(exp)}
                                className={`transition cursor-pointer ${
                                  isInspecting
                                    ? 'bg-teal-50/70 dark:bg-teal-950/30'
                                    : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                                }`}
                              >
                                <td className="py-3 px-4 max-w-[240px]">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2 min-w-0">
                                    <span className="truncate">{exp.title}</span>
                                    {exp.isRecurring && (
                                      <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                                        Recurring
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                                    <span>{exp.vendorName || 'General Clinic Overhead'}</span>
                                    <span className="@[800px]:hidden">
                                      {' '}
                                      · {formatLabel(exp.category)}
                                    </span>
                                    <span className="@[880px]:hidden">
                                      {' '}
                                      · {formatLabel(exp.paymentMode)}
                                    </span>
                                    {exp.invoiceRef && (
                                      <span className="@[960px]:hidden tabular-nums">
                                        {' '}
                                        · {exp.invoiceRef}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="hidden @[800px]:table-cell py-3 px-4 text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                                  {formatLabel(exp.category)}
                                </td>

                                <td className="py-3 px-3 @[760px]:px-4 tabular-nums text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                                  {new Date(exp.date).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}
                                </td>

                                <td className="py-3 px-3 @[760px]:px-4 text-right tabular-nums font-semibold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                                  ₹{exp.amount.toLocaleString('en-IN')}
                                </td>

                                <td className="hidden @[880px]:table-cell py-3 px-4 text-xs font-medium text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                                  {formatLabel(exp.paymentMode)}
                                </td>

                                <td className="hidden @[960px]:table-cell py-3 px-4 tabular-nums text-slate-500 dark:text-zinc-400 text-[11px] whitespace-nowrap">
                                  {exp.invoiceRef || 'Not recorded'}
                                </td>

                                <td
                                  className="py-3 px-3 @[760px]:px-4 text-right whitespace-nowrap"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center justify-end">
                                    <DentalActionMenu
                                      items={renderExpenseMenu(exp)}
                                      ariaLabel={`Actions for ${exp.title}`}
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

                  {/* Mobile Expenses Cards */}
                  <div className="@[560px]:hidden space-y-2.5">
                    {pagedExpenses.map(exp => {
                      const isInspecting = activeExpense?._id === exp._id;
                      return (
                        <div
                          key={exp._id}
                          onClick={() => handleOpenView(exp)}
                          className={`p-3.5 rounded-2xl border space-y-1.5 cursor-pointer transition ${
                            isInspecting
                              ? 'bg-teal-50/70 dark:bg-teal-950/30 border-slate-300 dark:border-white/20'
                              : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                  {exp.title}
                                </span>
                                {exp.isRecurring && (
                                  <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                                    Recurring
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                                {exp.vendorName || 'General Overhead'} · {formatLabel(exp.category)}
                              </div>
                            </div>
                            <span className="tabular-nums font-bold text-xs text-slate-900 dark:text-white shrink-0">
                              ₹{exp.amount.toLocaleString('en-IN')}
                            </span>
                          </div>

                          <div
                            className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1"
                            onClick={e => e.stopPropagation()}
                          >
                            <span className="tabular-nums truncate">
                              {formatIsoDate(exp.date)} · {formatLabel(exp.paymentMode)}
                              {exp.invoiceRef ? ` · ${exp.invoiceRef}` : ''}
                            </span>
                            <DentalActionMenu
                              items={renderExpenseMenu(exp)}
                              ariaLabel={`Actions for ${exp.title}`}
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

          {/* Right Split Inspector: View / Paged Create & Edit Expense */}
          <DentalSplitInspector
            isOpen={inspectorMode !== null}
            onClose={closeInspector}
            flushBody={inspectorMode === 'create' || inspectorMode === 'edit'}
            heightClassName="h-full max-h-full"
            title={
              inspectorMode === 'create'
                ? 'Record Clinic Expense'
                : inspectorMode === 'edit'
                ? 'Edit Clinic Expense'
                : activeExpense?.title || 'Expense Details'
            }
            subtitle={
              inspectorMode === 'create'
                ? 'Log lab bills, maintenance charges, and consumable invoices'
                : activeExpense
                ? `${formatLabel(activeExpense.category)} · ${formatIsoDate(activeExpense.date)}`
                : undefined
            }
            panelKey={`${inspectorMode || 'none'}-${activeExpense?._id || 'new'}`}
          >
            {inspectorMode === 'view' && activeExpense && (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#121216] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Amount</span>
                    <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      ₹{activeExpense.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Category</span>
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">
                      {formatLabel(activeExpense.category)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Vendor / Payee</span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      {activeExpense.vendorName || 'General Clinic Overhead'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Payment Mode</span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      {formatLabel(activeExpense.paymentMode)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Invoice Ref</span>
                    <span className="tabular-nums font-medium text-slate-800 dark:text-zinc-200">
                      {activeExpense.invoiceRef || 'Not recorded'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Schedule</span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      {activeExpense.isRecurring ? 'Monthly Recurring' : 'One-time Expense'}
                    </span>
                  </div>
                </div>

                {activeExpense.receiptUrl && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      Receipt / Document Link
                    </div>
                    <a
                      href={activeExpense.receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-teal-600 dark:text-teal-400 font-medium hover:underline inline-flex items-center gap-1 break-all"
                    >
                      <span>{activeExpense.receiptUrl}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Notes and Breakdown
                  </div>
                  <p className="text-slate-700 dark:text-zinc-300 whitespace-pre-line">
                    {activeExpense.notes || 'No breakdown notes recorded'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {confirmInspectorDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(activeExpense)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmInspectorDelete(false)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmInspectorDelete(true)}
                      className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(activeExpense)}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Expense</span>
                  </button>
                </div>
              </div>
            )}

            {(inspectorMode === 'create' || inspectorMode === 'edit') && (
              <DentalPagedForm
                blocks={renderExpenseFormBlocks()}
                resetKey={`expense-${inspectorMode}-${activeExpense?._id || 'new'}`}
                onSubmit={handleSubmit}
                onCancel={() =>
                  inspectorMode === 'edit' && activeExpense
                    ? setInspectorMode('view')
                    : closeInspector()
                }
                submitLabel={inspectorMode === 'edit' ? 'Update Expense' : 'Save Expense'}
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}
          </DentalSplitInspector>
        </div>

        <BulkCsvImporterModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="expenses"
          branchId={activeBranchId}
          onImported={fetchExpenses}
        />
      </div>
    </MotionConfig>
  );
};

export default DentalExpensesView;
