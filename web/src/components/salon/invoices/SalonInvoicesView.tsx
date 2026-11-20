'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  SalonViewModeToggle,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  FileText,
  Download,
  Plus,
  RefreshCw,
  Printer,
  Share2,
  CheckCircle2,
  Clock,
  CreditCard,
  QrCode,
  DollarSign,
  Send,
  AlertCircle,
  X,
  Eye,
  Scissors,
  Package,
  ArrowUpDown,
  Tag,
  Building,
  Sparkles,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Check,
  User,
  Phone,
  Trash2,
  Minus,
  PanelLeftClose
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonInvoice, SalonCartItem, SalonService } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SALON_STYLISTS } from '../schedule/SalonScheduleView';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';

interface SalonInvoicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onNavigateToChats?: () => void;
  onBack?: () => void;
}

const DEFAULT_SERVICES: Array<{ id: string; name: string; price: number; category: string }> = [
  { id: 'srv_1', name: 'Basic Haircut & Wash', price: 550, category: 'Haircuts & Styling' },
  { id: 'srv_2', name: 'Beard Sculpt & Organic Spa', price: 450, category: 'Grooming' },
  { id: 'srv_3', name: 'Keratin Protein Infusion', price: 2800, category: 'Keratin & Hair Spa' },
  { id: 'srv_4', name: 'D-Tan Radiance Facial', price: 1200, category: 'Skin & Facials' },
  { id: 'srv_5', name: 'Luxury Spa Pedicure', price: 850, category: 'Nails & Manicure' },
  { id: 'srv_6', name: 'Global Hair Color & Balayage', price: 3500, category: 'Hair Color' }
];

const INVOICES_LEFT_RAIL_STORAGE_KEY = 'salon_invoices_left_rail_open';

