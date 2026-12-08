'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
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
  ListChecks,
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
  PanelLeftClose,
  List,
  LayoutGrid,
  Copy,
  ExternalLink,
  Gift,
  Globe,
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonInvoice,
  SalonCartItem,
  SalonService,
  SalonStaff,
  SalonPackageTemplate,
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroSmoothSparkline,
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  SalonTaxInvoiceDocument,
  formatPaymentMethodLabel,
  printSalonTaxInvoice,
} from './SalonTaxInvoiceDocument';

interface SalonInvoicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onNavigateToChats?: () => void;
  onBack?: () => void;
  showKpiWidgets?: boolean;
}

const INVOICES_LEFT_RAIL_STORAGE_KEY = 'salon_invoices_left_rail_open';

export const SalonInvoicesView: React.FC<SalonInvoicesViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToPOS,
  onNavigateToChats,
  onBack,
  showKpiWidgets = true,
}) => {
  // State
  const [invoices, setInvoices] = useState<SalonInvoice[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const effectiveSearchQuery = searchQuery === '' ? '' : debouncedSearchQuery;
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('all');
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
  const [invoiceSort, setInvoiceSort] = useState<'date_desc' | 'amount_desc' | 'amount_asc' | 'client_asc'>('date_desc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [openFilterSections, setOpenFilterSections] = useState({
    dateRange: true,
    status: false,
    payment: false,
    sort: true,
  });

  // Modal & Inspector State
  const [activeInvoice, setActiveInvoice] = useState<SalonInvoice | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isNewBillOpen, setIsNewBillOpen] = useState<boolean>(false);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastIsError, setToastIsError] = useState<boolean>(false);

  // New POS Bill Form State
  const [availableServices, setAvailableServices] = useState<Array<{ id: string; name: string; price: number; category: string }>>([]);
  const [availablePackages, setAvailablePackages] = useState<SalonPackageTemplate[]>([]);
  const [availableStylists, setAvailableStylists] = useState<Array<{ id: string; name: string }>>([]);
  const [branchMeta, setBranchMeta] = useState<{
    gstin?: string;
    address?: string;
    branchName?: string;
    phone?: string;
    email?: string;
    upiVpa?: string;
  }>({});
  const [billClientName, setBillClientName] = useState<string>('');
  const [billClientPhone, setBillClientPhone] = useState<string>('');
  const [billClientGstin, setBillClientGstin] = useState<string>('');
  const [billItems, setBillItems] = useState<SalonCartItem[]>([]);
  const [selectedServiceToAdd, setSelectedServiceToAdd] = useState<string>('');
  const [billPaymentMethod, setBillPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'split' | 'wallet' | 'online_link'>('upi');
  const [billStatusMode, setBillStatusMode] = useState<'paid' | 'pending'>('paid');
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [billApplyGST, setBillApplyGST] = useState<boolean>(true);
  const [billNotes, setBillNotes] = useState<string>('');
  const [isCreatingBill, setIsCreatingBill] = useState<boolean>(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const showToast = (msg: string, isError = false) => {
    setToastIsError(isError);
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Invoices & Reference Catalogs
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

  const fetchCatalogContext = async () => {
    const [svcRes, pkgRes, staffRes, settingsRes] = await Promise.allSettled([
      apiClient<{ services: SalonService[] }>('/api/salon/services'),
      apiClient<{ templates: SalonPackageTemplate[] }>('/api/salon/packages/templates'),
      apiClient<{ staff: SalonStaff[] }>('/api/salon/staff'),
      apiClient<{
        settings?: {
          gstin?: string;
          address?: string;
          branchName?: string;
          phone?: string;
          email?: string;
          upiVpa?: string;
        };
        gstin?: string;
        address?: string;
        branchName?: string;
        phone?: string;
        email?: string;
        upiVpa?: string;
      }>('/api/salon/schedule/settings'),
    ]);
    if (svcRes.status === 'fulfilled' && svcRes.value?.services) {
      setAvailableServices(
        svcRes.value.services.map(s => ({
          id: s._id,
          name: s.name,
          price: s.price,
          category: s.category
        }))
      );
    }
    if (pkgRes.status === 'fulfilled' && Array.isArray(pkgRes.value?.templates)) {
      setAvailablePackages(pkgRes.value.templates.filter(p => p.isActive !== false));
    }
    if (staffRes.status === 'fulfilled' && staffRes.value?.staff) {
      setAvailableStylists(
        staffRes.value.staff
          .filter(s => s.isActive !== false)
          .map(s => ({ id: s._id, name: s.name }))
      );
    }
    if (settingsRes.status === 'fulfilled' && settingsRes.value) {
      const s = settingsRes.value.settings || settingsRes.value;
      setBranchMeta({
        gstin: s.gstin || '',
        address: s.address || '',
        branchName: s.branchName || '',
        phone: s.phone || '',
        email: s.email || '',
        upiVpa: s.upiVpa || '',
      });
    }
  };

  useEffect(() => {
    fetchInvoices();
    fetchCatalogContext();
    const handleSalonUpdate = () => {
      fetchInvoices();
      fetchCatalogContext();
    };
    window.addEventListener('salon-data-updated', handleSalonUpdate);
    window.addEventListener('salon-staff-updated', fetchCatalogContext);
    return () => {
      window.removeEventListener('salon-data-updated', handleSalonUpdate);
      window.removeEventListener('salon-staff-updated', fetchCatalogContext);
    };
  }, []);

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

  const matchesInvoiceDateWindow = useCallback(
    (inv: SalonInvoice, windowBounds: { startIso: string; endIso: string } | null): boolean => {
      if (!windowBounds || !windowBounds.startIso || !windowBounds.endIso) return true;
      const invIso = toLocalIsoDateString(inv.paidAt || inv.createdAt);
      if (!invIso) return false;
      return invIso >= windowBounds.startIso && invIso <= windowBounds.endIso;
    },
    [toLocalIsoDateString]
  );

  // Filtered & Sorted Invoices
  const filteredInvoices = useMemo(() => {
    const list = invoices.filter(inv => {
      // Search
      const q = effectiveSearchQuery.toLowerCase().trim();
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

      // Date & Financial Year
      const matchesDate = !activeDateWindow || matchesInvoiceDateWindow(inv, activeDateWindow);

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
  }, [
    invoices,
    effectiveSearchQuery,
    selectedStatus,
    selectedPaymentMethod,
    activeDateWindow,
    matchesInvoiceDateWindow,
    invoiceSort,
  ]);

  const invoiceFacetCounts = useMemo(() => {
    const statuses: Record<string, number> = { all: invoices.length, paid: 0, pending: 0, refunded: 0, cancelled: 0 };
    const payments: Record<string, number> = {
      all: invoices.length,
      upi: 0,
      card: 0,
      cash: 0,
      wallet: 0,
      split: 0,
      online_link: 0,
    };
    invoices.forEach(inv => {
      statuses[inv.status] = (statuses[inv.status] || 0) + 1;
      payments[inv.paymentMethod] = (payments[inv.paymentMethod] || 0) + 1;
    });
    return { statuses, payments };
  }, [invoices]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedStatus, selectedPaymentMethod, activeDateWindow, invoiceSort]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const totalBilled = filteredInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const totalTax = filteredInvoices.reduce(
      (sum, inv) => sum + ((inv.cgstAmount || 0) + (inv.sgstAmount || 0)),
      0
    );
    const paidInvoices = filteredInvoices.filter((i) => i.status === 'paid');
    const pendingInvoices = filteredInvoices.filter((i) => i.status === 'pending' || i.status === 'draft');
    const refundedInvoices = filteredInvoices.filter((i) => i.status === 'refunded');
    const totalPaid = paidInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const pendingAmount = pendingInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const refundedAmount = refundedInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const totalDiscountAmount = filteredInvoices.reduce((sum, inv) => sum + (inv.discountAmount || 0), 0);
    const couponCount = filteredInvoices.filter((i) => Boolean(i.couponCode?.trim())).length;
    const totalLeakage = totalDiscountAmount + refundedAmount;
    const b2bGstinCount = filteredInvoices.filter((i) => Boolean(i.clientGstin?.trim())).length;

    let upiAmt = 0;
    let cardAmt = 0;
    let cashAmt = 0;
    let otherAmt = 0;
    filteredInvoices.forEach((inv) => {
      const amt = inv.totalAmount || 0;
      if (inv.paymentMethod === 'upi') upiAmt += amt;
      else if (inv.paymentMethod === 'card') cardAmt += amt;
      else if (inv.paymentMethod === 'cash') cashAmt += amt;
      else otherAmt += amt;
    });
    const tenderTotal = Math.max(upiAmt + cardAmt + cashAmt + otherAmt, 1);
    const upiPct = Math.round((upiAmt / tenderTotal) * 100);
    const cardPct = Math.round((cardAmt / tenderTotal) * 100);
    const cashPct = Math.round((cashAmt / tenderTotal) * 100);
    const otherPct = Math.max(0, 100 - upiPct - cardPct - cashPct);

    const digitalCount = filteredInvoices.filter((i) =>
      ['upi', 'card', 'split', 'online_link'].includes(i.paymentMethod)
    ).length;
    const digitalShare = filteredInvoices.length > 0 ? Math.round((digitalCount / filteredInvoices.length) * 100) : 0;
    const collectionRatePct = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 100;
    const avgBill = filteredInvoices.length > 0 ? Math.round(totalBilled / filteredInvoices.length) : 0;
    const recentTrend = filteredInvoices
      .slice(0, 6)
      .reverse()
      .map((inv) => Number(inv.totalAmount || 0));
    const settledTrend =
      recentTrend.length >= 2
        ? recentTrend
        : [Math.max(totalPaid, 0), Math.max(totalBilled, 0)];

    return {
      totalBilled,
      totalTax,
      totalPaid,
      pendingAmount,
      pendingCount: pendingInvoices.length,
      refundedAmount,
      refundedCount: refundedInvoices.length,
      totalDiscountAmount,
      couponCount,
      totalLeakage,
      b2bGstinCount,
      upiPct,
      cardPct,
      cashPct,
      otherPct,
      digitalShare,
      collectionRatePct,
      avgBill,
      settledTrend,
      count: filteredInvoices.length,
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
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
          window.dispatchEvent(new CustomEvent('salon-data-updated'));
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

  const handleAddItem = (encodedValue: string) => {
    const defaultStylist = availableStylists[0];
    if (encodedValue.startsWith('pkg:')) {
      const pkgId = encodedValue.slice(4);
      const pkg = availablePackages.find(p => p._id === pkgId);
      if (!pkg) return;
      setBillItems(prev => {
        const existingIdx = prev.findIndex(item => item.itemId === pkg._id && item.itemType === 'package');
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
            itemId: pkg._id,
            itemType: 'package',
            name: pkg.name,
            category: pkg.category || 'Package Pass',
            quantity: 1,
            unitPrice: pkg.price,
            totalPrice: pkg.price,
            sessionsCount: pkg.sessionsCount,
            validityDays: pkg.validityDays,
            packageDescription: pkg.description,
            hsnSac: '999721',
            staffId: defaultStylist?.id || 'floor_staff',
            staffName: defaultStylist?.name || 'Floor Staff',
          },
        ];
      });
      setSelectedServiceToAdd('');
      return;
    }

    const serviceId = encodedValue.startsWith('srv:') ? encodedValue.slice(4) : encodedValue;
    const srv = availableServices.find(s => s.id === serviceId);
    if (!srv) return;

    setBillItems(prev => {
      const existingIdx = prev.findIndex(item => item.itemId === srv.id && item.itemType === 'service');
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
          hsnSac: '999721',
          staffId: defaultStylist?.id || 'floor_staff',
          staffName: defaultStylist?.name || 'Floor Staff'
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
    const matched = availableStylists.find(s => s.name === staffName || s.id === staffName);
    setBillItems(prev =>
      prev.map(item =>
        item.id === cartItemId
          ? {
              ...item,
              staffId: matched?.id || staffName || 'floor_staff',
              staffName: matched?.name || staffName || 'Floor Staff'
            }
          : item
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
      const isOnlinePending = billStatusMode === 'pending';
      const payload = {
        clientName: billClientName.trim(),
        clientPhone: billClientPhone.trim(),
        ...(billClientGstin.trim() ? { clientGstin: billClientGstin.trim().toUpperCase() } : {}),
        lineItems: billItems,
        subtotal: billSubtotal,
        discountType: 'fixed' as const,
        discountValue: billDiscountAmount,
        discountAmount: billDiscountAmount,
        taxPercentage: billTaxRate,
        cgstAmount: billCGST,
        sgstAmount: billSGST,
        totalAmount: billTotalAmount,
        paymentMethod: isOnlinePending ? 'online_link' : billPaymentMethod,
        status: billStatusMode,
        sendWhatsApp: isOnlinePending,
        notes:
          billNotes.trim() ||
          (isOnlinePending
            ? 'Online payment invoice dispatched'
            : `POS counter bill via ${billPaymentMethod.toUpperCase()}`)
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
        setBillItems([]);
        setBillNotes('');
        setBillDiscountValue(0);
        setBillClientName('');
        setBillClientPhone('');
        setBillClientGstin('');
        setBillStatusMode('paid');
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        showToast(
          isOnlinePending
            ? `Online invoice #${res.invoice.invoiceId} created & sent`
            : `Bill #${res.invoice.invoiceId} generated successfully`
        );
      } else {
        showToast('Unable to generate invoice. Please retry.', true);
      }
    } catch (err: any) {
      console.error('Failed to create invoice via API:', err);
      showToast(err?.message || 'Failed to generate invoice. Please check your connection.', true);
    } finally {
      setIsCreatingBill(false);
    }
  };

  const resolvePublicInvoiceUrl = (invoice: SalonInvoice): string => {
    if (invoice.paymentLinkUrl) return invoice.paymentLinkUrl;
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/pay/salon/${invoice._id}`;
    }
    return `/pay/salon/${invoice._id}`;
  };

  const handleCopyPaymentLink = async (invoice: SalonInvoice) => {
    const link = resolvePublicInvoiceUrl(invoice);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLinkId(invoice._id);
      showToast('Online invoice link copied to clipboard');
      setTimeout(() => setCopiedLinkId(null), 2200);
    } catch {
      showToast('Unable to copy invoice link', true);
    }
  };

  const handlePrintInvoice = (invoice: SalonInvoice, mode: 'a4' | 'thermal' = 'a4') => {
    printSalonTaxInvoice(
      invoice,
      {
        ...branchMeta,
        fallbackName: tenant?.name || branchMeta.branchName || 'Salon Branch',
      },
      mode
    );
  };

  const isInvoiceInspectorOpen = (isDetailModalOpen && Boolean(activeInvoice)) || isNewBillOpen;
  const [highlightedInvoiceId, triggerInvoicePulse] = useSalonAtlasReturnPulse();
  const invoicesCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    INVOICES_LEFT_RAIL_STORAGE_KEY,
    true,
    isInvoiceInspectorOpen
  );
  useSalonGridZoomGesture({
    containerRef: invoicesCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isInvoiceInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 140,
    mobileCardHeight: 112,
    maxGridCols: 4,
    containerRef: invoicesCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });
  useSalonAnchorPage({
    items: filteredInvoices,
    getItemId: (inv) => inv._id || inv.invoiceId,
    activeId:
      highlightedInvoiceId ||
      (isDetailModalOpen && activeInvoice ? activeInvoice._id || activeInvoice.invoiceId : null),
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  const { pagedItems: paginatedInvoices } = useMemo(
    () => paginateSalonItems(filteredInvoices, currentPage, dynamicPageSize),
    [filteredInvoices, currentPage, dynamicPageSize]
  );
  const activeInvoiceFilterCount =
    (selectedPaymentMethod !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (dateFilterMode !== 'all' ? 1 : 0);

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
    setDateFilterMode('all');
    setSelectedFyQuarter('full');
    setInvoiceSort('date_desc');
  };

  return (
    <div className="flex-1 min-w-0 space-y-3 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden @container animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-[max(1.25rem,env(safe-area-inset-top))] right-4 left-4 sm:left-auto sm:right-5 sm:w-auto max-w-sm z-50 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2 ${
            toastIsError ? 'bg-rose-600' : 'bg-teal-600'
          }`}
        >
          {toastIsError ? (
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          )}
          <span className="min-w-0 break-words">{toastMessage}</span>
        </div>
      )}

      {/* ── BILLING & LEDGER BENTO KPI STRIP ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Settled vs Pending"
          value={`₹${metrics.totalPaid.toLocaleString('en-IN')}`}
          tone={metrics.pendingCount > 0 ? 'amber' : 'blue'}
          badge={
            metrics.pendingCount > 0
              ? `₹${metrics.pendingAmount.toLocaleString('en-IN')} due`
              : `${metrics.collectionRatePct}% cleared`
          }
          subtext={`${metrics.count} bills · ${metrics.pendingCount} unpaid pending`}
          tooltip={`Settled cash: ₹${metrics.totalPaid.toLocaleString('en-IN')} · Pending links/bills: ₹${metrics.pendingAmount.toLocaleString('en-IN')} (${metrics.pendingCount}) · Gross billed: ₹${metrics.totalBilled.toLocaleString('en-IN')}`}
          microVisual={<MicroSmoothSparkline values={metrics.settledTrend} tone="blue" />}
          onClick={() => {
            if (metrics.pendingCount > 0 && selectedStatus !== 'pending') {
              setSelectedStatus('pending');
            } else {
              setSelectedStatus('all');
              setSelectedPaymentMethod('all');
              setDateFilterMode('all');
              setSelectedFyQuarter('full');
              setInvoiceSort('date_desc');
              setSearchQuery('');
            }
            setCurrentPage(1);
          }}
          isActive={selectedStatus === 'pending'}
        />
        <SalonKpiCard
          label="Discount & Refund Leakage"
          value={`₹${metrics.totalLeakage.toLocaleString('en-IN')}`}
          tone={metrics.totalLeakage > 0 ? 'coral' : 'blue'}
          badge={metrics.refundedCount > 0 ? `${metrics.refundedCount} refunds` : `${metrics.couponCount} coupons`}
          subtext={`Discounts ₹${metrics.totalDiscountAmount.toLocaleString('en-IN')} · Refunds ₹${metrics.refundedAmount.toLocaleString('en-IN')}`}
          tooltip={`Revenue concessions — Discounts: ₹${metrics.totalDiscountAmount.toLocaleString('en-IN')} (${metrics.couponCount} coupons), Refunds: ₹${metrics.refundedAmount.toLocaleString('en-IN')} (${metrics.refundedCount} bills)`}
          microVisual={
            <MicroCapsuleBars
              values={[metrics.totalDiscountAmount, metrics.refundedAmount, metrics.totalLeakage]}
              labels={['Discounts', 'Refunds', 'Total']}
              tone="coral"
            />
          }
          onClick={() => {
            setInvoiceSort((prev) => (prev === 'amount_desc' ? 'date_desc' : 'amount_desc'));
            setCurrentPage(1);
          }}
          isActive={invoiceSort === 'amount_desc'}
        />
        <SalonKpiCard
          label="Output GST Ledger (18%)"
          value={`₹${metrics.totalTax.toLocaleString('en-IN')}`}
          tone="blue"
          badge={`${metrics.b2bGstinCount} B2B GSTIN`}
          subtext={`CGST ₹${Math.round(metrics.totalTax / 2).toLocaleString('en-IN')} · SGST ₹${Math.round(metrics.totalTax / 2).toLocaleString('en-IN')}`}
          tooltip={`Output GST liability — CGST 9%: ₹${Math.round(metrics.totalTax / 2).toLocaleString('en-IN')}, SGST 9%: ₹${Math.round(metrics.totalTax / 2).toLocaleString('en-IN')}, B2B GSTIN bills: ${metrics.b2bGstinCount}`}
          microVisual={<MicroGradientRing pct={metrics.collectionRatePct} tone="blue" />}
          onClick={() => {
            setDateFilterMode((prev) => (prev === 'fy' ? 'all' : 'fy'));
            setCurrentPage(1);
          }}
          isActive={dateFilterMode === 'fy'}
        />
        <SalonKpiCard
          label="4-Channel Tender Mix"
          value={`${metrics.digitalShare}% Digital`}
          tone="sky"
          badge={`UPI ${metrics.upiPct}%`}
          subtext={`Card ${metrics.cardPct}% · Cash ${metrics.cashPct}% · Other ${metrics.otherPct}%`}
          tooltip={`Settlement mix — UPI: ${metrics.upiPct}%, Card: ${metrics.cardPct}%, Cash: ${metrics.cashPct}%, Wallet/Link: ${metrics.otherPct}%`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: metrics.upiPct, tone: 'blue', label: 'UPI' },
                { pct: metrics.cardPct, tone: 'purple', label: 'Card' },
                { pct: metrics.cashPct, tone: 'sky', label: 'Cash' },
                { pct: metrics.otherPct, tone: 'slate', label: 'Wallet/Link' },
              ]}
            />
          }
          onClick={() => {
            setSelectedPaymentMethod((prev) => (prev === 'upi' ? 'all' : 'upi'));
            setCurrentPage(1);
          }}
          isActive={selectedPaymentMethod === 'upi'}
        />
      </SalonKpiStrip>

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
                        Filters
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
                        {filterController.mode !== 'overlay' && (
                          <button
                            type="button"
                            onClick={handleCloseInvoiceDrawer}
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

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonAtlasFilterSection
                      layoutId="salon-invoices-atlas"
                      domainLabel="Status"
                      hasDateValues
                      isVisible={viewMode === 'atlas'}
                    />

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
                          { value: 'pending', label: 'Pending Online', count: invoiceFacetCounts.statuses.pending },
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
                          { value: 'online_link', label: 'Online Link', count: invoiceFacetCounts.payments.online_link },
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
                      title="Date & Financial Year"
                      summary={activeDateWindow ? activeDateWindow.summaryLabel : 'All Dates'}
                      isOpen={openFilterSections.dateRange}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, dateRange: !prev.dateRange }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          {
                            id: 'all' as const,
                            label: 'All Dates',
                            count: invoices.length,
                          },
                          {
                            id: 'specific' as const,
                            label: 'Specific Date',
                            count: invoices.filter(inv =>
                              matchesInvoiceDateWindow(inv, {
                                startIso: specificDateIso,
                                endIso: specificDateIso,
                              })
                            ).length,
                          },
                          {
                            id: 'range' as const,
                            label: 'Date Range',
                            count: invoices.filter(inv => {
                              const s = rangeStartIso <= rangeEndIso ? rangeStartIso : rangeEndIso;
                              const e = rangeStartIso <= rangeEndIso ? rangeEndIso : rangeStartIso;
                              return matchesInvoiceDateWindow(inv, { startIso: s, endIso: e });
                            }).length,
                          },
                          {
                            id: 'fy' as const,
                            label: 'Financial Year',
                            count: invoices.filter(inv => {
                              const fyWin = resolveFyDateWindow(selectedFyStartYear, selectedFyQuarter);
                              return matchesInvoiceDateWindow(inv, fyWin);
                            }).length,
                          },
                        ].map(item => {
                          const active = dateFilterMode === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setDateFilterMode(item.id);
                                setCurrentPage(1);
                              }}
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
                                aria-label="Filter specific invoice date"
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
                                  aria-label="Filter invoice range start date"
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
                                  aria-label="Filter invoice range end date"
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
                                  const fyCount = invoices.filter(inv =>
                                    matchesInvoiceDateWindow(inv, fyWin)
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
                          ? invoiceSort === 'amount_desc'
                            ? 'Amount High to Low'
                            : invoiceSort === 'amount_asc'
                            ? 'Amount Low to High'
                            : invoiceSort === 'client_asc'
                            ? 'Client A to Z'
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
                          { value: 'client_asc', label: 'Client A to Z' },
                        ] as const).map(opt => {
                          const active = invoiceSort === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setInvoiceSort(opt.value)}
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
                  activeCount={activeInvoiceFilterCount}
                  compact={filterController.isToolbarCompact}
                />
              )}

              {filterController.showToolbarSearch && (
                <SalonToolbarSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search invoice #, client, item"
                  enableSlashShortcut={false}
                  compact={filterController.isSearchCompact}
                  className="flex-1 min-w-0 max-w-[320px]"
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredInvoices.length}
                currentPage={currentPage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                items={[
                  {
                    id: 'export-invoices-csv',
                    label: 'Export Invoices CSV',
                    title: 'Export Invoices CSV',
                    icon: <Download className="w-4 h-4 shrink-0" />,
                    onClick: handleExportCSV,
                  },
                  {
                    id: 'refresh-invoices',
                    label: 'Refresh Invoices',
                    title: 'Refresh Invoices',
                    icon: (
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                      />
                    ),
                    onClick: fetchInvoices,
                    disabled: isLoading,
                  },
                ]}
                viewToggle={{
                  layoutId: 'salon-invoices-view-mode',
                  ariaLabel: 'Invoices view mode',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as SalonViewMode),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
              />
              {!isNewBillOpen && (
                <SalonToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="New Bill"
                  mobileLabel="New"
                  compact={filterController.isToolbarCompact}
                  onClick={handleOpenNewBill}
                  isActive={isNewBillOpen}
                />
              )}
            </div>
          </SalonToolbarBar>

      {/* ── INVOICES TABLE & LIST VIEW ── */}
      <div className={`h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl overflow-hidden ${viewMode === 'table' || isLoading || filteredInvoices.length === 0 ? 'salon-tahoe-table-shell' : ''}`}>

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
        ) : viewMode === 'atlas' ? (
          <div ref={invoicesCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonSemanticAtlas
              layoutId="salon-invoices-atlas"
              domainLabel="Status"
              gridPageSize={dynamicPageSize}
              items={filteredInvoices.map((inv, index) => ({
                id: inv._id || inv.invoiceId,
                index,
                title: inv.clientName || inv.invoiceId,
                subtitle: [inv.invoiceId, inv.paymentMethod].filter(Boolean).join(' · '),
                metric: `₹${Math.round(inv.totalAmount || 0).toLocaleString('en-IN')}`,
                statusLabel: String(inv.status || 'paid').replace(/^\w/, (c) => c.toUpperCase()),
                secondaryBadge: String(inv.paymentMethod || 'UPI').toUpperCase(),
                statusTone:
                  inv.status === 'paid'
                    ? 'teal'
                    : inv.status === 'refunded'
                    ? 'rose'
                    : 'amber',
                domainGroup: String(inv.status || 'paid').replace(/^\w/, (c) => c.toUpperCase()),
                dateValue: inv.paidAt || inv.createdAt,
                isSelected: isDetailModalOpen && activeInvoice?._id === inv._id,
              }))}
              onSelectItem={(item, targetPage) => {
                const target = filteredInvoices[item.index];
                setCurrentPage(targetPage);
                setViewMode('grid');
                triggerInvoicePulse(item.id);
                if (target) handleToggleInvoiceDetail(target);
              }}
              onFocusGroup={(groupKey) => {
                setSelectedStatus(groupKey.toLowerCase());
                setCurrentPage(1);
                setViewMode('grid');
              }}
              onExitAtlas={() => setViewMode('grid')}
            />
          </div>
        ) : viewMode === 'grid' ? (
          <div ref={invoicesCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonZoomCanvas modeKey="invoices-grid">
            <div className={`${SALON_STANDARD_GRID_COLS_CLASS} p-2.5 sm:p-3`}>
            {paginatedInvoices.map(inv => {
              const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
              const firstItem = inv.lineItems?.[0];
              const additionalCount = (inv.lineItems?.length || 0) - 1;
              const taxTotal = (inv.cgstAmount || 0) + (inv.sgstAmount || 0);
              const invKey = inv._id || inv.invoiceId;

              return (
                <div
                  key={`grid_${invKey}`}
                  onClick={() => handleToggleInvoiceDetail(inv)}
                  className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-1.5 ${highlightedInvoiceId === invKey ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="tabular-nums font-bold text-teal-700 dark:text-teal-400 text-xs whitespace-normal break-words leading-snug">
                          {inv.invoiceId}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {invDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} ·{' '}
                          {invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold capitalize border shrink-0 ${
                          inv.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : inv.status === 'pending'
                            ? 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                            : inv.status === 'refunded'
                            ? 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-white/[0.05] dark:text-rose-300/85 dark:border-white/[0.1]'
                            : 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-zinc-400 border-slate-200 dark:border-white/[0.09]'
                        }`}
                      >
                        {inv.status === 'paid' && <CheckCircle2 className="w-2.5 h-2.5 dark:text-emerald-400/85" />}
                        {inv.status === 'pending' && <Clock className="w-2.5 h-2.5 dark:text-amber-400/85" />}
                        <span>{inv.status === 'pending' ? 'Pending Online' : inv.status}</span>
                      </span>
                    </div>

                    <div className="px-2 py-1.5 rounded-xl salon-tahoe-inset-well space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {inv.clientName}
                        </span>
                        <span className="tabular-nums text-[10.5px] text-slate-500 shrink-0">
                          {inv.clientPhone}
                        </span>
                      </div>
                      {firstItem && (
                        <div
                          className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug"
                          title={`${firstItem.name}${additionalCount > 0 ? ` (+${additionalCount} more)` : ''}`}
                        >
                          {firstItem.name}
                          {additionalCount > 0 ? ` (+${additionalCount} more)` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 pt-0.5">
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                        {formatPaymentMethodLabel(inv.paymentMethod)}
                      </span>
                      <div className="text-right tabular-nums">
                        <span className="text-[13px] font-bold text-slate-950 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                        {taxTotal > 0 && (
                          <span className="text-[9.5px] text-slate-400 block">
                            Incl. ₹{taxTotal.toLocaleString('en-IN')} GST
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09] flex items-center justify-between gap-1.5"
                      onClick={e => e.stopPropagation()}
                    >
                      {inv.whatsappReceiptSent ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-600 dark:text-zinc-400">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400/80" />
                          <span>Delivered</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsApp(inv)}
                          className="px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleInvoiceDetail(inv)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#181920] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <ListChecks className="w-3 h-3" />
                        <span>View</span>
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
          <div ref={invoicesCanvasRef} className="@container flex-1 min-h-0 flex flex-col">
            {/* Desktop / Tablet Table View */}
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Invoice</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client</th>
                  <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Items</th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Payment</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Amount</th>
                  <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedInvoices.map(inv => {
                  const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
                  const firstItem = inv.lineItems?.[0];
                  const additionalCount = (inv.lineItems?.length || 0) - 1;
                  const paymentLabel = formatPaymentMethodLabel(inv.paymentMethod);

                  return (
                    <tr
                      key={inv._id || inv.invoiceId}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.04] transition group"
                    >
                      {/* Invoice ID & Date */}
                      <td className="py-2.5 px-3 @[960px]:px-4 text-center align-middle">
                        <div className="font-semibold text-slate-900 dark:text-zinc-200 tabular-nums break-words">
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
                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-left align-middle">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 break-words leading-snug">
                          {inv.clientName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums mt-0.5">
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
                        {firstItem && (
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[760px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Items:</span> {firstItem.name}
                            {additionalCount > 0 ? ` +${additionalCount}` : ''}
                            {firstItem.staffName ? ` · ${firstItem.staffName}` : ''}
                          </div>
                        )}
                      </td>

                      {/* Items Preview */}
                      <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        {firstItem ? (
                          <div className="inline-flex items-start justify-center gap-1.5 min-w-0">
                            {firstItem.itemType === 'package' ? (
                              <Gift className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                            ) : firstItem.itemType === 'service' ? (
                              <Scissors className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                            ) : (
                              <Package className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                            )}
                            <span className="break-words leading-snug font-medium text-slate-800 dark:text-zinc-200 min-w-0">
                              {firstItem.name}
                              {additionalCount > 0 ? ` +${additionalCount}` : ''}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {firstItem?.staffName && (
                          <span className="text-[11px] text-slate-400 block mt-0.5 break-words leading-snug">
                            {firstItem.staffName}
                          </span>
                        )}
                      </td>

                      {/* Payment Method */}
                      <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300">
                          {inv.paymentMethod === 'upi' && <QrCode className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />}
                          {inv.paymentMethod === 'online_link' && <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />}
                          {inv.paymentMethod === 'card' && <CreditCard className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />}
                          {inv.paymentMethod === 'cash' && <DollarSign className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />}
                          {paymentLabel}
                        </span>
                      </td>

                      {/* Net Amount */}
                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </div>
                        {inv.discountAmount > 0 && (
                          <div className="text-[11px] text-rose-500">
                            -₹{inv.discountAmount.toLocaleString('en-IN')} off
                          </div>
                        )}
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[640px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Payment:</span> {paymentLabel}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[840px]:hidden capitalize">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Status:</span> {inv.status}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span
                          className={`inline-flex items-center justify-center gap-1 text-xs font-medium capitalize ${
                            inv.status === 'paid'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : inv.status === 'pending'
                              ? 'text-amber-700 dark:text-amber-400'
                              : inv.status === 'refunded'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {inv.status === 'paid' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          {inv.status === 'pending' && <Clock className="w-3.5 h-3.5 shrink-0" />}
                          <span>{inv.status === 'pending' ? 'Pending Online' : inv.status}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceDetail(inv)}
                            className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.12] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer inline-flex items-center justify-center"
                            title="View Full Bill"
                            aria-label={`View invoice ${inv.invoiceId}`}
                          >
                            <ListChecks className="w-3.5 h-3.5" />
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
            {paginatedInvoices.map(inv => {
              const invDate = new Date(inv.paidAt || inv.createdAt || Date.now());
              const firstItem = inv.lineItems?.[0];
              const additionalCount = (inv.lineItems?.length || 0) - 1;

              return (
                <div
                  key={`mob_${inv._id || inv.invoiceId}`}
                  className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 transition"
                >
                  <div className="space-y-1.5">
                    {/* Top Row: Invoice ID, Date & Status */}
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="tabular-nums font-bold text-slate-900 dark:text-zinc-200 text-xs whitespace-normal break-words">
                          {inv.invoiceId}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                          {invDate.toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short'
                          })}{' '}
                          • {invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold capitalize border shrink-0 ${
                          inv.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : inv.status === 'pending'
                            ? 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                            : inv.status === 'refunded'
                            ? 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-white/[0.05] dark:text-rose-300/85 dark:border-white/[0.1]'
                            : 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-zinc-400 border-transparent dark:border-white/[0.08]'
                        }`}
                      >
                        {inv.status === 'paid' && <CheckCircle2 className="w-2.5 h-2.5 dark:text-emerald-400/85" />}
                        {inv.status === 'pending' && <Clock className="w-2.5 h-2.5 dark:text-amber-400/85" />}
                        <span>{inv.status === 'pending' ? 'Pending Online' : inv.status}</span>
                      </span>
                    </div>

                    {/* Middle Row: Client & Items Summary */}
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#181920]/70 border border-slate-200/60 dark:border-white/[0.09] space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {inv.clientName}
                        </span>
                        <span className="tabular-nums text-[10.5px] text-slate-400 shrink-0">
                          {inv.clientPhone}
                        </span>
                      </div>

                      {firstItem && (
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                          {firstItem.name}
                          {additionalCount > 0 && (
                            <span className="ml-1 text-[10px] font-semibold text-slate-600 dark:text-zinc-300">
                              +{additionalCount} more
                            </span>
                          )}
                        </div>
                      )}

                      <div className="pt-1 flex items-center justify-between border-t border-slate-200/50 dark:border-white/[0.07] text-[10.5px]">
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold capitalize bg-slate-100 text-slate-700 dark:bg-white/[0.06] dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.1]"
                        >
                          {inv.paymentMethod === 'upi' && <QrCode className="w-2.5 h-2.5" />}
                          {inv.paymentMethod === 'online_link' && <Globe className="w-2.5 h-2.5" />}
                          {inv.paymentMethod === 'card' && <CreditCard className="w-2.5 h-2.5" />}
                          {inv.paymentMethod === 'cash' && <DollarSign className="w-2.5 h-2.5" />}
                          {formatPaymentMethodLabel(inv.paymentMethod)}
                        </span>

                        <span className="tabular-nums font-bold text-xs text-slate-900 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Actions */}
                  <div className="flex items-center flex-wrap justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                    <div>
                      {inv.whatsappReceiptSent ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-zinc-400">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400/80" />
                          <span>Delivered</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsApp(inv)}
                          className="tahoe-touch-target px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold flex items-center gap-1 transition cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleInvoiceDetail(inv)}
                      className="tahoe-touch-target px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] text-[10.5px] font-semibold flex items-center gap-1 transition cursor-pointer"
                    >
                      <ListChecks className="w-3 h-3" />
                      <span>View</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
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
        surface="glass"
        size="wide"
      >
        {isNewBillOpen ? (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Drawer Header */}
            <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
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
                    className="tahoe-touch-target text-[11px] font-semibold text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-300 transition cursor-pointer"
                    title="Switch to full POS register"
                  >
                    Full POS
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsNewBillOpen(false)}
                  aria-label="Close new bill drawer"
                  className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Paged Zero-Scroll POS Bill Form */}
            <SalonPagedForm
              resetKey={`new-bill-${isNewBillOpen}`}
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateBill();
              }}
              onCancel={() => setIsNewBillOpen(false)}
              submitLabel="Create & Settle Bill"
              submittingLabel="Settling Bill..."
              isSubmitting={isCreatingBill}
              submitDisabled={billItems.length === 0}
              submitIcon={<Check className="w-3.5 h-3.5" />}
              footerClassName="!bg-transparent !border-t-0"
              blocks={[
                {
                  id: 'bill-client',
                  content: (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Client Details</label>
                        <button
                          type="button"
                          onClick={() => {
                            setBillClientName('Walk-in Guest');
                            setBillClientPhone('+91 98000 12345');
                          }}
                          className="tahoe-touch-target text-[10px] text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Set Walk-in
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="relative min-w-0">
                          <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={billClientName}
                            onChange={e => setBillClientName(e.target.value)}
                            placeholder="Client Name"
                            className="w-full min-w-0 pl-8 pr-2.5 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                          />
                        </div>
                        <div className="relative min-w-0">
                          <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            data-salon-phone="true"
                            value={billClientPhone}
                            onChange={e => setBillClientPhone(e.target.value)}
                            placeholder="Phone (+91)"
                            className="w-full min-w-0 pl-8 pr-2.5 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        value={billClientGstin}
                        onChange={e => setBillClientGstin(e.target.value.toUpperCase())}
                        placeholder="Client GSTIN (Optional)"
                        className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums"
                      />
                    </div>
                  ),
                },
                {
                  id: 'bill-service-picker',
                  content: (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Services &amp; Packages</label>
                        <span className="text-[10px] text-slate-400">{billItems.length} items added</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <SalonSelect
                          value={selectedServiceToAdd}
                          onChange={e => {
                            if (e.target.value) handleAddItem(e.target.value);
                          }}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        >
                          <option value="">+ Add service or package to bill</option>
                          {availableServices.map(srv => (
                            <option key={`srv_${srv.id}`} value={`srv:${srv.id}`}>
                              {srv.name} · ₹{srv.price.toLocaleString('en-IN')}
                            </option>
                          ))}
                          {availablePackages.map(pkg => (
                            <option key={`pkg_${pkg._id}`} value={`pkg:${pkg._id}`}>
                              Package: {pkg.name} ({pkg.sessionsCount} sessions) · ₹{pkg.price.toLocaleString('en-IN')}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>

                      {billItems.length === 0 && (
                        <div className="py-4 text-center border border-dashed border-slate-200/85 dark:border-white/10 bg-white/50 dark:bg-white/[0.02] rounded-xl space-y-1">
                          <p className="text-xs text-slate-500">No items on bill</p>
                          <p className="text-[10px] text-slate-400">Select a service above to start billing</p>
                        </div>
                      )}
                    </div>
                  ),
                },
                ...billItems.map(
                  (item): SalonPagedFormBlock => ({
                    id: `bill-item-${item.id}`,
                    content: (
                      <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1.5">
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

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/50 dark:border-white/10 text-[11px]">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-400">Stylist:</span>
                            <SalonSelect
                              value={item.staffName || ''}
                              onChange={e => handleUpdateItemStaff(item.id, e.target.value)}
                              className="px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-[11px] text-slate-700 dark:text-slate-300 focus:outline-none"
                            >
                              {availableStylists.length > 0 ? (
                                availableStylists.map(s => (
                                  <option key={s.id} value={s.name}>
                                    {s.name}
                                  </option>
                                ))
                              ) : (
                                <option value="Floor Staff">Floor Staff</option>
                              )}
                            </SalonSelect>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center border border-slate-200/80 dark:border-white/10 rounded-lg bg-white/85 dark:bg-white/[0.06]">
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(item.id, -1)}
                                aria-label={`Decrease quantity for ${item.name}`}
                                className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto sm:px-1.5 sm:py-0.5 flex items-center justify-center rounded-l-lg hover:bg-slate-100 dark:hover:bg-white/[0.12] text-slate-600 dark:text-slate-300 transition cursor-pointer"
                              >
                                <Minus className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                              </button>
                              <span className="px-2 py-0.5 text-[11px] tabular-nums font-semibold text-slate-800 dark:text-slate-200 min-w-[20px] text-center">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(item.id, 1)}
                                aria-label={`Increase quantity for ${item.name}`}
                                className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto sm:px-1.5 sm:py-0.5 flex items-center justify-center rounded-r-lg hover:bg-slate-100 dark:hover:bg-white/[0.12] text-slate-600 dark:text-slate-300 transition cursor-pointer"
                              >
                                <Plus className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto flex items-center justify-center sm:p-1 text-slate-400 hover:text-red-600 transition cursor-pointer"
                              title="Remove item"
                              aria-label={`Remove ${item.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ),
                  })
                ),
                {
                  id: 'bill-discount-gst',
                  content: (
                    <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div
                          onClick={() => setBillApplyGST(!billApplyGST)}
                          className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2 cursor-pointer select-none"
                        >
                          <TahoeSwitch
                            checked={billApplyGST}
                            onChange={setBillApplyGST}
                            label="Apply 18% GST (9% CGST + 9% SGST)"
                            size="mini"
                          />
                          <span>Apply 18% GST (9% CGST + 9% SGST)</span>
                        </div>
                        <span className="text-[11px] tabular-nums text-slate-500">
                          ₹{(billCGST + billSGST).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/50 dark:border-white/10">
                        <span className="text-[11px] text-slate-600 dark:text-slate-300">Discount (₹):</span>
                        <input
                          type="number"
                          min="0"
                          value={billDiscountValue || ''}
                          onChange={e => setBillDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                          placeholder="0"
                          className="w-28 sm:w-24 min-w-0 px-2 py-1.5 sm:py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-right tabular-nums text-base sm:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'bill-settlement-method',
                  content: (
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Billing Mode</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBillStatusMode('paid')}
                          className={`tahoe-touch-target py-2 sm:py-1.5 px-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            billStatusMode === 'paid'
                              ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-300'
                              : 'bg-white/82 dark:bg-white/[0.06] border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Collect Now (Paid)
                        </button>
                        <button
                          type="button"
                          onClick={() => setBillStatusMode('pending')}
                          className={`tahoe-touch-target py-2 sm:py-1.5 px-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            billStatusMode === 'pending'
                              ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-300'
                              : 'bg-white/82 dark:bg-white/[0.06] border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Send Online Link
                        </button>
                      </div>
                      {billStatusMode === 'paid' && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {(['upi', 'cash', 'card', 'split'] as const).map(method => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setBillPaymentMethod(method)}
                              className={`tahoe-touch-target py-2 sm:py-1.5 rounded-xl text-xs font-semibold capitalize border transition cursor-pointer ${
                                billPaymentMethod === method
                                  ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-300'
                                  : 'bg-white/82 dark:bg-white/[0.06] border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-white/[0.1]'
                              }`}
                            >
                              {method}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  id: 'bill-notes',
                  content: (
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-500">Notes (Optional)</label>
                      <input
                        type="text"
                        value={billNotes}
                        onChange={e => setBillNotes(e.target.value)}
                        placeholder="e.g. Counter discount or appointment ref"
                        className="w-full min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>
                  ),
                },
                {
                  id: 'bill-breakdown',
                  content: (
                    <div className="p-3.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1.5">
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
                      <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex justify-between items-baseline">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">Total Amount</span>
                        <span className="font-extrabold text-base text-slate-900 dark:text-white tabular-nums">
                          ₹{billTotalAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  ),
                },
              ] satisfies SalonPagedFormBlock[]}
            />
          </div>
        ) : isDetailModalOpen && activeInvoice ? (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Inspector Header */}
            <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                    {activeInvoice.invoiceId}
                  </h3>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                    {activeInvoice.status === 'pending'
                      ? 'Pending Online Payment Invoice'
                      : 'Official Tax Invoice & Settlement Voucher'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                aria-label="Close invoice detail inspector"
                className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body: Executive Tax Invoice Document + Online Link Card */}
            <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-3 text-xs">
              <SalonTaxInvoiceDocument
                invoice={activeInvoice}
                salonMeta={{
                  ...branchMeta,
                  fallbackName: tenant?.name || branchMeta.branchName || 'Salon Branch',
                }}
                compact
              />

              {/* Online Invoice / Payment Link Card */}
              <div className="p-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>
                      {activeInvoice.status === 'pending'
                        ? 'Online Payment Link'
                        : 'Client Digital Invoice Link'}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyPaymentLink(activeInvoice)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      {copiedLinkId === activeInvoice._id ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedLinkId === activeInvoice._id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={resolvePublicInvoiceUrl(activeInvoice)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-900/50 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 transition"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 break-all tabular-nums">
                  {resolvePublicInvoiceUrl(activeInvoice)}
                </p>
              </div>

              {/* Status & Quick Settlement / Refund Controls */}
              <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
                <span className="text-slate-500 dark:text-slate-400">
                  Status:{' '}
                  <strong
                    className={
                      activeInvoice.status === 'paid'
                        ? 'text-emerald-600 dark:text-emerald-400 capitalize'
                        : activeInvoice.status === 'pending'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400 capitalize'
                    }
                  >
                    {activeInvoice.status === 'pending' ? 'Pending Online' : activeInvoice.status}
                  </strong>
                </span>

                {activeInvoice.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(activeInvoice._id, 'paid')}
                    className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                  >
                    Mark Paid &amp; Activate
                  </button>
                )}

                {activeInvoice.status === 'paid' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(activeInvoice._id, 'refunded')}
                    className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Void / Mark Refunded
                  </button>
                )}
              </div>
            </div>

            {/* Inspector Action Buttons */}
            <div className="px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-2 space-y-2 shrink-0 bg-transparent">
              <button
                type="button"
                onClick={() => handleSendWhatsApp(activeInvoice)}
                disabled={isSendingWhatsApp}
                className="tahoe-touch-target w-full py-2.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isSendingWhatsApp
                    ? 'Dispatching via WhatsApp'
                    : activeInvoice.status === 'pending'
                      ? activeInvoice.whatsappReceiptSent
                        ? 'Re-Send Online Payment Link on WhatsApp'
                        : 'Send Online Payment Link on WhatsApp'
                      : activeInvoice.whatsappReceiptSent
                        ? 'Re-Send Digital Tax Invoice on WhatsApp'
                        : 'Send Digital Tax Invoice on WhatsApp'}
                </span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintInvoice(activeInvoice, 'a4')}
                  className="tahoe-touch-target py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF (A4)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintInvoice(activeInvoice, 'thermal')}
                  className="tahoe-touch-target py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Thermal Slip</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </SalonSplitInspector>
      </div>
    </div>
  );
};

export default SalonInvoicesView;
