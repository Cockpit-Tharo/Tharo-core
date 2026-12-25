'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { sanitizeHref } from '@/lib/sanitizeUrl';
import { escapeCsvCell } from '@/lib/sanitizeCsv';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import {
  SalonDateFilterSection,
  SalonDateFilterState,
  createDefaultSalonDateFilterState,
  matchesSalonDateWindow,
  resolveActiveSalonDateWindow,
} from '../shared/SalonDateFilterSection';
import { getExpenseStatusMeta } from '../shared/SalonStatusTheme';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '../shared/SalonInspectorPrimitives';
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
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortableHeader,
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
  useSalonScrollSelectedIntoView,
} from '../shared/SalonSemanticAtlas';
import {
  Receipt,
  Download,
  Plus,
  RefreshCw,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  Check,
  PanelLeftClose,
  List,
  LayoutGrid,
  ExternalLink,
  QrCode,
  CreditCard,
  Wallet,
  IndianRupee,
  Landmark,
  Upload,
  Eye,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { Tenant } from '@/types';
import { SalonExpense, SalonExpenseCategory, SalonExpenseStats } from '@/types/salon';
import { apiClient } from '@/lib/api';

import {
  SalonDrilldownPayload,
  buildSalonDateFilterFromWindow,
} from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonExpensesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
  showKpiWidgets?: boolean;
  drilldown?: SalonDrilldownPayload<'expenses'> | null;
  onConsumeDrilldown?: () => void;
}

const PAYMENT_METHOD_LABELS: Record<string, { label: string }> = {
  bank_transfer: { label: 'Bank Transfer' },
  upi: { label: 'UPI / QR' },
  card: { label: 'Card Swipe' },
  petty_cash: { label: 'Petty Cash' },
  cash: { label: 'Cash' }
};

function renderExpensePaymentIcon(
  method: string | undefined,
  className = 'w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0'
): React.ReactNode {
  switch (method) {
    case 'upi':
      return <QrCode className={className} />;
    case 'card':
      return <CreditCard className={className} />;
    case 'petty_cash':
      return <Wallet className={className} />;
    case 'bank_transfer':
      return <Landmark className={className} />;
    case 'cash':
    default:
      return <IndianRupee className={className} />;
  }
}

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

function getTodayLocalIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function parseSafeLocalIsoDate(raw?: string | Date | null): string {
  if (!raw) return getTodayLocalIso();
  const parsed = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return getTodayLocalIso();
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
    parsed.getDate()
  ).padStart(2, '0')}`;
}

export const SalonExpensesView: React.FC<SalonExpensesViewProps> = ({
  tenant,
  showKpiWidgets = true,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const expensesCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/expenses');
  const statsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/expenses/stats');
  const cachedExpenses = getSalonCached<SalonExpense[]>(expensesCacheKey);
  // State
  const [expenses, setExpenses] = useState<SalonExpense[]>(() => cachedExpenses || []);
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [stats, setStats] = useState<SalonExpenseStats | null>(
    () => getSalonCached<SalonExpenseStats>(statsCacheKey) || null
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !cachedExpenses);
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
  const [expenseSort, setExpenseSort] = useState<
    | 'date_desc'
    | 'date_asc'
    | 'amount_desc'
    | 'amount_asc'
    | 'title_asc'
    | 'title_desc'
    | 'category_asc'
    | 'category_desc'
    | 'status_asc'
    | 'status_desc'
  >('date_desc');

  const toggleExpenseSort = (field: 'date' | 'amount' | 'title' | 'category' | 'status') => {
    setCurrentPage(1);
    setExpenseSort((prev) => {
      if (field === 'date') return prev === 'date_desc' ? 'date_asc' : 'date_desc';
      if (field === 'amount') return prev === 'amount_desc' ? 'amount_asc' : 'amount_desc';
      if (field === 'title') return prev === 'title_asc' ? 'title_desc' : 'title_asc';
      if (field === 'category') return prev === 'category_asc' ? 'category_desc' : 'category_asc';
      return prev === 'status_asc' ? 'status_desc' : 'status_asc';
    });
  };
  const [dateFilter, setDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );
  const [openFilterSections, setOpenFilterSections] = useState({
    datePeriod: true,
    status: false,
    category: false,
    payment: false,
    sort: true,
  });

  // Modal & View Inspector State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<SalonExpense | null>(null);
  const [viewingExpense, setViewingExpense] = useState<SalonExpense | null>(null);

  const liveViewingExpense = useMemo(() => {
    if (!viewingExpense) return null;
    return expenses.find((e) => e._id === viewingExpense._id) || viewingExpense;
  }, [expenses, viewingExpense]);

  const isAnyExpensePanelOpen = Boolean(isModalOpen || liveViewingExpense);

  const [highlightedExpenseId, triggerExpensePulse] = useSalonAtlasReturnPulse();
  const expensesCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    EXPENSES_LEFT_RAIL_STORAGE_KEY,
    false,
    isAnyExpensePanelOpen
  );
  useSalonGridZoomGesture({
    containerRef: expensesCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    layoutKey: 'expenses',
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    extraTopOffset: 0,
    tableRowHeight: 62,
    gridCardHeight: 224,
    mobileCardHeight: 118,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    containerRef: expensesCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
    rightInspectorSize: 'standard',
  });

  const handleCloseExpenseDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState<boolean>(false);
  const receiptFileInputRef = useRef<HTMLInputElement>(null);
  const [formError, setFormError] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    title: string;
    category: SalonExpenseCategory;
    amount: string;
    paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'petty_cash';
    paidTo: string;
    invoiceRefNumber: string;
    receiptUrl: string;
    isRecurring: boolean;
    recurrenceRule: string;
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
    receiptUrl: '',
    isRecurring: false,
    recurrenceRule: 'monthly',
    expenseDate: getTodayLocalIso(),
    status: 'paid',
    notes: ''
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Expenses & Stats
  const fetchData = async () => {
    if (!getSalonCached<SalonExpense[]>(expensesCacheKey)) {
      setIsLoading(true);
    }
    try {
      const [expRes, statRes] = await Promise.all([
        apiClient<{ success: boolean; expenses: SalonExpense[] }>('/api/salon/expenses', { method: 'GET' }),
        apiClient<{ success: boolean; stats: SalonExpenseStats }>('/api/salon/expenses/stats', { method: 'GET' })
      ]);

      if (expRes && expRes.success) {
        setSalonCached(expensesCacheKey, expRes.expenses);
        setExpenses(expRes.expenses);
      }
      if (statRes && statRes.success) {
        setSalonCached(statsCacheKey, statRes.stats);
        setStats(statRes.stats);
      }
    } catch (err: unknown) {
      console.error('[SalonExpensesView] Fetch error:', err);
      showToast(err instanceof Error ? err.message : 'Error loading salon operational expenses.');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDataRef = useRef(fetchData);
  useEffect(() => {
    fetchDataRef.current = fetchData;
  });

  useEffect(() => {
    let active = true;
    const triggerFetch = () => {
      if (active) void fetchDataRef.current();
    };
    const timer = window.setTimeout(triggerFetch, 0);
    window.addEventListener('salon-inventory-updated', triggerFetch);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('salon-inventory-updated', triggerFetch);
    };
  }, [tenant]);

  const activeDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(dateFilter),
    [dateFilter]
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
      if (activeDateWindow && !matchesSalonDateWindow(exp.expenseDate || exp.createdAt, activeDateWindow)) {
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
    } else if (expenseSort === 'title_desc') {
      sorted.sort((a, b) => b.title.localeCompare(a.title));
    } else if (expenseSort === 'category_asc') {
      sorted.sort((a, b) => (a.category || '').localeCompare(b.category || ''));
    } else if (expenseSort === 'category_desc') {
      sorted.sort((a, b) => (b.category || '').localeCompare(a.category || ''));
    } else if (expenseSort === 'status_asc') {
      sorted.sort((a, b) => (a.status || '').localeCompare(b.status || ''));
    } else if (expenseSort === 'status_desc') {
      sorted.sort((a, b) => (b.status || '').localeCompare(a.status || ''));
    } else if (expenseSort === 'date_asc') {
      sorted.sort(
        (a, b) =>
          new Date(a.expenseDate || a.createdAt || 0).getTime() -
          new Date(b.expenseDate || b.createdAt || 0).getTime()
      );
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

  const expenseFilterKey = `${searchQuery}|${selectedCategory}|${selectedStatus}|${selectedPaymentMethod}|${expenseSort}|${activeDateWindow?.startIso || ''}|${activeDateWindow?.endIso || ''}`;
  const [prevExpenseFilterKey, setPrevExpenseFilterKey] = useState(expenseFilterKey);
  if (prevExpenseFilterKey !== expenseFilterKey) {
    setPrevExpenseFilterKey(expenseFilterKey);
    setCurrentPage(1);
  }

  const activeExpenseAnchorId = isModalOpen
    ? editingExpense?._id || null
    : liveViewingExpense?._id || null;
  useSalonAnchorPage({
    items: filteredExpenses,
    getItemId: (e) => e._id,
    activeId: activeExpenseAnchorId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  useSalonScrollSelectedIntoView(expensesCanvasRef, activeExpenseAnchorId, viewMode === 'grid');

  const { pagedItems: paginatedExpenses, safePage: safeExpensePage } = useMemo(
    () => paginateSalonItems(filteredExpenses, currentPage, dynamicPageSize),
    [filteredExpenses, currentPage, dynamicPageSize]
  );

  // Modal & View Inspector Open Handlers (toggle-to-close)
  const handleOpenViewExpense = (expense: SalonExpense) => {
    if (viewingExpense?._id === expense._id && !isModalOpen) {
      setViewingExpense(null);
      return;
    }
    setIsModalOpen(false);
    setViewingExpense(expense);
  };

  const handleOpenAddModal = () => {
    if (isModalOpen && !editingExpense) {
      setIsModalOpen(false);
      return;
    }
    setViewingExpense(null);
    setEditingExpense(null);
    setFormError('');
    setFormData({
      title: '',
      category: 'Salon Supplies & Products',
      amount: '',
      paymentMethod: 'upi',
      paidTo: '',
      invoiceRefNumber: '',
      receiptUrl: '',
      isRecurring: false,
      recurrenceRule: 'monthly',
      expenseDate: getTodayLocalIso(),
      status: 'paid',
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (expense: SalonExpense) => {
    setViewingExpense(null);
    setEditingExpense(expense);
    setFormError('');
    setFormData({
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      paymentMethod: expense.paymentMethod,
      paidTo: expense.paidTo || '',
      invoiceRefNumber: expense.invoiceRefNumber || '',
      receiptUrl: expense.receiptUrl || '',
      isRecurring: Boolean(expense.isRecurring),
      recurrenceRule: expense.recurrenceRule || 'monthly',
      expenseDate: parseSafeLocalIsoDate(expense.expenseDate),
      status: expense.status,
      notes: expense.notes || ''
    });
    setIsModalOpen(true);
  };

  const handleUploadReceiptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');
    setIsUploadingReceipt(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiClient<{ success?: boolean; receiptUrl?: string; error?: string }>(
        '/api/salon/expenses/receipt-upload',
        {
          method: 'POST',
          body: fd,
        }
      );
      if (!res?.receiptUrl) {
        throw new Error(res?.error || 'Upload did not return a receipt URL.');
      }
      setFormData((prev) => ({ ...prev, receiptUrl: res.receiptUrl || '' }));
      showToast('Receipt uploaded cleanly.');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to upload receipt file.');
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  // Form Submit
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formData.title.trim()) {
      setFormError('Please enter an expense title.');
      return;
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      setFormError('Please enter a valid expense amount greater than 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: formData.title.trim(),
        category: formData.category,
        amount: Number(formData.amount),
        paymentMethod: formData.paymentMethod,
        paidTo: formData.paidTo.trim(),
        invoiceRefNumber: formData.invoiceRefNumber.trim(),
        receiptUrl: formData.receiptUrl.trim() || undefined,
        isRecurring: formData.isRecurring,
        recurrenceRule: formData.isRecurring ? (formData.recurrenceRule || 'monthly') : '',
        expenseDate: formData.expenseDate || getTodayLocalIso(),
        status: formData.status,
        notes: formData.notes.trim(),
      };
      if (editingExpense) {
        const res = await apiClient<{ success: boolean; expense: SalonExpense }>(
          `/api/salon/expenses/${editingExpense._id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload)
          }
        );

        if (res && res.success) {
          showToast(`Expense ${res.expense.expenseId} updated successfully.`);
          setIsModalOpen(false);
          fetchData();
        }
      } else {
        const res = await apiClient<{ success: boolean; expense: SalonExpense }>(
          '/api/salon/expenses',
          {
            method: 'POST',
            body: JSON.stringify(payload)
          }
        );

        if (res && res.success) {
          showToast(`Logged new expense ${res.expense.expenseId} (₹${res.expense.amount.toLocaleString('en-IN')})`);
          setIsModalOpen(false);
          fetchData();
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error && err.message ? err.message : 'Failed to save expense.';
      setFormError(msg);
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
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to toggle status.');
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
        if (viewingExpense?._id === targetExpense._id) setViewingExpense(null);
        if (editingExpense?._id === targetExpense._id) setIsModalOpen(false);
        setDeleteTargetExpense(null);
        fetchData();
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete expense.');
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

    const rows = filteredExpenses.map(e =>
      [
        e.expenseId,
        new Date(e.expenseDate).toLocaleDateString('en-IN'),
        e.title,
        e.category,
        e.paidTo || '',
        e.invoiceRefNumber || '',
        e.paymentMethod,
        e.amount,
        e.status,
        e.notes || '',
      ].map(escapeCsvCell)
    );

    const csvContent = [headers.map(escapeCsvCell).join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `salon_expenses_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('Exported expense ledger CSV successfully!');
  };

  const activeExpenseFilterCount =
    (dateFilter.mode !== 'all' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (selectedPaymentMethod !== 'all' ? 1 : 0) +
    (expenseSort !== 'date_desc' ? 1 : 0);

  const handleResetExpenseFilters = () => {
    setDateFilter(createDefaultSalonDateFilterState());
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedPaymentMethod('all');
    setExpenseSort('date_desc');
    setSearchQuery('');
    setActiveDrilldownLabel(null);
  };

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.status) setSelectedStatus(drilldown.status);
      if (drilldown.paymentMethod) setSelectedPaymentMethod(drilldown.paymentMethod);
      if (drilldown.dateWindow) {
        setDateFilter(buildSalonDateFilterFromWindow(drilldown.dateWindow));
      }
      setCurrentPage(1);
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, onConsumeDrilldown]);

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
    <MotionConfig reducedMotion="user">
    <div className="space-y-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container animate-in fade-in duration-200">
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
          subtext={`All-time ₹${(stats?.totalExpenses || 0).toLocaleString('en-IN')}`}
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
          subtext="Pending vendor clearance"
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
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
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
                            className="text-[11px] font-medium text-[#0f766e] dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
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

                    <SalonDateFilterSection
                      state={dateFilter}
                      onChange={(next) => {
                        setDateFilter(next);
                        setCurrentPage(1);
                      }}
                      isOpen={openFilterSections.datePeriod}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, datePeriod: !prev.datePeriod }))}
                      getCountForWindow={(windowBounds) =>
                        windowBounds === null
                          ? expenses.length
                          : expenses.filter(exp =>
                              matchesSalonDateWindow(exp.expenseDate || exp.createdAt, windowBounds)
                            ).length
                      }
                      ariaLabelPrefix="expense"
                    />

                    <SalonFilterSortSection
                      isOpen={openFilterSections.sort}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                      activeValue={
                        expenseSort.startsWith('amount')
                          ? 'amount'
                          : expenseSort.startsWith('title')
                          ? 'title'
                          : expenseSort.startsWith('category')
                          ? 'category'
                          : expenseSort.startsWith('status')
                          ? 'status'
                          : 'date'
                      }
                      activeDirection={expenseSort.endsWith('_asc') ? 'asc' : 'desc'}
                      defaultValue="date"
                      onSelect={toggleExpenseSort}
                      options={[
                        { value: 'date', label: 'Expense Date' },
                        { value: 'amount', label: 'Amount' },
                        { value: 'title', label: 'Title' },
                        { value: 'category', label: 'Category' },
                        { value: 'status', label: 'Status' },
                      ]}
                    />
                  </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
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
              <SalonDrilldownFilterPill
                label={activeDrilldownLabel}
                onClear={handleResetExpenseFilters}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredExpenses.length}
                currentPage={safeExpensePage}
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
              {!(isModalOpen && !editingExpense) && expenses.length > 0 && (
                <SalonToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Log Expense"
                  mobileLabel="Log"
                  compact={filterController.isToolbarCompact || isAnyExpensePanelOpen}
                  onClick={handleOpenAddModal}
                  isActive={isModalOpen && !editingExpense}
                />
              )}
            </div>
          </SalonToolbarBar>

      {/* ── EXPENSES DATA CANVAS (Single outer ref matching Clients pattern) ── */}
      <div
        ref={expensesCanvasRef}
        data-salon-scroll-canvas="true"
        className={`flex-1 min-w-0 lg:min-h-0 @container ${
          viewMode === 'table' && !isLoading && paginatedExpenses.length > 0
            ? 'lg:flex lg:flex-col lg:overflow-hidden'
            : isLoading || filteredExpenses.length === 0
            ? 'h-fit rounded-2xl salon-tahoe-table-shell'
            : 'salon-grid-shadow-canvas lg:overflow-y-auto overscroll-contain scrollbar-none'
        }`}
      >
        {isLoading ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-teal-600" />
            <span className="text-xs salon-active-shimmer">Loading operational expenses ledger...</span>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <SalonEmptyState
            variant="inline"
            icon={<Receipt className="w-5 h-5" />}
            title={expenses.length === 0 ? 'No expenses recorded yet' : 'No matching expenses found'}
            hint={
              expenses.length === 0
                ? 'Log rent, utilities, supplies, and petty cash payouts to keep branch profit and cash register balances accurate'
                : 'Adjust your search query, category, or date window to view matching expenses'
            }
            actionLabel={expenses.length === 0 ? 'Record First Expense' : undefined}
            onAction={expenses.length === 0 ? () => handleOpenAddModal() : undefined}
            secondaryLabel={expenses.length > 0 ? 'Clear Filters' : undefined}
            onSecondaryAction={expenses.length > 0 ? handleResetExpenseFilters : undefined}
          />
        ) : viewMode === 'atlas' ? (
          <div className="pb-2">
            <SalonSemanticAtlas
              layoutId="salon-expenses-atlas"
              domainLabel="Category"
              gridPageSize={dynamicPageSize}
              items={filteredExpenses.map((expense, index) => {
                const statusMeta = getExpenseStatusMeta(expense.status);
                const paymentLabel =
                  PAYMENT_METHOD_LABELS[expense.paymentMethod]?.label || expense.paymentMethod;
                const expenseDateLabel =
                  expense.expenseDate || expense.createdAt
                    ? new Date(expense.expenseDate || expense.createdAt || '').toLocaleDateString(
                        'en-IN',
                        { day: '2-digit', month: 'short' }
                      )
                    : undefined;
                return {
                  id: expense._id,
                  index,
                  title: expense.title,
                  subtitle:
                    [
                      expense.paidTo,
                      expense.invoiceRefNumber ? `Ref #${expense.invoiceRefNumber}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || expenseDateLabel,
                  metric: `₹${Math.round(expense.amount || 0).toLocaleString('en-IN')}`,
                  statusLabel: statusMeta.label,
                  statusBadgeClass: statusMeta.badgeClass,
                  secondaryBadge: paymentLabel,
                  statusTone:
                    expense.status === 'cancelled'
                      ? 'rose'
                      : expense.status === 'pending'
                      ? 'amber'
                      : 'teal',
                  domainGroup: expense.category || 'Miscellaneous',
                  dateValue: expense.expenseDate || expense.createdAt,
                  isSelected:
                    (isModalOpen && editingExpense?._id === expense._id) ||
                    (!isModalOpen && liveViewingExpense?._id === expense._id),
                };
              })}
              onSelectItem={(item, targetPage) => {
                const target = filteredExpenses[item.index];
                setCurrentPage(targetPage);
                setViewMode('grid');
                triggerExpensePulse(item.id);
                if (target) handleOpenViewExpense(target);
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
          <div className="@container">
            <SalonZoomCanvas modeKey="expenses-grid">
            <div className={SALON_STANDARD_GRID_COLS_CLASS}>
            {paginatedExpenses.map(expense => {
              const isSelected =
                (isModalOpen && editingExpense?._id === expense._id) ||
                (!isModalOpen && liveViewingExpense?._id === expense._id);
              const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                label: expense.paymentMethod,
              };
              const statusMeta = getExpenseStatusMeta(expense.status);

              return (
                <div
                  key={`grid_exp_${expense._id}`}
                  role="button"
                  tabIndex={0}
                  data-salon-selected={isSelected ? 'true' : undefined}
                  onClick={() => handleOpenViewExpense(expense)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenViewExpense(expense);
                    }
                  }}
                  className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                    isSelected ? 'salon-card-selected' : ''
                  } ${highlightedExpenseId === expense._id ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex items-start justify-between gap-2 min-w-0">
                      <h3
                        className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug min-w-0 flex-1"
                        title={expense.title}
                      >
                        {expense.title}
                      </h3>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleStatus(expense);
                        }}
                        title="Click to toggle Paid/Pending"
                        className={`${statusMeta.badgeClass} shrink-0 transition hover:brightness-95 cursor-pointer`}
                      >
                        {statusMeta.label}
                      </button>
                    </div>

                    <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                        <span className="font-medium">{expense.category}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Vendor/Payee: </span>
                        <span className="font-medium">
                          {expense.paidTo || 'Internal Store'}
                          {expense.invoiceRefNumber ? ` · #${expense.invoiceRefNumber}` : ''}
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Amount: </span>
                        <span className="font-bold text-slate-950 dark:text-zinc-100">
                          ₹{expense.amount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200 truncate flex items-center gap-1 min-w-0">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal shrink-0">Payments Mode: </span>
                        <span className="inline-flex items-center gap-1 font-medium truncate">
                          {renderExpensePaymentIcon(expense.paymentMethod, 'w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0')}
                          <span className="truncate">{methodStyle.label}</span>
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Date: </span>
                        <span className="font-medium">
                          {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </span>
                      </div>
                      <div
                        className="text-slate-700 dark:text-zinc-300 line-clamp-2 break-words"
                        title={expense.notes || '—'}
                      >
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Notes: </span>
                        <span>{expense.notes?.trim() || '—'}</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] grid grid-cols-2 gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(expense)}
                      className="tahoe-touch-target relative h-[30px] px-2 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3 shrink-0" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteExpense(expense, e)}
                      className="tahoe-touch-target relative h-[30px] px-2 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white hover:bg-rose-50 dark:bg-white/[0.05] dark:hover:bg-rose-950/35 text-rose-600 dark:text-rose-400 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer"
                      title="Delete expense"
                      aria-label={`Delete ${expense.title}`}
                    >
                      <Trash2 className="w-3 h-3 shrink-0" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
            </SalonZoomCanvas>
          </div>
        ) : (
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
            {/* Desktop / Tablet Table View */}
            <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px] border-b border-slate-100 dark:border-white/[0.09]">
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Expense & Ref"
                      direction={expenseSort === 'title_asc' ? 'asc' : expenseSort === 'title_desc' ? 'desc' : null}
                      onClick={() => toggleExpenseSort('title')}
                    />
                  </th>
                  <th className="hidden @[660px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Category"
                      direction={expenseSort === 'category_asc' ? 'asc' : expenseSort === 'category_desc' ? 'desc' : null}
                      onClick={() => toggleExpenseSort('category')}
                    />
                  </th>
                  <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Vendor</th>
                  <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Payments Mode</th>
                  <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Date"
                      direction={expenseSort === 'date_asc' ? 'asc' : expenseSort === 'date_desc' ? 'desc' : null}
                      onClick={() => toggleExpenseSort('date')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Amount"
                      direction={expenseSort === 'amount_asc' ? 'asc' : expenseSort === 'amount_desc' ? 'desc' : null}
                      onClick={() => toggleExpenseSort('amount')}
                    />
                  </th>
                  <th className="hidden @[580px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Status"
                      direction={expenseSort === 'status_asc' ? 'asc' : expenseSort === 'status_desc' ? 'desc' : null}
                      onClick={() => toggleExpenseSort('status')}
                    />
                  </th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedExpenses.map(expense => {
                  const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                    label: expense.paymentMethod,
                  };

                  const isSelected =
                    (editingExpense?._id === expense._id && isModalOpen) ||
                    (liveViewingExpense?._id === expense._id && !isModalOpen);
                  return (
                    <tr
                      key={expense._id}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      onClick={() => handleOpenViewExpense(expense)}
                      className={`cursor-pointer ${isSelected ? 'salon-row-selected' : ''}`}
                    >
                      {/* Expense & Ref */}
                      <td className="py-2.5 px-3 text-left align-middle">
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
                        <span className="text-xs font-medium text-slate-700 dark:text-zinc-200 whitespace-normal break-words leading-snug">
                          {expense.category}
                        </span>
                      </td>

                      {/* Vendor / Paid To */}
                      <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className="block break-words leading-snug text-slate-700 dark:text-slate-300 font-medium">
                          {expense.paidTo || 'Internal Store'}
                        </span>
                      </td>

                      {/* Payments Mode */}
                      <td className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                          {renderExpensePaymentIcon(expense.paymentMethod)}
                          <span>{methodStyle.label}</span>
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
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[820px]:hidden flex flex-wrap items-center justify-center gap-1">
                          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">Payments Mode:</span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            {renderExpensePaymentIcon(expense.paymentMethod, 'w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0')}
                            <span>{methodStyle.label}</span>
                          </span>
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
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleStatus(expense);
                          }}
                          title="Click to toggle Paid/Pending"
                          className={`tahoe-touch-target ${getExpenseStatusMeta(expense.status).badgeClass} transition hover:brightness-95 cursor-pointer`}
                        >
                          {getExpenseStatusMeta(expense.status).label}
                        </button>
                      </td>

                      {/* Actions */}
                      <td
                        className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                          <SalonViewActionButton
                            isSelected={liveViewingExpense?._id === expense._id && !isModalOpen}
                            onClick={() => handleOpenViewExpense(expense)}
                            label={`View expense ${expense.title}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(expense)}
                            className={getSalonTableIconBtnClass('sky')}
                            title="Edit expense details"
                            aria-label={`Edit expense ${expense.title}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteExpense(expense, e)}
                            className={getSalonTableIconBtnClass('rose')}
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

          {/* Phone Single-Row List View (< md) & Tablet Touch Cards (768px-1023px) */}
          <SalonMobileListContainer>
            {paginatedExpenses.map((expense) => {
              const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                label: expense.paymentMethod,
              };
              const isSelected =
                (isModalOpen && editingExpense?._id === expense._id) ||
                (!isModalOpen && liveViewingExpense?._id === expense._id);
              const dateLabel = new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
              });
              return (
                <SalonMobileListRow
                  key={`mob_list_exp_${expense._id}`}
                  isSelected={isSelected}
                  onClick={() => handleOpenViewExpense(expense)}
                  title={expense.title}
                  subtitle={`${expense.category} · ${expense.paidTo || 'Store'} · ${methodStyle.label} · ${dateLabel}`}
                  trailingMetric={`₹${expense.amount.toLocaleString('en-IN')}`}
                  statusPill={
                    <span className={getExpenseStatusMeta(expense.status).badgeClass}>
                      {getExpenseStatusMeta(expense.status).label}
                    </span>
                  }
                  actions={[
                    {
                      id: 'view',
                      label: 'Inspect Expense',
                      icon: <Eye className="w-3.5 h-3.5" />,
                      onClick: () => handleOpenViewExpense(expense),
                    },
                    {
                      id: 'toggle',
                      label: 'Toggle Status',
                      icon: <Check className="w-3.5 h-3.5" />,
                      tone: 'primary',
                      onClick: () => handleToggleStatus(expense),
                    },
                    {
                      id: 'edit',
                      label: 'Edit Expense',
                      icon: <Edit2 className="w-3.5 h-3.5" />,
                      onClick: () => handleOpenEditModal(expense),
                    },
                    {
                      id: 'delete',
                      label: 'Delete Expense',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      tone: 'danger',
                      onClick: () => handleDeleteExpense(expense),
                    },
                  ]}
                />
              );
            })}
          </SalonMobileListContainer>

          <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2`}>
            {paginatedExpenses.map(expense => {
              const methodStyle = PAYMENT_METHOD_LABELS[expense.paymentMethod] || {
                label: expense.paymentMethod,
              };

              const isSelected =
                (isModalOpen && editingExpense?._id === expense._id) ||
                (!isModalOpen && liveViewingExpense?._id === expense._id);
              return (
                <div
                  key={`mob_exp_${expense._id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenViewExpense(expense)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenViewExpense(expense);
                    }
                  }}
                  className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 transition cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                    isSelected ? 'salon-card-selected' : ''
                  }`}
                >
                  <div className="space-y-1">
                    {/* Header: Title, ID/Category & Status */}
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 dark:text-white text-xs whitespace-normal break-words leading-snug">
                          {expense.title}
                        </div>
                        <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10.5px]">
                          <span className="tabular-nums text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                            {expense.expenseId}
                          </span>
                          <span className="text-slate-300 dark:text-white/20">·</span>
                          <span className="font-medium text-slate-600 dark:text-zinc-300">
                            {expense.category}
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
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleStatus(expense);
                        }}
                        className={`tahoe-touch-target ${getExpenseStatusMeta(expense.status).badgeClass} transition hover:brightness-95 cursor-pointer`}
                      >
                        {getExpenseStatusMeta(expense.status).label}
                      </button>
                    </div>

                    {/* Middle Info Row */}
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300">
                      <span className="font-medium truncate">{expense.paidTo || 'Internal Store'}</span>
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 shrink-0">
                        {renderExpensePaymentIcon(expense.paymentMethod, 'w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0')}
                        <span>{methodStyle.label}</span>
                      </span>
                    </div>
                    {expense.notes && (
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug line-clamp-2">
                        {expense.notes}
                      </div>
                    )}
                  </div>

                  {/* Footer Row: Date, Amount & Actions */}
                  <div
                    className="flex items-center flex-wrap justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07] text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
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

      {/* ── VIEW / LOG / EDIT EXPENSE INSPECTOR / MOBILE SHEET (Opens Below KPIs) ── */}
      <SalonSplitInspector
        isOpen={isAnyExpensePanelOpen}
        panelKey={
          isModalOpen
            ? `expense-form-${editingExpense?._id || 'new'}`
            : liveViewingExpense
            ? `expense-detail-${liveViewingExpense._id}`
            : null
        }
        onClose={() => {
          setIsModalOpen(false);
          setViewingExpense(null);
        }}
        surface={liveViewingExpense && !isModalOpen ? 'slate' : 'glass'}
        size="standard"
        ariaLabel="Expense Inspector"
      >
        {!isModalOpen && liveViewingExpense ? (() => {
          const exp = liveViewingExpense;
          const statusMeta = getExpenseStatusMeta(exp.status);
              const methodMeta = PAYMENT_METHOD_LABELS[exp.paymentMethod] || {
            label: exp.paymentMethod,
          };
          const expDate = exp.expenseDate || exp.createdAt ? new Date(exp.expenseDate || exp.createdAt!) : null;
          const formattedDate =
            !expDate || Number.isNaN(expDate.getTime())
              ? '—'
              : expDate.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              });
          const loggedAtDate = exp.createdAt ? new Date(exp.createdAt) : null;
          const loggedAtStr =
            loggedAtDate && !Number.isNaN(loggedAtDate.getTime())
              ? loggedAtDate.toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : null;
          const isCancelled = exp.status === 'cancelled';

          return (
            <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
              {/* Header: Expense Title + Status Pill + Close X */}
              <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[15px] font-bold tracking-tight leading-snug text-slate-900 dark:text-white whitespace-normal break-words">
                    {exp.title}
                  </h2>
                  <span className={statusMeta.badgeClass}>{statusMeta.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingExpense(null)}
                  aria-label="Close expense details"
                  className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body: Sectioned Overview Cards (Image 1 Pattern) */}
              <div
                data-testid="expense-overview-body"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-1 space-y-2.5"
              >
                <SalonInspectorOverviewCard title="Expense Overview">
                  <SalonInspectorKvRow label="Expense #" value={exp.expenseId} tabular />
                  <SalonInspectorKvRow label="Category" value={exp.category} />
                  <SalonInspectorKvRow
                    label="Amount"
                    value={`₹${Number(exp.amount || 0).toLocaleString('en-IN')}`}
                    emphasis
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Payments Mode"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        {renderExpensePaymentIcon(exp.paymentMethod, 'w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0')}
                        <span>{methodMeta.label}</span>
                      </span>
                    }
                  />
                  <SalonInspectorKvRow label="Expense Date" value={formattedDate} tabular />
                  <SalonInspectorKvRow label="Status" value={statusMeta.label} />
                </SalonInspectorOverviewCard>

                <SalonInspectorOverviewCard title="Vendor & Audit Details">
                  <SalonInspectorKvRow
                    label="Vendor / Payee"
                    value={exp.paidTo?.trim() || 'Internal Store'}
                  />
                  <SalonInspectorKvRow
                    label="Receipt Ref #"
                    value={exp.invoiceRefNumber?.trim() || null}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Receipt Link"
                    value={(() => {
                      const safeReceiptUrl = sanitizeHref(exp.receiptUrl?.trim());
                      return safeReceiptUrl ? (
                        <a
                          href={safeReceiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-zinc-200 hover:underline break-all"
                        >
                          <span>Open Document</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : null;
                    })()}
                  />
                  <SalonInspectorKvRow label="Logged On" value={loggedAtStr} tabular />
                  {exp.isRecurring && (
                    <SalonInspectorKvRow
                      label="Recurrence"
                      value={`Recurring (${exp.recurrenceRule || 'monthly'})`}
                    />
                  )}
                  <SalonInspectorKvRow label="Audit Notes" value={exp.notes?.trim() || null} />
                </SalonInspectorOverviewCard>
              </div>

              {/* Single-Row Directly Visible Actions Footer */}
              {!isCancelled && (
                <div className="shrink-0 px-4 pt-2 pb-3 sm:pb-4 lg:pb-3 bg-transparent">
                  <div className="grid grid-flow-col auto-cols-fr gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(exp)}
                      className="tahoe-touch-target min-h-[44px] lg:min-h-0 lg:h-9 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{exp.status === 'paid' ? 'Mark Pending' : 'Mark Paid'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })() : (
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
                className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Paged Zero-Scroll Expense Form */}
            <SalonPagedForm
              resetKey={`${isModalOpen}-${editingExpense?._id || 'new'}`}
              onSubmit={handleSaveExpense}
              onCancel={() => setIsModalOpen(false)}
              topBanner={
                formError ? (
                  <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium leading-snug">
                    {formError}
                  </div>
                ) : undefined
              }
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
                        className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>
                  ),
                },
                {
                  id: 'expense-category-amount',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Category *
                        </label>
                        <SalonSelect
                          required
                          aria-label="Category"
                          value={formData.category}
                          onChange={e => setFormData({ ...formData, category: e.target.value as SalonExpenseCategory })}
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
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
                          min="0.01"
                          step="any"
                          value={formData.amount}
                          onChange={e => setFormData({ ...formData, amount: e.target.value })}
                          placeholder="e.g. 18500"
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'expense-vendor-ref',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div className="flex flex-col justify-end min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Vendor / Payee
                        </label>
                        <input
                          type="text"
                          value={formData.paidTo}
                          onChange={e => setFormData({ ...formData, paidTo: e.target.value })}
                          placeholder="e.g. L'Oréal Distributor, MSEDCL"
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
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
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'expense-payment-date-status',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Mode
                        </label>
                        <SalonSelect
                          value={formData.paymentMethod}
                          onChange={e => setFormData({ ...formData, paymentMethod: e.target.value as SalonExpense['paymentMethod'] })}
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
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
                          Expense Date *
                        </label>
                        <SalonDatePicker
                          required
                          aria-label="Expense Date"
                          value={formData.expenseDate}
                          onChange={e => setFormData({ ...formData, expenseDate: e.target.value })}
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-2 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        />
                      </div>

                      <div className="min-w-0">
                        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Status
                        </label>
                        <SalonSelect
                          value={formData.status}
                          onChange={e => setFormData({ ...formData, status: e.target.value as SalonExpense['status'] })}
                          className="w-full min-h-[44px] md:min-h-[34px] min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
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
                  id: 'expense-recurring',
                  content: (
                    <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100">
                          Recurring Monthly Expense
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                          Flag rent, retainers, or utilities as repeating overhead
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {formData.isRecurring && (
                          <SalonSelect
                            aria-label="Recurrence Frequency"
                            value={formData.recurrenceRule}
                            onChange={e => setFormData({ ...formData, recurrenceRule: e.target.value })}
                            className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                          >
                            <option value="monthly">Monthly</option>
                            <option value="quarterly">Quarterly</option>
                            <option value="yearly">Yearly</option>
                          </SalonSelect>
                        )}
                        <TahoeSwitch
                          checked={formData.isRecurring}
                          onChange={(next) =>
                            setFormData({
                              ...formData,
                              isRecurring: next,
                              recurrenceRule: next ? (formData.recurrenceRule || 'monthly') : '',
                            })
                          }
                          label="Toggle recurring monthly expense"
                          size="mini"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'expense-receipt-url',
                  content: (
                    <div>
                      <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Receipt / Bill Link or File Upload (Optional)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={formData.receiptUrl}
                          onChange={e => setFormData({ ...formData, receiptUrl: e.target.value })}
                          placeholder="https://... or upload PDF/image"
                          className="flex-1 min-h-[44px] md:min-h-[34px] min-w-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                        <input
                          ref={receiptFileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={handleUploadReceiptFile}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={isUploadingReceipt}
                          onClick={() => receiptFileInputRef.current?.click()}
                          className="tahoe-touch-target min-h-[44px] md:min-h-[34px] px-3 rounded-xl bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/10 dark:hover:bg-white/16 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>{isUploadingReceipt ? 'Uploading' : 'Upload File'}</span>
                        </button>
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
                        className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 resize-none"
                      />
                    </div>
                  ),
                },
              ] satisfies SalonPagedFormBlock[]}
            />
          </div>
        )}
      </SalonSplitInspector>
      </div>
    </div>
    </MotionConfig>
  );
};

export default SalonExpensesView;
