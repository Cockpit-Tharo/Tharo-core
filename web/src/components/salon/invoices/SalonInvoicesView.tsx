'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { escapeCsvCell } from '@/lib/sanitizeCsv';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import {
  SalonDateFilterSection,
  SalonDateFilterState,
  createDefaultSalonDateFilterState,
  matchesSalonDateWindow,
  resolveActiveSalonDateWindow,
} from '../shared/SalonDateFilterSection';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { getInvoiceStatusMeta } from '../shared/SalonStatusTheme';
import { SalonPhoneInline } from '../shared/salonPhone';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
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
  FileText,
  Download,
  Plus,
  RefreshCw,
  Printer,
  CheckCircle2,
  CreditCard,
  QrCode,
  IndianRupee,
  Wallet,
  Split,
  Send,
  AlertCircle,
  X,
  Scissors,
  Package,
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
  Eye,
  Gift,
  Globe,
  Banknote,
  MessageSquare,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { SalonCashShiftDrawerContent } from './SalonCashShiftDrawerContent';
import { Tenant } from '@/types';
import {
  SalonInvoice,
  SalonCartItem,
  SalonService,
  SalonProduct,
  SalonClient,
  SalonStaff,
  SalonPackageTemplate,
} from '@/types/salon';
import {
  resolveStaffServiceCommissionRate,
  resolveProductRetailCommissionRate,
} from '../staff/salonStaffHelpers';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroProportionalTrack,
  MicroSmoothSparkline,
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonConfirmDialog } from '../shared/SalonConfirmPopover';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from '../shared/SalonValidationPopover';
import { computeCartTaxBreakdown } from '../inventory/inventoryHelpers';
import {
  SalonClientTierName,
  getClientTierLabel,
  getClientTierNameClass,
  getClientTierTooltip,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  useInspectorSubpageSize,
} from '../shared/SalonInspectorPrimitives';
import {
  formatPaymentMethodLabel,
  printSalonTaxInvoice,
} from './SalonTaxInvoiceDocument';
import {
  SalonDrilldownPayload,
  buildSalonDateFilterFromWindow,
} from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonInvoicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onNavigateToChats?: (phone?: string) => void;
  onBack?: () => void;
  showKpiWidgets?: boolean;
  drilldown?: SalonDrilldownPayload<'invoices'> | null;
  onConsumeDrilldown?: () => void;
}

const INVOICES_LEFT_RAIL_STORAGE_KEY = 'salon_invoices_left_rail_open';

/** Render a consistent Lucide icon for each supported invoice payment tender. */
function renderPaymentMethodIcon(
  method: SalonInvoice['paymentMethod'] | undefined,
  className = 'w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0'
): React.ReactNode {
  switch (method) {
    case 'upi':
      return <QrCode className={className} />;
    case 'online_link':
      return <Globe className={className} />;
    case 'card':
      return <CreditCard className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'split':
      return <Split className={className} />;
    case 'cash':
    default:
      return <IndianRupee className={className} />;
  }
}

