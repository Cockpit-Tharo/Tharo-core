'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroSmoothSparkline,
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonConfirmDialog } from '../shared/SalonConfirmPopover';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
} from '../shared/SalonSemanticAtlas';
import {
  Receipt,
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
  Tag,
  Calendar,
  Layers,
  ArrowUpDown,
  Sparkles,
  ShieldCheck,
  Check,
  PanelLeftClose,
  List,
  LayoutGrid,
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonExpense, SalonExpenseCategory, SalonExpenseStats } from '@/types/salon';
import { apiClient } from '@/lib/api';

interface SalonExpensesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
  showKpiWidgets?: boolean;
}

const CATEGORY_COLORS: Record<SalonExpenseCategory, { bg: string; text: string; border: string; dot: string }> = {
  'Rent & Lease': {
    bg: 'bg-indigo-50 dark:bg-white/[0.05]',
    text: 'text-indigo-700 dark:text-zinc-300',
    border: 'border-indigo-200/80 dark:border-white/[0.1]',
    dot: 'bg-indigo-500 dark:bg-indigo-400/80'
  },
  'Utilities & Electricity': {
    bg: 'bg-amber-50 dark:bg-white/[0.05]',
    text: 'text-amber-700 dark:text-zinc-300',
    border: 'border-amber-200/80 dark:border-white/[0.1]',
    dot: 'bg-amber-500 dark:bg-amber-400/80'
  },
  'Salon Supplies & Products': {
    bg: 'bg-teal-50 dark:bg-white/[0.05]',
    text: 'text-teal-700 dark:text-zinc-300',
    border: 'border-teal-200/80 dark:border-white/[0.1]',
    dot: 'bg-teal-500 dark:bg-teal-400/80'
  },
  'Staff Advance & Petty Cash': {
    bg: 'bg-emerald-50 dark:bg-white/[0.05]',
    text: 'text-emerald-700 dark:text-zinc-300',
    border: 'border-emerald-200/80 dark:border-white/[0.1]',
    dot: 'bg-emerald-500 dark:bg-emerald-400/80'
  },
  'Staff Payroll & Commissions': {
    bg: 'bg-teal-50 dark:bg-white/[0.05]',
    text: 'text-teal-700 dark:text-zinc-300',
    border: 'border-teal-200/80 dark:border-white/[0.1]',
    dot: 'bg-teal-600 dark:bg-teal-400/80'
  },
  'Marketing & Ads': {
    bg: 'bg-rose-50 dark:bg-white/[0.05]',
    text: 'text-rose-700 dark:text-zinc-300',
    border: 'border-rose-200/80 dark:border-white/[0.1]',
    dot: 'bg-rose-500 dark:bg-rose-400/80'
  },
  'Maintenance & Repairs': {
    bg: 'bg-orange-50 dark:bg-white/[0.05]',
    text: 'text-orange-700 dark:text-zinc-300',
    border: 'border-orange-200/80 dark:border-white/[0.1]',
    dot: 'bg-orange-500 dark:bg-orange-400/80'
  },
  'Laundry & Towel Service': {
    bg: 'bg-cyan-50 dark:bg-white/[0.05]',
    text: 'text-cyan-700 dark:text-zinc-300',
    border: 'border-cyan-200/80 dark:border-white/[0.1]',
    dot: 'bg-cyan-500 dark:bg-cyan-400/80'
  },
  'Miscellaneous': {
    bg: 'bg-slate-50 dark:bg-white/[0.05]',
    text: 'text-slate-700 dark:text-zinc-300',
    border: 'border-slate-200/80 dark:border-white/[0.1]',
    dot: 'bg-slate-500 dark:bg-zinc-400'
  }
};

const PAYMENT_METHOD_LABELS: Record<string, { label: string; badge: string }> = {
  bank_transfer: { label: 'Bank Transfer', badge: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]' },
  upi: { label: 'UPI / QR', badge: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]' },
  card: { label: 'Card Swipe', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]' },
  petty_cash: { label: 'Petty Cash', badge: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]' },
  cash: { label: 'Cash', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]' }
};

const EXPENSE_CATEGORIES: SalonExpenseCategory[] = [
  'Rent & Lease',
  'Utilities & Electricity',
  'Salon Supplies & Products',
  'Staff Advance & Petty Cash',
  'Staff Payroll & Commissions',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Laundry & Towel Service',
  'Miscellaneous'
];

const EXPENSES_LEFT_RAIL_STORAGE_KEY = 'salon_expenses_left_rail_open';