export const SalonInvoicesView: React.FC<SalonInvoicesViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToPOS,
  onNavigateToChats,
  onBack
}) => {
  // State
  const [invoices, setInvoices] = useState<SalonInvoice[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('all');
  const [selectedDateRange, setSelectedDateRange] = useState<'today' | 'week' | 'month' | 'all'>('all');
  const [invoiceSort, setInvoiceSort] = useState<'date_desc' | 'amount_desc' | 'amount_asc' | 'client_asc'>('date_desc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [openFilterSections, setOpenFilterSections] = useState({
    dateRange: true,
    status: true,
    payment: true,
    operations: true,
  });

  // Modal & Inspector State
  const [activeInvoice, setActiveInvoice] = useState<SalonInvoice | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isNewBillOpen, setIsNewBillOpen] = useState<boolean>(false);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New POS Bill Form State
  const [availableServices, setAvailableServices] = useState<Array<{ id: string; name: string; price: number; category: string }>>(DEFAULT_SERVICES);
  const [billClientName, setBillClientName] = useState<string>('Walk-in Guest');
  const [billClientPhone, setBillClientPhone] = useState<string>('+91 98000 12345');
  const [billItems, setBillItems] = useState<SalonCartItem[]>([
    {
      id: 'init_item_1',
      itemId: 'srv_1',
      itemType: 'service',
      name: 'Basic Haircut & Wash',
      category: 'Haircuts & Styling',
      quantity: 1,
      unitPrice: 550,
      totalPrice: 550,
      staffId: 'Rahul M.',
      staffName: 'Rahul M.'
    }
  ]);
  const [selectedServiceToAdd, setSelectedServiceToAdd] = useState<string>('');
  const [billPaymentMethod, setBillPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'split' | 'wallet'>('upi');
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [billApplyGST, setBillApplyGST] = useState<boolean>(true);
  const [billNotes, setBillNotes] = useState<string>('');
  const [isCreatingBill, setIsCreatingBill] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Invoices
  const fetchInvoices = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ success: boolean; invoices: SalonInvoice[] }>('/api/salon/invoices');
      if (res && res.invoices) {
        setInvoices(res.invoices);
      }
    } catch (err) {
      console.error('Error fetching salon invoices:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
    apiClient<{ services: SalonService[] }>('/api/salon/services')
      .then(res => {
        if (res && res.services && res.services.length > 0) {
          setAvailableServices(
            res.services.map(s => ({
              id: s._id,
              name: s.name,
              price: s.price,
              category: s.category
            }))
          );
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_SERVICES
      });
  }, []);

  // Filtered & Sorted Invoices
  const filteredInvoices = useMemo(() => {
    const list = invoices.filter(inv => {
      // Search
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        inv.invoiceId.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        inv.clientPhone.includes(q) ||
        inv.lineItems?.some(li => li.name.toLowerCase().includes(q));

      // Status
      const matchesStatus = selectedStatus === 'all' || inv.status === selectedStatus;

      // Payment Method
      const matchesPayment =
        selectedPaymentMethod === 'all' || inv.paymentMethod === selectedPaymentMethod;

      // Date Range
      let matchesDate = true;
      if (selectedDateRange !== 'all') {
        const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
        const now = new Date();
        if (selectedDateRange === 'today') {
          matchesDate = invDate.toDateString() === now.toDateString();
        } else if (selectedDateRange === 'week') {
          const diffDays = (now.getTime() - invDate.getTime()) / (1000 * 3600 * 24);
          matchesDate = diffDays <= 7;
        } else if (selectedDateRange === 'month') {
          matchesDate =
            invDate.getMonth() === now.getMonth() && invDate.getFullYear() === now.getFullYear();
        }
      }

      return matchesSearch && matchesStatus && matchesPayment && matchesDate;
    });

    const sorted = [...list];
    if (invoiceSort === 'amount_desc') {
      sorted.sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0));
    } else if (invoiceSort === 'amount_asc') {
      sorted.sort((a, b) => (a.totalAmount || 0) - (b.totalAmount || 0));
    } else if (invoiceSort === 'client_asc') {
      sorted.sort((a, b) => (a.clientName || '').localeCompare(b.clientName || ''));
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.paidAt || b.createdAt || 0).getTime() -
          new Date(a.paidAt || a.createdAt || 0).getTime()
      );
    }
    return sorted;
  }, [invoices, searchQuery, selectedStatus, selectedPaymentMethod, selectedDateRange, invoiceSort]);

  const invoiceFacetCounts = useMemo(() => {
    const now = new Date();
    const dates = { all: invoices.length, today: 0, week: 0, month: 0 };
    const statuses: Record<string, number> = { all: invoices.length, paid: 0, refunded: 0, cancelled: 0 };
    const payments: Record<string, number> = {
      all: invoices.length,
      upi: 0,
      card: 0,
      cash: 0,
      wallet: 0,
      split: 0,
    };
    invoices.forEach(inv => {
      const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
      if (invDate.toDateString() === now.toDateString()) dates.today += 1;
      if ((now.getTime() - invDate.getTime()) / (1000 * 3600 * 24) <= 7) dates.week += 1;
      if (invDate.getMonth() === now.getMonth() && invDate.getFullYear() === now.getFullYear()) dates.month += 1;
      statuses[inv.status] = (statuses[inv.status] || 0) + 1;
      payments[inv.paymentMethod] = (payments[inv.paymentMethod] || 0) + 1;
    });
    return { dates, statuses, payments };
  }, [invoices]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedStatus, selectedPaymentMethod, selectedDateRange, invoiceSort]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const totalBilled = filteredInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const totalTax = filteredInvoices.reduce(
      (sum, inv) => sum + ((inv.cgstAmount || 0) + (inv.sgstAmount || 0)),
      0
    );
    const paidInvoices = filteredInvoices.filter(i => i.status === 'paid');
    const totalPaid = paidInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const digitalCount = filteredInvoices.filter(i => ['upi', 'card', 'split'].includes(i.paymentMethod)).length;
    const digitalShare = filteredInvoices.length > 0 ? Math.round((digitalCount / filteredInvoices.length) * 100) : 0;
    const avgBill = filteredInvoices.length > 0 ? Math.round(totalBilled / filteredInvoices.length) : 0;

    return {
      totalBilled,
      totalTax,
      totalPaid,
      digitalShare,
      avgBill,
      count: filteredInvoices.length
    };
  }, [filteredInvoices]);

  // WhatsApp Dispatch Handler
  const handleSendWhatsApp = async (invoice: SalonInvoice) => {
    setIsSendingWhatsApp(true);
    try {
      const res = await apiClient<{ success: boolean; message: string }>(
        `/api/salon/invoices/${invoice._id}/send-whatsapp`,
        { method: 'POST' }
      );
      if (res && res.success) {
        showToast(`WhatsApp tax receipt dispatched to ${invoice.clientPhone}!`);
        setInvoices(prev =>
          prev.map(i => (i._id === invoice._id ? { ...i, whatsappReceiptSent: true } : i))
        );
        if (activeInvoice && activeInvoice._id === invoice._id) {
          setActiveInvoice(prev => (prev ? { ...prev, whatsappReceiptSent: true } : null));
        }
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to dispatch WhatsApp receipt.');
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  // Status Update (Refund / Void)
  const handleUpdateStatus = async (invoiceId: string, newStatus: string) => {
    try {
      const res = await apiClient<{ success: boolean; invoice: SalonInvoice }>(
        `/api/salon/invoices/${invoiceId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: newStatus, notes: `Status manually updated to ${newStatus}` })
        }
      );
      if (res && res.success) {
        showToast(`Invoice #${res.invoice.invoiceId} marked as ${newStatus}!`);
        setInvoices(prev => prev.map(i => (i._id === invoiceId ? res.invoice : i)));
        if (activeInvoice && activeInvoice._id === invoiceId) {
          setActiveInvoice(res.invoice);
        }
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to update invoice status.');
    }
  };

  // CSV Export
  const handleExportCSV = () => {
    if (filteredInvoices.length === 0) {
      showToast('No invoices to export.');
      return;
    }

    const headers = [
      'Invoice ID',
      'Date',
      'Client Name',
      'Client Phone',
      'Subtotal',
      'Discount',
      'CGST (9%)',
      'SGST (9%)',
      'Total Amount',
      'Payment Mode',
      'Status',
      'WhatsApp Sent'
    ];

    const rows = filteredInvoices.map(i => [
      i.invoiceId,
      new Date(i.paidAt || i.createdAt || Date.now()).toLocaleDateString('en-IN'),
      `"${i.clientName}"`,
      i.clientPhone,
      i.subtotal,
      i.discountAmount,
      i.cgstAmount,
      i.sgstAmount,
      i.totalAmount,
      i.paymentMethod.toUpperCase(),
      i.status.toUpperCase(),
      i.whatsappReceiptSent ? 'YES' : 'NO'
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map(e => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `salon_invoices_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Exported CSV tax report successfully!');
  };

  const handleToggleInvoiceDetail = (inv: SalonInvoice) => {
    setIsNewBillOpen(false);
    if (isDetailModalOpen && activeInvoice?._id === inv._id) {
      setIsDetailModalOpen(false);
      return;
    }
    setActiveInvoice(inv);
    setIsDetailModalOpen(true);
  };

  const handleOpenNewBill = () => {
    setIsDetailModalOpen(false);
    setActiveInvoice(null);
    setIsNewBillOpen(true);
  };

  const handleAddItem = (serviceId: string) => {
    const srv = availableServices.find(s => s.id === serviceId);
    if (!srv) return;

    setBillItems(prev => {
      const existingIdx = prev.findIndex(item => item.itemId === srv.id);
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx
            ? { ...item, quantity: item.quantity + 1, totalPrice: (item.quantity + 1) * item.unitPrice }
            : item
        );
      }
      return [
        ...prev,
        {
          id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          itemId: srv.id,
          itemType: 'service',
          name: srv.name,
          category: srv.category,
          quantity: 1,
          unitPrice: srv.price,
          totalPrice: srv.price,
          staffId: SALON_STYLISTS[0]?.name || 'Rahul M.',
          staffName: SALON_STYLISTS[0]?.name || 'Rahul M.'
        }
      ];
    });
    setSelectedServiceToAdd('');
  };

  const handleRemoveItem = (cartItemId: string) => {
    setBillItems(prev => prev.filter(item => item.id !== cartItemId));
  };

  const handleUpdateItemQty = (cartItemId: string, delta: number) => {
    setBillItems(prev =>
      prev.map(item => {
        if (item.id !== cartItemId) return item;
        const newQty = Math.max(1, item.quantity + delta);
        return {
          ...item,
          quantity: newQty,
          totalPrice: newQty * item.unitPrice
        };
      })
    );
  };

  const handleUpdateItemStaff = (cartItemId: string, staffName: string) => {
    setBillItems(prev =>
      prev.map(item =>
        item.id === cartItemId ? { ...item, staffId: staffName, staffName } : item
      )
    );
  };

  const billSubtotal = useMemo(() => {
    return billItems.reduce((acc, it) => acc + it.totalPrice, 0);
  }, [billItems]);

  const billDiscountAmount = useMemo(() => {
    return Math.min(billDiscountValue || 0, billSubtotal);
  }, [billDiscountValue, billSubtotal]);

  const billTaxableAmount = Math.max(0, billSubtotal - billDiscountAmount);
  const billTaxRate = billApplyGST ? 18 : 0;
  const billCGST = billApplyGST ? Math.round((billTaxableAmount * 0.09) * 100) / 100 : 0;
  const billSGST = billApplyGST ? Math.round((billTaxableAmount * 0.09) * 100) / 100 : 0;
  const billTotalAmount = Math.round((billTaxableAmount + billCGST + billSGST) * 100) / 100;

  const handleCreateBill = async () => {
    if (!billClientName.trim()) {
      showToast('Please enter the client name');
      return;
    }
    if (!billClientPhone.trim()) {
      showToast('Please enter the client phone number');
      return;
    }
    if (billItems.length === 0) {
      showToast('Please add at least one service item to the bill');
      return;
    }

    setIsCreatingBill(true);
    try {
      const payload = {
        clientName: billClientName.trim(),
        clientPhone: billClientPhone.trim(),
        lineItems: billItems,
        subtotal: billSubtotal,
        discountType: 'fixed' as const,
        discountValue: billDiscountAmount,
        discountAmount: billDiscountAmount,
        taxPercentage: billTaxRate,
        cgstAmount: billCGST,
        sgstAmount: billSGST,
        totalAmount: billTotalAmount,
        paymentMethod: billPaymentMethod,
        notes: billNotes.trim() || `POS counter bill via ${billPaymentMethod.toUpperCase()}`
      };

      const res = await apiClient<{ success: boolean; invoice: SalonInvoice }>('/api/salon/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (res && res.success && res.invoice) {
        setInvoices(prev => [res.invoice, ...prev]);
        setIsNewBillOpen(false);
        setActiveInvoice(res.invoice);
        setIsDetailModalOpen(true);
        showToast(`Bill #${res.invoice.invoiceId} generated successfully!`);
      } else {
        const fallbackInv: SalonInvoice = {
          _id: `inv_${Date.now()}`,
          tenantId: tenant?.id || 'tharo-demo',
          invoiceId: `INV-SLN-${1000 + invoices.length + 1}`,
          clientName: billClientName.trim(),
          clientPhone: billClientPhone.trim(),
          lineItems: billItems,
          subtotal: billSubtotal,
          discountType: 'fixed',
          discountValue: billDiscountAmount,
          discountAmount: billDiscountAmount,
          taxPercentage: billTaxRate,
          cgstAmount: billCGST,
          sgstAmount: billSGST,
          totalAmount: billTotalAmount,
          paymentMethod: billPaymentMethod,
          status: 'paid',
          paidAt: new Date().toISOString(),
          notes: billNotes.trim() || `POS counter bill via ${billPaymentMethod.toUpperCase()}`,
          whatsappReceiptSent: false,
          createdAt: new Date().toISOString()
        };
        setInvoices(prev => [fallbackInv, ...prev]);
        setIsNewBillOpen(false);
        setActiveInvoice(fallbackInv);
        setIsDetailModalOpen(true);
        showToast(`Bill #${fallbackInv.invoiceId} generated successfully!`);
      }
    } catch (err) {
      console.error('Failed to create invoice via API:', err);
      const fallbackInv: SalonInvoice = {
        _id: `inv_${Date.now()}`,
        tenantId: tenant?.id || 'tharo-demo',
        invoiceId: `INV-SLN-${1000 + invoices.length + 1}`,
        clientName: billClientName.trim(),
        clientPhone: billClientPhone.trim(),
        lineItems: billItems,
        subtotal: billSubtotal,
        discountType: 'fixed',
        discountValue: billDiscountAmount,
        discountAmount: billDiscountAmount,
        taxPercentage: billTaxRate,
        cgstAmount: billCGST,
        sgstAmount: billSGST,
        totalAmount: billTotalAmount,
        paymentMethod: billPaymentMethod,
        status: 'paid',
        paidAt: new Date().toISOString(),
        notes: billNotes.trim() || `POS counter bill via ${billPaymentMethod.toUpperCase()}`,
        whatsappReceiptSent: false,
        createdAt: new Date().toISOString()
      };
      setInvoices(prev => [fallbackInv, ...prev]);
      setIsNewBillOpen(false);
      setActiveInvoice(fallbackInv);
      setIsDetailModalOpen(true);
      showToast(`Bill #${fallbackInv.invoiceId} generated successfully!`);
    } finally {
      setIsCreatingBill(false);
    }
  };

  const isInvoiceInspectorOpen = (isDetailModalOpen && Boolean(activeInvoice)) || isNewBillOpen;
  const filterController = useSalonFilterController(
    INVOICES_LEFT_RAIL_STORAGE_KEY,
    true,
    isInvoiceInspectorOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isInvoiceInspectorOpen,
    hasKpiRow: true,
    tableRowHeight: 62,
    gridCardHeight: 205,
    maxGridCols: 3,
  });
  const { pagedItems: paginatedInvoices } = useMemo(
    () => paginateSalonItems(filteredInvoices, currentPage, dynamicPageSize),
    [filteredInvoices, currentPage, dynamicPageSize]
  );
  const activeInvoiceFilterCount =
    (selectedPaymentMethod !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (selectedDateRange !== 'all' ? 1 : 0);

  const handleCloseInvoiceDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetInvoiceFilters = () => {
    setSearchQuery('');
    setSelectedPaymentMethod('all');
    setSelectedStatus('all');
    setSelectedDateRange('all');
    setInvoiceSort('date_desc');
  };

  return (
    <div className="flex items-start lg:items-stretch lg:flex-1 lg:h-full lg:min-h-0 lg:overflow-hidden min-w-0 animate-in fade-in duration-200">
      <div className="flex-1 min-w-0 space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-4 @container">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-teal-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-white" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ── TOP KPI PULSE CARDS ── */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 @[640px]:grid-cols-4 shrink-0">
        {/* Card 1: Gross Sales */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Gross Invoiced</span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            ₹{metrics.totalBilled.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold tabular-nums">
            <Check className="w-3 h-3" />
            <span>Across {metrics.count} bills</span>
          </p>
        </div>

        {/* Card 2: GST Collected */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">GST Collected (18%)</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            ₹{metrics.totalTax.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            CGST: ₹{Math.round(metrics.totalTax / 2).toLocaleString('en-IN')} · SGST: ₹{Math.round(metrics.totalTax / 2).toLocaleString('en-IN')}
          </p>
        </div>

        {/* Card 3: Digital Payments Share */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Digital / UPI Share</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {metrics.digitalShare}%
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">UPI, Card & Split settlement</p>
        </div>

        {/* Card 4: Average Bill Value */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Ticket Size</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            ₹{metrics.avgBill.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Per salon transaction</p>
        </div>
      </div>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + MAIN INVOICES WORKSPACE ── */}
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          ariaLabel="Invoice Filters and Operations"
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Primary Action + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters &amp; Operations
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeInvoiceFilterCount > 0 || invoiceSort !== 'date_desc' || searchQuery.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetInvoiceFilters}
                            className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleCloseInvoiceDrawer}
                          title="Close Filters Sidebar"
                          aria-label="Close Filters Sidebar"
                          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                        >
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenNewBill}
                      className="w-full h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[12.5px] font-semibold shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>New Bill</span>
                    </button>

                    <SalonToolbarSearch
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder="Search invoice #, client, item..."
                      enableSlashShortcut={filterController.isFilterVisible && filterController.mode !== 'mobile'}
                      className="w-full"
                    />
                  </div>

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonFilterDisclosureSection
                      title="Date Range"
                      summary={!openFilterSections.dateRange && selectedDateRange !== 'all' ? selectedDateRange : undefined}
                      isOpen={openFilterSections.dateRange}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, dateRange: !prev.dateRange }))}
                    >
                      <div className="space-y-0.5">
                        {([
                          { value: 'all', label: 'All Time', count: invoiceFacetCounts.dates.all },
                          { value: 'today', label: 'Today', count: invoiceFacetCounts.dates.today },
                          { value: 'week', label: 'Last 7 Days', count: invoiceFacetCounts.dates.week },
                          { value: 'month', label: 'This Month', count: invoiceFacetCounts.dates.month },
                        ] as const).map(item => {
                          const active = selectedDateRange === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setSelectedDateRange(item.value)}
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
                      summary={!openFilterSections.payment && selectedPaymentMethod !== 'all' ? (selectedPaymentMethod === 'upi' ? 'UPI' : selectedPaymentMethod.charAt(0).toUpperCase() + selectedPaymentMethod.slice(1)) : undefined}
                      isOpen={openFilterSections.payment}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, payment: !prev.payment }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          { value: 'all', label: 'All Modes', count: invoiceFacetCounts.payments.all },
                          { value: 'upi', label: 'UPI', count: invoiceFacetCounts.payments.upi },
                          { value: 'card', label: 'Card', count: invoiceFacetCounts.payments.card },
                          { value: 'cash', label: 'Cash', count: invoiceFacetCounts.payments.cash },
                          { value: 'wallet', label: 'Wallet', count: invoiceFacetCounts.payments.wallet },
                          { value: 'split', label: 'Split', count: invoiceFacetCounts.payments.split },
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
                      title="Status"
                      summary={!openFilterSections.status && selectedStatus !== 'all' ? selectedStatus : undefined}
                      isOpen={openFilterSections.status}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          { value: 'all', label: 'All Statuses', count: invoiceFacetCounts.statuses.all },
                          { value: 'paid', label: 'Paid', count: invoiceFacetCounts.statuses.paid },
                          { value: 'refunded', label: 'Refunded', count: invoiceFacetCounts.statuses.refunded },
                          { value: 'cancelled', label: 'Cancelled', count: invoiceFacetCounts.statuses.cancelled },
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

                    {/* Sort always visible */}
                    <div className="space-y-1.5 pt-0.5">
                      <div className="px-1 text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Sort
                      </div>
                      <SalonSelect
                        aria-label="Sort invoices"
                        value={invoiceSort}
                        onChange={e => setInvoiceSort(e.target.value as 'date_desc' | 'amount_desc' | 'amount_asc' | 'client_asc')}
                        className="w-full h-8 px-2.5 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="date_desc">Sort: Newest First</option>
                        <option value="amount_desc">Sort: Amount High to Low</option>
                        <option value="amount_asc">Sort: Amount Low to High</option>
                        <option value="client_asc">Sort: Client A to Z</option>
                      </SalonSelect>
                    </div>

                    <SalonFilterDisclosureSection
                      title="Quick Operations"
                      isOpen={openFilterSections.operations}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, operations: !prev.operations }))}
                    >
                      <button
                        type="button"
                        onClick={handleExportCSV}
                        className="w-full min-h-[32px] px-2.5 py-1.5 rounded-xl bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-2 transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                        <span>Export Invoices CSV</span>
                      </button>
                    </SalonFilterDisclosureSection>
                  </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
          {/* Unified Responsive Top Bar */}
          <SalonToolbarBar className="shrink-0 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
              <SalonFiltersToggleButton
                isOpen={filterController.isFilterVisible}
                onClick={filterController.toggleFilters}
                activeCount={activeInvoiceFilterCount}
              />

              {!filterController.isInlineDocked && (
                <SalonToolbarSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search invoice #, client, item..."
                  enableSlashShortcut={false}
                  className="w-36 @[560px]:w-52 @[760px]:w-64 max-w-full shrink-0"
                />
              )}

              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {filteredInvoices.length} {filteredInvoices.length === 1 ? 'invoice' : 'invoices'}
              </span>

              {(activeInvoiceFilterCount > 0 || invoiceSort !== 'date_desc' || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={handleResetInvoiceFilters}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredInvoices.length}
                currentPage={currentPage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
              />
              <SalonViewModeToggle
                layoutId="salon-invoices-view-mode"
                value={viewMode}
                onChange={setViewMode}
              />
              <SalonToolbarIconButton
                icon={
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                  />
                }
                label="Refresh"
                title="Refresh Invoices"
                onClick={fetchInvoices}
                disabled={isLoading}
              />
              {!filterController.isInlineDocked && (
                <>
                  <SalonToolbarIconButton
                    icon={<Download className="w-4 h-4 shrink-0" />}
                    label="Export CSV"
                    title="Export Invoices CSV"
                    onClick={handleExportCSV}
                  />
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="New Bill"
                    mobileLabel="New"
                    onClick={handleOpenNewBill}
                    isActive={isNewBillOpen}
                  />
                </>
              )}
            </div>
          </SalonToolbarBar>

      {/* ── INVOICES TABLE & LIST VIEW ── */}
      <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">

        {isLoading ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
            <p className="text-xs text-slate-500 font-medium">
              <span className="salon-active-shimmer">Loading salon tax invoices...</span>
            </p>
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No invoices found matching criteria</p>
            <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
              Try adjusting your search query, status filters, or check out a client in the POS module.
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            {paginatedInvoices.map(inv => {
              const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
              const firstItem = inv.lineItems?.[0];
              const additionalCount = (inv.lineItems?.length || 0) - 1;
              const taxTotal = (inv.cgstAmount || 0) + (inv.sgstAmount || 0);

              return (
                <div
                  key={`grid_${inv._id || inv.invoiceId}`}
                  onClick={() => handleToggleInvoiceDetail(inv)}
                  className="p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="tabular-nums font-bold text-teal-700 dark:text-teal-400 text-xs truncate">
                          {inv.invoiceId}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {invDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} ·{' '}
                          {invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold capitalize border shrink-0 ${
                          inv.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                            : inv.status === 'refunded'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/80'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {inv.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                        <span>{inv.status}</span>
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/70 dark:border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {inv.clientName}
                        </span>
                        <span className="tabular-nums text-[11px] text-slate-500 shrink-0">
                          {inv.clientPhone}
                        </span>
                      </div>
                      {firstItem && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {firstItem.name}
                          {additionalCount > 0 ? ` (+${additionalCount} more)` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2 pt-1">
                      <span className="text-[11px] font-medium capitalize text-slate-500 dark:text-slate-400">
                        {inv.paymentMethod}
                      </span>
                      <div className="text-right tabular-nums">
                        <span className="text-sm font-bold text-slate-950 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                        {taxTotal > 0 && (
                          <span className="text-[10px] text-slate-400 block">
                            Incl. ₹{taxTotal.toLocaleString('en-IN')} GST
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2"
                      onClick={e => e.stopPropagation()}
                    >
                      {inv.whatsappReceiptSent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Delivered</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsApp(inv)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleInvoiceDetail(inv)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table View */}
            <div className="hidden sm:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">WhatsApp</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginatedInvoices.map(inv => {
                  const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
                  const firstItem = inv.lineItems?.[0];
                  const additionalCount = (inv.lineItems?.length || 0) - 1;
                  const paymentLabel =
                    inv.paymentMethod === 'upi'
                      ? 'UPI'
                      : inv.paymentMethod === 'card'
                      ? 'Card'
                      : inv.paymentMethod === 'cash'
                      ? 'Cash'
                      : inv.paymentMethod === 'wallet'
                      ? 'Wallet'
                      : 'Split';

                  return (
                    <tr
                      key={inv._id || inv.invoiceId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition group"
                    >
                      {/* Invoice ID & Date */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                          {inv.invoiceId}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {invDate.toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short'
                          })}{' '}
                          · {invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      {/* Client Info */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {inv.clientName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-2 whitespace-nowrap tabular-nums mt-0.5">
                          <span>{inv.clientPhone}</span>
                          {onNavigateToChats && (
                            <button
                              type="button"
                              onClick={onNavigateToChats}
                              className="font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                              title="Chat on WhatsApp"
                            >
                              Chat
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Items Preview */}
                      <td className="py-3 px-4 max-w-[240px]">
                        {firstItem ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            {firstItem.itemType === 'service' ? (
                              <Scissors className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            ) : (
                              <Package className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            )}
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {firstItem.name}
                            </span>
                            {additionalCount > 0 && (
                              <span className="text-[11px] text-slate-400 font-medium tabular-nums shrink-0">
                                +{additionalCount}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {firstItem?.staffName && (
                          <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                            {firstItem.staffName}
                          </span>
                        )}
                      </td>

                      {/* Payment Method */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {inv.paymentMethod === 'upi' && <QrCode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                          {inv.paymentMethod === 'card' && <CreditCard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                          {inv.paymentMethod === 'cash' && <DollarSign className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                          {paymentLabel}
                        </span>
                      </td>

                      {/* Net Amount */}
                      <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </div>
                        {inv.discountAmount > 0 && (
                          <div className="text-[11px] text-rose-500">
                            -₹{inv.discountAmount.toLocaleString('en-IN')} off
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium capitalize ${
                            inv.status === 'paid'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : inv.status === 'refunded'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {inv.status === 'paid' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          <span>{inv.status}</span>
                        </span>
                      </td>

                      {/* WhatsApp Receipt Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {inv.whatsappReceiptSent ? (
                          <span
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                            title="WhatsApp receipt delivered"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Delivered</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSendWhatsApp(inv)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                            title="Send WhatsApp Receipt"
                          >
                            <Send className="w-3 h-3 shrink-0" />
                            <span>Send</span>
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceDetail(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="View Full Bill"
                          >
                            <Eye className="w-3.5 h-3.5" />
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
            {paginatedInvoices.map(inv => {
              const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
              const firstItem = inv.lineItems?.[0];
              const additionalCount = (inv.lineItems?.length || 0) - 1;

              return (
                <div
                  key={`mob_${inv._id || inv.invoiceId}`}
                  className="p-4 space-y-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
                >
                  {/* Top Row: Invoice ID, Date & Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="tabular-nums font-bold text-teal-600 dark:text-teal-400 text-xs">
                        {inv.invoiceId}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {invDate.toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short'
                        })}{' '}
                        • {invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold capitalize ${
                        inv.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : inv.status === 'refunded'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {inv.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                      {inv.status}
                    </span>
                  </div>

                  {/* Middle Row: Client & Items Summary */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {inv.clientName}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-400">
                        {inv.clientPhone}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                      {firstItem && (
                        <span>
                          {firstItem.name}
                          {additionalCount > 0 && (
                            <span className="ml-1 text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                              +{additionalCount} more
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="pt-1 flex items-center justify-between border-t border-slate-200/50 dark:border-slate-800/60 text-[10.5px]">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold capitalize ${
                          inv.paymentMethod === 'upi'
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : inv.paymentMethod === 'card'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : inv.paymentMethod === 'cash'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : inv.paymentMethod === 'wallet'
                            ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {inv.paymentMethod === 'upi' && <QrCode className="w-3 h-3" />}
                        {inv.paymentMethod === 'card' && <CreditCard className="w-3 h-3" />}
                        {inv.paymentMethod === 'cash' && <DollarSign className="w-3 h-3" />}
                        {inv.paymentMethod}
                      </span>

                      <span className="tabular-nums font-bold text-xs text-slate-900 dark:text-white">
                        ₹{inv.totalAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Row: Actions */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div>
                      {inv.whatsappReceiptSent ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>WhatsApp Delivered</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsApp(inv)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Send WhatsApp</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleInvoiceDetail(inv)}
                      className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Bill</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      </div>
      </div>
      </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          IN-PLACE SPLIT INSPECTOR: NEW POS BILL DRAWER & TAX INVOICE RECEIPT
          ───────────────────────────────────────────────────────────────────────────── */}
      <SalonSplitInspector
        isOpen={isInvoiceInspectorOpen}
        panelKey={isNewBillOpen ? 'new-pos-bill' : activeInvoice ? `invoice-${activeInvoice._id}` : null}
        onClose={() => {
          setIsDetailModalOpen(false);
          setIsNewBillOpen(false);
        }}
        ariaLabel={isNewBillOpen ? 'New POS Bill Drawer' : 'Tax Invoice Inspector'}
        widthClassName={isNewBillOpen ? 'w-[360px] xl:w-[420px] 2xl:w-[460px]' : 'w-[324px] xl:w-[364px] 2xl:w-[400px]'}
      >
        {isNewBillOpen ? (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Drawer Header */}
            <div className="px-4 py-3.5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                    New POS Bill
                  </h3>
                  <p className="text-[10px] text-slate-400 truncate">
                    Counter checkout and instant tax settlement
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onNavigateToPOS && (
                  <button
                    type="button"
                    onClick={onNavigateToPOS}
                    className="text-[11px] font-semibold text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-300 transition cursor-pointer"
                    title="Switch to full POS register"
                  >
                    Full POS
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsNewBillOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Form Body */}
            <div className="p-4 flex-1 overflow-y-auto overscroll-contain space-y-4 text-xs">
              {/* Client Info Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Client Details</label>
                  <button
                    type="button"
                    onClick={() => {
                      setBillClientName('Walk-in Guest');
                      setBillClientPhone('+91 98000 12345');
                    }}
                    className="text-[10px] text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Set Walk-in
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={billClientName}
                      onChange={e => setBillClientName(e.target.value)}
                      placeholder="Client Name"
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={billClientPhone}
                      onChange={e => setBillClientPhone(e.target.value)}
                      placeholder="Phone (+91)"
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Service & Product Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Services & Items</label>
                  <span className="text-[10px] text-slate-400">{billItems.length} items added</span>
                </div>
                <div className="flex items-center gap-2">
                  <SalonSelect
                    value={selectedServiceToAdd}
                    onChange={e => {
                      if (e.target.value) handleAddItem(e.target.value);
                    }}
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                  >
                    <option value="">+ Add service to bill...</option>
                    {availableServices.map(srv => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name} • ₹{srv.price}
                      </option>
                    ))}
                  </SalonSelect>
                </div>

                {/* Line Items List */}
                <div className="space-y-2">
                  {billItems.length === 0 ? (
                    <div className="py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                      <p className="text-xs text-slate-500">No items on bill</p>
                      <p className="text-[10px] text-slate-400">Select a service above to start billing</p>
                    </div>
                  ) : (
                    billItems.map(item => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                              {item.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              ₹{item.unitPrice.toLocaleString('en-IN')} each
                            </p>
                          </div>
                          <span className="font-bold text-xs text-slate-900 dark:text-white tabular-nums">
                            ₹{item.totalPrice.toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/50 dark:border-slate-800 text-[11px]">
                          {/* Stylist Selector */}
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-400">Stylist:</span>
                            <SalonSelect
                              value={item.staffName || ''}
                              onChange={e => handleUpdateItemStaff(item.id, e.target.value)}
                              className="px-1.5 py-0.5 rounded border border-slate-200/70 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 focus:outline-none"
                            >
                              {SALON_STYLISTS.map(s => (
                                <option key={s.id} value={s.name}>
                                  {s.name}
                                </option>
                              ))}
                            </SalonSelect>
                          </div>

                          {/* Quantity Controls & Delete */}
                          <div className="flex items-center gap-2">
                            <div className="flex items-center border border-slate-200/80 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800">
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(item.id, -1)}
                                className="px-1.5 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <span className="px-2 py-0.5 text-[11px] tabular-nums font-semibold text-slate-800 dark:text-slate-200 min-w-[20px] text-center">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(item.id, 1)}
                                className="px-1.5 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                              >
                                <Plus className="w-2.5 h-2.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="p-1 text-slate-400 hover:text-red-600 transition"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Discount & GST Controls */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={billApplyGST}
                      onChange={e => setBillApplyGST(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-slate-400"
                    />
                    <span>Apply 18% GST (9% CGST + 9% SGST)</span>
                  </label>
                  <span className="text-[11px] tabular-nums text-slate-500">
                    ₹{(billCGST + billSGST).toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/50 dark:border-slate-800">
                  <span className="text-[11px] text-slate-600 dark:text-slate-300">Discount (₹):</span>
                  <input
                    type="number"
                    min="0"
                    value={billDiscountValue || ''}
                    onChange={e => setBillDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-24 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-right tabular-nums text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Settlement Method</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['upi', 'cash', 'card', 'split'] as const).map(method => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setBillPaymentMethod(method)}
                      className={`py-1.5 rounded-xl text-xs font-semibold capitalize border transition cursor-pointer ${
                        billPaymentMethod === method
                          ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bill Notes (Optional) */}
              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Notes (Optional)</label>
                <input
                  type="text"
                  value={billNotes}
                  onChange={e => setBillNotes(e.target.value)}
                  placeholder="e.g. Counter discount or appointment ref"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>

              {/* Financial Calculation Breakdown */}
              <div className="p-3.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Subtotal</span>
                  <span className="tabular-nums">₹{billSubtotal.toLocaleString('en-IN')}</span>
                </div>
                {billDiscountAmount > 0 && (
                  <div className="flex justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                    <span>Discount</span>
                    <span className="tabular-nums">-₹{billDiscountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {billApplyGST && (
                  <>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>CGST (9%)</span>
                      <span className="tabular-nums">₹{billCGST.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>SGST (9%)</span>
                      <span className="tabular-nums">₹{billSGST.toLocaleString('en-IN')}</span>
                    </div>
                  </>
                )}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-baseline">
                  <span className="font-bold text-xs text-slate-900 dark:text-white">Total Amount</span>
                  <span className="font-extrabold text-base text-slate-900 dark:text-white tabular-nums">
                    ₹{billTotalAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Sticky Drawer Footer */}
            <div className="p-4 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2 bg-white/95 dark:bg-[#14151a]/95 shrink-0">
              <button
                type="button"
                onClick={() => setIsNewBillOpen(false)}
                className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateBill}
                disabled={isCreatingBill || billItems.length === 0}
                className="flex-[2] py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
              >
                {isCreatingBill ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Settling Bill...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Create & Settle Bill</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : isDetailModalOpen && activeInvoice ? (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Modal Header */}
              <div className="px-4 py-3.5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      GST Tax Invoice • {activeInvoice.invoiceId}
                    </h3>
                    <p className="text-[10px] text-slate-400 tabular-nums truncate">
                      Official Settlement Receipt & Audit Voucher
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

          {/* Modal Scrollable Body: Realistic Tax Receipt Layout */}
          <div className="p-4 flex-1 overflow-y-auto overscroll-contain scrollbar-none space-y-4 text-xs">
              {/* Salon Clinic Header */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-center space-y-1">
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {tenant?.name || 'Tharo Salon & Spa Flagship'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  GSTIN: <span className="tabular-nums font-semibold">32AABCT9981K1Z2</span> • SAC: 999721
                </p>
                <p className="text-[10px] text-slate-400">
                  Mavoor Road, Kozhikode, Kerala • Helpline: +91 98765 43210
                </p>
              </div>

              {/* Client & Billing Meta Info */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10.5px] font-semibold">Billed To</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    {activeInvoice.clientName}
                  </span>
                  <span className="text-slate-500 tabular-nums">{activeInvoice.clientPhone}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[10.5px] font-semibold">Settlement</span>
                  <span className="font-bold text-teal-600 dark:text-teal-400 block capitalize">
                    {activeInvoice.paymentMethod}
                  </span>
                  <span className="text-slate-400 tabular-nums text-[10px]">
                    {new Date(activeInvoice.paidAt || activeInvoice.createdAt || Date.now()).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Itemized Line Items Table */}
              <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3">Item / Treatment</th>
                      <th className="py-2 px-2 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {activeInvoice.lineItems?.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                            {item.name}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {item.itemType === 'service' ? 'Service' : 'Retail'} • Stylist: {item.staffName || 'Floor Staff'}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums">{item.quantity || 1}</td>
                        <td className="py-2 px-3 text-right tabular-nums">₹{item.unitPrice.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold">₹{item.totalPrice.toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Tax & Discount Summary */}
              <div className="space-y-1.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal:</span>
                  <span className="tabular-nums">₹{activeInvoice.subtotal.toLocaleString('en-IN')}</span>
                </div>
                {activeInvoice.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-500 font-semibold">
                    <span>Discount ({activeInvoice.couponCode || 'Promo'}):</span>
                    <span className="tabular-nums">-₹{activeInvoice.discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>CGST (9%):</span>
                  <span className="tabular-nums">₹{activeInvoice.cgstAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>SGST (9%):</span>
                  <span className="tabular-nums">₹{activeInvoice.sgstAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-slate-900 dark:text-white border-t border-slate-200 dark:border-slate-800 pt-2">
                  <span>Grand Total (Settled):</span>
                  <span className="tabular-nums text-teal-600 dark:text-teal-400">
                    ₹{activeInvoice.totalAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Status & Refund Control */}
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-slate-400">
                  Status: <strong className="text-emerald-600 capitalize">{activeInvoice.status}</strong>
                </span>

                {activeInvoice.status === 'paid' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(activeInvoice._id, 'refunded')}
                    className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Void / Mark as Refunded
                  </button>
                )}
              </div>
            </div>

            {/* Modal Action Buttons */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
              <button
                type="button"
                onClick={() => handleSendWhatsApp(activeInvoice)}
                disabled={isSendingWhatsApp}
                className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isSendingWhatsApp
                    ? 'Dispatching via Meta API...'
                    : activeInvoice.whatsappReceiptSent
                    ? 'Re-Send WhatsApp Tax Receipt'
                    : 'Send WhatsApp Bill to Client'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    showToast('Opening thermal print dialog...');
                    window.print();
                  }}
                  className="py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Receipt</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </SalonSplitInspector>
    </div>
  );
};

export default SalonInvoicesView;