export const SalonInvoicesView: React.FC<SalonInvoicesViewProps> = ({
  tenant,
  onNavigateToPOS,
  onNavigateToChats,
  showKpiWidgets = true,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const invoicesCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/invoices');
  const cachedInvoices = getSalonCached<SalonInvoice[]>(invoicesCacheKey);
  // State
  const [invoices, setInvoices] = useState<SalonInvoice[]>(() => cachedInvoices || []);
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => !cachedInvoices);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const effectiveSearchQuery = searchQuery === '' ? '' : debouncedSearchQuery;
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );
  const [invoiceSort, setInvoiceSort] = useState<
    | 'date_desc'
    | 'date_asc'
    | 'amount_desc'
    | 'amount_asc'
    | 'client_asc'
    | 'client_desc'
    | 'status_asc'
    | 'status_desc'
  >('date_desc');

  const toggleInvoiceSort = (field: 'date' | 'client' | 'amount' | 'status') => {
    setCurrentPage(1);
    setInvoiceSort((prev) => {
      if (field === 'date') return prev === 'date_desc' ? 'date_asc' : 'date_desc';
      if (field === 'client') return prev === 'client_asc' ? 'client_desc' : 'client_asc';
      if (field === 'amount') return prev === 'amount_desc' ? 'amount_asc' : 'amount_desc';
      return prev === 'status_asc' ? 'status_desc' : 'status_asc';
    });
  };
  const [invNowMs] = useState<number>(() => Date.now());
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
  const [detailPage, setDetailPage] = useState<'overview' | 'items'>('overview');
  const [detailItemsPage, setDetailItemsPage] = useState<number>(1);
  const detailBodyRef = useRef<HTMLDivElement>(null);
  const [voidConfirmTarget, setVoidConfirmTarget] = useState<{
    invoice: SalonInvoice;
    anchorRect: DOMRect | null;
  } | null>(null);
  const [isVoidingInvoice, setIsVoidingInvoice] = useState<boolean>(false);
  const [updatingStatusInvoiceId, setUpdatingStatusInvoiceId] = useState<string | null>(null);
  const [markPaidMethod, setMarkPaidMethod] = useState<'upi' | 'cash' | 'card' | 'wallet' | 'split'>('upi');
  const [markPaidSplitCash, setMarkPaidSplitCash] = useState<number>(0);
  const [markPaidSplitUpi, setMarkPaidSplitUpi] = useState<number>(0);
  const [markPaidSplitCard, setMarkPaidSplitCard] = useState<number>(0);
  const [markPaidSplitWallet, setMarkPaidSplitWallet] = useState<number>(0);
  const [isNewBillOpen, setIsNewBillOpen] = useState<boolean>(false);
  const [isCashShiftOpen, setIsCashShiftOpen] = useState<boolean>(false);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastIsError, setToastIsError] = useState<boolean>(false);

  // New POS Bill Form State
  const [availableServices, setAvailableServices] = useState<Array<{
    id: string;
    name: string;
    price: number;
    category: string;
    gstRate?: number;
    taxInclusive?: boolean;
    hsnSac?: string;
  }>>(() => {
    const cachedSvcs = getSalonCached<SalonService[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/services'));
    return cachedSvcs
      ? cachedSvcs.map((s) => ({
          id: s._id,
          name: s.name,
          price: s.price,
          category: s.category,
          gstRate: s.gstRate,
          taxInclusive: s.taxInclusive,
          hsnSac: s.hsnSac || s.sacCode,
        }))
      : [];
  });
  const [availableProducts, setAvailableProducts] = useState<SalonProduct[]>(() => {
    const cachedProds = getSalonCached<SalonProduct[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/products'));
    return cachedProds ? cachedProds.filter((p) => p.category === 'Retail') : [];
  });
  const [availablePackages, setAvailablePackages] = useState<SalonPackageTemplate[]>(() => {
    const cachedPkgs = getSalonCached<SalonPackageTemplate[]>(
      buildSalonCacheKey(tenantCacheId, '/api/salon/packages/templates')
    );
    return cachedPkgs ? cachedPkgs.filter((p) => p.isActive !== false) : [];
  });
  const [availableStylists, setAvailableStylists] = useState<SalonStaff[]>(() => {
    const cachedStaff = getSalonCached<SalonStaff[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'));
    return cachedStaff ? cachedStaff.filter((s) => s.isActive !== false) : [];
  });
  const [crmClients, setCrmClients] = useState<SalonClient[]>(
    () => getSalonCached<SalonClient[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/clients')) || []
  );
  const [branchMeta, setBranchMeta] = useState<{
    gstin?: string;
    address?: string;
    branchName?: string;
    phone?: string;
    email?: string;
    upiVpa?: string;
  }>({});
  const [billClientId, setBillClientId] = useState<string>('');
  const [billClientName, setBillClientName] = useState<string>('');
  const [billClientPhone, setBillClientPhone] = useState<string>('');
  const [billClientGstin, setBillClientGstin] = useState<string>('');
  const [billItems, setBillItems] = useState<SalonCartItem[]>([]);
  const [billLineFocusToken, setBillLineFocusToken] = useState<number>(0);
  const [selectedServiceToAdd, setSelectedServiceToAdd] = useState<string>('');
  const [billPaymentMethod, setBillPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'wallet' | 'split' | 'online_link'>('upi');
  const [billStatusMode, setBillStatusMode] = useState<'paid' | 'pending'>('paid');
  const [billDiscountType, setBillDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [billCouponInput, setBillCouponInput] = useState<string>('');
  const [billAppliedCoupon, setBillAppliedCoupon] = useState<{
    code: string;
    discountType: 'fixed' | 'percentage';
    value: number;
    maxDiscountAmount?: number;
  } | null>(null);
  const [billCouponError, setBillCouponError] = useState<string | null>(null);
  const [isValidatingBillCoupon, setIsValidatingBillCoupon] = useState<boolean>(false);
  const [billSplitCash, setBillSplitCash] = useState<number>(0);
  const [billSplitUpi, setBillSplitUpi] = useState<number>(0);
  const [billSplitCard, setBillSplitCard] = useState<number>(0);
  const [billSplitWallet, setBillSplitWallet] = useState<number>(0);
  const [billApplyGST, setBillApplyGST] = useState<boolean>(true);
  const [billNotes, setBillNotes] = useState<string>('');
  const [billFormError, setBillFormError] = useState<string | null>(null);
  const [billValidationError, setBillValidationError] = useState<SalonValidationError | null>(null);
  const [isCreatingBill, setIsCreatingBill] = useState<boolean>(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const showToast = (msg: string, isError = false) => {
    setToastIsError(isError);
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Invoices & Reference Catalogs
  const fetchInvoices = useCallback(async () => {
    try {
      const res = await apiClient<{ success: boolean; invoices: SalonInvoice[] }>('/api/salon/invoices');
      if (res && res.invoices) {
        setSalonCached(invoicesCacheKey, res.invoices);
        setInvoices(res.invoices);
      }
    } catch (err) {
      console.error('Error fetching salon invoices:', err);
    } finally {
      setIsLoading(false);
    }
  }, [invoicesCacheKey]);

  const fetchCatalogContext = useCallback(async () => {
    const [svcRes, prodRes, pkgRes, staffRes, clientRes, settingsRes] = await Promise.allSettled([
      apiClient<{ services: SalonService[] }>('/api/salon/services'),
      apiClient<{ products: SalonProduct[] }>('/api/salon/products'),
      apiClient<{ templates: SalonPackageTemplate[] }>('/api/salon/packages/templates'),
      apiClient<{ staff: SalonStaff[] }>('/api/salon/staff'),
      apiClient<{ clients: SalonClient[] }>('/api/salon/clients'),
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
      setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/services'), svcRes.value.services);
      setAvailableServices(
        svcRes.value.services.map(s => ({
          id: s._id,
          name: s.name,
          price: s.price,
          category: s.category,
          gstRate: s.gstRate,
          taxInclusive: s.taxInclusive,
          hsnSac: s.hsnSac || s.sacCode,
        }))
      );
    }
    if (prodRes.status === 'fulfilled' && Array.isArray(prodRes.value?.products)) {
      setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/products'), prodRes.value.products);
      setAvailableProducts(prodRes.value.products.filter(p => p.category === 'Retail'));
    }
    if (pkgRes.status === 'fulfilled' && Array.isArray(pkgRes.value?.templates)) {
      setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/packages/templates'), pkgRes.value.templates);
      setAvailablePackages(pkgRes.value.templates.filter(p => p.isActive !== false));
    }
    if (staffRes.status === 'fulfilled' && staffRes.value?.staff) {
      setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'), staffRes.value.staff);
      setAvailableStylists(staffRes.value.staff.filter(s => s.isActive !== false));
    }
    if (clientRes.status === 'fulfilled' && Array.isArray(clientRes.value?.clients)) {
      setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/clients'), clientRes.value.clients);
      setCrmClients(clientRes.value.clients);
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
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void fetchInvoices();
      void fetchCatalogContext();
    }, 0);
    const handleSalonUpdate = () => {
      void fetchInvoices();
      void fetchCatalogContext();
    };
    const handleStaffSync = () => {
      void fetchCatalogContext();
    };
    window.addEventListener('salon-data-updated', handleSalonUpdate);
    window.addEventListener('salon-staff-updated', handleStaffSync);
    return () => {
      window.clearTimeout(initialTimer);
      window.removeEventListener('salon-data-updated', handleSalonUpdate);
      window.removeEventListener('salon-staff-updated', handleStaffSync);
    };
  }, [fetchInvoices, fetchCatalogContext]);

  const activeDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(dateFilter),
    [dateFilter]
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
      const matchesDate =
        !activeDateWindow || matchesSalonDateWindow(inv.paidAt || inv.createdAt, activeDateWindow);

      return matchesSearch && matchesStatus && matchesPayment && matchesDate;
    });

    const sorted = [...list];
    if (invoiceSort === 'amount_desc') {
      sorted.sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0));
    } else if (invoiceSort === 'amount_asc') {
      sorted.sort((a, b) => (a.totalAmount || 0) - (b.totalAmount || 0));
    } else if (invoiceSort === 'client_asc') {
      sorted.sort((a, b) => (a.clientName || '').localeCompare(b.clientName || ''));
    } else if (invoiceSort === 'client_desc') {
      sorted.sort((a, b) => (b.clientName || '').localeCompare(a.clientName || ''));
    } else if (invoiceSort === 'status_asc') {
      sorted.sort((a, b) => (a.status || '').localeCompare(b.status || ''));
    } else if (invoiceSort === 'status_desc') {
      sorted.sort((a, b) => (b.status || '').localeCompare(a.status || ''));
    } else if (invoiceSort === 'date_asc') {
      sorted.sort(
        (a, b) =>
          new Date(a.paidAt || a.createdAt || 0).getTime() -
          new Date(b.paidAt || b.createdAt || 0).getTime()
      );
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
    invoiceSort,
  ]);

  const invoiceFacetCounts = useMemo(() => {
    const statuses: Record<string, number> = { all: invoices.length, paid: 0, pending: 0, draft: 0, refunded: 0, cancelled: 0 };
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

  const invoiceFilterKey = `${searchQuery}|${selectedStatus}|${selectedPaymentMethod}|${activeDateWindow?.startIso || ''}|${activeDateWindow?.endIso || ''}|${invoiceSort}`;
  const lastInvoiceFilterKeyRef = useRef(invoiceFilterKey);
  useEffect(() => {
    if (lastInvoiceFilterKeyRef.current === invoiceFilterKey) return;
    lastInvoiceFilterKeyRef.current = invoiceFilterKey;
    const timer = setTimeout(() => setCurrentPage(1), 0);
    return () => clearTimeout(timer);
  }, [invoiceFilterKey]);

  // Aggregate Metrics (exclude draft and refunded bills from settled revenue, tax, and average-ticket KPIs)
  const metrics = useMemo(() => {
    const activeInvoices = filteredInvoices.filter((i) => i.status !== 'draft' && i.status !== 'refunded');
    const paidInvoices = filteredInvoices.filter((i) => i.status === 'paid');
    const pendingInvoices = filteredInvoices.filter((i) => i.status === 'pending');
    const refundedInvoices = filteredInvoices.filter((i) => i.status === 'refunded');

    const totalBilled = activeInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const totalTax = activeInvoices.reduce(
      (sum, inv) => sum + ((inv.cgstAmount || 0) + (inv.sgstAmount || 0) + (inv.igstAmount || 0)),
      0
    );
    const totalPaid = paidInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const pendingAmount = pendingInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const refundedAmount = refundedInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const totalDiscountAmount = activeInvoices.reduce((sum, inv) => sum + (inv.discountAmount || 0), 0);
    const couponCount = activeInvoices.filter((i) => Boolean(i.couponCode?.trim())).length;
    const totalLeakage = totalDiscountAmount + refundedAmount;
    const b2bGstinCount = activeInvoices.filter((i) => Boolean(i.clientGstin?.trim())).length;

    let upiAmt = 0;
    let cardAmt = 0;
    let cashAmt = 0;
    let otherAmt = 0;
    activeInvoices.forEach((inv) => {
      const amt = inv.totalAmount || 0;
      if (inv.paymentMethod === 'split' && inv.splitDetails) {
        cashAmt += Number(inv.splitDetails.cash || 0);
        upiAmt += Number(inv.splitDetails.upi || 0);
        cardAmt += Number(inv.splitDetails.card || 0);
        otherAmt += Number(inv.splitDetails.wallet || 0);
      } else if (inv.paymentMethod === 'upi') {
        upiAmt += amt;
      } else if (inv.paymentMethod === 'card') {
        cardAmt += amt;
      } else if (inv.paymentMethod === 'cash') {
        cashAmt += amt;
      } else {
        otherAmt += amt;
      }
    });
    const tenderTotal = Math.max(upiAmt + cardAmt + cashAmt + otherAmt, 1);
    const upiPct = Math.round((upiAmt / tenderTotal) * 100);
    const cardPct = Math.round((cardAmt / tenderTotal) * 100);
    const cashPct = Math.round((cashAmt / tenderTotal) * 100);
    const otherPct = Math.max(0, 100 - upiPct - cardPct - cashPct);

    const digitalCount = activeInvoices.filter((i) =>
      ['upi', 'card', 'split', 'online_link'].includes(i.paymentMethod)
    ).length;
    const digitalShare = activeInvoices.length > 0 ? Math.round((digitalCount / activeInvoices.length) * 100) : 0;
    const collectionRatePct = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 100;
    const avgBill =
      paidInvoices.length > 0
        ? Math.round(totalPaid / paidInvoices.length)
        : activeInvoices.length > 0
        ? Math.round(totalBilled / activeInvoices.length)
        : 0;
    const recentTrend = activeInvoices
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
      count: activeInvoices.length,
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
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to dispatch WhatsApp receipt.', true);
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  // Status Update (Refund / Void / Mark Paid) with per-row busy lock & split validation
  const handleUpdateStatus = async (
    invoiceId: string,
    newStatus: string,
    paymentModeOverride?: 'upi' | 'cash' | 'card' | 'wallet' | 'split',
    splitDetailsOverride?: { cash: number; upi: number; card: number; wallet: number }
  ) => {
    if (updatingStatusInvoiceId === invoiceId) return;
    const targetInvoice =
      activeInvoice && activeInvoice._id === invoiceId
        ? activeInvoice
        : invoices.find(i => i._id === invoiceId) || null;
    const netDue = Math.max(
      0,
      Number(targetInvoice?.totalAmount || 0) - Number(targetInvoice?.giftCardAmount || 0)
    );
    if (newStatus === 'paid' && paymentModeOverride === 'split') {
      const splitTotal =
        Number(splitDetailsOverride?.cash || 0) +
        Number(splitDetailsOverride?.upi || 0) +
        Number(splitDetailsOverride?.card || 0) +
        Number(splitDetailsOverride?.wallet || 0);
      if (!splitDetailsOverride || Math.abs(splitTotal - netDue) > 1) {
        showToast(
          `Split amounts (₹${splitTotal.toLocaleString('en-IN')}) must match net payable ₹${netDue.toLocaleString('en-IN')}.`,
          true
        );
        return;
      }
    }
    if (
      newStatus === 'paid' &&
      (paymentModeOverride === 'wallet' ||
        (paymentModeOverride === 'split' && Number(splitDetailsOverride?.wallet || 0) > 0))
    ) {
      const matchedClient = targetInvoice
        ? crmClients.find(
            c =>
              (targetInvoice.clientId && c._id === targetInvoice.clientId) ||
              (targetInvoice.clientPhone && c.phone === targetInvoice.clientPhone)
          )
        : undefined;
      const requestedWallet =
        paymentModeOverride === 'wallet'
          ? netDue
          : Number(splitDetailsOverride?.wallet || 0);
      if (matchedClient && requestedWallet > Number(matchedClient.walletBalance ?? 0) + 0.01) {
        showToast(
          `Insufficient client wallet balance (₹${Number(matchedClient.walletBalance ?? 0).toLocaleString('en-IN')} available).`,
          true
        );
        return;
      }
    }
    setUpdatingStatusInvoiceId(invoiceId);
    try {
      const res = await apiClient<{ success: boolean; invoice: SalonInvoice }>(
        `/api/salon/invoices/${invoiceId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: newStatus,
            ...(paymentModeOverride ? { paymentMethod: paymentModeOverride } : {}),
            ...(paymentModeOverride === 'split' && splitDetailsOverride
              ? { splitDetails: splitDetailsOverride }
              : {}),
            notes: paymentModeOverride
              ? `Settled via ${paymentModeOverride.toUpperCase()}`
              : `Status manually updated to ${newStatus}`,
          })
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
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update invoice status.', true);
    } finally {
      setUpdatingStatusInvoiceId(null);
    }
  };

  const confirmVoidInvoice = async () => {
    if (!voidConfirmTarget) return;
    setIsVoidingInvoice(true);
    try {
      await handleUpdateStatus(voidConfirmTarget.invoice._id, 'refunded');
      setVoidConfirmTarget(null);
    } finally {
      setIsVoidingInvoice(false);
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

    const rows = filteredInvoices.map(i =>
      [
        i.invoiceId,
        new Date(i.paidAt || i.createdAt || Date.now()).toLocaleDateString('en-IN'),
        i.clientName,
        i.clientPhone,
        i.subtotal,
        i.discountAmount,
        i.cgstAmount,
        i.sgstAmount,
        i.totalAmount,
        i.paymentMethod.toUpperCase(),
        i.status.toUpperCase(),
        i.whatsappReceiptSent ? 'YES' : 'NO',
      ].map(escapeCsvCell)
    );

    const csvContent = [headers.map(escapeCsvCell).join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `salon_invoices_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('Exported CSV tax report successfully!');
  };

  const handleToggleInvoiceDetail = (inv: SalonInvoice) => {
    setIsNewBillOpen(false);
    if (isDetailModalOpen && activeInvoice?._id === inv._id) {
      setIsDetailModalOpen(false);
      setDetailPage('overview');
      setDetailItemsPage(1);
      return;
    }
    setActiveInvoice(inv);
    setDetailPage('overview');
    setDetailItemsPage(1);
    setIsCashShiftOpen(false);
    setIsDetailModalOpen(true);
  };

  const handleOpenNewBill = () => {
    setIsDetailModalOpen(false);
    setDetailPage('overview');
    setDetailItemsPage(1);
    setActiveInvoice(null);
    setBillFormError(null);
    setBillCouponError(null);
    setIsNewBillOpen(true);
  };

  const handleAddItem = (encodedValue: string) => {
    const defaultStylist = availableStylists[0];
    if (encodedValue.startsWith('prd:')) {
      const prodId = encodedValue.slice(4);
      const prod = availableProducts.find(p => p._id === prodId);
      if (!prod) return;
      if (prod.stockLevel <= 0) {
        setBillFormError(`"${prod.name}" is out of stock.`);
        return;
      }
      const existing = billItems.find(item => item.itemId === prod._id && item.itemType === 'product');
      if (existing && existing.quantity >= prod.stockLevel) {
        setBillFormError(`Only ${prod.stockLevel} unit(s) of "${prod.name}" available.`);
        return;
      }
      setBillFormError(null);
      const retailRate = resolveProductRetailCommissionRate(prod);
      const sellPrice = Number(prod.sellingPrice || prod.price || 0);
      const mrpVal = Math.max(sellPrice, Number(prod.mrp || sellPrice));
      setBillItems(prev => {
        const existingIdx = prev.findIndex(item => item.itemId === prod._id && item.itemType === 'product');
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
            itemId: prod._id,
            itemType: 'product',
            name: prod.name,
            category: prod.category || 'Retail',
            quantity: 1,
            unitPrice: sellPrice,
            mrp: mrpVal,
            totalPrice: sellPrice,
            gstRate: Number(prod.gstRate ?? 18),
            taxInclusive: prod.taxInclusive !== false,
            hsnSac: prod.hsnCode || '3305',
            staffId: defaultStylist?._id || 'floor_staff',
            staffName: defaultStylist?.name || 'Floor Staff',
            commissionRate: retailRate,
          },
        ];
      });
      setSelectedServiceToAdd('');
      setBillLineFocusToken(t => t + 1);
      return;
    }

    if (encodedValue.startsWith('pkg:')) {
      const pkgId = encodedValue.slice(4);
      const pkg = availablePackages.find(p => p._id === pkgId);
      if (!pkg) return;
      setBillFormError(null);
      const pkgRate = resolveStaffServiceCommissionRate(defaultStylist, {
        itemId: pkg._id,
        itemName: pkg.name,
        category: pkg.category || 'Package Pass',
      });
      setBillItems(prev => {
        const existingIdx = prev.findIndex(item => item.itemId === pkg._id && item.itemType === 'package');
        if (existingIdx >= 0) {
          return prev.map((item, idx) =>
            idx === existingIdx
              ? { ...item, quantity: item.quantity + 1, totalPrice: (item.quantity + 1) * item.unitPrice }
              : item
          );
        }
        const pkgTaxMeta = pkg as SalonPackageTemplate & {
          gstRate?: number;
          taxInclusive?: boolean;
          hsnSac?: string;
          sacCode?: string;
        };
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
            hsnSac: pkgTaxMeta.hsnSac || pkgTaxMeta.sacCode || '999721',
            ...(pkgTaxMeta.gstRate !== undefined ? { gstRate: Number(pkgTaxMeta.gstRate) } : {}),
            ...(pkgTaxMeta.taxInclusive !== undefined ? { taxInclusive: Boolean(pkgTaxMeta.taxInclusive) } : {}),
            staffId: defaultStylist?._id || 'floor_staff',
            staffName: defaultStylist?.name || 'Floor Staff',
            commissionRate: pkgRate,
          },
        ];
      });
      setSelectedServiceToAdd('');
      setBillLineFocusToken(t => t + 1);
      return;
    }

    const serviceId = encodedValue.startsWith('srv:') ? encodedValue.slice(4) : encodedValue;
    const srv = availableServices.find(s => s.id === serviceId);
    if (!srv) return;
    setBillFormError(null);
    const srvRate = resolveStaffServiceCommissionRate(defaultStylist, {
      itemId: srv.id,
      itemName: srv.name,
      category: srv.category,
    });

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
          hsnSac: srv.hsnSac || '999721',
          ...(srv.gstRate !== undefined ? { gstRate: Number(srv.gstRate) } : {}),
          ...(srv.taxInclusive !== undefined ? { taxInclusive: Boolean(srv.taxInclusive) } : {}),
          staffId: defaultStylist?._id || 'floor_staff',
          staffName: defaultStylist?.name || 'Floor Staff',
          commissionRate: srvRate,
        }
      ];
    });
    setSelectedServiceToAdd('');
    setBillLineFocusToken(t => t + 1);
  };

  const handleRemoveItem = (cartItemId: string) => {
    setBillItems(prev => prev.filter(item => item.id !== cartItemId));
  };

  const handleUpdateItemQty = (cartItemId: string, delta: number) => {
    const currentItem = billItems.find(it => it.id === cartItemId);
    if (currentItem && delta > 0 && currentItem.itemType === 'product') {
      const prod = availableProducts.find(p => p._id === currentItem.itemId);
      if (prod && currentItem.quantity + delta > prod.stockLevel) {
        setBillFormError(`Only ${prod.stockLevel} unit(s) of "${prod.name}" available.`);
        return;
      }
    }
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
    const matched = availableStylists.find(s => s.name === staffName || s._id === staffName);
    setBillItems(prev =>
      prev.map(item =>
        item.id === cartItemId
          ? {
              ...item,
              staffId: matched?._id || staffName || 'floor_staff',
              staffName: matched?.name || staffName || 'Floor Staff',
              commissionRate:
                item.itemType === 'product'
                  ? resolveProductRetailCommissionRate(
                      availableProducts.find(p => p._id === item.itemId) || {
                        category: 'Retail',
                        commissionRate: item.commissionRate,
                      }
                    )
                  : resolveStaffServiceCommissionRate(matched, {
                      itemId: item.itemId,
                      itemName: item.name,
                      category: item.category,
                    }),
            }
          : item
      )
    );
  };

  const billSubtotal = useMemo(() => {
    return billItems.reduce((acc, it) => acc + it.totalPrice, 0);
  }, [billItems]);

  const billDiscountAmount = useMemo(() => {
    if (billAppliedCoupon) {
      let disc =
        billAppliedCoupon.discountType === 'percentage'
          ? (billSubtotal * billAppliedCoupon.value) / 100
          : billAppliedCoupon.value;
      if (
        billAppliedCoupon.discountType === 'percentage' &&
        billAppliedCoupon.maxDiscountAmount &&
        billAppliedCoupon.maxDiscountAmount > 0
      ) {
        disc = Math.min(disc, billAppliedCoupon.maxDiscountAmount);
      }
      return Math.min(Math.round(disc * 100) / 100, billSubtotal);
    }
    if ((billDiscountValue || 0) <= 0) return 0;
    const rawDisc =
      billDiscountType === 'percentage'
        ? (billSubtotal * Math.min(100, billDiscountValue)) / 100
        : billDiscountValue;
    return Math.min(Math.round(rawDisc * 100) / 100, billSubtotal);
  }, [billAppliedCoupon, billDiscountType, billDiscountValue, billSubtotal]);

  const billTax = useMemo(
    () =>
      computeCartTaxBreakdown({
        items: billItems,
        discountAmount: billDiscountAmount,
        applyGst: billApplyGST,
      }),
    [billItems, billDiscountAmount, billApplyGST]
  );
  const billTaxRate = billTax.taxPercentage;
  const billCGST = billTax.cgstAmount;
  const billSGST = billTax.sgstAmount;
  const billTotalAmount = billTax.totalAmount;
  const isBillInterstate = useMemo(() => {
    const branchState = branchMeta.gstin?.trim().slice(0, 2) || '';
    const clientState = billClientGstin.trim().slice(0, 2);
    return Boolean(
      /^\d{2}$/.test(branchState) &&
      /^\d{2}$/.test(clientState) &&
      branchState !== clientState
    );
  }, [branchMeta.gstin, billClientGstin]);
  const hasMixedBillGstSlabs = useMemo(() => {
    const rates = new Set(
      billItems.map((bi) =>
        bi.gstRate !== undefined && Number.isFinite(Number(bi.gstRate))
          ? Math.max(0, Number(bi.gstRate))
          : 18
      )
    );
    return rates.size > 1;
  }, [billItems]);

  const billSplitResetKey = `${billPaymentMethod}|${billTotalAmount}`;
  const lastBillSplitResetKeyRef = useRef('');
  useEffect(() => {
    if (billPaymentMethod !== 'split') {
      lastBillSplitResetKeyRef.current = '';
      return;
    }
    if (lastBillSplitResetKeyRef.current === billSplitResetKey) return;
    lastBillSplitResetKeyRef.current = billSplitResetKey;
    const timer = setTimeout(() => {
      const half = Math.round((billTotalAmount / 2) * 100) / 100;
      setBillSplitCash(half);
      setBillSplitUpi(Math.max(0, Math.round((billTotalAmount - half) * 100) / 100));
      setBillSplitCard(0);
      setBillSplitWallet(0);
    }, 0);
    return () => clearTimeout(timer);
  }, [billPaymentMethod, billTotalAmount, billSplitResetKey]);

  const activeInvoiceNetDue = Math.max(
    0,
    Number(activeInvoice?.totalAmount || 0) - Number(activeInvoice?.giftCardAmount || 0)
  );
  const markPaidSplitResetKey = `${activeInvoice?._id || ''}|${activeInvoiceNetDue}|${markPaidMethod}`;
  const lastMarkPaidSplitKeyRef = useRef('');
  useEffect(() => {
    if (markPaidMethod !== 'split' || !activeInvoice) {
      lastMarkPaidSplitKeyRef.current = '';
      return;
    }
    if (lastMarkPaidSplitKeyRef.current === markPaidSplitResetKey) return;
    lastMarkPaidSplitKeyRef.current = markPaidSplitResetKey;
    const total = activeInvoiceNetDue;
    const timer = setTimeout(() => {
      const half = Math.round((total / 2) * 100) / 100;
      setMarkPaidSplitCash(half);
      setMarkPaidSplitUpi(Math.max(0, Math.round((total - half) * 100) / 100));
      setMarkPaidSplitCard(0);
      setMarkPaidSplitWallet(0);
    }, 0);
    return () => clearTimeout(timer);
  }, [markPaidMethod, activeInvoice, markPaidSplitResetKey]);

  const handleApplyBillCoupon = async () => {
    const code = billCouponInput.trim().toUpperCase();
    setBillCouponError(null);
    if (!code) {
      setBillCouponError('Enter a coupon code.');
      return;
    }
    if (billItems.length === 0) {
      setBillCouponError('Add services, products, or packages first.');
      return;
    }
    setIsValidatingBillCoupon(true);
    try {
      const res = await apiClient<{
        success: boolean;
        coupon?: {
          code: string;
          discountType: 'fixed' | 'percentage';
          value: number;
          maxDiscountAmount?: number;
        };
      }>('/api/salon/invoices/validate-coupon', {
        method: 'POST',
        body: JSON.stringify({
          code,
          subtotal: billSubtotal,
          clientId: billClientId || undefined,
          clientPhone: billClientPhone.trim() || undefined,
          itemTypes: billItems.map(bi => bi.itemType),
        }),
      });
      if (res?.success && res.coupon) {
        setBillAppliedCoupon(res.coupon);
        setBillCouponInput('');
        setBillCouponError(null);
      }
    } catch (err: unknown) {
      setBillAppliedCoupon(null);
      setBillCouponError(err instanceof Error ? err.message : `Coupon "${code}" is invalid`);
    } finally {
      setIsValidatingBillCoupon(false);
    }
  };

  const handleCreateBill = async (formEl?: HTMLFormElement | null) => {
    setBillFormError(null);
    if (formEl) {
      const err = validateSalonFormContainer(formEl);
      if (err) {
        err.anchorEl?.focus({ preventScroll: true });
        setBillValidationError(err);
        return;
      }
    }
    if (!billClientName.trim()) {
      setBillFormError('Please enter the client name.');
      return;
    }
    if (!billClientPhone.trim()) {
      setBillFormError('Please enter the client phone number.');
      return;
    }
    if (billItems.length === 0) {
      setBillFormError('Please add at least one service, product, or package item.');
      return;
    }

    const isOnlinePending = billStatusMode === 'pending';
    if (!isOnlinePending && billPaymentMethod === 'split') {
      const splitSum = billSplitCash + billSplitUpi + billSplitCard + billSplitWallet;
      if (Math.abs(splitSum - billTotalAmount) > 1) {
        setBillFormError(
          `Split amounts (₹${splitSum.toLocaleString('en-IN')}) must match total ₹${billTotalAmount.toLocaleString('en-IN')}.`
        );
        return;
      }
    }
    if (
      !isOnlinePending &&
      (billPaymentMethod === 'wallet' || (billPaymentMethod === 'split' && billSplitWallet > 0))
    ) {
      const matchedClient = billClientId
        ? crmClients.find(c => c._id === billClientId)
        : crmClients.find(c => c.phone && c.phone === billClientPhone.trim());
      if (!matchedClient) {
        setBillFormError('Select a saved CRM client before paying with Wallet.');
        return;
      }
      const requestedWallet =
        billPaymentMethod === 'wallet' ? billTotalAmount : billSplitWallet;
      const availWallet = Number(matchedClient.walletBalance ?? 0);
      if (requestedWallet > availWallet + 0.01) {
        setBillFormError(
          `Insufficient client wallet balance (₹${availWallet.toLocaleString('en-IN')} available).`
        );
        return;
      }
    }

    setIsCreatingBill(true);
    try {
      const totalTaxSum = Math.round((billCGST + billSGST) * 100) / 100;
      const payload = {
        clientId: billClientId || undefined,
        clientName: billClientName.trim(),
        clientPhone: billClientPhone.trim(),
        ...(billClientGstin.trim() ? { clientGstin: billClientGstin.trim().toUpperCase() } : {}),
        lineItems: billItems,
        subtotal: billSubtotal,
        discountType: billAppliedCoupon ? billAppliedCoupon.discountType : billDiscountType,
        discountValue: billAppliedCoupon ? billAppliedCoupon.value : billDiscountValue,
        discountAmount: billDiscountAmount,
        ...(billAppliedCoupon ? { couponCode: billAppliedCoupon.code } : {}),
        taxPercentage: billTaxRate,
        cgstAmount: isBillInterstate ? 0 : billCGST,
        sgstAmount: isBillInterstate ? 0 : billSGST,
        ...(isBillInterstate ? { igstAmount: totalTaxSum } : {}),
        totalAmount: billTotalAmount,
        paymentMethod: isOnlinePending ? 'online_link' : billPaymentMethod,
        splitDetails:
          !isOnlinePending && billPaymentMethod === 'split'
            ? {
                cash: billSplitCash,
                upi: billSplitUpi,
                card: billSplitCard,
                wallet: billSplitWallet,
              }
            : undefined,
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
        setDetailPage('overview');
        setDetailItemsPage(1);
        setIsCashShiftOpen(false);
        setIsDetailModalOpen(true);
        setBillItems([]);
        setBillNotes('');
        setBillDiscountType('fixed');
        setBillDiscountValue(0);
        setBillSplitCash(0);
        setBillSplitUpi(0);
        setBillSplitCard(0);
        setBillSplitWallet(0);
        setBillAppliedCoupon(null);
        setBillCouponInput('');
        setBillCouponError(null);
        setBillClientId('');
        setBillClientName('');
        setBillClientPhone('');
        setBillClientGstin('');
        setBillFormError(null);
        setBillStatusMode('paid');
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        if (payload.lineItems.some((li) => li.itemType === 'product')) {
          window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
        }
        showToast(
          isOnlinePending
            ? `Online invoice #${res.invoice.invoiceId} created & sent`
            : `Bill #${res.invoice.invoiceId} generated successfully`
        );
      } else {
        setBillFormError('Unable to generate invoice. Please retry.');
      }
    } catch (err: unknown) {
      console.error('Failed to create invoice via API:', err);
      setBillFormError(err instanceof Error ? err.message : 'Failed to generate invoice.');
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

  const isInvoiceInspectorOpen =
    (isDetailModalOpen && Boolean(activeInvoice)) || isNewBillOpen || isCashShiftOpen;
  const detailSubpageSize = useInspectorSubpageSize(
    isDetailModalOpen && !isNewBillOpen && Boolean(activeInvoice) && detailPage === 'items',
    detailBodyRef,
    76,
    2,
    7,
    4
  );
  const [highlightedInvoiceId, triggerInvoicePulse] = useSalonAtlasReturnPulse();
  const invoicesCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    INVOICES_LEFT_RAIL_STORAGE_KEY,
    false,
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
    layoutKey: `invoices-${viewMode}`,
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'wide',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 224,
    mobileCardHeight: 112,
    maxGridCols: 4,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    containerRef: invoicesCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });
  const activeInvoiceAnchorId =
    isDetailModalOpen && !isNewBillOpen && activeInvoice
      ? activeInvoice._id || activeInvoice.invoiceId
      : null;
  useSalonAnchorPage({
    items: filteredInvoices,
    getItemId: (inv) => inv._id || inv.invoiceId,
    activeId: activeInvoiceAnchorId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  useSalonScrollSelectedIntoView(
    invoicesCanvasRef,
    isDetailModalOpen && !isNewBillOpen ? activeInvoice?._id || activeInvoice?.invoiceId : null,
    viewMode === 'grid'
  );
  const { pagedItems: paginatedInvoices, safePage: safeInvoicePage } = useMemo(
    () => paginateSalonItems(filteredInvoices, currentPage, dynamicPageSize),
    [filteredInvoices, currentPage, dynamicPageSize]
  );
  const activeInvoiceFilterCount =
    (selectedPaymentMethod !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (dateFilter.mode !== 'all' ? 1 : 0) +
    (invoiceSort !== 'date_desc' ? 1 : 0);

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
    setDateFilter(createDefaultSalonDateFilterState());
    setInvoiceSort('date_desc');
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
      if (drilldown.openCashShift) {
        setIsDetailModalOpen(false);
        setIsNewBillOpen(false);
        setIsCashShiftOpen(true);
      }
      if (drilldown.invoiceId) {
        const target = invoices.find((inv) => inv._id === drilldown.invoiceId);
        if (target) {
          setIsNewBillOpen(false);
          setIsCashShiftOpen(false);
          setActiveInvoice(target);
          setDetailPage('overview');
          setDetailItemsPage(1);
          setIsDetailModalOpen(true);
        }
      }
      setCurrentPage(1);
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, invoices, onConsumeDrilldown]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex-1 min-w-0 space-y-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible @container animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-[max(1.25rem,env(safe-area-inset-top))] right-4 left-4 sm:left-auto sm:right-5 sm:w-auto max-w-sm z-[130] text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2 ${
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
              setDateFilter(createDefaultSalonDateFilterState());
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
          microVisual={
            <MicroCapsuleBars
              values={[
                Math.max(1, Math.round(metrics.totalTax / 2)),
                Math.max(1, Math.round(metrics.totalTax / 2)),
              ]}
              labels={['CGST 9%', 'SGST 9%']}
              tone="blue"
            />
          }
          onClick={() => {
            setDateFilter((prev) => ({
              ...prev,
              mode: prev.mode === 'fy' ? 'all' : 'fy',
            }));
            setCurrentPage(1);
          }}
          isActive={dateFilter.mode === 'fy'}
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
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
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
                            className="text-[11px] font-medium text-[#0f766e] dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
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
                          { value: 'draft', label: 'Draft', count: invoiceFacetCounts.statuses.draft },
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

                    <SalonDateFilterSection
                      state={dateFilter}
                      onChange={(next) => {
                        setDateFilter(next);
                        setCurrentPage(1);
                      }}
                      isOpen={openFilterSections.dateRange}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, dateRange: !prev.dateRange }))}
                      getCountForWindow={(windowBounds) =>
                        windowBounds === null
                          ? invoices.length
                          : invoices.filter(inv =>
                              matchesSalonDateWindow(inv.paidAt || inv.createdAt, windowBounds)
                            ).length
                      }
                      ariaLabelPrefix="invoice"
                    />

                    <SalonFilterSortSection
                      isOpen={openFilterSections.sort}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                      activeValue={
                        invoiceSort.startsWith('amount')
                          ? 'amount'
                          : invoiceSort.startsWith('client')
                          ? 'client'
                          : invoiceSort.startsWith('status')
                          ? 'status'
                          : 'date'
                      }
                      activeDirection={invoiceSort.endsWith('_asc') ? 'asc' : 'desc'}
                      defaultValue="date"
                      onSelect={toggleInvoiceSort}
                      options={[
                        { value: 'date', label: 'Invoice Date' },
                        { value: 'amount', label: 'Amount' },
                        { value: 'client', label: 'Client Name' },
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
              <SalonDrilldownFilterPill
                label={activeDrilldownLabel}
                onClear={handleResetInvoiceFilters}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredInvoices.length}
                currentPage={safeInvoicePage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                items={[
                  {
                    id: 'close-register-z-report',
                    label: 'Close Register (Z-Report)',
                    title: 'Close Register (Z-Report)',
                    icon: <Banknote className="w-4 h-4 shrink-0" />,
                    onClick: () => {
                      setIsNewBillOpen(false);
                      setIsDetailModalOpen(false);
                      setIsCashShiftOpen(true);
                    },
                  },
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
              {!isCashShiftOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setIsNewBillOpen(false);
                    setIsDetailModalOpen(false);
                    setIsCashShiftOpen(true);
                  }}
                  title="Close Register (Z-Report)"
                  aria-label="Close Register (Z-Report)"
                  className="tahoe-touch-target hidden sm:inline-flex h-8 px-2.5 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/80 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 text-xs font-semibold items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Banknote className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span>{filterController.isToolbarCompact || isInvoiceInspectorOpen ? 'Z-Report' : 'Close Register (Z-Report)'}</span>
                </button>
              )}
              {!isNewBillOpen && invoices.length > 0 && (
                <SalonToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="New Bill"
                  mobileLabel="New"
                  compact={filterController.isToolbarCompact || isInvoiceInspectorOpen}
                  onClick={() => {
                    setIsCashShiftOpen(false);
                    handleOpenNewBill();
                  }}
                  isActive={isNewBillOpen}
                />
              )}
            </div>
          </SalonToolbarBar>

      {/* ── INVOICES TABLE & LIST VIEW ── */}
      <div className={`${isLoading || filteredInvoices.length === 0 ? 'h-fit max-h-full lg:min-h-0 salon-tahoe-table-shell overflow-hidden' : 'lg:flex-1 lg:min-h-0'} flex flex-col rounded-2xl`}>

        {isLoading ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
            <p className="text-xs text-slate-500 font-medium">
              <span className="salon-active-shimmer">Loading salon tax invoices...</span>
            </p>
          </div>
        ) : filteredInvoices.length === 0 ? (
          <SalonEmptyState
            variant="inline"
            icon={<FileText className="w-5 h-5" />}
            title={invoices.length === 0 ? 'No invoices billed yet' : 'No matching invoices found'}
            hint={
              invoices.length === 0
                ? 'Create your first GST invoice or check out a client at Point of Sale to track collections and receipts'
                : 'Adjust your search query, date range, or payment status filter to view matching invoices'
            }
            actionLabel={invoices.length === 0 ? 'Create First Invoice' : undefined}
            onAction={
              invoices.length === 0
                ? () => {
                    setIsCashShiftOpen(false);
                    handleOpenNewBill();
                  }
                : undefined
            }
            secondaryLabel={invoices.length > 0 ? 'Clear Filters' : undefined}
            onSecondaryAction={invoices.length > 0 ? handleResetInvoiceFilters : undefined}
          />
        ) : viewMode === 'atlas' ? (
          <div ref={invoicesCanvasRef} data-salon-scroll-canvas="true" className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
            <SalonSemanticAtlas
              layoutId="salon-invoices-atlas"
              domainLabel="Status"
              gridPageSize={dynamicPageSize}
              items={filteredInvoices.map((inv, index) => {
                const tier = resolveClientMembershipTier(crmClients, {
                  clientId: inv.clientId,
                  clientPhone: inv.clientPhone,
                  fallbackTier: inv.membershipTier,
                });
                const statusMeta = getInvoiceStatusMeta(inv.status);
                const paymentLabel = formatPaymentMethodLabel(inv.paymentMethod);
                const dateLabel =
                  inv.paidAt || inv.createdAt
                    ? new Date(inv.paidAt || inv.createdAt || '').toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })
                    : undefined;
                return {
                  id: inv._id || inv.invoiceId,
                  index,
                  title: inv.clientName || inv.invoiceId,
                  titleClassName: getClientTierNameClass(tier) || undefined,
                  titleTooltip: getClientTierTooltip(tier),
                  subtitle: inv.clientName
                    ? inv.invoiceId
                    : inv.lineItems?.[0]?.name || dateLabel,
                  metric: `₹${Math.round(inv.totalAmount || 0).toLocaleString('en-IN')}`,
                  statusLabel: statusMeta.label,
                  statusBadgeClass: statusMeta.badgeClass,
                  secondaryBadge: paymentLabel,
                  statusTone:
                    inv.status === 'paid'
                      ? 'teal'
                      : inv.status === 'refunded'
                      ? 'rose'
                      : 'amber',
                  domainGroup: statusMeta.label,
                  dateValue: inv.paidAt || inv.createdAt,
                  isSelected: isDetailModalOpen && !isNewBillOpen && activeInvoice?._id === inv._id,
                };
              })}
              onSelectItem={(item, targetPage) => {
                const target = filteredInvoices[item.index];
                setCurrentPage(targetPage);
                setViewMode('grid');
                triggerInvoicePulse(item.id);
                if (target) handleToggleInvoiceDetail(target);
              }}
              onFocusGroup={(groupKey) => {
                const normalized =
                  groupKey === 'Pending Online' ? 'pending' : groupKey.toLowerCase();
                setSelectedStatus(normalized);
                setCurrentPage(1);
                setViewMode('grid');
              }}
              onExitAtlas={() => setViewMode('grid')}
            />
          </div>
        ) : viewMode === 'grid' ? (
          <div ref={invoicesCanvasRef} data-salon-scroll-canvas="true" className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonZoomCanvas modeKey="invoices-grid">
            <div className={SALON_STANDARD_GRID_COLS_CLASS}>
            {paginatedInvoices.map(inv => {
              const invDate = new Date(inv.paidAt || inv.createdAt || invNowMs);
              const firstItem = inv.lineItems?.[0];
              const additionalCount = (inv.lineItems?.length || 0) - 1;
              const taxTotal = (inv.cgstAmount || 0) + (inv.sgstAmount || 0) + (inv.igstAmount || 0);
              const isIgstOnly = (inv.igstAmount || 0) > 0 && !(inv.cgstAmount || inv.sgstAmount);
              const invKey = inv._id || inv.invoiceId;
              const isSelected = isDetailModalOpen && !isNewBillOpen && activeInvoice?._id === inv._id;
              const tier = resolveClientMembershipTier(crmClients, {
                clientId: inv.clientId,
                clientPhone: inv.clientPhone,
                fallbackTier: inv.membershipTier,
              });

              const statusMeta = getInvoiceStatusMeta(inv.status);
              const invDateDisplay = invDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
              const invTimeDisplay = invDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
              const itemsText = firstItem
                ? `${firstItem.name}${additionalCount > 0 ? ` (+${additionalCount} more)` : ''}`
                : '—';

              return (
                <div
                  key={`grid_${invKey}`}
                  data-salon-selected={isSelected ? 'true' : undefined}
                  onClick={() => handleToggleInvoiceDetail(inv)}
                  className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-2 transition ${
                    isSelected ? 'salon-card-selected' : ''
                  } ${highlightedInvoiceId === invKey ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex items-start justify-between gap-2 min-w-0">
                      <div className="flex-1 min-w-0">
                        <div className="tabular-nums font-bold text-teal-700 dark:text-teal-400 text-[11.5px] tracking-tight break-words leading-snug">
                          {inv.invoiceId}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 leading-snug break-words">
                          {invDateDisplay} · {invTimeDisplay}
                        </div>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span
                          className={`${statusMeta.badgeClass} ${
                            String(inv.status || '').toLowerCase() === 'pending'
                              ? 'flex-col !whitespace-normal text-center leading-[1.1] py-[3px]'
                              : ''
                          }`}
                        >
                          {String(inv.status || '').toLowerCase() === 'pending' ? (
                            <>
                              <span>Pending</span>
                              <span>Online</span>
                            </>
                          ) : (
                            statusMeta.label
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePrintInvoice(inv, 'a4')}
                          title={`Print invoice ${inv.invoiceId}`}
                          aria-label={`Print invoice ${inv.invoiceId}`}
                          className="tahoe-touch-target w-8 h-8 lg:w-7 lg:h-7 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white inline-flex items-center justify-center transition cursor-pointer shrink-0"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                      <div className="truncate">
                        <SalonClientTierName
                          name={inv.clientName}
                          tier={tier}
                          variant="card"
                        />
                      </div>
                      <SalonPhoneInline
                        phone={inv.clientPhone}
                        className="text-slate-700 dark:text-zinc-200 font-medium"
                        iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                      />
                      <div
                        className="text-slate-800 dark:text-zinc-200 line-clamp-2 break-words"
                        title={`Items: ${itemsText}`}
                      >
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Items: </span>
                        <span className="font-medium">{itemsText}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Payment Mode: </span>
                        <span className="font-medium">{formatPaymentMethodLabel(inv.paymentMethod)}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Amount: </span>
                        <span className="font-bold text-slate-950 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                        {taxTotal > 0 ? (
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-normal">
                            {' '}Incl. ₹{taxTotal.toLocaleString('en-IN')} {isIgstOnly ? 'IGST' : 'GST'}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] grid ${
                      onNavigateToChats ? 'grid-cols-2' : 'grid-cols-1'
                    } gap-2`}
                    onClick={e => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleSendWhatsApp(inv)}
                      className="tahoe-touch-target relative h-[30px] px-2 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer"
                    >
                      {inv.whatsappReceiptSent && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span>Send Invoice</span>
                    </button>
                    {onNavigateToChats && (
                      <button
                        type="button"
                        onClick={() => onNavigateToChats(inv.clientPhone)}
                        className="tahoe-touch-target relative h-[30px] px-2 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition cursor-pointer"
                      >
                        Chat
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
            </SalonZoomCanvas>
          </div>
        ) : (
          <div ref={invoicesCanvasRef} data-salon-scroll-canvas="true" className="@container flex-1 min-h-0 flex flex-col lg:overflow-hidden">
            <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
            {/* Desktop / Tablet Table View */}
            <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Invoice"
                      direction={invoiceSort === 'date_asc' ? 'asc' : invoiceSort === 'date_desc' ? 'desc' : null}
                      onClick={() => toggleInvoiceSort('date')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Client"
                      direction={invoiceSort === 'client_asc' ? 'asc' : invoiceSort === 'client_desc' ? 'desc' : null}
                      onClick={() => toggleInvoiceSort('client')}
                    />
                  </th>
                  <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Items</th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Payment Mode</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Amount"
                      direction={invoiceSort === 'amount_asc' ? 'asc' : invoiceSort === 'amount_desc' ? 'desc' : null}
                      onClick={() => toggleInvoiceSort('amount')}
                    />
                  </th>
                  <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Status"
                      direction={invoiceSort === 'status_asc' ? 'asc' : invoiceSort === 'status_desc' ? 'desc' : null}
                      onClick={() => toggleInvoiceSort('status')}
                    />
                  </th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedInvoices.map(inv => {
                  const invDate = new Date(inv.paidAt || inv.createdAt || invNowMs);
                  const firstItem = inv.lineItems?.[0];
                  const additionalCount = (inv.lineItems?.length || 0) - 1;
                  const paymentLabel = formatPaymentMethodLabel(inv.paymentMethod);
                  const isSelected = isDetailModalOpen && !isNewBillOpen && activeInvoice?._id === inv._id;
                  const tier = resolveClientMembershipTier(crmClients, {
                    clientId: inv.clientId,
                    clientPhone: inv.clientPhone,
                    fallbackTier: inv.membershipTier,
                  });

                  return (
                    <tr
                      key={inv._id || inv.invoiceId}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      onClick={() => handleToggleInvoiceDetail(inv)}
                      className={`group cursor-pointer ${isSelected ? 'salon-row-selected' : ''}`}
                    >
                      {/* Invoice ID & Date */}
                      <td className="py-2.5 px-3 text-center align-middle">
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
                        <SalonClientTierName
                          name={inv.clientName}
                          tier={tier}
                          variant="table"
                        />
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums mt-0.5">
                          <span>{inv.clientPhone}</span>
                          {onNavigateToChats && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateToChats(inv.clientPhone);
                              }}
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

                      {/* Payment Mode */}
                      <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                          {renderPaymentMethodIcon(inv.paymentMethod)}
                          <span>{paymentLabel}</span>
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
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Payment Mode:</span> {paymentLabel}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[840px]:hidden capitalize">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Status:</span> {inv.status}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span className={getInvoiceStatusMeta(inv.status).badgeClass}>
                          {getInvoiceStatusMeta(inv.status).label}
                        </span>
                      </td>

                      {/* Actions */}
                      <td
                        className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-nowrap items-center justify-center whitespace-nowrap">
                          <SalonViewActionButton
                            isSelected={isDetailModalOpen && activeInvoice?._id === inv._id}
                            onClick={() => handleToggleInvoiceDetail(inv)}
                            label={`View invoice ${inv.invoiceId}`}
                          />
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
            {paginatedInvoices.map((inv) => {
              const invDate = new Date(inv.paidAt || inv.createdAt || invNowMs);
              const isSelected = isDetailModalOpen && !isNewBillOpen && activeInvoice?._id === inv._id;
              const tier = resolveClientMembershipTier(crmClients, {
                clientId: inv.clientId,
                clientPhone: inv.clientPhone,
                fallbackTier: inv.membershipTier,
              });
              const dateText = invDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
              return (
                <SalonMobileListRow
                  key={`mob_list_inv_${inv._id || inv.invoiceId}`}
                  isSelected={isSelected}
                  onClick={() => handleToggleInvoiceDetail(inv)}
                  title={<SalonClientTierName name={inv.clientName} tier={tier} variant="table" />}
                  subtitle={`${inv.invoiceId} · ${dateText} · ${formatPaymentMethodLabel(inv.paymentMethod)}`}
                  trailingMetric={`₹${inv.totalAmount.toLocaleString('en-IN')}`}
                  statusPill={
                    <span className={getInvoiceStatusMeta(inv.status).badgeClass}>
                      {getInvoiceStatusMeta(inv.status).label}
                    </span>
                  }
                  actions={[
                    {
                      id: 'view',
                      label: 'View Receipt',
                      icon: <Eye className="w-3.5 h-3.5" />,
                      onClick: () => handleToggleInvoiceDetail(inv),
                    },
                    {
                      id: 'wa',
                      label: inv.whatsappReceiptSent ? 'Resend Receipt' : 'Send WhatsApp Receipt',
                      icon: <Send className="w-3.5 h-3.5" />,
                      tone: 'primary',
                      onClick: () => handleSendWhatsApp(inv),
                    },
                    ...(onNavigateToChats
                      ? [
                          {
                            id: 'chat',
                            label: 'Open Chat',
                            icon: <MessageSquare className="w-3.5 h-3.5" />,
                            onClick: () => onNavigateToChats(inv.clientPhone),
                          },
                        ]
                      : []),
                  ]}
                />
              );
            })}
          </SalonMobileListContainer>

          <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2`}>
            {paginatedInvoices.map(inv => {
              const invDate = new Date(inv.paidAt || inv.createdAt || invNowMs);
              const firstItem = inv.lineItems?.[0];
              const additionalCount = (inv.lineItems?.length || 0) - 1;
              const isSelected = isDetailModalOpen && !isNewBillOpen && activeInvoice?._id === inv._id;
              const tier = resolveClientMembershipTier(crmClients, {
                clientId: inv.clientId,
                clientPhone: inv.clientPhone,
                fallbackTier: inv.membershipTier,
              });

              return (
                <div
                  key={`mob_${inv._id || inv.invoiceId}`}
                  onClick={() => handleToggleInvoiceDetail(inv)}
                  className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 transition cursor-pointer ${
                    isSelected ? 'salon-card-selected' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    {/* Top Row: Invoice ID, Date & Status */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex-1 min-w-0">
                        <div className="tabular-nums font-bold text-slate-900 dark:text-zinc-200 text-xs whitespace-normal break-words">
                          {inv.invoiceId}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums leading-snug break-words">
                          {invDate.toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short'
                          })}{' '}
                          • {invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>

                      <span
                        className={`${getInvoiceStatusMeta(inv.status).badgeClass} ${
                          String(inv.status || '').toLowerCase() === 'pending'
                            ? 'flex-col !whitespace-normal text-center leading-[1.1] py-[3px]'
                            : ''
                        }`}
                      >
                        {String(inv.status || '').toLowerCase() === 'pending' ? (
                          <>
                            <span>Pending</span>
                            <span>Online</span>
                          </>
                        ) : (
                          getInvoiceStatusMeta(inv.status).label
                        )}
                      </span>
                    </div>

                    {/* Middle Row: Client & Items Summary */}
                    <div className="pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <SalonClientTierName
                          name={inv.clientName}
                          tier={tier}
                          variant="card"
                        />
                        <SalonPhoneInline
                          phone={inv.clientPhone}
                          className="text-[10.5px] text-slate-400 shrink-0"
                        />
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
                          className="inline-flex items-center gap-1 text-[10.5px] font-semibold capitalize text-slate-600 dark:text-zinc-300"
                        >
                          {renderPaymentMethodIcon(inv.paymentMethod, 'w-2.5 h-2.5 shrink-0')}
                          <span>{formatPaymentMethodLabel(inv.paymentMethod)}</span>
                        </span>

                        <span className="tabular-nums font-bold text-xs text-slate-900 dark:text-white">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Actions */}
                  <div
                    className="flex items-center flex-wrap justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07]"
                    onClick={e => e.stopPropagation()}
                  >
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

                    {onNavigateToChats && (
                      <button
                        type="button"
                        onClick={() => onNavigateToChats(inv.clientPhone)}
                        className="tahoe-touch-target px-2 py-1 text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Chat
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
        panelKey={
          isCashShiftOpen
            ? 'cash-shift-z-report'
            : isNewBillOpen
            ? 'new-pos-bill'
            : activeInvoice
            ? `invoice-${activeInvoice._id}`
            : null
        }
        onClose={() => {
          setIsDetailModalOpen(false);
          setIsNewBillOpen(false);
          setIsCashShiftOpen(false);
        }}
        ariaLabel={
          isCashShiftOpen
            ? 'Cash Register Z-Report Drawer'
            : isNewBillOpen
            ? 'New POS Bill Drawer'
            : 'Tax Invoice Inspector'
        }
        surface={isCashShiftOpen || (isDetailModalOpen && !isNewBillOpen) ? 'slate' : 'glass'}
        size={isCashShiftOpen ? 'standard' : 'wide'}
      >
        {isCashShiftOpen ? (
          <SalonCashShiftDrawerContent
            invoices={invoices}
            onClose={() => setIsCashShiftOpen(false)}
            onNotice={(msg, tone) => showToast(msg, tone === 'error')}
          />
        ) : isNewBillOpen ? (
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
                focusLastPageToken={billLineFocusToken}
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCreateBill(e.currentTarget);
                }}
                onCancel={() => setIsNewBillOpen(false)}
                submitLabel="Create & Settle Bill"
                submittingLabel="Settling Bill..."
                isSubmitting={isCreatingBill}
                submitDisabled={billItems.length === 0}
                submitIcon={<Check className="w-3.5 h-3.5" />}
                topBanner={
                  billFormError ? (
                    <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                      {billFormError}
                    </div>
                  ) : undefined
                }
              footerClassName="!bg-transparent !border-t-0"
              blocks={[
                {
                  id: 'bill-client',
                  content: (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Client Details</label>
                        <button
                          type="button"
                          onClick={() => {
                            setBillClientId('');
                            setBillClientName('Walk-in Guest');
                            setBillClientPhone('+91 98000 12345');
                          }}
                          className="tahoe-touch-target text-[10px] text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Set Walk-in
                        </button>
                      </div>
                      {crmClients.length > 0 && (
                        <SalonSelect
                          searchable
                          searchPlaceholder="Select CRM client — type name or phone"
                          value={billClientId}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            setBillClientId(selectedId);
                            const matched = crmClients.find(c => c._id === selectedId);
                            if (matched) {
                              setBillClientName(matched.name);
                              setBillClientPhone(matched.phone || '');
                            }
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          <option value="">Select CRM client (or enter guest below)</option>
                          {crmClients.map(c => (
                            <option key={c._id} value={c._id}>
                              {c.name} ({c.phone}) · {getClientTierLabel(c.membershipTier)}
                            </option>
                          ))}
                        </SalonSelect>
                      )}
                      {billClientId && (() => {
                        const matchedClient = crmClients.find(c => c._id === billClientId);
                        if (!matchedClient) return null;
                        return (
                          <div className="px-2.5 py-1.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/35 border border-teal-200/70 dark:border-teal-800/50 flex items-center justify-between gap-2 text-[11px]">
                            <SalonClientTierName name={matchedClient.name} tier={matchedClient.membershipTier} variant="compact" />
                            <span className="tabular-nums text-slate-600 dark:text-slate-300">
                              Wallet: ₹{(matchedClient.walletBalance || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        );
                      })()}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="relative min-w-0">
                          <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            data-field-label="Client Name"
                            value={billClientName}
                            onChange={e => setBillClientName(e.target.value)}
                            placeholder="Client Name"
                            className="w-full min-w-0 pl-8 pr-2.5 py-2 sm:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                          />
                        </div>
                        <div className="relative min-w-0">
                          <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="tel"
                            required
                            data-field-label="Client Phone"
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
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Services, Retail &amp; Packages</label>
                        <span className="text-[10px] text-slate-400">{billItems.length} items added</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <SalonSelect
                          searchable
                          searchPlaceholder="Add service, retail item, or package — type name"
                          value={selectedServiceToAdd}
                          onChange={e => {
                            if (e.target.value) handleAddItem(e.target.value);
                          }}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base sm:text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                        >
                          <option value="">+ Add service, retail item, or package</option>
                          {availableServices.map(srv => (
                            <option key={`srv_${srv.id}`} value={`srv:${srv.id}`}>
                              Service: {srv.name} · ₹{srv.price.toLocaleString('en-IN')}
                            </option>
                          ))}
                          {availableProducts.map(prod => (
                            <option key={`prd_${prod._id}`} value={`prd:${prod._id}`} disabled={prod.stockLevel <= 0}>
                              Retail: {prod.name} ({prod.stockLevel} left) · ₹{prod.price.toLocaleString('en-IN')}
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
                          <p className="text-[10px] text-slate-400">Select an item above to start billing</p>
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
                                  <option key={s._id} value={s.name}>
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
                            label={`Apply GST (${billTaxRate}% eff.)`}
                            size="mini"
                          />
                          <span>Apply GST ({billApplyGST ? `${billTaxRate}% eff.` : 'Off'})</span>
                        </div>
                        <span className="text-[11px] tabular-nums text-slate-500">
                          ₹{(billCGST + billSGST).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-200/50 dark:border-white/10">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={billCouponInput}
                            onChange={e => {
                              setBillCouponInput(e.target.value.toUpperCase());
                              if (billCouponError) setBillCouponError(null);
                            }}
                            placeholder="Promo code (e.g. WELCOME10)"
                            className="flex-1 min-w-0 px-2.5 py-1.5 sm:py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-base sm:text-xs uppercase tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400"
                          />
                          <button
                            type="button"
                            disabled={isValidatingBillCoupon}
                            onClick={() => void handleApplyBillCoupon()}
                            className="tahoe-touch-target px-2.5 py-1.5 sm:py-1 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {isValidatingBillCoupon ? 'Checking' : 'Apply'}
                          </button>
                        </div>
                        {billCouponError && (
                          <p className="text-[10.5px] font-medium text-rose-600 dark:text-rose-400">{billCouponError}</p>
                        )}
                        {billAppliedCoupon ? (
                          <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                            <span>Coupon {billAppliedCoupon.code} (-₹{billDiscountAmount.toLocaleString('en-IN')})</span>
                            <button
                              type="button"
                              onClick={() => setBillAppliedCoupon(null)}
                              className="text-slate-500 hover:text-rose-600 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 shrink-0">Manual Discount</span>
                            <div className="flex items-center gap-1.5">
                              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#22242c] p-0.5 border border-slate-200/70 dark:border-white/[0.09]">
                                <button
                                  type="button"
                                  onClick={() => setBillDiscountType('fixed')}
                                  className={`px-2 py-0.5 rounded-md font-bold text-[10.5px] transition cursor-pointer ${
                                    billDiscountType === 'fixed'
                                      ? 'bg-white dark:bg-[#323440] text-slate-900 dark:text-white shadow-2xs'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  ₹
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBillDiscountType('percentage')}
                                  className={`px-2 py-0.5 rounded-md font-bold text-[10.5px] transition cursor-pointer ${
                                    billDiscountType === 'percentage'
                                      ? 'bg-white dark:bg-[#323440] text-slate-900 dark:text-white shadow-2xs'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  %
                                </button>
                              </div>
                              <input
                                type="number"
                                min={0}
                                max={billDiscountType === 'percentage' ? 100 : undefined}
                                step="any"
                                aria-label="Manual discount amount"
                                value={billDiscountValue || ''}
                                onChange={e => {
                                  const raw = Number(e.target.value);
                                  if (!Number.isFinite(raw) || raw <= 0) {
                                    setBillDiscountValue(0);
                                    return;
                                  }
                                  setBillDiscountValue(
                                    billDiscountType === 'percentage' ? Math.min(100, raw) : raw
                                  );
                                }}
                                placeholder="0"
                                className="w-24 min-w-0 px-2 py-1.5 sm:py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-right tabular-nums text-base sm:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                              />
                            </div>
                          </div>
                        )}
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
                        <>
                          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-1.5">
                            {(['upi', 'cash', 'card', 'wallet', 'split'] as const).map(method => (
                              <button
                                key={method}
                                type="button"
                                onClick={() => setBillPaymentMethod(method)}
                                className={`tahoe-touch-target min-h-[40px] lg:min-h-0 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                  billPaymentMethod === method
                                    ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-300'
                                    : 'bg-white/82 dark:bg-white/[0.06] border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-white/[0.1]'
                                }`}
                              >
                                {method === 'upi' ? 'UPI' : method.charAt(0).toUpperCase() + method.slice(1)}
                              </button>
                            ))}
                          </div>
                          {billPaymentMethod === 'split' && (() => {
                            const matchedClient = billClientId ? crmClients.find(c => c._id === billClientId) : undefined;
                            const availWallet = matchedClient ? Number(matchedClient.walletBalance ?? 0) : billTotalAmount;
                            return (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-xs">
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Cash (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={billTotalAmount}
                                  value={billSplitCash}
                                  onChange={e => {
                                    const val = Math.min(billTotalAmount, Math.max(0, Number(e.target.value) || 0));
                                    setBillSplitCash(val);
                                    setBillSplitUpi(
                                      Math.max(0, Math.round((billTotalAmount - val - billSplitCard - billSplitWallet) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">UPI (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={billTotalAmount}
                                  value={billSplitUpi}
                                  onChange={e => {
                                    const val = Math.min(billTotalAmount, Math.max(0, Number(e.target.value) || 0));
                                    setBillSplitUpi(val);
                                    setBillSplitCash(
                                      Math.max(0, Math.round((billTotalAmount - val - billSplitCard - billSplitWallet) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Card (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={billTotalAmount}
                                  value={billSplitCard}
                                  onChange={e => {
                                    const val = Math.min(billTotalAmount, Math.max(0, Number(e.target.value) || 0));
                                    setBillSplitCard(val);
                                    setBillSplitUpi(
                                      Math.max(0, Math.round((billTotalAmount - billSplitCash - val - billSplitWallet) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                  Wallet (₹){matchedClient ? ` · Avail ₹${availWallet.toLocaleString('en-IN')}` : ''}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={matchedClient ? Math.min(billTotalAmount, availWallet) : billTotalAmount}
                                  value={billSplitWallet}
                                  onChange={e => {
                                    const raw = Math.max(0, Number(e.target.value) || 0);
                                    const val = matchedClient ? Math.min(billTotalAmount, availWallet, raw) : Math.min(billTotalAmount, raw);
                                    if (matchedClient && raw > availWallet) {
                                      setBillFormError(`Wallet balance is ₹${availWallet.toLocaleString('en-IN')}`);
                                    } else if (billFormError) {
                                      setBillFormError(null);
                                    }
                                    setBillSplitWallet(val);
                                    setBillSplitUpi(
                                      Math.max(0, Math.round((billTotalAmount - billSplitCash - billSplitCard - val) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                            </div>
                            );
                          })()}
                        </>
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
                      {billApplyGST && (() => {
                        const rateLabel = Number(billTaxRate.toFixed(2));
                        const halfLabel = Number((billTaxRate / 2).toFixed(2));
                        const totalBillTax = Math.round((billCGST + billSGST) * 100) / 100;
                        if (isBillInterstate) {
                          return (
                            <div className="flex justify-between text-[10px] text-slate-400">
                              <span>{hasMixedBillGstSlabs ? 'IGST (Tax-wise Split)' : `IGST (${rateLabel}%)`}</span>
                              <span className="tabular-nums">₹{totalBillTax.toLocaleString('en-IN')}</span>
                            </div>
                          );
                        }
                        return (
                          <>
                            <div className="flex justify-between text-[10px] text-slate-400">
                              <span>{hasMixedBillGstSlabs ? 'CGST (Tax-wise Split)' : `CGST (${halfLabel}%)`}</span>
                              <span className="tabular-nums">₹{billCGST.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex justify-between text-[10px] text-slate-400">
                              <span>{hasMixedBillGstSlabs ? 'SGST (Tax-wise Split)' : `SGST (${halfLabel}%)`}</span>
                              <span className="tabular-nums">₹{billSGST.toLocaleString('en-IN')}</span>
                            </div>
                          </>
                        );
                      })()}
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
        ) : isDetailModalOpen && activeInvoice ? (() => {
          const detailTier = resolveClientMembershipTier(crmClients, {
            clientId: activeInvoice.clientId,
            clientPhone: activeInvoice.clientPhone,
            fallbackTier: activeInvoice.membershipTier,
          });
          const detailCgst = Number(activeInvoice.cgstAmount || 0);
          const detailSgst = Number(activeInvoice.sgstAmount || 0);
          const detailIgst = Number(activeInvoice.igstAmount || 0);
          const gstTotal = detailCgst + detailSgst + detailIgst;
          const isIgstInvoice = detailIgst > 0 && detailCgst === 0 && detailSgst === 0;
          const detailGiftCardAmount = Math.max(0, Number(activeInvoice.giftCardAmount || 0));
          const detailNetPayable = Math.max(0, Number(activeInvoice.totalAmount || 0) - detailGiftCardAmount);
          const invDate = new Date(activeInvoice.paidAt || activeInvoice.createdAt || invNowMs);
          const detailItemsSlice = paginateSalonItems(
            activeInvoice.lineItems || [],
            detailItemsPage,
            detailSubpageSize
          );
          return (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Inspector Header */}
            <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                <SalonClientTierName
                  name={activeInvoice.clientName}
                  tier={detailTier}
                  variant="drawer"
                />
                <span className={getInvoiceStatusMeta(activeInvoice.status).badgeClass}>
                  {getInvoiceStatusMeta(activeInvoice.status).label}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                aria-label="Close invoice detail inspector"
                className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 2-Tab Segmented Pill Bar */}
            <div className="px-4 pb-2 shrink-0">
              <SalonSegmentedControl<'overview' | 'items'>
                layoutId={`invoice-detail-tabs-${activeInvoice._id}`}
                ariaLabel="Invoice detail sections"
                compact={false}
                shape="rect"
                equalWidth={true}
                className="w-full"
                buttonClassName="text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
                value={detailPage}
                onChange={(nextPage) => {
                  if (nextPage === 'items') setDetailItemsPage(1);
                  setDetailPage(nextPage);
                }}
                options={[
                  { value: 'overview', label: 'Invoice' },
                  { value: 'items', label: `Line Items (${(activeInvoice.lineItems || []).length})` },
                ]}
              />
            </div>

            {detailPage === 'overview' ? (
              <>
                <div className="px-4 pb-2 space-y-2.5 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                  <SalonInspectorOverviewCard title="Invoice Overview">
                    <SalonInspectorKvRow
                      label="Client Name"
                      value={activeInvoice.clientName}
                      emphasis
                    />
                    <SalonInspectorKvRow label="Invoice #" value={activeInvoice.invoiceId} tabular />
                    <SalonInspectorKvRow
                      label="Phone"
                      tabular
                      value={
                        activeInvoice.clientPhone ? (
                          <a
                            href={`tel:${activeInvoice.clientPhone.replace(/\s+/g, '')}`}
                            className="font-medium text-slate-800 dark:text-zinc-200 hover:underline tabular-nums transition"
                          >
                            {activeInvoice.clientPhone}
                          </a>
                        ) : null
                      }
                    />
                    <SalonInspectorKvRow
                      label="Email"
                      value={
                        activeInvoice.clientEmail?.trim() ? (
                          <a
                            href={`mailto:${activeInvoice.clientEmail.trim()}`}
                            className="font-medium text-slate-800 dark:text-zinc-200 hover:underline break-all transition"
                          >
                            {activeInvoice.clientEmail.trim()}
                          </a>
                        ) : null
                      }
                    />
                    <SalonInspectorKvRow
                      label="Membership Tier"
                      value={detailTier !== 'None' ? detailTier : 'Standard'}
                    />
                    <SalonInspectorKvRow
                      label="Client GSTIN"
                      value={activeInvoice.clientGstin?.trim() || null}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Issued"
                      value={`${invDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} | ${invDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Status"
                      value={getInvoiceStatusMeta(activeInvoice.status).label}
                    />
                    <SalonInspectorKvRow
                      label="Payment Mode"
                      value={formatPaymentMethodLabel(activeInvoice.paymentMethod)}
                    />
                    {activeInvoice.paymentMethod === 'split' && activeInvoice.splitDetails && (
                      <SalonInspectorKvRow
                        label="Split Tender"
                        tabular
                        value={[
                          activeInvoice.splitDetails.cash ? `Cash ₹${Math.round(activeInvoice.splitDetails.cash).toLocaleString('en-IN')}` : null,
                          activeInvoice.splitDetails.upi ? `UPI ₹${Math.round(activeInvoice.splitDetails.upi).toLocaleString('en-IN')}` : null,
                          activeInvoice.splitDetails.card ? `Card ₹${Math.round(activeInvoice.splitDetails.card).toLocaleString('en-IN')}` : null,
                          activeInvoice.splitDetails.wallet ? `Wallet ₹${Math.round(activeInvoice.splitDetails.wallet).toLocaleString('en-IN')}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || null}
                      />
                    )}
                    <SalonInspectorKvRow
                      label="Payment Ref"
                      value={activeInvoice.paymentReference?.trim() || null}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Subtotal"
                      value={`₹${Math.round(activeInvoice.subtotal || 0).toLocaleString('en-IN')}`}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label={`Discount${activeInvoice.couponCode ? ` (${activeInvoice.couponCode})` : activeInvoice.discountType === 'percentage' && activeInvoice.discountValue ? ` (${activeInvoice.discountValue}%)` : ''}`}
                      value={(activeInvoice.discountAmount || 0) > 0 ? `-₹${Math.round(activeInvoice.discountAmount || 0).toLocaleString('en-IN')}` : '₹0'}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label={`${isIgstInvoice ? 'IGST' : 'GST'} (${activeInvoice.taxPercentage ?? (gstTotal > 0 ? 18 : 0)}%)`}
                      value={gstTotal > 0 ? `₹${gstTotal.toFixed(2)}` : 'Exempt'}
                      tabular
                    />
                    {detailIgst > 0 && !isIgstInvoice && (
                      <SalonInspectorKvRow
                        label="IGST"
                        value={`₹${detailIgst.toFixed(2)}`}
                        tabular
                      />
                    )}
                    <SalonInspectorKvRow
                      label="Grand Total"
                      value={`₹${Math.round(activeInvoice.totalAmount || 0).toLocaleString('en-IN')}`}
                      emphasis
                      tabular
                    />
                    {detailGiftCardAmount > 0 && (
                      <>
                        <SalonInspectorKvRow
                          label="Gift Card"
                          value={`-₹${Math.round(detailGiftCardAmount).toLocaleString('en-IN')}`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label={activeInvoice.status === 'pending' ? 'Net Payable' : 'Net Paid'}
                          value={`₹${Math.round(detailNetPayable).toLocaleString('en-IN')}`}
                          emphasis
                          tabular
                        />
                      </>
                    )}
                    <SalonInspectorKvRow
                      label="WhatsApp Receipt"
                      value={activeInvoice.whatsappReceiptSent ? 'Sent' : 'Not sent'}
                    />
                    <SalonInspectorKvRow
                      label="Notes"
                      value={activeInvoice.notes?.trim() || null}
                    />
                  </SalonInspectorOverviewCard>

                  {/* Digital Payment / Invoice Share Card */}
                  <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.045] border border-slate-200/80 dark:border-white/10 space-y-1.5">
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
                          onClick={() => void handleCopyPaymentLink(activeInvoice)}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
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
                          className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-900/50 text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 transition"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 break-all tabular-nums">
                      {resolvePublicInvoiceUrl(activeInvoice)}
                    </p>
                  </div>

                  {/* Quick Settlement / Void Control */}
                  {(activeInvoice.status === 'pending' || activeInvoice.status === 'paid') && (
                    <div className="space-y-2 text-[11px] px-0.5">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {activeInvoice.status === 'pending' && (
                          <>
                            <SalonSelect
                              aria-label="Settlement payment method"
                              value={markPaidMethod}
                              onChange={(e) =>
                                setMarkPaidMethod(e.target.value as 'upi' | 'cash' | 'card' | 'wallet' | 'split')
                              }
                              className="px-2 py-0.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                            >
                              <option value="upi">UPI</option>
                              <option value="cash">Cash</option>
                              <option value="card">Card</option>
                              <option value="wallet">Wallet</option>
                              <option value="split">Split</option>
                            </SalonSelect>
                            <button
                              type="button"
                              disabled={updatingStatusInvoiceId === activeInvoice._id}
                              onClick={() =>
                                void handleUpdateStatus(
                                  activeInvoice._id,
                                  'paid',
                                  markPaidMethod,
                                  markPaidMethod === 'split'
                                    ? {
                                        cash: markPaidSplitCash,
                                        upi: markPaidSplitUpi,
                                        card: markPaidSplitCard,
                                        wallet: markPaidSplitWallet,
                                      }
                                    : undefined
                                )
                              }
                              className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {updatingStatusInvoiceId === activeInvoice._id
                                ? 'Updating...'
                                : 'Mark Paid & Activate'}
                            </button>
                          </>
                        )}
                        {activeInvoice.status === 'paid' && (
                          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                            <button
                              type="button"
                              disabled={updatingStatusInvoiceId === activeInvoice._id}
                              onClick={(e) =>
                                setVoidConfirmTarget({
                                  invoice: activeInvoice,
                                  anchorRect: e.currentTarget.getBoundingClientRect(),
                                })
                              }
                              className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                            >
                              Void / Mark Refunded
                            </button>
                          </RoleGuard>
                        )}
                      </div>

                      {activeInvoice.status === 'pending' && markPaidMethod === 'split' && (() => {
                        const invTotal = Math.max(
                          0,
                          Number(activeInvoice.totalAmount || 0) - Number(activeInvoice.giftCardAmount || 0)
                        );
                        const matchedClient = crmClients.find(
                          c =>
                            (activeInvoice.clientId && c._id === activeInvoice.clientId) ||
                            (activeInvoice.clientPhone && c.phone === activeInvoice.clientPhone)
                        );
                        const availWallet = matchedClient ? Number(matchedClient.walletBalance ?? 0) : invTotal;
                        const splitSum =
                          markPaidSplitCash + markPaidSplitUpi + markPaidSplitCard + markPaidSplitWallet;
                        const splitBalanced = Math.abs(splitSum - invTotal) <= 1;
                        return (
                          <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Cash (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={invTotal}
                                  value={markPaidSplitCash}
                                  onChange={e => {
                                    const val = Math.min(invTotal, Math.max(0, Number(e.target.value) || 0));
                                    setMarkPaidSplitCash(val);
                                    setMarkPaidSplitUpi(
                                      Math.max(0, Math.round((invTotal - val - markPaidSplitCard - markPaidSplitWallet) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">UPI (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={invTotal}
                                  value={markPaidSplitUpi}
                                  onChange={e => {
                                    const val = Math.min(invTotal, Math.max(0, Number(e.target.value) || 0));
                                    setMarkPaidSplitUpi(val);
                                    setMarkPaidSplitCash(
                                      Math.max(0, Math.round((invTotal - val - markPaidSplitCard - markPaidSplitWallet) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Card (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={invTotal}
                                  value={markPaidSplitCard}
                                  onChange={e => {
                                    const val = Math.min(invTotal, Math.max(0, Number(e.target.value) || 0));
                                    setMarkPaidSplitCard(val);
                                    setMarkPaidSplitUpi(
                                      Math.max(0, Math.round((invTotal - markPaidSplitCash - val - markPaidSplitWallet) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                  Wallet (₹){matchedClient ? ` · Avail ₹${availWallet.toLocaleString('en-IN')}` : ''}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={matchedClient ? Math.min(invTotal, availWallet) : invTotal}
                                  value={markPaidSplitWallet}
                                  onChange={e => {
                                    const raw = Math.max(0, Number(e.target.value) || 0);
                                    const val = matchedClient ? Math.min(invTotal, availWallet, raw) : Math.min(invTotal, raw);
                                    if (matchedClient && raw > availWallet) {
                                      showToast(`Wallet balance is ₹${availWallet.toLocaleString('en-IN')}`, true);
                                    }
                                    setMarkPaidSplitWallet(val);
                                    setMarkPaidSplitUpi(
                                      Math.max(0, Math.round((invTotal - markPaidSplitCash - markPaidSplitCard - val) * 100) / 100)
                                    );
                                  }}
                                  className="w-full min-w-0 min-h-[40px] lg:min-h-0 px-2 py-1 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151b] text-base lg:text-xs tabular-nums"
                                />
                              </div>
                            </div>
                            {!splitBalanced && (
                              <p className="text-[10.5px] font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                                Split total ₹{splitSum.toLocaleString('en-IN')} must equal net payable ₹{invTotal.toLocaleString('en-IN')}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Borderless Single-Row Actions Footer (WhatsApp, Print A4 & Thermal Slip) */}
                <div className="px-4 pb-3 sm:pb-4 lg:pb-2 pt-2 shrink-0 !bg-transparent !border-t-0">
                  <div className="grid grid-flow-col auto-cols-fr gap-2 lg:gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSendWhatsApp(activeInvoice)}
                      disabled={isSendingWhatsApp}
                      title={
                        activeInvoice.status === 'pending'
                          ? activeInvoice.whatsappReceiptSent
                            ? 'Re-Send Online Payment Link on WhatsApp'
                            : 'Send Online Payment Link on WhatsApp'
                          : activeInvoice.whatsappReceiptSent
                            ? 'Re-Send Digital Tax Invoice on WhatsApp'
                            : 'Send Digital Tax Invoice on WhatsApp'
                      }
                      aria-label={
                        activeInvoice.whatsappReceiptSent
                          ? 'Re-Send invoice on WhatsApp'
                          : 'Send invoice on WhatsApp'
                      }
                      className="tahoe-touch-target min-h-[44px] lg:min-h-0 lg:h-9 px-2 lg:px-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1 shadow-2xs transition disabled:opacity-50 cursor-pointer min-w-0 whitespace-nowrap"
                    >
                      <Send className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {isSendingWhatsApp
                          ? '...'
                          : activeInvoice.whatsappReceiptSent
                            ? 'Re-Send'
                            : 'WhatsApp'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintInvoice(activeInvoice, 'a4')}
                      title="Print / PDF (A4)"
                      aria-label="Print / PDF (A4)"
                      className="tahoe-touch-target min-h-[44px] lg:min-h-0 lg:h-9 px-2 lg:px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/85 hover:bg-slate-100 hover:border-slate-300/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer min-w-0 whitespace-nowrap"
                    >
                      <Printer className="w-3 h-3 shrink-0" />
                      <span className="truncate">Print A4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintInvoice(activeInvoice, 'thermal')}
                      title="Thermal Slip"
                      aria-label="Thermal Slip"
                      className="tahoe-touch-target min-h-[44px] lg:min-h-0 lg:h-9 px-2 lg:px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/85 hover:bg-slate-100 hover:border-slate-300/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer min-w-0 whitespace-nowrap"
                    >
                      <FileText className="w-3 h-3 shrink-0" />
                      <span className="truncate">Thermal</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div ref={detailBodyRef} className="px-4 pb-3 flex-1 min-h-0 flex flex-col justify-between gap-2 overflow-hidden">
                <div className="space-y-1.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                  {detailItemsSlice.pagedItems.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No line items recorded on this invoice.
                    </div>
                  ) : (
                    detailItemsSlice.pagedItems.map((item, idx) => (
                      <div
                        key={item.id || `${item.name}_${idx}`}
                        className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.045] border border-slate-200/75 dark:border-white/[0.09] flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                            {item.name}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {item.quantity} × ₹{Math.round(item.unitPrice || 0).toLocaleString('en-IN')} | {item.staffName || 'Unassigned'}
                          </div>
                        </div>
                        <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                          ₹{Math.round(item.totalPrice || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {(activeInvoice.lineItems || []).length > detailSubpageSize && (
                  <div className="shrink-0 pt-2 flex items-center justify-end gap-2">
                    <SalonListPagination
                      totalItems={(activeInvoice.lineItems || []).length}
                      currentPage={detailItemsSlice.safePage}
                      pageSize={detailSubpageSize}
                      onPageChange={setDetailItemsPage}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })() : null}
      </SalonSplitInspector>
      <SalonConfirmDialog
        open={Boolean(voidConfirmTarget)}
        title="Void & Refund Invoice"
        description={`Mark invoice #${voidConfirmTarget?.invoice.invoiceId || ''} (${voidConfirmTarget?.invoice.clientName || 'client'}) as Refunded? This updates ledger totals and restocks retail items.`}
        confirmLabel="Mark Refunded"
        tone="danger"
        isBusy={isVoidingInvoice}
        anchorRect={voidConfirmTarget?.anchorRect ?? null}
        onCancel={() => setVoidConfirmTarget(null)}
        onConfirm={() => {
          void confirmVoidInvoice();
        }}
      />
      <SalonValidationPopover
        error={billValidationError}
        onDismiss={() => setBillValidationError(null)}
      />
      </div>
    </div>
    </MotionConfig>
  );
};

export default SalonInvoicesView;