export const SalonExpensesView: React.FC<SalonExpensesViewProps> = ({
  tenant,
  isDarkMode,
  onBack,
  showKpiWidgets = true,
}) => {
  // State
  const [expenses, setExpenses] = useState<SalonExpense[]>([]);
  const [stats, setStats] = useState<SalonExpenseStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const effectiveSearchQuery = searchQuery === '' ? '' : debouncedSearchQuery;
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('all');
  const [expenseSort, setExpenseSort] = useState<'date_desc' | 'amount_desc' | 'amount_asc' | 'title_asc'>('date_desc');
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'specific' | 'range' | 'fy'>('all');
  const [specificDateIso, setSpecificDateIso] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [rangeStartIso, setRangeStartIso] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [rangeEndIso, setRangeEndIso] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [selectedFyStartYear, setSelectedFyStartYear] = useState<number>(() => {
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  });
  const [selectedFyQuarter, setSelectedFyQuarter] = useState<'full' | 'Q1' | 'Q2' | 'Q3' | 'Q4'>('full');
  const [openFilterSections, setOpenFilterSections] = useState({
    datePeriod: true,
    status: false,
    category: false,
    payment: false,
    sort: true,
  });

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<SalonExpense | null>(null);

  const [highlightedExpenseId, triggerExpensePulse] = useSalonAtlasReturnPulse();
  const expensesCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    EXPENSES_LEFT_RAIL_STORAGE_KEY,
    true,
    isModalOpen
  );
  useSalonGridZoomGesture({
    containerRef: expensesCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isModalOpen,
    hasKpiRow: showKpiWidgets,
    extraTopOffset: 54,
    tableRowHeight: 60,
    gridCardHeight: 136,
    mobileCardHeight: 110,
    maxGridCols: 4,
    containerRef: expensesCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });

  const handleCloseExpenseDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };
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

  const currentFyBaseYear = useMemo(() => {
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  }, []);

  const financialYearOptions = useMemo(() => {
    return [0, 1, 2, 3].map((offset) => {
      const startYr = currentFyBaseYear - offset;
      const endYrShort = String((startYr + 1) % 100).padStart(2, '0');
      return {
        startYear: startYr,
        label: `FY ${startYr}–${endYrShort}`,
        isCurrent: offset === 0,
      };
    });
  }, [currentFyBaseYear]);

  const toLocalIsoDateString = useCallback((raw?: string | Date | null): string | null => {
    if (!raw) return null;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      return raw.trim();
    }
    const parsed = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }, []);

  const resolveFyDateWindow = useCallback(
    (fyStartYear: number, quarter: 'full' | 'Q1' | 'Q2' | 'Q3' | 'Q4'): { startIso: string; endIso: string; label: string } => {
      const endYear = fyStartYear + 1;
      const fyShort = `FY ${fyStartYear}–${String(endYear % 100).padStart(2, '0')}`;
      if (quarter === 'Q1') {
        return { startIso: `${fyStartYear}-04-01`, endIso: `${fyStartYear}-06-30`, label: `${fyShort} · Q1` };
      }
      if (quarter === 'Q2') {
        return { startIso: `${fyStartYear}-07-01`, endIso: `${fyStartYear}-09-30`, label: `${fyShort} · Q2` };
      }
      if (quarter === 'Q3') {
        return { startIso: `${fyStartYear}-10-01`, endIso: `${fyStartYear}-12-31`, label: `${fyShort} · Q3` };
      }
      if (quarter === 'Q4') {
        return { startIso: `${endYear}-01-01`, endIso: `${endYear}-03-31`, label: `${fyShort} · Q4` };
      }
      return { startIso: `${fyStartYear}-04-01`, endIso: `${endYear}-03-31`, label: fyShort };
    },
    []
  );

  const activeDateWindow = useMemo((): { startIso: string; endIso: string; summaryLabel: string } | null => {
    if (dateFilterMode === 'all') return null;
    if (dateFilterMode === 'specific') {
      const target = specificDateIso || toLocalIsoDateString(new Date()) || '';
      const parsed = target ? new Date(`${target}T00:00:00`) : null;
      const pretty =
        parsed && !Number.isNaN(parsed.getTime())
          ? parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : target;
      return { startIso: target, endIso: target, summaryLabel: pretty };
    }
    if (dateFilterMode === 'range') {
      const a = rangeStartIso || rangeEndIso;
      const b = rangeEndIso || rangeStartIso;
      const startIso = a <= b ? a : b;
      const endIso = a <= b ? b : a;
      const fmtShort = (iso: string) => {
        const d = new Date(`${iso}T00:00:00`);
        return Number.isNaN(d.getTime())
          ? iso
          : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      };
      return {
        startIso,
        endIso,
        summaryLabel: startIso === endIso ? fmtShort(startIso) : `${fmtShort(startIso)} – ${fmtShort(endIso)}`,
      };
    }
    const fyWin = resolveFyDateWindow(selectedFyStartYear, selectedFyQuarter);
    return {
      startIso: fyWin.startIso,
      endIso: fyWin.endIso,
      summaryLabel: fyWin.label,
    };
  }, [
    dateFilterMode,
    specificDateIso,
    rangeStartIso,
    rangeEndIso,
    selectedFyStartYear,
    selectedFyQuarter,
    resolveFyDateWindow,
    toLocalIsoDateString,
  ]);

  const matchesExpenseDateWindow = useCallback(
    (exp: SalonExpense, windowBounds: { startIso: string; endIso: string } | null): boolean => {
      if (!windowBounds || !windowBounds.startIso || !windowBounds.endIso) return true;
      const expIso = toLocalIsoDateString(exp.expenseDate || exp.createdAt);
      if (!expIso) return false;
      return expIso >= windowBounds.startIso && expIso <= windowBounds.endIso;
    },
    [toLocalIsoDateString]
  );

  // Filtered & Sorted List
  const filteredExpenses = useMemo(() => {
    const list = expenses.filter(exp => {
      // Search
      if (effectiveSearchQuery.trim()) {
        const q = effectiveSearchQuery.toLowerCase();
        const matchesTitle = exp.title.toLowerCase().includes(q);
        const matchesId = exp.expenseId.toLowerCase().includes(q);
        const matchesVendor = (exp.paidTo || '').toLowerCase().includes(q);
        const matchesRef = (exp.invoiceRefNumber || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesId && !matchesVendor && !matchesRef) return false;
      }

      // Date & Financial Year
      if (activeDateWindow && !matchesExpenseDateWindow(exp, activeDateWindow)) {
        return false;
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

    const sorted = [...list];
    if (expenseSort === 'amount_desc') {
      sorted.sort((a, b) => (b.amount || 0) - (a.amount || 0));
    } else if (expenseSort === 'amount_asc') {
      sorted.sort((a, b) => (a.amount || 0) - (b.amount || 0));
    } else if (expenseSort === 'title_asc') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.expenseDate || b.createdAt || 0).getTime() -
          new Date(a.expenseDate || a.createdAt || 0).getTime()
      );
    }
    return sorted;
  }, [
    expenses,
    effectiveSearchQuery,
    activeDateWindow,
    matchesExpenseDateWindow,
    selectedCategory,
    selectedStatus,
    selectedPaymentMethod,
    expenseSort,
  ]);

  const expenseFacetCounts = useMemo(() => {
    const categories: Record<string, number> = { all: expenses.length };
    const statuses: Record<string, number> = { all: expenses.length, paid: 0, pending: 0, cancelled: 0 };
    const payments: Record<string, number> = {
      all: expenses.length,
      upi: 0,
      bank_transfer: 0,
      card: 0,
      petty_cash: 0,
      cash: 0,
    };
    expenses.forEach(exp => {
      categories[exp.category] = (categories[exp.category] || 0) + 1;
      statuses[exp.status] = (statuses[exp.status] || 0) + 1;
      payments[exp.paymentMethod] = (payments[exp.paymentMethod] || 0) + 1;
    });
    return { categories, statuses, payments };
  }, [expenses]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, selectedStatus, selectedPaymentMethod, expenseSort, activeDateWindow]);

  useSalonAnchorPage({
    items: filteredExpenses,
    getItemId: (e) => e._id,
    activeId: highlightedExpenseId || (isModalOpen ? editingExpense?._id : null),
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  const { pagedItems: paginatedExpenses } = useMemo(
    () => paginateSalonItems(filteredExpenses, currentPage, dynamicPageSize),
    [filteredExpenses, currentPage, dynamicPageSize]
  );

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

  const [deleteTargetExpense, setDeleteTargetExpense] = useState<{
    expense: SalonExpense;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingExpense, setIsDeletingExpense] = useState<boolean>(false);

  // Delete Expense (inline Tahoe confirmation)
  const handleDeleteExpense = (expense: SalonExpense, e?: React.MouseEvent<HTMLElement>) => {
    setDeleteTargetExpense({ expense, anchorEl: e?.currentTarget ?? null });
  };

  const confirmDeleteExpense = async () => {
    if (!deleteTargetExpense) return;
    const targetExpense = deleteTargetExpense.expense;
    setIsDeletingExpense(true);
    try {
      const res = await apiClient<{ success: boolean; message: string }>(
        `/api/salon/expenses/${targetExpense._id}`,
        { method: 'DELETE' }
      );
      if (res && res.success) {
        showToast(`Expense #${targetExpense.expenseId} removed.`);
        setExpenses(prev => prev.filter(e => e._id !== targetExpense._id));
        setDeleteTargetExpense(null);
        fetchData();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to delete expense.');
    } finally {
      setIsDeletingExpense(false);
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

  const activeExpenseFilterCount =
    (dateFilterMode !== 'all' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (selectedPaymentMethod !== 'all' ? 1 : 0);

  const handleResetExpenseFilters = () => {
    setDateFilterMode('all');
    setSelectedFyQuarter('full');
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedPaymentMethod('all');
    setExpenseSort('date_desc');
    setSearchQuery('');
  };

  const expensePulse = useMemo(() => {
    const fixedCategories = new Set([
      'Rent & Lease',
      'Utilities & Electricity',
      'Staff Payroll & Commissions',
    ]);
    let fixedTotal = 0;
    let variableBackbar = 0;
    let otherOps = 0;
    expenses.forEach((e) => {
      if (e.status === 'cancelled') return;
      const amt = Number(e.amount || 0);
      if (e.category === 'Salon Supplies & Products') variableBackbar += amt;
      else if (fixedCategories.has(e.category)) fixedTotal += amt;
      else otherOps += amt;
    });
    const totalAll = Math.max(fixedTotal + variableBackbar + otherOps, stats?.totalExpenses || 1);
    const fixedPct = Math.round((fixedTotal / totalAll) * 100);
    const backbarPct = Math.round((variableBackbar / totalAll) * 100);
    const otherPct = Math.max(0, 100 - fixedPct - backbarPct);
    const topCatSharePct = stats?.totalExpenses
      ? Math.round(((stats.topCategoryAmount || 0) / stats.totalExpenses) * 100)
      : 0;
    const paidSharePct = stats?.totalExpenses
      ? Math.max(0, Math.min(100, Math.round(((stats.totalExpenses - (stats.pendingExpenses || 0)) / stats.totalExpenses) * 100)))
      : 100;
    const recentOutflows = expenses
      .filter((e) => e.status !== 'cancelled')
      .slice(0, 6)
      .reverse()
      .map((e) => Number(e.amount || 0));
    const outflowTrend =
      recentOutflows.length >= 2
        ? recentOutflows
        : [fixedTotal, variableBackbar, otherOps];
    return { fixedTotal, variableBackbar, otherOps, fixedPct, backbarPct, otherPct, topCatSharePct, paidSharePct, outflowTrend };
  }, [expenses, stats]);

  return (
    <div className="space-y-3 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container animate-in fade-in duration-200">
      <SalonConfirmDialog
        open={Boolean(deleteTargetExpense)}
        title="Delete Expense Record"
        description={`Are you sure you want to delete ${deleteTargetExpense?.expense.expenseId || ''} ("${deleteTargetExpense?.expense.title || ''}")?`}
        confirmLabel="Delete"
        isBusy={isDeletingExpense}
        anchorEl={deleteTargetExpense?.anchorEl ?? null}
        onConfirm={confirmDeleteExpense}
        onCancel={() => setDeleteTargetExpense(null)}
      />
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-[max(1.25rem,env(safe-area-inset-top))] right-4 left-4 sm:left-auto sm:right-5 sm:w-auto max-w-sm z-50 bg-teal-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          <span className="min-w-0 break-words">{toastMessage}</span>
        </div>
      )}

      {/* ── EXPENSE BURN & PAYABLES BENTO KPI STRIP ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Month Outflow & Burn"
          value={`₹${(stats?.monthlyTotal || 0).toLocaleString('en-IN')}`}
          tone="coral"
          badge={`${stats?.totalCount || 0} bills`}
          subtext={`All-time ₹${(stats?.totalExpenses || 0).toLocaleString('en-IN')} · Reset view`}
          tooltip={`This month outflow: ₹${(stats?.monthlyTotal || 0).toLocaleString('en-IN')} · All-time recorded: ₹${(stats?.totalExpenses || 0).toLocaleString('en-IN')} across ${stats?.totalCount || 0} bills`}
          microVisual={<MicroSmoothSparkline values={expensePulse.outflowTrend} tone="coral" />}
          onClick={() => {
            handleResetExpenseFilters();
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="Fixed vs Backbar Burn"
          value={`${expensePulse.backbarPct}% Backbar`}
          tone="purple"
          badge={`${expensePulse.fixedPct}% fixed`}
          subtext={`Supplies ₹${expensePulse.variableBackbar.toLocaleString('en-IN')} · Fixed ₹${expensePulse.fixedTotal.toLocaleString('en-IN')}`}
          tooltip={`Fixed overheads (Rent/Utilities/Payroll): ₹${expensePulse.fixedTotal.toLocaleString('en-IN')} (${expensePulse.fixedPct}%) · Variable backbar supplies: ₹${expensePulse.variableBackbar.toLocaleString('en-IN')} (${expensePulse.backbarPct}%)`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: expensePulse.fixedPct, tone: 'purple', label: 'Fixed' },
                { pct: expensePulse.backbarPct, tone: 'coral', label: 'Backbar' },
                { pct: expensePulse.otherPct, tone: 'slate', label: 'Other' },
              ]}
            />
          }
          onClick={() => {
            setSelectedCategory((prev) =>
              prev === 'Salon Supplies & Products' ? 'all' : 'Salon Supplies & Products'
            );
            setCurrentPage(1);
          }}
          isActive={selectedCategory === 'Salon Supplies & Products'}
        />
        <SalonKpiCard
          label="Unpaid Vendor Payables"
          value={`₹${(stats?.pendingExpenses || 0).toLocaleString('en-IN')}`}
          tone={(stats?.pendingCount || 0) > 0 ? 'coral' : 'teal'}
          badge={(stats?.pendingCount || 0) > 0 ? `${stats?.pendingCount} due` : 'All settled'}
          subtext="Pending vendor clearance · Tap to filter"
          tooltip={`Unpaid payables: ₹${(stats?.pendingExpenses || 0).toLocaleString('en-IN')} (${stats?.pendingCount || 0} bills) · Settled share: ${expensePulse.paidSharePct}%`}
          microVisual={
            <MicroGradientRing
              pct={expensePulse.paidSharePct}
              tone={(stats?.pendingCount || 0) > 0 ? 'coral' : 'teal'}
            />
          }
          onClick={() => {
            setSelectedStatus((prev) => (prev === 'pending' ? 'all' : 'pending'));
            setCurrentPage(1);
          }}
          isActive={selectedStatus === 'pending'}
        />
        <SalonKpiCard
          label="Top Cost Driver & Petty"
          value={stats?.topCategory || 'Rent & Lease'}
          tone="amber"
          badge={`${expensePulse.topCatSharePct}% share`}
          subtext={`₹${(stats?.topCategoryAmount || 0).toLocaleString('en-IN')} · Petty cash ₹${(stats?.pettyCashSpent || 0).toLocaleString('en-IN')}`}
          tooltip={`Top category: ${stats?.topCategory || 'Rent & Lease'} (₹${(stats?.topCategoryAmount || 0).toLocaleString('en-IN')}) · Petty cash drawer spend: ₹${(stats?.pettyCashSpent || 0).toLocaleString('en-IN')}`}
          microVisual={
            <MicroCapsuleBars
              values={[
                stats?.topCategoryAmount || 0,
                expensePulse.variableBackbar,
                stats?.pettyCashSpent || 0,
              ]}
              labels={[stats?.topCategory || 'Top', 'Backbar', 'Petty']}
              tone="amber"
            />
          }
          onClick={() => {
            const topCat = stats?.topCategory || 'Rent & Lease';
            setSelectedCategory((prev) => (prev === topCat ? 'all' : topCat));
            setCurrentPage(1);
          }}
          isActive={selectedCategory === (stats?.topCategory || 'Rent & Lease')}
        />
      </SalonKpiStrip>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + MAIN EXPENSE LEDGER ── */}
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          ariaLabel="Expense Filters and Operations"
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeExpenseFilterCount > 0 || expenseSort !== 'date_desc' || searchQuery.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetExpenseFilters}
                            className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        {filterController.mode !== 'overlay' && (
                          <button
                            type="button"
                            onClick={handleCloseExpenseDrawer}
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
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Disclosure Sections */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonAtlasFilterSection
                      layoutId="salon-expenses-atlas"
                      domainLabel="Category"
                      hasDateValues
                      isVisible={viewMode === 'atlas'}
                    />

                    <SalonFilterDisclosureSection
                      title="Category"
                      summary={!openFilterSections.category && selectedCategory !== 'all' ? selectedCategory : undefined}
                      isOpen={openFilterSections.category}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, category: !prev.category }))}
                    >
                      <div className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('all')}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            selectedCategory === 'all'
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">All Categories</span>
                          <span className="text-[11px] tabular-nums opacity-70">{expenseFacetCounts.categories.all}</span>
                        </button>
                        {EXPENSE_CATEGORIES.map(cat => {
                          const active = selectedCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setSelectedCategory(cat)}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{cat}</span>
                              <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                                {expenseFacetCounts.categories[cat] || 0}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    <SalonFilterDisclosureSection
                      title="Status"
                      summary={!openFilterSections.status && selectedStatus !== 'all' ? selectedStatus : undefined}
                      isOpen={openFilterSections.status}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          { value: 'all', label: 'All Statuses', count: expenseFacetCounts.statuses.all },
                          { value: 'paid', label: 'Paid', count: expenseFacetCounts.statuses.paid },
                          { value: 'pending', label: 'Pending', count: expenseFacetCounts.statuses.pending },
                          { value: 'cancelled', label: 'Cancelled', count: expenseFacetCounts.statuses.cancelled },
                        ].map(item => {
                          const active = selectedStatus === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setSelectedStatus(item.value)}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[11px] tabular-nums opacity-70">{item.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    <SalonFilterDisclosureSection
                      title="Payment Mode"
                      summary={!openFilterSections.payment && selectedPaymentMethod !== 'all' ? (PAYMENT_METHOD_LABELS[selectedPaymentMethod]?.label || selectedPaymentMethod) : undefined}
                      isOpen={openFilterSections.payment}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, payment: !prev.payment }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          { value: 'all', label: 'All Payment Modes', count: expenseFacetCounts.payments.all },
                          { value: 'upi', label: 'UPI / QR', count: expenseFacetCounts.payments.upi },
                          { value: 'bank_transfer', label: 'Bank Transfer', count: expenseFacetCounts.payments.bank_transfer },
                          { value: 'card', label: 'Card Swipe', count: expenseFacetCounts.payments.card },
                          { value: 'petty_cash', label: 'Petty Cash', count: expenseFacetCounts.payments.petty_cash },
                          { value: 'cash', label: 'Cash', count: expenseFacetCounts.payments.cash },
                        ].map(item => {
                          const active = selectedPaymentMethod === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setSelectedPaymentMethod(item.value)}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[11px] tabular-nums opacity-70">{item.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    <SalonFilterDisclosureSection
                      title="Date & Financial Year"
                      summary={activeDateWindow ? activeDateWindow.summaryLabel : 'All Dates'}
                      isOpen={openFilterSections.datePeriod}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, datePeriod: !prev.datePeriod }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          {
                            id: 'all' as const,
                            label: 'All Dates',
                            count: expenses.length,
                          },
                          {
                            id: 'specific' as const,
                            label: 'Specific Date',
                            count: expenses.filter(exp =>
                              matchesExpenseDateWindow(exp, {
                                startIso: specificDateIso,
                                endIso: specificDateIso,
                              })
                            ).length,
                          },
                          {
                            id: 'range' as const,
                            label: 'Date Range',
                            count: expenses.filter(exp => {
                              const s = rangeStartIso <= rangeEndIso ? rangeStartIso : rangeEndIso;
                              const e = rangeStartIso <= rangeEndIso ? rangeEndIso : rangeStartIso;
                              return matchesExpenseDateWindow(exp, { startIso: s, endIso: e });
                            }).length,
                          },
                          {
                            id: 'fy' as const,
                            label: 'Financial Year',
                            count: expenses.filter(exp => {
                              const fyWin = resolveFyDateWindow(selectedFyStartYear, selectedFyQuarter);
                              return matchesExpenseDateWindow(exp, fyWin);
                            }).length,
                          },
                        ].map(opt => {
                          const active = dateFilterMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setDateFilterMode(opt.id);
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

                        {dateFilterMode === 'specific' && (
                          <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                            <div className="grid grid-cols-2 gap-1">
                              {[
                                {
                                  label: 'Today',
                                  getIso: () => toLocalIsoDateString(new Date()) || specificDateIso,
                                },
                                {
                                  label: 'Yesterday',
                                  getIso: () => {
                                    const d = new Date();
                                    d.setDate(d.getDate() - 1);
                                    return toLocalIsoDateString(d) || specificDateIso;
                                  },
                                },
                              ].map(preset => {
                                const targetIso = preset.getIso();
                                const isSelected = specificDateIso === targetIso;
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                      setSpecificDateIso(targetIso);
                                      setCurrentPage(1);
                                    }}
                                    className={`h-7 px-2 rounded-lg text-[11.5px] font-medium transition cursor-pointer ${
                                      isSelected
                                        ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="space-y-1">
                              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                Select Date
                              </span>
                              <SalonDatePicker
                                value={specificDateIso}
                                onValueChange={val => {
                                  if (val) {
                                    setSpecificDateIso(val);
                                    setCurrentPage(1);
                                  }
                                }}
                                aria-label="Filter specific expense date"
                                className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                              />
                            </div>
                          </div>
                        )}

                        {dateFilterMode === 'range' && (
                          <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                            <div className="grid grid-cols-3 gap-1">
                              {[
                                { label: '7 Days', days: 7 },
                                { label: '30 Days', days: 30 },
                                { label: '90 Days', days: 90 },
                              ].map(preset => {
                                const endIso = toLocalIsoDateString(new Date()) || rangeEndIso;
                                const startD = new Date();
                                startD.setDate(startD.getDate() - (preset.days - 1));
                                const startIso = toLocalIsoDateString(startD) || rangeStartIso;
                                const isSelected = rangeStartIso === startIso && rangeEndIso === endIso;
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                      setRangeStartIso(startIso);
                                      setRangeEndIso(endIso);
                                      setCurrentPage(1);
                                    }}
                                    className={`h-7 px-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                                      isSelected
                                        ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="space-y-1.5">
                              <div className="space-y-1">
                                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                  From Date
                                </span>
                                <SalonDatePicker
                                  value={rangeStartIso}
                                  max={rangeEndIso || undefined}
                                  onValueChange={val => {
                                    if (val) {
                                      setRangeStartIso(val);
                                      if (rangeEndIso && val > rangeEndIso) {
                                        setRangeEndIso(val);
                                      }
                                      setCurrentPage(1);
                                    }
                                  }}
                                  aria-label="Filter expense range start date"
                                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                  To Date
                                </span>
                                <SalonDatePicker
                                  value={rangeEndIso}
                                  min={rangeStartIso || undefined}
                                  onValueChange={val => {
                                    if (val) {
                                      setRangeEndIso(val);
                                      if (rangeStartIso && val < rangeStartIso) {
                                        setRangeStartIso(val);
                                      }
                                      setCurrentPage(1);
                                    }
                                  }}
                                  aria-label="Filter expense range end date"
                                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {dateFilterMode === 'fy' && (
                          <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                            <div className="space-y-1">
                              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                Fiscal Year (Apr – Mar)
                              </span>
                              <div className="space-y-1">
                                {financialYearOptions.map(fy => {
                                  const isSelected = selectedFyStartYear === fy.startYear;
                                  const fyWin = resolveFyDateWindow(fy.startYear, selectedFyQuarter);
                                  const fyCount = expenses.filter(exp =>
                                    matchesExpenseDateWindow(exp, fyWin)
                                  ).length;
                                  return (
                                    <button
                                      key={fy.startYear}
                                      type="button"
                                      onClick={() => {
                                        setSelectedFyStartYear(fy.startYear);
                                        setCurrentPage(1);
                                      }}
                                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      <span className="truncate">
                                        {fy.label}
                                        {fy.isCurrent ? ' (Current)' : ''}
                                      </span>
                                      <span className="text-[11px] tabular-nums opacity-70">{fyCount}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-1 pt-1">
                              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                Quarter Scope
                              </span>
                              <div className="grid grid-cols-5 gap-1">
                                {(
                                  [
                                    { id: 'full', label: 'Full' },
                                    { id: 'Q1', label: 'Q1' },
                                    { id: 'Q2', label: 'Q2' },
                                    { id: 'Q3', label: 'Q3' },
                                    { id: 'Q4', label: 'Q4' },
                                  ] as const
                                ).map(qOpt => {
                                  const isSelected = selectedFyQuarter === qOpt.id;
                                  return (
                                    <button
                                      key={qOpt.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedFyQuarter(qOpt.id);
                                        setCurrentPage(1);
                                      }}
                                      className={`h-7 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                      }`}
                                      title={
                                        qOpt.id === 'full'
                                          ? 'Full Financial Year (1 Apr – 31 Mar)'
                                          : qOpt.id === 'Q1'
                                          ? 'Q1 (Apr – Jun)'
                                          : qOpt.id === 'Q2'
                                          ? 'Q2 (Jul – Sep)'
                                          : qOpt.id === 'Q3'
                                          ? 'Q3 (Oct – Dec)'
                                          : 'Q4 (Jan – Mar)'
                                      }
                                    >
                                      {qOpt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </SalonFilterDisclosureSection>

                    <SalonFilterDisclosureSection
                      title="Sort"
                      summary={
                        !openFilterSections.sort
                          ? expenseSort === 'amount_desc'
                            ? 'Amount High to Low'
                            : expenseSort === 'amount_asc'
                            ? 'Amount Low to High'
                            : expenseSort === 'title_asc'
                            ? 'Title A to Z'
                            : 'Newest First'
                          : undefined
                      }
                      isOpen={openFilterSections.sort}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                    >
                      <div className="space-y-0.5">
                        {([
                          { value: 'date_desc', label: 'Newest First' },
                          { value: 'amount_desc', label: 'Amount High to Low' },
                          { value: 'amount_asc', label: 'Amount Low to High' },
                          { value: 'title_asc', label: 'Title A to Z' },
                        ] as const).map(opt => {
                          const active = expenseSort === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setExpenseSort(opt.value)}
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
                    </SalonFilterDisclosureSection>
                  </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
          {/* Unified Responsive Top Bar */}
          <SalonToolbarBar className="shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  onClick={filterController.toggleFilters}
                  activeCount={activeExpenseFilterCount}
                  compact={filterController.isToolbarCompact}
                />
              )}

              {filterController.showToolbarSearch && (
                <SalonToolbarSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search expense, vendor, bill #"
                  enableSlashShortcut={false}
                  compact={filterController.isSearchCompact}
                  className="flex-1 min-w-0 max-w-[320px]"
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredExpenses.length}
                currentPage={currentPage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                items={[
                  {
                    id: 'export-expenses-csv',
                    label: 'Export Expenses CSV',
                    title: 'Export Expenses CSV',
                    icon: <Download className="w-4 h-4 shrink-0" />,
                    onClick: handleExportCSV,
                  },
                  {
                    id: 'refresh-expenses',
                    label: 'Refresh Expenses',
                    title: 'Refresh Expenses',
                    icon: (
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                      />
                    ),
                    onClick: fetchData,
                  },
                ]}
                viewToggle={{
                  layoutId: 'salon-expenses-view-mode',
                  ariaLabel: 'Expenses view mode',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as SalonViewMode),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
              />
              {!(isModalOpen && !editingExpense) && (
                <SalonToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Log Expense"
                  mobileLabel="Log"
                  compact={filterController.isToolbarCompact}
                  onClick={handleOpenAddModal}
                  isActive={isModalOpen && !editingExpense}
                />
              )}
            </div>
          </SalonToolbarBar>

      {/* ── EXPENSES DATA TABLE ── */}
      <div className={`h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl overflow-hidden ${viewMode === 'table' || isLoading || filteredExpenses.length === 0 ? 'salon-tahoe-table-shell' : ''}`}>
        {isLoading ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-teal-600" />
            <span className="text-xs salon-active-shimmer">Loading operational expenses ledger...</span>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <Receipt className="w-8 h-8 text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No matching salon expenses found</p>
            <p className="text-[11px] text-slate-400 max-w-xs">
              Try adjusting your search criteria or log a new operational cost using the button above.
            </p>
          </div>
        ) : viewMode === 'atlas' ? (
          <div ref={expensesCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonSemanticAtlas
              layoutId="salon-expenses-atlas"
              domainLabel="Category"
              gridPageSize={dynamicPageSize}
              items={filteredExpenses.map((expense, index) => ({
                id: expense._id,
                index,
                title: expense.title,
                subtitle: [expense.paidTo, expense.invoiceRefNumber ? `Ref #${expense.invoiceRefNumber}` : ''].filter(Boolean).join(' · ') || expense.paymentMethod,
                metric: `₹${Math.round(expense.amount || 0).toLocaleString('en-IN')}`,
                statusLabel: expense.status || 'Paid',
                secondaryBadge:
                  PAYMENT_METHOD_LABELS[expense.paymentMethod]?.label || expense.paymentMethod,
                statusTone: expense.status === 'pending' ? 'amber' : 'teal',
                domainGroup: expense.category || 'Miscellaneous',
                dateValue: expense.expenseDate || expense.createdAt,
                isSelected: editingExpense?._id === expense._id && isModalOpen,
              }))}
              onSelectItem={(item, targetPage) => {
                const target = filteredExpenses[item.index];
                setCurrentPage(targetPage);
                setViewMode('grid');
                triggerExpensePulse(item.id);
                if (target) handleOpenEditModal(target);
              }}
              onFocusGroup={(groupKey) => {
                setSelectedCategory(groupKey);
                setCurrentPage(1);
                setViewMode('grid');
              }}
              onExitAtlas={() => setViewMode('grid')}
            />
          </div>
        ) : viewMode === 'grid' ? (
          <div ref={expensesCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonZoomCanvas modeKey="expenses-grid">
            <div className={`${SALON_STANDARD_GRID_COLS_CLASS} p-2.5 sm:p-3`}>
            {paginatedExpenses.map(expense => {
              const catStyle = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Miscellaneous'];
              const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                label: expense.paymentMethod,
                badge: 'bg-slate-100 text-slate-700 dark:bg-[#22242c] dark:text-slate-300'
              };

              return (
                <div
                  key={`grid_exp_${expense._id}`}
                  className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 ${highlightedExpenseId === expense._id ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-[10.5px] font-medium text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                          {expense.category}
                        </div>
                        <div className="font-bold text-xs text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug mt-0.5">
                          {expense.title}
                        </div>
                        {expense.invoiceRefNumber && (
                          <div className="text-[10px] tabular-nums text-slate-400 mt-0.5">
                            Ref #{expense.invoiceRefNumber}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(expense)}
                        title="Click to toggle Paid/Pending"
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer shrink-0 ${
                          expense.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : expense.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                            : 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-zinc-400 border-slate-200 dark:border-white/[0.08]'
                        }`}
                      >
                        {expense.status === 'paid' && <Check className="w-2.5 h-2.5 dark:text-emerald-400/85" />}
                        {expense.status === 'pending' && <Clock className="w-2.5 h-2.5 dark:text-amber-400/85" />}
                        <span className="capitalize">{expense.status}</span>
                      </button>
                    </div>

                    <div className="px-2 py-1.5 rounded-xl salon-tahoe-inset-well flex items-center justify-between gap-2 text-[10.5px]">
                      <div className="min-w-0">
                        <span className="text-slate-400 text-[9.5px] block">Paid To</span>
                        <span className="font-semibold text-slate-800 dark:text-zinc-200 whitespace-normal break-words leading-snug block">
                          {expense.paidTo || 'Internal Store'}
                        </span>
                      </div>
                      <span className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border shrink-0 ${methodStyle.badge}`}>
                        {methodStyle.label}
                      </span>
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09] flex items-center justify-between gap-1.5">
                    <div className="tabular-nums">
                      <div className="text-[10px] text-slate-400">
                        {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </div>
                      <div className="text-[13px] font-bold text-slate-950 dark:text-white">
                        ₹{expense.amount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(expense)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#181920] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] text-[10.5px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3 text-teal-600" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteExpense(expense, e)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                        title="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
            </SalonZoomCanvas>
          </div>
        ) : (
          <div ref={expensesCanvasRef} className="@container flex-1 min-h-0 flex flex-col">
            {/* Desktop / Tablet Table View */}
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px] border-b border-slate-100 dark:border-white/[0.09]">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Expense &amp; Ref</th>
                  <th className="hidden @[660px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Category</th>
                  <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Vendor</th>
                  <th className="hidden @[920px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Payment</th>
                  <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Amount</th>
                  <th className="hidden @[580px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedExpenses.map(expense => {
                  const catStyle = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Miscellaneous'];
                  const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                    label: expense.paymentMethod,
                    badge: 'bg-slate-100 text-slate-700 dark:bg-[#22242c] dark:text-slate-300'
                  };

                  return (
                    <tr
                      key={expense._id}
                      className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      {/* Expense & Ref */}
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-semibold text-slate-900 dark:text-white text-xs break-words leading-snug">
                          {expense.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span className="tabular-nums text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                            {expense.expenseId}
                          </span>
                          {expense.invoiceRefNumber && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums break-words">
                              Ref: {expense.invoiceRefNumber}
                            </span>
                          )}
                        </div>
                        {expense.notes && (
                          <div
                            className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 break-words leading-snug max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                            title={expense.notes}
                          >
                            {expense.notes}
                          </div>
                        )}
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[660px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Category:</span> {expense.category}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[760px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Vendor:</span> {expense.paidTo || 'Internal Store'}
                        </div>
                      </td>

                      {/* Category */}
                      <td className="hidden @[660px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${catStyle.dot}`} />
                          <span>{expense.category}</span>
                        </span>
                      </td>

                      {/* Vendor / Paid To */}
                      <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className="block break-words leading-snug text-slate-700 dark:text-slate-300 font-medium">
                          {expense.paidTo || 'Internal Store'}
                        </span>
                      </td>

                      {/* Payment Mode */}
                      <td className="hidden @[920px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${methodStyle.badge}`}
                        >
                          {methodStyle.label}
                        </span>
                      </td>

                      {/* Expense Date */}
                      <td className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-slate-300 font-sans tabular-nums">
                        {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </td>

                      {/* Amount */}
                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className="tabular-nums font-bold text-slate-900 dark:text-white text-sm">
                          ₹{expense.amount.toLocaleString('en-IN')}
                        </span>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[920px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Payment:</span> {methodStyle.label}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 @[840px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Date:</span>{' '}
                          {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </div>
                        <div className="mt-1 flex items-center justify-center gap-1 @[580px]:hidden">
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Status:</span>
                          <span className="text-[10.5px] font-semibold capitalize text-slate-700 dark:text-slate-200">
                            {expense.status}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="hidden @[580px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(expense)}
                          title="Click to toggle Paid/Pending"
                          className={`tahoe-touch-target inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                            expense.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1] dark:hover:bg-white/[0.09]'
                              : expense.status === 'pending'
                              ? 'bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1] dark:hover:bg-white/[0.09]'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-zinc-400 border-slate-200 dark:border-white/[0.08]'
                          }`}
                        >
                          {expense.status === 'paid' && <Check className="w-2.5 h-2.5 dark:text-emerald-400/85" />}
                          {expense.status === 'pending' && <Clock className="w-2.5 h-2.5 dark:text-amber-400/85" />}
                          <span className="capitalize">{expense.status}</span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(expense)}
                            className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
                            title="Edit expense details"
                            aria-label={`Edit expense ${expense.title}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteExpense(expense, e)}
                            className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete expense"
                            aria-label={`Delete expense ${expense.title}`}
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
          <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
            {paginatedExpenses.map(expense => {
              const catStyle = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Miscellaneous'];
              const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                label: expense.paymentMethod,
                badge: 'bg-slate-100 text-slate-700 dark:bg-[#22242c] dark:text-slate-300'
              };

              return (
                <div
                  key={`mob_exp_${expense._id}`}
                  className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 transition"
                >
                  <div className="space-y-1.5">
                    {/* Header: Title, Category Badge & Status */}
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 dark:text-white text-xs whitespace-normal break-words leading-snug">
                          {expense.title}
                        </div>
                        <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                          >
                            <span>{expense.category}</span>
                          </span>

                          {expense.invoiceRefNumber && (
                            <span className="text-[10px] tabular-nums text-slate-400">
                              #{expense.invoiceRefNumber}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(expense)}
                        className={`tahoe-touch-target inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer shrink-0 ${
                          expense.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : expense.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                            : 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-zinc-400 border-slate-200 dark:border-white/[0.08]'
                        }`}
                      >
                        {expense.status === 'paid' && <Check className="w-2.5 h-2.5 dark:text-emerald-400/85" />}
                        {expense.status === 'pending' && <Clock className="w-2.5 h-2.5 dark:text-amber-400/85" />}
                        <span className="capitalize">{expense.status}</span>
                      </button>
                    </div>

                    {/* Middle Info Row */}
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#181920]/70 border border-slate-200/60 dark:border-white/[0.09] flex items-center flex-wrap justify-between gap-2 text-[10.5px]">
                      <div className="min-w-0">
                        <span className="text-slate-400 text-[9.5px] block">Vendor / Recipient</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 break-words">
                          {expense.paidTo || 'Internal Store'}
                        </span>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-slate-400 text-[9.5px] block">Mode</span>
                        <span
                          className={`inline-block px-1.5 py-0.2 rounded text-[9.5px] font-semibold ${methodStyle.badge}`}
                        >
                          {methodStyle.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Row: Date, Amount & Actions */}
                  <div className="flex items-center flex-wrap justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07] text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </div>
                      <div className="text-[13px] font-bold tabular-nums text-slate-900 dark:text-white">
                        ₹{expense.amount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(expense)}
                        className="tahoe-touch-target px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] text-[10.5px] font-semibold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3 text-teal-600" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteExpense(expense, e)}
                        className="tahoe-touch-target w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                        title="Delete"
                        aria-label={`Delete expense ${expense.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
      </div>

      {/* ── LOG / EDIT EXPENSE INSPECTOR / MOBILE SHEET (Opens Below KPIs) ── */}
      <SalonSplitInspector
        isOpen={isModalOpen}
        panelKey={`expense-form-${editingExpense?._id || 'new'}`}
        onClose={() => setIsModalOpen(false)}
        surface="glass"
        size="standard"
        ariaLabel="Expense Form Inspector"
      >
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {editingExpense ? `Edit Expense (#${editingExpense.expenseId})` : 'Log Salon Expense'}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">Track supplies, power, rent &amp; petty cash</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close expense drawer"
                className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Paged Zero-Scroll Expense Form */}
            <SalonPagedForm
              resetKey={`${isModalOpen}-${editingExpense?._id || 'new'}`}
              onSubmit={handleSaveExpense}
              onCancel={() => setIsModalOpen(false)}
              submitLabel={editingExpense ? 'Update Expense' : 'Save Expense'}
              submittingLabel="Saving..."
              isSubmitting={isSubmitting}
              submitIcon={<Check className="w-3.5 h-3.5" />}
              footerClassName="!bg-transparent !border-t-0"
              blocks={[
                {
                  id: 'expense-title',
                  content: (
                    <div>
                      <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Expense Title / Purpose *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.title}
                        onChange={e => setFormData({ ...formData, title: e.target.value })}
                        placeholder="e.g. Commercial 3-Phase Electric, L'Oréal Restock"
                        className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>
                  ),
                },
                {
                  id: 'expense-category-amount',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Category *
                        </label>
                        <SalonSelect
                          value={formData.category}
                          onChange={e => setFormData({ ...formData, category: e.target.value as SalonExpenseCategory })}
                          className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        >
                          {EXPENSE_CATEGORIES.map(cat => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>

                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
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
                          className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'expense-vendor-ref',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div className="flex flex-col justify-end min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Vendor / Payee
                        </label>
                        <input
                          type="text"
                          value={formData.paidTo}
                          onChange={e => setFormData({ ...formData, paidTo: e.target.value })}
                          placeholder="e.g. L'Oréal Distributor, MSEDCL"
                          className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>

                      <div className="flex flex-col justify-end min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Receipt Ref #
                        </label>
                        <input
                          type="text"
                          value={formData.invoiceRefNumber}
                          onChange={e => setFormData({ ...formData, invoiceRefNumber: e.target.value })}
                          placeholder="e.g. LOR-DIST-7721"
                          className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'expense-payment-date-status',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Mode
                        </label>
                        <SalonSelect
                          value={formData.paymentMethod}
                          onChange={e => setFormData({ ...formData, paymentMethod: e.target.value as any })}
                          className="w-full min-w-0 px-2.5 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        >
                          <option value="upi">UPI / QR</option>
                          <option value="bank_transfer">Bank Transfer</option>
                          <option value="card">Card Swipe</option>
                          <option value="petty_cash">Petty Cash</option>
                          <option value="cash">Cash</option>
                        </SalonSelect>
                      </div>

                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Expense Date
                        </label>
                        <SalonDatePicker
                          value={formData.expenseDate}
                          onChange={e => setFormData({ ...formData, expenseDate: e.target.value })}
                          className="w-full min-w-0 px-2 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        />
                      </div>

                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Status
                        </label>
                        <SalonSelect
                          value={formData.status}
                          onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                          className="w-full min-w-0 px-2.5 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        >
                          <option value="paid">Paid</option>
                          <option value="pending">Pending</option>
                          <option value="cancelled">Cancelled</option>
                        </SalonSelect>
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'expense-notes',
                  content: (
                    <div>
                      <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Notes / Audit Remarks
                      </label>
                      <textarea
                        rows={2}
                        value={formData.notes}
                        onChange={e => setFormData({ ...formData, notes: e.target.value })}
                        placeholder="Optional details, terms, vendor agreement notes..."
                        className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 resize-none"
                      />
                    </div>
                  ),
                },
              ] satisfies SalonPagedFormBlock[]}
            />
          </div>
      </SalonSplitInspector>
      </div>
    </div>
  );
};

export default SalonExpensesView;
