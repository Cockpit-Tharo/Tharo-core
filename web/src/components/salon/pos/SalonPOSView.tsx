'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '../shared/SalonStatusTheme';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SalonEmptyState,
  SalonListPagination,
  SalonSortState,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  toggleSalonSortState,
  useSalonDynamicPageSize,
  useSalonWorkspaceMode,
} from '../shared/SalonToolbarPrimitives';
import {
  AtlasGroupDimension,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasGroupBy,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
} from '../shared/SalonSemanticAtlas';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots,
} from '@/components/widgets/SalonBentoCharts';
import {
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Scissors,
  Package,
  QrCode,
  Printer,
  FileText,
  X,
  RefreshCw,
  ShoppingBag,
  Tag,
  Send,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  List,
  LayoutGrid,
  Copy,
  Check,
  Settings2,
  Star,
  Gift,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonQrSvg } from '../shared/SalonQrSvg';
import { generateUpiUri } from '@/lib/qrCode';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from '../shared/SalonValidationPopover';
import {
  Tenant,
} from '@/types';
import { apiClient } from '@/lib/api';
import {
  SalonAppointment,
  SalonAppointmentServiceItem,
  SalonService,
  SalonProduct,
  SalonPackageTemplate,
  SalonCartItem,
  SalonClient,
  SalonGiftCard,
  SalonStaff,
  SalonInvoice
} from '@/types/salon';
import {
  resolveStaffServiceCommissionRate,
  resolveProductRetailCommissionRate,
} from '../staff/salonStaffHelpers';
import {
  formatPaymentMethodLabel,
  printSalonTaxInvoice,
} from '../invoices/SalonTaxInvoiceDocument';
import { computeCartTaxBreakdown } from '../inventory/inventoryHelpers';
import {
  SalonClientTierName,
  getClientTierLabel,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  useInspectorSubpageSize,
} from '../shared/SalonInspectorPrimitives';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonPOSViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  onNavigateToChats?: () => void;
  onOpenSettings?: (section?: string) => void;
  drilldown?: SalonDrilldownPayload<'pos'> | null;
  onConsumeDrilldown?: () => void;
  onBack?: () => void;
}

type CatalogTab = 'all' | 'services' | 'products' | 'packages';

export const SalonPOSView: React.FC<SalonPOSViewProps> = ({
  tenant,
  isDarkMode,
  showKpiWidgets = true,
  onOpenSettings,
  drilldown,
  onConsumeDrilldown,
}) => {
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  // State
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('all');
  const [catalogViewMode, setCatalogViewMode] = useState<SalonViewMode>('table');
  const [catalogPage, setCatalogPage] = useState<number>(1);
  const [catalogSort, setCatalogSort] = useState<SalonSortState<'name' | 'details' | 'price'>>({
    field: 'name',
    direction: 'asc',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const tenantCacheId = tenant?.id || tenant?.slug;
  const posTodayIso = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const servicesCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/services');
  const productsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/products');
  const pkgTemplatesCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/packages/templates');
  const clientsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/clients');
  const staffCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/staff');
  const apptsTodayCacheKey = buildSalonCacheKey(tenantCacheId, `/api/salon/appointments?date=${posTodayIso}`);

  const cachedInitialServices = getSalonCached<SalonService[]>(servicesCacheKey);
  const cachedInitialProducts = getSalonCached<SalonProduct[]>(productsCacheKey);
  const cachedInitialPackages = getSalonCached<SalonPackageTemplate[]>(pkgTemplatesCacheKey);
  const cachedInitialClients = getSalonCached<SalonClient[]>(clientsCacheKey);
  const cachedInitialStaff = getSalonCached<SalonStaff[]>(staffCacheKey);
  const cachedInitialAppts = getSalonCached<SalonAppointment[]>(apptsTodayCacheKey);

  const effectiveSearchQuery = searchQuery === '' ? '' : debouncedSearchQuery;
  const [services, setServices] = useState<SalonService[]>(() => cachedInitialServices || []);
  const [products, setProducts] = useState<SalonProduct[]>(() => cachedInitialProducts || []);
  const [packages, setPackages] = useState<SalonPackageTemplate[]>(
    () => (cachedInitialPackages ? cachedInitialPackages.filter((p) => p.isActive !== false) : [])
  );
  const [clients, setClients] = useState<SalonClient[]>(() => cachedInitialClients || []);
  const [staffList, setStaffList] = useState<SalonStaff[]>(() => cachedInitialStaff || []);
  const [todayAppointments, setTodayAppointments] = useState<SalonAppointment[]>(
    () => cachedInitialAppts || []
  );
  const [linkedAppointment, setLinkedAppointment] = useState<SalonAppointment | null>(null);
  const [queueNowMs, setQueueNowMs] = useState<number>(() => Date.now());
  const [isLoading, setIsLoading] = useState(() => !cachedInitialServices && !cachedInitialProducts);
  const [isMobileKeyboardOrSheetOpen, setIsMobileKeyboardOrSheetOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    let baselineHeight = window.innerHeight;

    const syncKeyboardOrSheetState = () => {
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditableFocused = Boolean(
        activeEl &&
          (activeEl.isContentEditable ||
            activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT')
      );
      if (!isEditableFocused && window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }
      const vvHeight = window.visualViewport?.height ?? window.innerHeight;
      const iosShrink = Math.max(0, window.innerHeight - vvHeight);
      const androidShrink = isEditableFocused ? Math.max(0, baselineHeight - vvHeight) : 0;
      const isKeyboardUp = iosShrink > 80 || androidShrink > 110 || document.documentElement.dataset.keyboardOpen === 'true';
      const isSheetOpen = document.documentElement.dataset.salonSheetOpen === 'true';
      setIsMobileKeyboardOrSheetOpen(isEditableFocused || isKeyboardUp || isSheetOpen);
    };

    syncKeyboardOrSheetState();
    const sheetObserver = new MutationObserver(syncKeyboardOrSheetState);
    sheetObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-salon-sheet-open', 'data-keyboard-open'],
    });
    window.addEventListener('focusin', syncKeyboardOrSheetState);
    window.addEventListener('focusout', syncKeyboardOrSheetState);
    window.visualViewport?.addEventListener('resize', syncKeyboardOrSheetState);
    window.addEventListener('resize', syncKeyboardOrSheetState);
    return () => {
      sheetObserver.disconnect();
      window.removeEventListener('focusin', syncKeyboardOrSheetState);
      window.removeEventListener('focusout', syncKeyboardOrSheetState);
      window.visualViewport?.removeEventListener('resize', syncKeyboardOrSheetState);
      window.removeEventListener('resize', syncKeyboardOrSheetState);
    };
  }, []);

  // Cart State
  const [cartItems, setCartItems] = useState<SalonCartItem[]>([]);
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [isWalkIn, setIsWalkIn] = useState(true);
  const [walkInName, setWalkInName] = useState('Walk-In Client');
  const [walkInPhone, setWalkInPhone] = useState('+91 98000 00000');
  const [clientGstin, setClientGstin] = useState('');
  const [applyGst, setApplyGst] = useState(true);

  // Pricing & Discounts
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [appliedCouponMeta, setAppliedCouponMeta] = useState<{
    code: string;
    discountType: 'fixed' | 'percentage';
    value: number;
    maxDiscountAmount?: number;
    minSubtotal?: number;
    applicableTo?: string;
  } | null>(null);
  const [couponValidationError, setCouponValidationError] = useState<SalonValidationError | null>(null);
  const [customDiscountType, setCustomDiscountType] = useState<'percentage' | 'fixed'>('fixed');
  const [customDiscountValue, setCustomDiscountValue] = useState<number>(0);
  const tenantTyped = tenant as unknown as {
    upiVpa?: string;
    paymentGateways?: { upiDirect?: { vpa?: string } };
  } | null;
  const posConfigStorageKey = `tharo_salon_pos_config_${tenant?.id || tenant?.slug || 'default'}`;
  const [salonMeta, setSalonMeta] = useState<{
    branchName: string;
    gstin: string;
    address: string;
    phone: string;
    email: string;
    upiVpa: string;
  }>(() => {
    let cachedUpi = '';
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(`tharo_salon_pos_config_${tenant?.id || tenant?.slug || 'default'}`);
        if (raw) {
          const parsed = JSON.parse(raw) as { upiVpa?: string };
          if (typeof parsed.upiVpa === 'string') cachedUpi = parsed.upiVpa.trim();
        }
      } catch {}
    }
    return {
      branchName: tenant?.name || 'Tharo Salon & Spa',
      gstin: '',
      address: '',
      phone: '',
      email: '',
      upiVpa: cachedUpi || tenantTyped?.paymentGateways?.upiDirect?.vpa || tenantTyped?.upiVpa || ''
    };
  });
  const [upiUriCopied, setUpiUriCopied] = useState(false);

  // Payment Method & Gift Card Tender
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'wallet' | 'split'>('upi');
  const [splitCashAmount, setSplitCashAmount] = useState<number>(0);
  const [splitOnlineAmount, setSplitOnlineAmount] = useState<number>(0);
  const [splitCardAmount, setSplitCardAmount] = useState<number>(0);
  const [splitWalletAmount, setSplitWalletAmount] = useState<number>(0);
  const [giftCardInput, setGiftCardInput] = useState<string>('');
  const [appliedGiftCard, setAppliedGiftCard] = useState<SalonGiftCard | null>(null);
  const [giftCardApplyAmount, setGiftCardApplyAmount] = useState<number>(0);
  const [isLookingUpGiftCard, setIsLookingUpGiftCard] = useState<boolean>(false);
  const [giftCardLookupError, setGiftCardLookupError] = useState<string | null>(null);

  // UI Flow & Modals
  const [mobilePosTab, setMobilePosTab] = useState<'catalog' | 'cart'>('catalog');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isSendingOnline, setIsSendingOnline] = useState(false);
  const [copiedPayLink, setCopiedPayLink] = useState(false);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);
  const [isSendingWaReceipt, setIsSendingWaReceipt] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState<SalonInvoice | null>(null);
  const [postCheckoutAppointment, setPostCheckoutAppointment] = useState<SalonAppointment | null>(null);
  const [savedReviewUrl, setSavedReviewUrl] = useState('');
  const [reviewUrlDraft, setReviewUrlDraft] = useState('');
  const [isSendingReview, setIsSendingReview] = useState(false);
  const [reviewSent, setReviewSent] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptPage, setReceiptPage] = useState<'overview' | 'items'>('overview');
  const [receiptItemsPage, setReceiptItemsPage] = useState(1);
  const receiptBodyRef = useRef<HTMLDivElement>(null);
  const walkInPhoneRef = useRef<HTMLInputElement>(null);
  const [isUPIModalOpen, setIsUPIModalOpen] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => setActionSuccessMsg(null), 3500);
  };

  const getTodayIso = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  const handleAddToCartRef = useRef<
    (item: SalonService | SalonProduct | SalonPackageTemplate, itemType: 'service' | 'product' | 'package', staffOverride?: SalonStaff[]) => void
  >(() => {});

  // Fetch Services, Products, Packages, Clients, Staff & Today's Live Floor Queue
  const handleSelectQueueAppointmentRef = useRef<
    ((
      appt: SalonAppointment,
      catalogOverrides?: {
        servicesList?: SalonService[];
        staffRecords?: SalonStaff[];
        clientsRecords?: SalonClient[];
      }
    ) => void) | null
  >(null);

  const loadPOSData = async () => {
    if (!getSalonCached(servicesCacheKey) && !getSalonCached(productsCacheKey)) {
      setIsLoading(true);
    }
    try {
      const todayIso = getTodayIso();
      const [srvData, prodData, pkgData, cliData, stData, settingsData, apptData] = await Promise.all([
        apiClient<{ success: boolean; services: SalonService[] }>('/api/salon/services').catch(() => null),
        apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products').catch(() => null),
        apiClient<{ success: boolean; templates: SalonPackageTemplate[] }>('/api/salon/packages/templates').catch(() => null),
        apiClient<{ success: boolean; clients: SalonClient[] }>('/api/salon/clients').catch(() => null),
        apiClient<{ success: boolean; staff: SalonStaff[] }>('/api/salon/staff').catch(() => null),
        apiClient<{
          success: boolean;
          settings?: {
            branchName?: string;
            gstin?: string;
            address?: string;
            phone?: string;
            email?: string;
            upiVpa?: string;
            reviewUrl?: string;
          };
        }>('/api/salon/schedule/settings').catch(() => null),
        apiClient<{ success: boolean; appointments?: SalonAppointment[] }>(
          `/api/salon/appointments?date=${todayIso}`
        ).catch(() => null),
      ]);

      if (settingsData?.settings) {
        let localFallback: Partial<{
          upiVpa: string;
          branchName: string;
          gstin: string;
          address: string;
          phone: string;
          email: string;
        }> = {};
        if (typeof window !== 'undefined') {
          try {
            const raw = window.localStorage.getItem(posConfigStorageKey);
            if (raw) localFallback = JSON.parse(raw);
          } catch {}
        }
        const resolvedUpiVpa =
          settingsData.settings.upiVpa !== undefined
            ? settingsData.settings.upiVpa
            : localFallback.upiVpa ??
              tenantTyped?.paymentGateways?.upiDirect?.vpa ??
              tenantTyped?.upiVpa ??
              '';
        setSalonMeta({
          branchName: settingsData.settings.branchName || localFallback.branchName || tenant?.name || 'Tharo Salon & Spa',
          gstin: settingsData.settings.gstin !== undefined ? settingsData.settings.gstin : (localFallback.gstin || ''),
          address: settingsData.settings.address || localFallback.address || '',
          phone: settingsData.settings.phone || localFallback.phone || '',
          email: settingsData.settings.email || localFallback.email || '',
          upiVpa: resolvedUpiVpa.trim(),
        });
        const loadedReview = (settingsData.settings.reviewUrl || '').trim();
        setSavedReviewUrl(loadedReview);
        setReviewUrlDraft(loadedReview);
      }

      if (srvData && srvData.services && srvData.services.length > 0) {
        setSalonCached(servicesCacheKey, srvData.services);
        setServices(srvData.services);
      }
      if (prodData && prodData.products && prodData.products.length > 0) {
        setSalonCached(productsCacheKey, prodData.products);
        setProducts(prodData.products);
        try {
          const preselectId = sessionStorage.getItem('tharo_salon_pos_preselect_product');
          if (preselectId) {
            sessionStorage.removeItem('tharo_salon_pos_preselect_product');
            const targetProd = prodData.products.find(p => p._id === preselectId);
            if (targetProd && targetProd.stockLevel > 0) {
              setCatalogTab('products');
              handleAddToCartRef.current(targetProd, 'product', stData?.staff || staffList);
              showNotification(`Loaded "${targetProd.name}" into POS Cart`);
            }
          }
        } catch {}
      }
      if (pkgData && Array.isArray(pkgData.templates)) {
        setSalonCached(pkgTemplatesCacheKey, pkgData.templates);
        const activePkgs = pkgData.templates.filter(p => p.isActive !== false);
        setPackages(activePkgs);
        try {
          const preselectPkg = sessionStorage.getItem('tharo_salon_pos_preselect_package');
          if (preselectPkg) {
            sessionStorage.removeItem('tharo_salon_pos_preselect_package');
            setCatalogTab('packages');
            if (preselectPkg !== '__packages_tab__') {
              const targetPkg = activePkgs.find(p => p._id === preselectPkg);
              if (targetPkg) {
                handleAddToCartRef.current(targetPkg, 'package', stData?.staff || staffList);
                showNotification(`Loaded "${targetPkg.name}" into POS Cart`);
              }
            }
          }
        } catch {}
      }
      if (cliData && cliData.clients && cliData.clients.length > 0) {
        setSalonCached(clientsCacheKey, cliData.clients);
        setClients(cliData.clients);
      }
      if (stData && stData.staff && stData.staff.length > 0) {
        setSalonCached(staffCacheKey, stData.staff);
        setStaffList(stData.staff);
      }
      if (apptData?.success && Array.isArray(apptData.appointments)) {
        setSalonCached(
          buildSalonCacheKey(tenantCacheId, `/api/salon/appointments?date=${todayIso}`),
          apptData.appointments
        );
        setTodayAppointments(apptData.appointments);
      }
      try {
        const prefillRaw = sessionStorage.getItem('tharo_salon_pos_prefill_appointment');
        if (prefillRaw) {
          sessionStorage.removeItem('tharo_salon_pos_prefill_appointment');
          const parsedAppt = JSON.parse(prefillRaw) as SalonAppointment;
          if (parsedAppt && parsedAppt._id) {
            handleSelectQueueAppointmentRef.current?.(parsedAppt, {
              servicesList: srvData?.services || services,
              staffRecords: stData?.staff || staffList,
              clientsRecords: cliData?.clients || clients,
            });
          }
        }
      } catch {}
      setQueueNowMs(Date.now());
    } catch (err) {
      console.error('Failed to load POS data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadPOSDataRef = useRef(loadPOSData);
  useEffect(() => {
    loadPOSDataRef.current = loadPOSData;
  });

  const consumePosDrilldownRef = useRef(onConsumeDrilldown);

  useEffect(() => {
    consumePosDrilldownRef.current = onConsumeDrilldown;
  });

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.catalogTab) {
        setCatalogTab(drilldown.catalogTab);
        setCatalogPage(1);
      }
      if (drilldown.label) {
        setActiveDrilldownLabel(drilldown.label);
      }
      if (drilldown.appointmentId) {
        const targetId = drilldown.appointmentId;
        const inMemory = todayAppointments.find((a) => a._id === targetId);
        if (inMemory) {
          handleSelectQueueAppointmentRef.current?.(inMemory);
        } else {
          apiClient<{ success?: boolean; appointments?: SalonAppointment[] }>('/api/salon/appointments')
            .then((res) => {
              const matched = (res?.appointments || []).find((a) => a._id === targetId);
              if (matched) {
                handleSelectQueueAppointmentRef.current?.(matched);
              }
            })
            .catch(() => {});
        }
      }
      consumePosDrilldownRef.current?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, todayAppointments]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void loadPOSDataRef.current();
    }, 0);
    const handleInventorySync = () => {
      apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products')
        .then(d => d?.success && d.products && setProducts(d.products))
        .catch(() => {});
    };
    const handleLiveSync = () => {
      const todayIso = getTodayIso();
      Promise.all([
        apiClient<{ success: boolean; appointments?: SalonAppointment[] }>(`/api/salon/appointments?date=${todayIso}`).catch(() => null),
        apiClient<{ success: boolean; staff?: SalonStaff[] }>('/api/salon/staff').catch(() => null),
        apiClient<{ success: boolean; services?: SalonService[] }>('/api/salon/services').catch(() => null),
        apiClient<{ success: boolean; templates?: SalonPackageTemplate[] }>('/api/salon/packages/templates').catch(() => null),
        apiClient<{
          success: boolean;
          settings?: {
            branchName?: string;
            gstin?: string;
            address?: string;
            phone?: string;
            email?: string;
            upiVpa?: string;
          };
        }>('/api/salon/schedule/settings').catch(() => null),
      ]).then(([apptRes, stRes, srvRes, pkgRes, settingsRes]) => {
        if (apptRes?.success && Array.isArray(apptRes.appointments)) setTodayAppointments(apptRes.appointments);
        if (stRes?.success && Array.isArray(stRes.staff)) setStaffList(stRes.staff);
        if (srvRes?.success && Array.isArray(srvRes.services)) setServices(srvRes.services);
        if (pkgRes?.success && Array.isArray(pkgRes.templates)) setPackages(pkgRes.templates.filter(p => p.isActive !== false));
        if (settingsRes?.settings) {
          setSalonMeta((prev) => ({
            branchName: settingsRes.settings?.branchName || prev.branchName,
            gstin: settingsRes.settings?.gstin !== undefined ? settingsRes.settings.gstin : prev.gstin,
            address: settingsRes.settings?.address !== undefined ? settingsRes.settings.address : prev.address,
            phone: settingsRes.settings?.phone !== undefined ? settingsRes.settings.phone : prev.phone,
            email: settingsRes.settings?.email !== undefined ? settingsRes.settings.email : prev.email,
            upiVpa: settingsRes.settings?.upiVpa !== undefined ? settingsRes.settings.upiVpa.trim() : prev.upiVpa,
          }));
        }
        setQueueNowMs(Date.now());
      });
    };
    const queueTicker = window.setInterval(() => setQueueNowMs(Date.now()), 60000);
    window.addEventListener('salon-inventory-updated', handleInventorySync);
    window.addEventListener('salon-data-updated', handleLiveSync);
    window.addEventListener('salon-staff-updated', handleLiveSync);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(queueTicker);
      window.removeEventListener('salon-inventory-updated', handleInventorySync);
      window.removeEventListener('salon-data-updated', handleLiveSync);
      window.removeEventListener('salon-staff-updated', handleLiveSync);
    };
  }, []);

  // Filter Catalog Items
  const filteredServices = useMemo(() => {
    if (catalogTab === 'products' || catalogTab === 'packages') return [];
    const q = effectiveSearchQuery.toLowerCase();
    return services.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [services, catalogTab, effectiveSearchQuery]);

  const filteredProducts = useMemo(() => {
    if (catalogTab === 'services' || catalogTab === 'packages') return [];
    const q = effectiveSearchQuery.toLowerCase();
    return products.filter(
      p =>
        p.category === 'Retail' &&
        (p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)))
    );
  }, [products, catalogTab, effectiveSearchQuery]);

  const filteredPackages = useMemo(() => {
    if (catalogTab === 'services' || catalogTab === 'products') return [];
    const q = effectiveSearchQuery.toLowerCase().trim();
    return packages.filter(
      pkg =>
        !q ||
        pkg.name.toLowerCase().includes(q) ||
        (pkg.category && pkg.category.toLowerCase().includes(q)) ||
        (pkg.description && pkg.description.toLowerCase().includes(q)) ||
        (Array.isArray(pkg.servicesIncluded) &&
          pkg.servicesIncluded.some(si => si.serviceName.toLowerCase().includes(q)))
    );
  }, [packages, catalogTab, effectiveSearchQuery]);

  const cartItemMap = useMemo(() => {
    const map = new Map<string, SalonCartItem>();
    for (const ci of cartItems) {
      map.set(`${ci.itemType}:${ci.itemId}`, ci);
    }
    return map;
  }, [cartItems]);

  type PosCatalogEntry =
    | { kind: 'service'; item: SalonService }
    | { kind: 'product'; item: SalonProduct }
    | { kind: 'package'; item: SalonPackageTemplate };

  const combinedCatalogItems = useMemo<PosCatalogEntry[]>(() => {
    const base: PosCatalogEntry[] = [
      ...filteredServices.map((item) => ({ kind: 'service' as const, item })),
      ...filteredProducts.map((item) => ({ kind: 'product' as const, item })),
      ...filteredPackages.map((item) => ({ kind: 'package' as const, item })),
    ];
    const dir = catalogSort.direction === 'asc' ? 1 : -1;
    const getDetailMetric = (entry: PosCatalogEntry) =>
      entry.kind === 'service'
        ? Number(entry.item.durationMinutes || 0)
        : entry.kind === 'product'
        ? Number(entry.item.stockLevel || 0)
        : Number(entry.item.sessionsCount || 0);
    const getPriceMetric = (entry: PosCatalogEntry) =>
      entry.kind === 'product'
        ? Number(entry.item.sellingPrice ?? entry.item.price ?? 0)
        : Number(entry.item.price || 0);
    return base.sort((a, b) => {
      if (catalogSort.field === 'price') {
        return (getPriceMetric(a) - getPriceMetric(b)) * dir || (a.item.name || '').localeCompare(b.item.name || '');
      }
      if (catalogSort.field === 'details') {
        return (getDetailMetric(a) - getDetailMetric(b)) * dir || (a.item.name || '').localeCompare(b.item.name || '');
      }
      return (a.item.name || '').localeCompare(b.item.name || '') * dir;
    });
  }, [filteredServices, filteredProducts, filteredPackages, catalogSort]);

  const retailProducts = useMemo(
    () => products.filter(p => p.category === 'Retail'),
    [products]
  );

  const isPosInspectorOpen = (isReceiptModalOpen && Boolean(completedInvoice)) || isUPIModalOpen;
  const receiptSubpageSize = useInspectorSubpageSize(
    isReceiptModalOpen && receiptPage === 'items',
    receiptBodyRef,
    76,
    2,
    7,
    4
  );
  const posLayout = useAdaptiveWorkspaceLayout('salon-os-workspace', {
    isRightInspectorOpen: isPosInspectorOpen,
  });
  const [posToolbarWidth, setPosToolbarWidth] = useState<number>(800);
  const { canvasWidth: posCanvasWidth } = useSalonWorkspaceMode(isPosInspectorOpen);
  const isPosToolbarCompact =
    isPosInspectorOpen || posToolbarWidth < 700 || posCanvasWidth < 1060;
  const isPosSearchCompact = Boolean(
    (posLayout.isPipoOpen && isPosInspectorOpen) || posToolbarWidth < 460 || posLayout.workspaceWidth < 680
  );
  const [highlightedPosId, triggerPosPulse] = useSalonAtlasReturnPulse();
  const posCanvasRef = useRef<HTMLDivElement>(null);
  const [posAtlasGroupBy, setPosAtlasGroupBy] = useSalonAtlasGroupBy('salon-pos-atlas', 'domain');
  const dynamicPosPageSize = useSalonDynamicPageSize({
    viewMode: catalogViewMode,
    isFilterRailDocked: false,
    isRightInspectorOpen: isPosInspectorOpen || posLayout.isRightDocked,
    rightInspectorSize: isReceiptModalOpen ? 'wide' : 'standard',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 56,
    gridCardHeight: 162,
    mobileCardHeight: 96,
    maxGridCols: 3,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    containerRef: posCanvasRef,
    gridBreakpoints: [
      { minWidth: 420, cols: 2 },
      { minWidth: 680, cols: 3 },
    ],
    layoutKey: `pos-${catalogTab}-${catalogViewMode}`,
  });
  useSalonAnchorPage({
    items: combinedCatalogItems,
    getItemId: (entry) => entry.item._id,
    activeId: null,
    pageSize: dynamicPosPageSize,
    currentPage: catalogPage,
    onPageChange: setCatalogPage,
    isActive: catalogViewMode === 'table' || catalogViewMode === 'grid',
  });
  useSalonGridZoomGesture({
    containerRef: posCanvasRef,
    isGrid: catalogViewMode === 'grid',
    isAtlas: catalogViewMode === 'atlas',
    onZoomOut: () => setCatalogViewMode('atlas'),
    onZoomIn: () => setCatalogViewMode('grid'),
  });

  const { pagedItems: paginatedCatalogItems, safePage: safeCatalogPage } = useMemo(
    () => paginateSalonItems(combinedCatalogItems, catalogPage, dynamicPosPageSize),
    [combinedCatalogItems, catalogPage, dynamicPosPageSize]
  );

  // Live Chair & Appointment Queue (all In Chair today + up to 2 Previous + up to 2 Next)
  const liveChairQueue = useMemo(() => {
    const activeAppts = todayAppointments
      .filter((a) => a.status !== 'cancelled')
      .slice()
      .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

    const inChair = activeAppts.filter((a) => a.status === 'in_chair');
    const previous = activeAppts
      .filter((a) => a.status !== 'in_chair' && new Date(a.scheduledTime).getTime() <= queueNowMs)
      .slice(-2);
    const next = activeAppts
      .filter(
        (a) =>
          a.status !== 'in_chair' &&
          a.status !== 'completed' &&
          a.status !== 'no_show' &&
          new Date(a.scheduledTime).getTime() > queueNowMs
      )
      .slice(0, 2);

    return { inChair, previous, next };
  }, [todayAppointments, queueNowMs]);

  const handleSelectQueueAppointment = (
    appt: SalonAppointment,
    catalogOverrides?: {
      servicesList?: SalonService[];
      staffRecords?: SalonStaff[];
      clientsRecords?: SalonClient[];
    }
  ) => {
    const activeServices = catalogOverrides?.servicesList || services;
    const activeStaff = catalogOverrides?.staffRecords || staffList;
    const activeClients = catalogOverrides?.clientsRecords || clients;

    setLinkedAppointment(appt);
    const cleanApptPhone = (appt.clientPhone || '').replace(/\D/g, '').slice(-10);
    const matchedClient =
      activeClients.find((c) => appt.clientId && c._id === appt.clientId) ||
      activeClients.find(
        (c) => cleanApptPhone.length >= 7 && (c.phone || '').replace(/\D/g, '').slice(-10) === cleanApptPhone
      ) ||
      activeClients.find((c) => c.name.trim().toLowerCase() === (appt.clientName || '').trim().toLowerCase()) ||
      null;

    if (matchedClient) {
      setIsWalkIn(false);
      setSelectedClient(matchedClient);
    } else {
      setIsWalkIn(true);
      setSelectedClient(null);
      setWalkInName(appt.clientName || 'Walk-In Client');
      setWalkInPhone(appt.clientPhone || '+91 98000 00000');
    }

    const segments: SalonAppointmentServiceItem[] =
      Array.isArray(appt.services) && appt.services.length > 0
        ? appt.services
        : [
            {
              serviceId: appt.serviceId,
              serviceName: appt.serviceName,
              category: appt.serviceCategory,
              stylistId: appt.stylistId,
              stylistName: appt.stylistName,
              price: appt.price,
              durationMinutes: appt.durationMinutes,
            },
          ];

    const hydratedItems: SalonCartItem[] = segments.map((seg, idx) => {
      const matchedSrv =
        activeServices.find((s) => seg.serviceId && s._id === seg.serviceId) ||
        activeServices.find((s) => s.name.trim().toLowerCase() === (seg.serviceName || '').trim().toLowerCase()) ||
        null;
      const matchedStaff =
        activeStaff.find((s) => seg.stylistId && s._id === seg.stylistId) ||
        activeStaff.find((s) => s.name.trim().toLowerCase() === (seg.stylistName || '').trim().toLowerCase()) ||
        activeStaff[0];

      const legCat = seg.category || matchedSrv?.category || appt.serviceCategory || 'General';
      const serviceRate = resolveStaffServiceCommissionRate(matchedStaff, {
        itemId: matchedSrv?._id || seg.serviceId,
        itemName: matchedSrv?.name || seg.serviceName,
        category: legCat,
      });
      const unitPrice = Number(seg.price ?? matchedSrv?.price ?? appt.price ?? 0);
      return {
        id: `appt_${appt._id}_${idx}`,
        itemId: matchedSrv?._id || seg.serviceId || appt._id,
        itemType: 'service',
        name: seg.serviceName || matchedSrv?.name || 'Salon Service',
        category: legCat,
        quantity: 1,
        unitPrice,
        totalPrice: unitPrice,
        staffId: matchedStaff?._id || seg.stylistId,
        staffName: matchedStaff?.name || seg.stylistName || 'Unassigned',
        commissionRate: serviceRate,
        gstRate: seg.gstRate ?? matchedSrv?.gstRate,
        taxInclusive: seg.taxInclusive ?? matchedSrv?.taxInclusive,
        hsnSac: matchedSrv?.hsnSac || matchedSrv?.sacCode,
      };
    });

    setCartItems(hydratedItems);
    showNotification(
      hydratedItems.length > 1
        ? `Loaded ${appt.clientName} (${hydratedItems.length} services) into Billing Cart`
        : `Loaded ${appt.clientName} (${appt.serviceName}) into Billing Cart`
    );
  };

  useEffect(() => {
    handleSelectQueueAppointmentRef.current = handleSelectQueueAppointment;
  });

  // Cart Operations
  const handleAddToCart = (
    item: SalonService | SalonProduct | SalonPackageTemplate,
    itemType: 'service' | 'product' | 'package',
    staffOverride?: SalonStaff[]
  ) => {
    if (itemType === 'product') {
      const prod = item as SalonProduct;
      if (prod.stockLevel <= 0) {
        showNotification(`"${prod.name}" is out of stock. Restock in Inventory first.`);
        return;
      }
      const existing = cartItemMap.get(`product:${prod._id}`);
      if (existing && existing.quantity >= prod.stockLevel) {
        showNotification(`Only ${prod.stockLevel} unit(s) of "${prod.name}" available in stock.`);
        return;
      }
    }

    const activeStaff = staffOverride || staffList;
    setCartItems(prev => {
      const existingIdx = prev.findIndex(ci => ci.itemId === item._id && ci.itemType === itemType);
      if (existingIdx >= 0) {
        return prev.map((ci, idx) => {
          if (idx !== existingIdx) return ci;
          const nextQty = ci.quantity + 1;
          return {
            ...ci,
            quantity: nextQty,
            totalPrice: nextQty * ci.unitPrice,
          };
        });
      }

      // Default stylist attribution: services/packages use Staff optional/rule-based rate (0% if unset); retail uses Inventory product rate (0% if unset)
      const defaultStaffObj = activeStaff[0];
      const defaultStylist = defaultStaffObj?.name || 'Unassigned';
      const defaultStylistId = defaultStaffObj?._id;
      const resolvedCommissionRate =
        itemType === 'product'
          ? resolveProductRetailCommissionRate(item as SalonProduct)
          : resolveStaffServiceCommissionRate(defaultStaffObj, {
              itemId: item._id,
              itemName: item.name,
              category: item.category,
            });

      const pkgItem = itemType === 'package' ? (item as SalonPackageTemplate) : null;
      const prodItem = itemType === 'product' ? (item as SalonProduct) : null;
      const nonProdTaxMeta = item as SalonService & {
        gstRate?: number;
        taxInclusive?: boolean;
        hsnSac?: string;
        sacCode?: string;
      };
      const effectiveUnitPrice = prodItem
        ? Number(prodItem.sellingPrice || prodItem.price || 0)
        : item.price;
      const effectiveMrp = prodItem
        ? Math.max(effectiveUnitPrice, Number(prodItem.mrp || effectiveUnitPrice))
        : undefined;
      const newItem: SalonCartItem = {
        id: `cart_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        itemId: item._id,
        itemType,
        name: item.name,
        category: item.category || (itemType === 'package' ? 'Package Pass' : 'General'),
        quantity: 1,
        unitPrice: effectiveUnitPrice,
        ...(effectiveMrp !== undefined ? { mrp: effectiveMrp } : {}),
        totalPrice: effectiveUnitPrice,
        staffId: defaultStylistId,
        staffName: defaultStylist,
        commissionRate: resolvedCommissionRate,
        hsnSac: prodItem
          ? prodItem.hsnCode || '3305'
          : nonProdTaxMeta.hsnSac || nonProdTaxMeta.sacCode || '999721',
        ...(prodItem
          ? {
              gstRate: Number(prodItem.gstRate ?? 18),
              taxInclusive: prodItem.taxInclusive !== false,
            }
          : {
              ...(nonProdTaxMeta.gstRate !== undefined
                ? { gstRate: Number(nonProdTaxMeta.gstRate) }
                : {}),
              ...(nonProdTaxMeta.taxInclusive !== undefined
                ? { taxInclusive: Boolean(nonProdTaxMeta.taxInclusive) }
                : {}),
            }),
        ...(pkgItem
          ? {
              sessionsCount: pkgItem.sessionsCount,
              validityDays: pkgItem.validityDays,
              packageDescription: pkgItem.description,
            }
          : {}),
      };

      return [...prev, newItem];
    });
  };
  useEffect(() => {
    handleAddToCartRef.current = handleAddToCart;
  });

  const handleUpdateQty = (cartId: string, delta: number) => {
    const currentItem = cartItems.find(ci => ci.id === cartId);
    if (currentItem && delta > 0 && currentItem.itemType === 'product') {
      const prod = products.find(p => p._id === currentItem.itemId);
      if (prod && currentItem.quantity + delta > prod.stockLevel) {
        showNotification(`Only ${prod.stockLevel} unit(s) of "${prod.name}" available in stock.`);
        return;
      }
    }
    setCartItems(prev => {
      return prev
        .map(ci => {
          if (ci.id === cartId) {
            const newQty = ci.quantity + delta;
            if (newQty <= 0) return null;
            return {
              ...ci,
              quantity: newQty,
              totalPrice: newQty * ci.unitPrice
            };
          }
          return ci;
        })
        .filter(Boolean) as SalonCartItem[];
    });
  };

  const handleRemoveFromCart = (cartId: string) => {
    setCartItems(prev => prev.filter(ci => ci.id !== cartId));
  };

  const handleUpdateStaff = (cartId: string, staffName: string) => {
    const st = staffList.find(s => s.name === staffName);
    setCartItems(prev =>
      prev.map(ci => {
        if (ci.id === cartId) {
          const nextRate =
            ci.itemType === 'product'
              ? resolveProductRetailCommissionRate(
                  products.find(p => p._id === ci.itemId) || {
                    category: ci.category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail',
                    commissionRate: ci.commissionRate,
                  }
                )
              : resolveStaffServiceCommissionRate(st, {
                  itemId: ci.itemId,
                  itemName: ci.name,
                  category: ci.category,
                });
          return {
            ...ci,
            staffName,
            staffId: st?._id,
            commissionRate: nextRate,
          };
        }
        return ci;
      })
    );
  };

  // Bill Calculations
  const totalCartQuantity = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.quantity, 0);
  }, [cartItems]);

  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.totalPrice, 0);
  }, [cartItems]);

  const discountAmount = useMemo(() => {
    let disc = 0;
    if (appliedCouponMeta) {
      disc =
        appliedCouponMeta.discountType === 'percentage'
          ? (subtotal * appliedCouponMeta.value) / 100
          : appliedCouponMeta.value;
      if (
        appliedCouponMeta.discountType === 'percentage' &&
        appliedCouponMeta.maxDiscountAmount &&
        appliedCouponMeta.maxDiscountAmount > 0
      ) {
        disc = Math.min(disc, appliedCouponMeta.maxDiscountAmount);
      }
    } else if (customDiscountValue > 0) {
      if (customDiscountType === 'percentage') {
        disc = (subtotal * customDiscountValue) / 100;
      } else {
        disc = customDiscountValue;
      }
    }
    return Math.min(disc, subtotal);
  }, [subtotal, appliedCouponMeta, customDiscountType, customDiscountValue]);

  const posTax = useMemo(
    () =>
      computeCartTaxBreakdown({
        items: cartItems,
        discountAmount,
        applyGst,
      }),
    [cartItems, discountAmount, applyGst]
  );
  const { taxableAmount, taxPercentage, cgstAmount, sgstAmount, totalAmount } = posTax;

  const effectiveGiftCardAmount = useMemo(() => {
    if (!appliedGiftCard || totalAmount <= 0) return 0;
    const cap = Math.min(Number(appliedGiftCard.remainingBalance || 0), totalAmount);
    const requested = giftCardApplyAmount > 0 ? giftCardApplyAmount : cap;
    return Math.max(0, Math.round(Math.min(cap, requested) * 100) / 100);
  }, [appliedGiftCard, giftCardApplyAmount, totalAmount]);

  const netPayableAfterGiftCard = useMemo(
    () => Math.max(0, Math.round((totalAmount - effectiveGiftCardAmount) * 100) / 100),
    [totalAmount, effectiveGiftCardAmount]
  );

  const splitResetKey = `${paymentMethod}|${netPayableAfterGiftCard}`;
  const lastSplitSyncKeyRef = useRef<string>('');
  useEffect(() => {
    if (paymentMethod !== 'split') {
      lastSplitSyncKeyRef.current = '';
      return;
    }
    if (lastSplitSyncKeyRef.current === splitResetKey) return;
    lastSplitSyncKeyRef.current = splitResetKey;
    const timer = setTimeout(() => {
      const half = Math.round((netPayableAfterGiftCard / 2) * 100) / 100;
      setSplitCashAmount(half);
      setSplitOnlineAmount(
        Math.max(0, Math.round((netPayableAfterGiftCard - half) * 100) / 100)
      );
      setSplitCardAmount(0);
      setSplitWalletAmount(0);
    }, 0);
    return () => clearTimeout(timer);
  }, [paymentMethod, netPayableAfterGiftCard, splitResetKey]);

  // Re-validate applied coupon whenever cart items, subtotal, or selected client changes
  const lastValidatedCouponSigRef = useRef<string>('');
  const cartItemTypesSig = useMemo(() => cartItems.map(ci => ci.itemType).join(','), [cartItems]);
  const selectedClientPhone = isWalkIn ? walkInPhone.trim() : selectedClient?.phone;
  const selectedClientIdForCoupon = !isWalkIn ? selectedClient?._id : undefined;

  useEffect(() => {
    if (!appliedCoupon) {
      lastValidatedCouponSigRef.current = '';
      return;
    }
    if (cartItems.length === 0) {
      lastValidatedCouponSigRef.current = '';
      const clearTimer = setTimeout(() => {
        setAppliedCoupon('');
        setAppliedCouponMeta(null);
      }, 0);
      return () => clearTimeout(clearTimer);
    }
    const nextSig = `${appliedCoupon}|${subtotal}|${cartItemTypesSig}|${selectedClientIdForCoupon || ''}|${selectedClientPhone || ''}`;
    if (lastValidatedCouponSigRef.current === nextSig) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient<{
          success: boolean;
          coupon?: {
            code: string;
            discountType: 'fixed' | 'percentage';
            value: number;
            maxDiscountAmount?: number;
            minSubtotal?: number;
            applicableTo?: string;
          };
        }>('/api/salon/invoices/validate-coupon', {
          method: 'POST',
          body: JSON.stringify({
            code: appliedCoupon,
            subtotal,
            clientId: selectedClientIdForCoupon,
            clientPhone: selectedClientPhone,
            itemTypes: cartItems.map(ci => ci.itemType),
          }),
        });
        if (cancelled) return;
        if (res?.success && res.coupon) {
          lastValidatedCouponSigRef.current = nextSig;
          setAppliedCouponMeta(res.coupon);
        } else {
          lastValidatedCouponSigRef.current = '';
          setAppliedCoupon('');
          setAppliedCouponMeta(null);
          showNotification(`Coupon ${appliedCoupon} removed: cart no longer qualifies`);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        lastValidatedCouponSigRef.current = '';
        setAppliedCoupon('');
        setAppliedCouponMeta(null);
        showNotification(msg || `Coupon ${appliedCoupon} removed: cart no longer qualifies`);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [appliedCoupon, subtotal, cartItemTypesSig, cartItems, selectedClientIdForCoupon, selectedClientPhone]);

  const handleLookupGiftCard = async () => {
    const cleanCode = giftCardInput.trim().toUpperCase();
    if (!cleanCode) {
      setGiftCardLookupError('Enter a gift card code to look up');
      return;
    }
    setIsLookingUpGiftCard(true);
    setGiftCardLookupError(null);
    try {
      const res = await apiClient<{
        success: boolean;
        giftCard?: SalonGiftCard;
        error?: string;
      }>(`/api/salon/gift-cards/lookup?code=${encodeURIComponent(cleanCode)}`);
      if (!res?.success || !res.giftCard) {
        throw new Error(res?.error || `Gift card "${cleanCode}" not found`);
      }
      const card = res.giftCard;
      const avail = Math.round(Number(card.remainingBalance || 0) * 100) / 100;
      if (card.effectiveStatus && card.effectiveStatus !== 'active') {
        throw new Error(`Gift card "${card.code}" is ${card.effectiveStatus}`);
      }
      if (avail <= 0) {
        throw new Error(`Gift card "${card.code}" has zero remaining balance`);
      }
      setAppliedGiftCard(card);
      const suggested =
        totalAmount > 0 ? Math.round(Math.min(avail, totalAmount) * 100) / 100 : avail;
      setGiftCardApplyAmount(suggested);
      setGiftCardInput('');
      setGiftCardLookupError(null);
      showNotification(
        `Applied Gift Card ${card.code} (₹${avail.toLocaleString('en-IN')} available)`
      );
    } catch (err: unknown) {
      setAppliedGiftCard(null);
      setGiftCardApplyAmount(0);
      setGiftCardLookupError(
        err instanceof Error ? err.message : 'Unable to look up gift card'
      );
    } finally {
      setIsLookingUpGiftCard(false);
    }
  };

  // Apply Coupon against backend SalonCoupon governance rules
  const handleApplyCoupon = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const err = validateSalonFormContainer(e.currentTarget);
    if (err) {
      err.anchorEl?.focus({ preventScroll: true });
      setCouponValidationError(err);
      return;
    }
    if (cartItems.length === 0) {
      showNotification('Add items or packages to cart before applying a coupon');
      return;
    }
    setCouponValidationError(null);
    const code = couponInput.trim().toUpperCase();
    try {
      const res = await apiClient<{
        success: boolean;
        coupon?: {
          code: string;
          discountType: 'fixed' | 'percentage';
          value: number;
          maxDiscountAmount?: number;
          minSubtotal?: number;
          applicableTo?: string;
        };
      }>('/api/salon/invoices/validate-coupon', {
        method: 'POST',
        body: JSON.stringify({
          code,
          subtotal,
          clientId: !isWalkIn ? selectedClient?._id : undefined,
          clientPhone: isWalkIn ? walkInPhone.trim() : selectedClient?.phone,
          itemTypes: cartItems.map(ci => ci.itemType),
        }),
      });
      if (res?.success && res.coupon) {
        lastValidatedCouponSigRef.current = `${res.coupon.code}|${subtotal}|${cartItemTypesSig}|${selectedClientIdForCoupon || ''}|${selectedClientPhone || ''}`;
        setAppliedCoupon(res.coupon.code);
        setAppliedCouponMeta(res.coupon);
        showNotification(`Coupon ${res.coupon.code} applied`);
        setCouponInput('');
        return;
      }
    } catch (apiErr: unknown) {
      const errMsg = apiErr instanceof Error ? apiErr.message : '';
      showNotification(errMsg || `Promo code "${code}" is invalid`);
    }
  };

  const handlePrintInvoice = (invoice: SalonInvoice, mode: 'a4' | 'thermal' = 'a4') => {
    printSalonTaxInvoice(
      invoice,
      {
        ...salonMeta,
        fallbackName: salonMeta.branchName || tenant?.name || 'Tharo Salon & Spa',
      },
      mode
    );
  };

  const resolveCompletedPaymentLink = (invoice: SalonInvoice): string => {
    if (invoice.paymentLinkUrl) return invoice.paymentLinkUrl;
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/pay/salon/${invoice._id}`;
    }
    return `/pay/salon/${invoice._id}`;
  };

  const handleCopyCompletedPayLink = async () => {
    if (!completedInvoice) return;
    const link = resolveCompletedPaymentLink(completedInvoice);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedPayLink(true);
      showNotification('Online invoice & payment link copied');
      setTimeout(() => setCopiedPayLink(false), 2200);
    } catch {
      showNotification('Unable to copy payment link');
    }
  };

  const handleMarkCompletedInvoicePaid = async () => {
    if (!completedInvoice || completedInvoice.status === 'paid') return;
    if (paymentMethod === 'wallet' || (paymentMethod === 'split' && splitWalletAmount > 0)) {
      const availableWallet = Number(selectedClient?.walletBalance ?? 0);
      const requestedWallet = paymentMethod === 'wallet' ? completedInvoice.totalAmount : splitWalletAmount;
      if (isWalkIn || !selectedClient) {
        showNotification('Select a saved client profile before settling via Wallet');
        return;
      }
      if (requestedWallet > availableWallet + 0.01) {
        showNotification(
          `Insufficient client wallet balance (₹${availableWallet.toLocaleString('en-IN')} available)`
        );
        return;
      }
    }
    setIsMarkingPaid(true);
    try {
      const splitDetailsPayload =
        paymentMethod === 'split'
          ? {
              cash: splitCashAmount,
              upi: splitOnlineAmount,
              card: splitCardAmount,
              wallet: splitWalletAmount,
            }
          : undefined;
      const res = await apiClient<{ success: boolean; invoice: SalonInvoice }>(
        `/api/salon/invoices/${completedInvoice._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'paid',
            paymentMethod: paymentMethod || 'upi',
            ...(splitDetailsPayload ? { splitDetails: splitDetailsPayload } : {}),
            notes: `Settled at POS counter via ${String(paymentMethod || 'upi').toUpperCase()}`,
          }),
        }
      );
      if (res?.success && res.invoice) {
        setCompletedInvoice(res.invoice);
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        showNotification(`Invoice #${res.invoice.invoiceId} marked Paid & packages activated`);
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Unable to mark invoice as paid');
    } finally {
      setIsMarkingPaid(false);
    }
  };

  // Complete Sale (Counter Paid OR Send Online Payment Link for advance packages/services)
  const handleCompleteSale = async (checkoutMode: 'paid' | 'online_pending' = 'paid') => {
    if (cartItems.length === 0) return;

    const isOnlinePending = checkoutMode === 'online_pending';
    const clientName = isWalkIn ? walkInName.trim() : selectedClient?.name || 'Walk-In Client';
    const clientPhone = isWalkIn ? walkInPhone.trim() : selectedClient?.phone || '';
    const clientEmail = !isWalkIn ? selectedClient?.email : undefined;

    if (isOnlinePending && clientPhone.replace(/\D/g, '').length < 10) {
      if (isWalkIn && walkInPhoneRef.current) {
        walkInPhoneRef.current.focus({ preventScroll: true });
      }
      setCouponValidationError({
        fieldLabel: 'Walk-in Phone',
        message: 'Enter a valid 10-digit client phone number to send an online invoice.',
        anchorEl: isWalkIn ? walkInPhoneRef.current : null,
      });
      return;
    }

    if (
      !isOnlinePending &&
      netPayableAfterGiftCard > 0 &&
      (paymentMethod === 'wallet' || (paymentMethod === 'split' && splitWalletAmount > 0))
    ) {
      const availableWallet = Number(selectedClient?.walletBalance ?? 0);
      const requestedWallet =
        paymentMethod === 'wallet' ? netPayableAfterGiftCard : splitWalletAmount;
      if (isWalkIn || !selectedClient) {
        showNotification('Select a saved client profile to pay from Wallet balance');
        return;
      }
      if (requestedWallet > availableWallet + 0.01) {
        showNotification(
          `Insufficient wallet balance: ₹${availableWallet.toLocaleString('en-IN')} available, ₹${requestedWallet.toLocaleString('en-IN')} required`
        );
        return;
      }
    }

    if (!isOnlinePending && paymentMethod === 'split') {
      const splitSum = Math.round((splitCashAmount + splitOnlineAmount + splitCardAmount + splitWalletAmount) * 100) / 100;
      if (Math.abs(splitSum - netPayableAfterGiftCard) > 1) {
        showNotification(
          `Split tender total (₹${splitSum.toLocaleString('en-IN')}) must match remaining balance (₹${netPayableAfterGiftCard.toLocaleString('en-IN')})`
        );
        return;
      }
    }

    if (isOnlinePending) {
      setIsSendingOnline(true);
    } else {
      setIsCheckingOut(true);
    }

    try {
      const hasPackages = cartItems.some(ci => ci.itemType === 'package');
      const payload = {
        clientId: !isWalkIn ? selectedClient?._id : undefined,
        appointmentId: linkedAppointment?._id,
        clientName: clientName || 'Walk-In Client',
        clientPhone: clientPhone || '+91 98000 00000',
        clientEmail,
        ...(clientGstin.trim() ? { clientGstin: clientGstin.trim().toUpperCase() } : {}),
        lineItems: cartItems,
        subtotal,
        discountType: appliedCouponMeta ? appliedCouponMeta.discountType : customDiscountType,
        discountValue: appliedCouponMeta ? appliedCouponMeta.value : customDiscountValue,
        discountAmount,
        couponCode: appliedCoupon || undefined,
        taxPercentage,
        cgstAmount,
        sgstAmount,
        totalAmount,
        ...(appliedGiftCard && effectiveGiftCardAmount > 0
          ? {
              giftCardCode: appliedGiftCard.code,
              giftCardAmount: effectiveGiftCardAmount,
            }
          : {}),
        paymentMethod: isOnlinePending ? 'online_link' : paymentMethod,
        splitDetails:
          !isOnlinePending && paymentMethod === 'split'
            ? {
                cash: splitCashAmount,
                upi: splitOnlineAmount,
                card: splitCardAmount,
                wallet: splitWalletAmount,
              }
            : undefined,
        status: isOnlinePending ? 'pending' : 'paid',
        sendWhatsApp: isOnlinePending,
        notes: isOnlinePending
          ? hasPackages
            ? 'Advance package online payment link dispatched via POS'
            : 'Online payment invoice dispatched via POS'
          : `POS Checkout completed via ${paymentMethod.toUpperCase()}`
      };

      const data = await apiClient<{
        success: boolean;
        invoice: SalonInvoice;
        whatsappDispatched?: boolean;
        enrolledPackages?: Array<{ name: string; totalSessions: number }>;
      }>('/api/salon/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (data.success && data.invoice) {
        setCompletedInvoice(data.invoice);
        setReceiptPage('overview');
        setReceiptItemsPage(1);
        setPostCheckoutAppointment(isOnlinePending ? null : linkedAppointment || null);
        setLinkedAppointment(null);
        setReviewSent(false);
        setIsUPIModalOpen(false);
        setIsReceiptModalOpen(true);
        // Clear cart
        setCartItems([]);
        setAppliedCoupon(null);
        setAppliedCouponMeta(null);
        setAppliedGiftCard(null);
        setGiftCardInput('');
        setGiftCardApplyAmount(0);
        setGiftCardLookupError(null);
        setCustomDiscountValue(0);
        setClientGstin('');
        showNotification(
          isOnlinePending
            ? `Online invoice #${data.invoice.invoiceId} sent to ${data.invoice.clientPhone}`
            : hasPackages
              ? `Bill #${data.invoice.invoiceId} settled & prepaid package activated`
              : `Bill #${data.invoice.invoiceId} generated`
        );
        // Refresh products & today's queue so Inventory + Floor Queue reflect updates
        apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products')
          .then(d => d.success && setProducts(d.products))
          .catch(() => {});
        apiClient<{ success: boolean; appointments?: SalonAppointment[] }>(
          `/api/salon/appointments?date=${getTodayIso()}`
        )
          .then(d => d?.success && Array.isArray(d.appointments) && setTodayAppointments(d.appointments))
          .catch(() => {});
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        if (payload.lineItems.some((li) => li.itemType === 'product')) {
          window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
        }
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Checkout failed. Verify client & wallet balance.');
    } finally {
      setIsCheckingOut(false);
      setIsSendingOnline(false);
    }
  };

  // Send WhatsApp Receipt
  const handleSendWhatsAppReceipt = async () => {
    if (!completedInvoice || isSendingWaReceipt) return;
    setIsSendingWaReceipt(true);
    try {
      const data = await apiClient<{ success: boolean }>(`/api/salon/invoices/${completedInvoice._id}/send-whatsapp`, {
        method: 'POST'
      });
      if (data.success) {
        setCompletedInvoice(prev => (prev ? { ...prev, whatsappReceiptSent: true } : null));
        showNotification(`WhatsApp receipt sent to ${completedInvoice.clientPhone}!`);
      } else {
        showNotification('Unable to send WhatsApp receipt');
      }
    } catch (err: unknown) {
      console.error('WhatsApp send error:', err);
      const msg = err instanceof Error ? err.message : '';
      showNotification(msg || 'Failed to send WhatsApp receipt');
    } finally {
      setIsSendingWaReceipt(false);
    }
  };

  // Send Thank You + Review Request after POS checkout
  const handleSendPostCheckoutReview = async () => {
    if (!completedInvoice) return;
    const cleanLink = reviewUrlDraft.trim();
    const msg = `Thank you ${completedInvoice.clientName} for visiting ${salonMeta.branchName || tenant?.name || 'our salon'}! We hope you loved your experience.${cleanLink ? ` Please share a quick review here: ${cleanLink}` : ''}`;

    setIsSendingReview(true);
    try {
      if (cleanLink && cleanLink !== savedReviewUrl.trim()) {
        setSavedReviewUrl(cleanLink);
        await apiClient('/api/salon/reputation', {
          method: 'PUT',
          body: JSON.stringify({ reviewUrl: cleanLink }),
        }).catch(() => {});
      }

      if (postCheckoutAppointment?._id) {
        await apiClient(`/api/salon/appointments/${postCheckoutAppointment._id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'completed',
            completionAction: 'review_and_thank_you',
            customMessage: msg,
          }),
        });
        setReviewSent(true);
        showNotification(`Thank-you & review invite sent to ${completedInvoice.clientName}`);
      } else {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(msg).catch(() => {});
        }
        setReviewSent(true);
        showNotification(
          cleanLink
            ? 'Thank-you & review message copied for WhatsApp dispatch'
            : 'Thank-you note copied to clipboard'
        );
      }
    } catch {
      showNotification('Could not dispatch review invite right now');
    } finally {
      setIsSendingReview(false);
    }
  };

  const isPosCartBarVisible =
    mobilePosTab === 'catalog' &&
    totalCartQuantity > 0 &&
    !isMobileKeyboardOrSheetOpen;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('tharo:pos_cart_bar_visibility', {
        detail: { visible: isPosCartBarVisible },
      })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('tharo:pos_cart_bar_visibility', {
          detail: { visible: false },
        })
      );
    };
  }, [isPosCartBarVisible]);

  const posPanelKey =
    isReceiptModalOpen && completedInvoice
      ? `pos-receipt-${completedInvoice._id}`
      : isUPIModalOpen
      ? 'pos-upi'
      : null;

  const activeUpiVpa = salonMeta.upiVpa.trim();
  const activeUpiPayeeName = salonMeta.branchName || tenant?.name || 'Tharo Salon & Spa';
  const dynamicUpiUri = useMemo(() => {
    if (!activeUpiVpa) return '';
    return generateUpiUri({
      pa: activeUpiVpa,
      pn: activeUpiPayeeName,
      am: netPayableAfterGiftCard > 0 ? netPayableAfterGiftCard : undefined,
      tn: 'Salon Checkout',
      cu: 'INR',
    });
  }, [activeUpiVpa, activeUpiPayeeName, netPayableAfterGiftCard]);

  const handleOpenUpiQr = () => {
    setIsReceiptModalOpen(false);
    setIsUPIModalOpen(true);
  };

  const handleCopyUpiUri = async () => {
    if (!dynamicUpiUri) return;
    try {
      await navigator.clipboard.writeText(dynamicUpiUri);
      setUpiUriCopied(true);
      setTimeout(() => setUpiUriCopied(false), 2000);
    } catch {
      showNotification('Unable to copy UPI link');
    }
  };

  const handleClosePosInspector = () => {
    setIsReceiptModalOpen(false);
    setReceiptPage('overview');
    setReceiptItemsPage(1);
    setIsUPIModalOpen(false);
  };

  /**
   * Renders either an explicit curved boxed `Add` trigger or an interactive `- / qty / +`
   * stepper whenever the catalog item is present in `cartItems`.
   */
  const renderCatalogCartControl = (
    item: SalonService | SalonProduct | SalonPackageTemplate,
    itemType: 'service' | 'product' | 'package',
    inCart: SalonCartItem | undefined,
    opts?: { isOutOfStock?: boolean; maxStock?: number; compactOutLabel?: boolean }
  ) => {
    if (inCart) {
      const atMaxStock = opts?.maxStock !== undefined && inCart.quantity >= opts.maxStock;
      return (
        <div
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center h-7 rounded-lg border border-teal-500/40 dark:border-teal-400/35 bg-teal-50/90 dark:bg-teal-500/15 shadow-2xs shrink-0"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleUpdateQty(inCart.id, -1);
            }}
            aria-label={`Decrease ${item.name} quantity`}
            className="tahoe-touch-target w-7 h-full rounded-l-[7px] flex items-center justify-center text-teal-700 dark:text-teal-200 hover:bg-teal-600/15 dark:hover:bg-teal-400/20 transition cursor-pointer"
          >
            <Minus className="w-3 h-3 shrink-0" />
          </button>
          <span className="min-w-[22px] px-1 text-center text-[11px] font-bold tabular-nums text-teal-900 dark:text-teal-100 select-none">
            {inCart.quantity}
          </span>
          <button
            type="button"
            disabled={atMaxStock}
            onClick={(e) => {
              e.stopPropagation();
              handleUpdateQty(inCart.id, 1);
            }}
            aria-label={`Increase ${item.name} quantity`}
            className="tahoe-touch-target w-7 h-full rounded-r-[7px] flex items-center justify-center text-teal-700 dark:text-teal-200 hover:bg-teal-600/15 dark:hover:bg-teal-400/20 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Plus className="w-3 h-3 shrink-0" />
          </button>
        </div>
      );
    }

    if (opts?.isOutOfStock) {
      return (
        <span className="h-7 px-2.5 rounded-lg border border-slate-200/75 dark:border-white/[0.1] bg-slate-50/75 dark:bg-white/[0.03] text-slate-400 dark:text-zinc-500 text-[10.5px] font-semibold inline-flex items-center justify-center shrink-0 whitespace-nowrap">
          {opts.compactOutLabel ? 'Out' : 'Out of stock'}
        </span>
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleAddToCart(item, itemType);
        }}
        className="tahoe-touch-target h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] hover:border-teal-300/85 hover:bg-teal-50/85 hover:text-teal-700 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-300 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
      >
        <Plus className="w-3 h-3 shrink-0" />
        <span>Add</span>
      </button>
    );
  };

  const posPulse = useMemo(() => {
    const unbilledCompleted = todayAppointments.filter(
      (a) => a.status === 'completed' && !a.crmRecordedByInvoice
    );
    const readyToCheckoutCount = liveChairQueue.inChair.length + unbilledCompleted.length;
    const nextCheckoutAppt = unbilledCompleted[0] || liveChairQueue.inChair[0] || null;

    let serviceAmt = 0;
    let productAmt = 0;
    let packageAmt = 0;
    cartItems.forEach((item) => {
      const lineTotal = item.totalPrice ?? (item.unitPrice || 0) * (item.quantity || 1);
      if (item.itemType === 'product') productAmt += lineTotal;
      else if (item.itemType === 'package') packageAmt += lineTotal;
      else serviceAmt += lineTotal;
    });
    const cartGross = Math.max(serviceAmt + productAmt + packageAmt, 1);
    const discountPct = subtotal > 0 ? Math.round((discountAmount / subtotal) * 100) : 0;
    const clientActivePasses = (selectedClient?.packages || []).filter(
      (p) => p.isActive && p.remainingSessions > 0
    ).length;

    return {
      unbilledCompleted,
      readyToCheckoutCount,
      nextCheckoutAppt,
      serviceAmt,
      productAmt,
      packageAmt,
      cartGross,
      discountPct,
      clientActivePasses,
    };
  }, [todayAppointments, liveChairQueue.inChair, cartItems, subtotal, discountAmount, selectedClient]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex-1 min-w-0 space-y-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible @container">
      {/* Toast Notification */}
      {actionSuccessMsg && (
        <div className="fixed top-[max(1.25rem,env(safe-area-inset-top))] right-4 left-4 sm:left-auto sm:right-5 sm:w-auto max-w-sm z-[130] bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="min-w-0 break-words">{actionSuccessMsg}</span>
        </div>
      )}

      {/* ── POS COUNTER BENTO KPI STRIP (Live Checkout Queue, Cart Mix, Client Credits, Discount Guard) ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Floor Checkout Queue"
          value={posPulse.readyToCheckoutCount}
          tone={posPulse.unbilledCompleted.length > 0 ? 'amber' : 'purple'}
          badge={
            posPulse.unbilledCompleted.length > 0
              ? `${posPulse.unbilledCompleted.length} unbilled`
              : `${liveChairQueue.inChair.length} on chair`
          }
          subtext={
            posPulse.nextCheckoutAppt
              ? `Load ${posPulse.nextCheckoutAppt.clientName.split(' ')[0]} · ${posPulse.nextCheckoutAppt.serviceName}`
              : 'All completed visits billed'
          }
          tooltip={`In-chair now: ${liveChairQueue.inChair.length} · Completed & unbilled: ${posPulse.unbilledCompleted.length} · Upcoming next: ${liveChairQueue.next.length}`}
          microVisual={
            <MicroStepDots
              filled={Math.min(5, Math.max(posPulse.readyToCheckoutCount > 0 ? 1 : 0, posPulse.readyToCheckoutCount))}
              tone={posPulse.unbilledCompleted.length > 0 ? 'amber' : 'purple'}
            />
          }
          onClick={() => {
            if (posPulse.nextCheckoutAppt) {
              handleSelectQueueAppointment(posPulse.nextCheckoutAppt);
              setMobilePosTab('cart');
            } else {
              setCatalogTab('all');
              setMobilePosTab('catalog');
              setCatalogPage(1);
            }
          }}
        />
        <SalonKpiCard
          label="Active Cart & Upsell Mix"
          value={`₹${totalAmount.toLocaleString('en-IN')}`}
          tone="blue"
          badge={
            totalCartQuantity > 0
              ? posPulse.productAmt > 0
                ? 'Retail attached'
                : 'No retail yet'
              : 'Empty cart'
          }
          subtext={
            totalCartQuantity > 0
              ? `Svc ₹${posPulse.serviceAmt.toLocaleString('en-IN')} · Retail ₹${posPulse.productAmt.toLocaleString('en-IN')} · Pkg ₹${posPulse.packageAmt.toLocaleString('en-IN')}`
              : 'Tap catalog below or add retail upsell'
          }
          tooltip={`Cart breakdown (${totalCartQuantity} items) — Services: ₹${posPulse.serviceAmt}, Retail Products: ₹${posPulse.productAmt}, Packages: ₹${posPulse.packageAmt}`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: (posPulse.serviceAmt / posPulse.cartGross) * 100, tone: 'blue', label: 'Services' },
                { pct: (posPulse.productAmt / posPulse.cartGross) * 100, tone: 'pink', label: 'Retail' },
                { pct: (posPulse.packageAmt / posPulse.cartGross) * 100, tone: 'purple', label: 'Packages' },
              ]}
            />
          }
          onClick={() => {
            if (totalCartQuantity > 0 && posPulse.productAmt === 0) {
              setCatalogTab('products');
              setMobilePosTab('catalog');
              setCatalogPage(1);
            } else {
              setMobilePosTab('cart');
            }
          }}
          isActive={catalogTab === 'products'}
        />
        <SalonKpiCard
          label={selectedClient ? 'Client Credits & Passes' : 'Prepaid Bundles Ready'}
          value={
            selectedClient
              ? `₹${(selectedClient.walletBalance || 0).toLocaleString('en-IN')}`
              : `${packages.length} Bundles`
          }
          tone={selectedClient ? 'pink' : 'sky'}
          badge={
            selectedClient
              ? `${posPulse.clientActivePasses} pass${posPulse.clientActivePasses === 1 ? '' : 'es'}`
              : undefined
          }
          subtext={
            selectedClient
              ? `${(selectedClient.loyaltyPoints || 0).toLocaleString('en-IN')} pts · ${getClientTierLabel(selectedClient.membershipTier)} tier`
              : `${services.length} services · ${retailProducts.length} retail SKUs`
          }
          tooltip={
            selectedClient
              ? `${selectedClient.name} — Wallet: ₹${selectedClient.walletBalance || 0}, Points: ${selectedClient.loyaltyPoints || 0}, Active passes: ${posPulse.clientActivePasses}`
              : `Walk-in checkout · ${packages.length} prepaid bundles available to enroll`
          }
          microVisual={
            selectedClient ? (
              <MicroGradientRing
                pct={Math.min(100, Math.max(15, posPulse.clientActivePasses * 25 + (selectedClient.walletBalance ? 25 : 0)))}
                tone="pink"
              />
            ) : (
              <MicroStepDots
                filled={Math.min(5, Math.max(packages.length > 0 ? 1 : 0, packages.length))}
                tone="sky"
              />
            )
          }
          onClick={() => {
            setCatalogTab((prev) => (prev === 'packages' ? 'all' : 'packages'));
            setMobilePosTab('catalog');
            setCatalogPage(1);
          }}
          isActive={catalogTab === 'packages'}
        />
        <SalonKpiCard
          label="Discount Guard & Output GST"
          value={`₹${Math.round(cgstAmount + sgstAmount).toLocaleString('en-IN')}`}
          tone={posPulse.discountPct > 15 ? 'coral' : 'blue'}
          badge={
            posPulse.discountPct > 0
              ? posPulse.discountPct > 15
                ? 'High disc alert'
                : 'Discount active'
              : '0% discount'
          }
          subtext={
            discountAmount > 0
              ? `-₹${Math.round(discountAmount).toLocaleString('en-IN')} off · CGST + SGST`
              : `CGST ₹${Math.round(cgstAmount)} · SGST ₹${Math.round(sgstAmount)}`
          }
          tooltip={`Discount leakage check: ${posPulse.discountPct}% (-₹${Math.round(discountAmount)}) · Output tax: CGST ₹${Math.round(cgstAmount)} + SGST ₹${Math.round(sgstAmount)}`}
          microVisual={
            <MicroGradientRing
              pct={
                posPulse.discountPct > 0
                  ? Math.min(100, posPulse.discountPct)
                  : totalAmount > 0
                    ? Math.round(((cgstAmount + sgstAmount) / totalAmount) * 100)
                    : 0
              }
              tone={posPulse.discountPct > 15 ? 'coral' : 'blue'}
            />
          }
          onClick={() => {
            setMobilePosTab('cart');
            if (totalAmount > 0 && paymentMethod === 'upi') {
              handleOpenUpiQr();
            }
          }}
        />
      </SalonKpiStrip>

      <div className="flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
      <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container/pos">

      {/* Mobile Tab Switcher (Catalog vs Cart) */}
      <SalonSegmentedControl
        layoutId="salon-pos-mobile-tabs"
        ariaLabel="POS mobile view"
        className="lg:hidden [@media(horizontal-viewport-segments:2)]:hidden w-full !h-auto shrink-0"
        buttonClassName="min-h-[44px] lg:h-[34px]"
        value={mobilePosTab}
        onChange={setMobilePosTab}
        options={[
          {
            value: 'catalog',
            label: (
              <>
                <Scissors className="w-3.5 h-3.5 shrink-0" />
                <span>Catalog ({services.length + retailProducts.length + packages.length})</span>
              </>
            ),
          },
          {
            value: 'cart',
            label: (
              <>
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>Cart ({totalCartQuantity})</span>
                {totalCartQuantity > 0 && (
                  <span className="text-[11px] opacity-85">
                    • ₹{totalAmount.toLocaleString('en-IN')}
                  </span>
                )}
              </>
            ),
          },
        ]}
      />

      {/* 2-Panel POS Layout: Left 62% Catalog, Right 38% Cart / Billing */}
      <div
        data-salon-fold-split="true"
        className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-3 xl:gap-4 items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible overscroll-contain scrollbar-none"
      >
        {/* ── LEFT PANEL: CATALOG SELECTOR (7 Cols) ────────────────────────────────── */}
        <div className={`${mobilePosTab === 'catalog' ? 'flex flex-col' : 'hidden'} lg:flex lg:flex-col [@media(horizontal-viewport-segments:2)]:flex [@media(horizontal-viewport-segments:2)]:flex-col [@media(horizontal-viewport-segments:2)]:col-span-1 lg:h-full lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:col-span-7 gap-3 @container min-w-0`}>
          {/* Search & Category Filter Bar */}
          <SalonToolbarBar
            compact={isPosToolbarCompact}
            onWidthChange={setPosToolbarWidth}
            className="shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="shrink-0 max-w-full">
                <SalonSegmentedControl
                  layoutId="salon-pos-catalog-tab"
                  ariaLabel="Filter catalog items"
                  equalWidth={false}
                  className="w-fit self-start max-w-full shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5 sm:px-3"
                  value={catalogTab}
                  onChange={(next) => {
                    setCatalogTab(next);
                    setCatalogPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'services', label: 'Services' },
                    { value: 'products', label: 'Retail' },
                    { value: 'packages', label: 'Packages' },
                  ]}
                />
              </div>

              <SalonToolbarSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search catalog"
                compact={isPosSearchCompact}
                className="flex-1 min-w-0 max-w-[320px]"
              />
              <SalonDrilldownFilterPill
                label={activeDrilldownLabel}
                onClear={() => {
                  setActiveDrilldownLabel(null);
                  setCatalogTab('all');
                  setSearchQuery('');
                  setCatalogPage(1);
                }}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={combinedCatalogItems.length}
                currentPage={safeCatalogPage}
                pageSize={dynamicPosPageSize}
                onPageChange={setCatalogPage}
                onOpenAtlas={() => setCatalogViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                compact={isPosToolbarCompact}
                items={[
                  {
                    id: 'sort-pos-catalog',
                    label: `Sort: ${catalogSort.field === 'price' ? 'Price' : catalogSort.field === 'details' ? 'Details' : 'Name'} ${catalogSort.direction === 'asc' ? '↑' : '↓'}`,
                    title: 'Cycle catalog sort order',
                    icon: <ArrowUpDown className="w-4 h-4 shrink-0 text-teal-700 dark:text-teal-400" />,
                    isActive: catalogSort.field !== 'name' || catalogSort.direction !== 'asc',
                    onClick: () => {
                      setCatalogPage(1);
                      setCatalogSort((prev) => {
                        if (prev.field === 'name' && prev.direction === 'asc') return { field: 'name', direction: 'desc' };
                        if (prev.field === 'name' && prev.direction === 'desc') return { field: 'details', direction: 'asc' };
                        if (prev.field === 'details' && prev.direction === 'asc') return { field: 'details', direction: 'desc' };
                        if (prev.field === 'details' && prev.direction === 'desc') return { field: 'price', direction: 'desc' };
                        if (prev.field === 'price' && prev.direction === 'desc') return { field: 'price', direction: 'asc' };
                        return { field: 'name', direction: 'asc' };
                      });
                    },
                  },
                  {
                    id: 'refresh-pos-catalog',
                    label: 'Refresh Catalog',
                    title: 'Refresh Catalog',
                    icon: (
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                      />
                    ),
                    onClick: loadPOSData,
                  },
                ]}
                viewToggle={{
                  layoutId: 'salon-pos-view-mode',
                  ariaLabel: 'POS catalog view mode',
                  value: catalogViewMode,
                  onChange: (next) => setCatalogViewMode(next as SalonViewMode),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
              />
            </div>
          </SalonToolbarBar>

          {catalogViewMode === 'atlas' && !isLoading && (
            <div className="flex items-center justify-between gap-2 px-1 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500">
                Group Atlas By
              </span>
              <SalonSegmentedControl<AtlasGroupDimension>
                layoutId="salon-pos-atlas-groupby"
                ariaLabel="Group POS catalog atlas by"
                equalWidth={false}
                value={posAtlasGroupBy}
                onChange={setPosAtlasGroupBy}
                options={[
                  { value: 'domain', label: 'Catalog' },
                  { value: 'alpha', label: 'A–Z' },
                  { value: 'page', label: 'Pages' },
                ]}
              />
            </div>
          )}

          {/* Catalog Grid or Table */}
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              <span className="salon-active-shimmer">Loading salon catalog...</span>
            </div>
          ) : paginatedCatalogItems.length === 0 ? (
            <SalonEmptyState
              icon={<ShoppingBag className="w-5 h-5" />}
              title={
                services.length === 0 && retailProducts.length === 0 && packages.length === 0
                  ? 'No services or retail items in catalog yet'
                  : 'No matching POS catalog items'
              }
              hint={
                services.length === 0 && retailProducts.length === 0 && packages.length === 0
                  ? 'Add services in Service Menu, retail products in Inventory, or passes in Loyalty & Packages to start billing clients'
                  : 'Adjust your search query or switch between Services, Retail, and Packages to view catalog items'
              }
              secondaryLabel={
                services.length > 0 || retailProducts.length > 0 || packages.length > 0
                  ? 'Reset Catalog Filters'
                  : undefined
              }
              onSecondaryAction={
                services.length > 0 || retailProducts.length > 0 || packages.length > 0
                  ? () => {
                      setCatalogTab('all');
                      setSearchQuery('');
                      setCatalogPage(1);
                    }
                  : undefined
              }
            />
          ) : catalogViewMode === 'atlas' ? (
            <div ref={posCanvasRef} data-salon-scroll-canvas="true" className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
              <SalonSemanticAtlas
                layoutId="salon-pos-atlas"
                domainLabel="Catalog"
                gridPageSize={dynamicPosPageSize}
                items={combinedCatalogItems.map((entry, index) => {
                  const neutralBadge = `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`;
                  const cartBadge = `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.teal}`;
                  if (entry.kind === 'service') {
                    const srv = entry.item;
                    const inCart = cartItemMap.get(`service:${srv._id}`);
                    return {
                      id: srv._id,
                      index,
                      title: srv.name,
                      subtitle: srv.category,
                      metric: `₹${Math.round(srv.price || 0).toLocaleString('en-IN')}`,
                      statusLabel: inCart ? `${inCart.quantity} in cart` : `${srv.durationMinutes} min`,
                      statusBadgeClass: inCart ? cartBadge : neutralBadge,
                      secondaryBadge: `${srv.durationMinutes} min`,
                      secondaryBadgeClass: neutralBadge,
                      statusTone: inCart ? 'teal' : 'neutral',
                      domainGroup: srv.category || 'Services',
                      isSelected: Boolean(inCart),
                    };
                  }
                  if (entry.kind === 'package') {
                    const pkg = entry.item;
                    const inCart = cartItemMap.get(`package:${pkg._id}`);
                    const sessionsLabel = `${pkg.sessionsCount} ${
                      pkg.sessionsCount === 1 ? 'session' : 'sessions'
                    }`;
                    return {
                      id: pkg._id,
                      index,
                      title: pkg.name,
                      subtitle: `Valid ${pkg.validityDays} days`,
                      metric: `₹${Math.round(pkg.price || 0).toLocaleString('en-IN')}`,
                      statusLabel: inCart ? `${inCart.quantity} in cart` : sessionsLabel,
                      statusBadgeClass: inCart
                        ? cartBadge
                        : `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`,
                      secondaryBadge: sessionsLabel,
                      secondaryBadgeClass: neutralBadge,
                      statusTone: inCart ? 'teal' : 'amber',
                      domainGroup: `Packages · ${pkg.category || 'Passes'}`,
                      isSelected: Boolean(inCart),
                    };
                  }
                  const prod = entry.item;
                  const inCart = cartItemMap.get(`product:${prod._id}`);
                  const sellPrice = Number(prod.sellingPrice || prod.price || 0);
                  const uom = prod.unitOfMeasure || 'pcs';
                  const outOfStock = prod.stockLevel <= 0;
                  return {
                    id: prod._id,
                    index,
                    title: prod.name,
                    subtitle: prod.brand || 'Retail',
                    metric: `₹${Math.round(sellPrice).toLocaleString('en-IN')}`,
                    statusLabel: outOfStock
                      ? 'Out of Stock'
                      : inCart
                      ? `${inCart.quantity} in cart`
                      : `${prod.stockLevel} ${uom} left`,
                    statusBadgeClass: outOfStock
                      ? `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`
                      : inCart
                      ? cartBadge
                      : neutralBadge,
                    secondaryBadge: `${prod.stockLevel} ${uom} left`,
                    secondaryBadgeClass: neutralBadge,
                    statusTone: outOfStock ? 'rose' : inCart ? 'teal' : 'neutral',
                    domainGroup: `Retail · ${prod.subCategory || 'Products'}`,
                    isSelected: Boolean(inCart),
                  };
                })}
                onSelectItem={(item, targetPage) => {
                  const entry = combinedCatalogItems[item.index];
                  setCatalogPage(targetPage);
                  setCatalogViewMode('grid');
                  triggerPosPulse(item.id);
                  if (entry?.kind === 'service') {
                    handleAddToCart(entry.item, 'service');
                  } else if (entry?.kind === 'package') {
                    handleAddToCart(entry.item, 'package');
                  } else if (entry?.kind === 'product' && entry.item.stockLevel > 0) {
                    handleAddToCart(entry.item, 'product');
                  }
                }}
                onFocusGroup={(groupKey) => {
                  if (groupKey.startsWith('Packages · ')) {
                    setCatalogTab('packages');
                  } else if (groupKey.startsWith('Retail · ')) {
                    setCatalogTab('products');
                  } else {
                    setCatalogTab('services');
                  }
                  setCatalogPage(1);
                  setCatalogViewMode('grid');
                }}
                onExitAtlas={() => setCatalogViewMode('grid')}
              />
            </div>
          ) : catalogViewMode === 'table' ? (
            <div ref={posCanvasRef} data-salon-scroll-canvas="true" className="@container lg:flex-1 lg:min-h-0 flex flex-col lg:overflow-hidden">
              <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
              <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 @[700px]:px-3.5 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Item & Category"
                          direction={catalogSort.field === 'name' ? catalogSort.direction : null}
                          onClick={() => {
                            setCatalogPage(1);
                            setCatalogSort((prev) => toggleSalonSortState(prev, 'name', 'asc'));
                          }}
                        />
                      </th>
                      <th className="hidden @[500px]:table-cell py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Details"
                          direction={catalogSort.field === 'details' ? catalogSort.direction : null}
                          onClick={() => {
                            setCatalogPage(1);
                            setCatalogSort((prev) => toggleSalonSortState(prev, 'details', 'desc'));
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Price"
                          direction={catalogSort.field === 'price' ? catalogSort.direction : null}
                          onClick={() => {
                            setCatalogPage(1);
                            setCatalogSort((prev) => toggleSalonSortState(prev, 'price', 'desc'));
                          }}
                        />
                      </th>
                      <th className="py-2.5 pl-2 pr-3 @[700px]:px-3.5 text-center align-middle whitespace-nowrap w-[100px] @[700px]:w-[116px]">Cart</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedCatalogItems.map(entry => {
                      if (entry.kind === 'service') {
                        const srv = entry.item;
                        const inCart = cartItemMap.get(`service:${srv._id}`);
                        return (
                          <tr
                            key={`tbl_srv_${srv._id}`}
                            data-salon-selected={inCart ? 'true' : undefined}
                            onClick={() => handleAddToCart(srv, 'service')}
                            className={`cursor-pointer ${inCart ? 'salon-row-selected' : ''}`}
                          >
                            <td className="py-2.5 px-3 @[700px]:px-3.5 text-left align-middle">
                              <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{srv.name}</div>
                              <div className="text-[11px] text-teal-700 dark:text-teal-400 break-words leading-snug mt-0.5">{srv.category}</div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[500px]:hidden tabular-nums">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Details:</span> Service · {srv.durationMinutes}m
                              </div>
                            </td>
                            <td className="hidden @[500px]:table-cell py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle text-slate-500 dark:text-slate-400 tabular-nums">
                              Service · {srv.durationMinutes}m
                            </td>
                            <td className="py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle font-bold text-slate-900 dark:text-white tabular-nums">
                              ₹{srv.price.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 pl-2 pr-3 @[700px]:px-3.5 text-center align-middle whitespace-nowrap">
                              <div className="inline-flex items-center justify-center">
                                {renderCatalogCartControl(srv, 'service', inCart)}
                              </div>
                            </td>
                          </tr>
                        );
                      }
                      if (entry.kind === 'package') {
                        const pkg = entry.item;
                        const inCart = cartItemMap.get(`package:${pkg._id}`);
                        return (
                          <tr
                            key={`tbl_pkg_${pkg._id}`}
                            data-salon-selected={inCart ? 'true' : undefined}
                            onClick={() => handleAddToCart(pkg, 'package')}
                            className={`cursor-pointer ${inCart ? 'salon-row-selected' : ''}`}
                          >
                            <td className="py-2.5 px-3 @[700px]:px-3.5 text-left align-middle">
                              <div className="font-bold text-slate-900 dark:text-zinc-100 break-words leading-snug">{pkg.name}</div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-words leading-snug mt-0.5">
                                Package · {pkg.category || 'Wellness Pass'}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 break-words leading-snug mt-0.5 @[500px]:hidden tabular-nums">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Details:</span> {pkg.sessionsCount} sessions · {pkg.validityDays}d
                              </div>
                            </td>
                            <td className="hidden @[500px]:table-cell py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums">
                              {pkg.sessionsCount} sessions · {pkg.validityDays}d
                            </td>
                            <td className="py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
                              <div>₹{pkg.price.toLocaleString('en-IN')}</div>
                              {pkg.savingsAmount > 0 && (
                                <div className="text-[10px] font-medium text-emerald-600 dark:text-zinc-400">
                                  Save ₹{pkg.savingsAmount.toLocaleString('en-IN')}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pl-2 pr-3 @[700px]:px-3.5 text-center align-middle whitespace-nowrap">
                              <div className="inline-flex items-center justify-center">
                                {renderCatalogCartControl(pkg, 'package', inCart)}
                              </div>
                            </td>
                          </tr>
                        );
                      }
                      const prod = entry.item;
                      const inCart = cartItemMap.get(`product:${prod._id}`);
                      const isOutOfStock = prod.stockLevel <= 0;
                      return (
                        <tr
                          key={`tbl_prod_${prod._id}`}
                          data-salon-selected={!isOutOfStock && inCart ? 'true' : undefined}
                          onClick={() => !isOutOfStock && handleAddToCart(prod, 'product')}
                          className={
                            isOutOfStock
                              ? 'opacity-55 cursor-not-allowed salon-row-static'
                              : `cursor-pointer ${inCart ? 'salon-row-selected' : ''}`
                          }
                        >
                          <td className="py-2.5 px-3 @[700px]:px-3.5 text-left align-middle">
                            <div className="font-bold text-slate-900 dark:text-zinc-100 break-words leading-snug">{prod.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-words leading-snug mt-0.5">
                              Retail · {prod.brand}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 break-words leading-snug mt-0.5 @[500px]:hidden tabular-nums">
                              <span className="font-semibold text-slate-600 dark:text-zinc-300">Details:</span> {prod.stockLevel} {prod.unitOfMeasure || 'pcs'} left
                            </div>
                          </td>
                          <td className="hidden @[500px]:table-cell py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle tabular-nums">
                            <span
                              className={
                                prod.stockLevel <= prod.lowStockThreshold
                                  ? 'text-rose-600 dark:text-rose-300 font-semibold'
                                  : 'text-slate-500 dark:text-zinc-400'
                              }
                            >
                              {prod.stockLevel} {prod.unitOfMeasure || 'pcs'} left
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 @[700px]:px-3.5 text-center align-middle font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
                            {Number(prod.mrp || 0) > Number(prod.sellingPrice || prod.price || 0) ? (
                              <>
                                <span className="line-through text-[10.5px] font-normal text-slate-400 mr-1">
                                  ₹{Number(prod.mrp).toLocaleString('en-IN')}
                                </span>
                                <span>₹{Number(prod.sellingPrice || prod.price || 0).toLocaleString('en-IN')}</span>
                              </>
                            ) : (
                              <>₹{Number(prod.sellingPrice || prod.price || 0).toLocaleString('en-IN')}</>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 pr-3 @[700px]:px-3.5 text-center align-middle whitespace-nowrap">
                            <div className="inline-flex items-center justify-center">
                              {renderCatalogCartControl(prod, 'product', inCart, {
                                isOutOfStock,
                                maxStock: prod.stockLevel,
                                compactOutLabel: true,
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Catalog Cards */}
              {paginatedCatalogItems.length === 0 ? (
                <div className="lg:hidden py-10 text-center text-slate-400">
                  <ShoppingBag className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                  <p className="font-semibold text-xs">No matching catalog items</p>
                </div>
              ) : (
                <div
                  className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2 ${
                    totalCartQuantity > 0
                      ? 'pb-[calc(10rem+env(safe-area-inset-bottom))] md:pb-2'
                      : 'pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2'
                  }`}
                >
                  {paginatedCatalogItems.map((entry) => {
                    if (entry.kind === 'service') {
                      const srv = entry.item;
                      const inCart = cartItemMap.get(`service:${srv._id}`);
                      return (
                        <div
                          key={`mob_srv_${srv._id}`}
                          role="button"
                          tabIndex={0}
                          data-salon-selected={inCart ? 'true' : undefined}
                          onClick={() => handleAddToCart(srv, 'service')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleAddToCart(srv, 'service');
                            }
                          }}
                          className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 text-left cursor-pointer ${
                            inCart ? 'salon-card-selected' : ''
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <span className="font-bold text-[12.5px] text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {srv.name}
                              </span>
                              <span className="font-bold text-xs tabular-nums text-slate-900 dark:text-white shrink-0">
                                ₹{srv.price.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {srv.category} · {srv.durationMinutes}m
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                            <span className="text-[10px] font-semibold text-slate-400">Service</span>
                            {renderCatalogCartControl(srv, 'service', inCart)}
                          </div>
                        </div>
                      );
                    }
                    if (entry.kind === 'package') {
                      const pkg = entry.item;
                      const inCart = cartItemMap.get(`package:${pkg._id}`);
                      return (
                        <div
                          key={`mob_pkg_${pkg._id}`}
                          role="button"
                          tabIndex={0}
                          data-salon-selected={inCart ? 'true' : undefined}
                          onClick={() => handleAddToCart(pkg, 'package')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleAddToCart(pkg, 'package');
                            }
                          }}
                          className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 text-left cursor-pointer ${
                            inCart ? 'salon-card-selected' : ''
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <span className="font-bold text-[12.5px] text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {pkg.name}
                              </span>
                              <span className="font-bold text-xs tabular-nums text-slate-900 dark:text-white shrink-0">
                                ₹{pkg.price.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              Package · {pkg.sessionsCount} sess · {pkg.validityDays}d
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">Pass</span>
                            {renderCatalogCartControl(pkg, 'package', inCart)}
                          </div>
                        </div>
                      );
                    }
                    const prod = entry.item;
                    const inCart = cartItemMap.get(`product:${prod._id}`);
                    const isOutOfStock = prod.stockLevel <= 0;
                    const sellPrice = Number(prod.sellingPrice || prod.price || 0);
                    return (
                      <div
                        key={`mob_prod_${prod._id}`}
                        role="button"
                        tabIndex={isOutOfStock ? -1 : 0}
                        aria-disabled={isOutOfStock}
                        data-salon-selected={inCart ? 'true' : undefined}
                        onClick={() => !isOutOfStock && handleAddToCart(prod, 'product')}
                        onKeyDown={(e) => {
                          if (!isOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            handleAddToCart(prod, 'product');
                          }
                        }}
                        className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 text-left ${isOutOfStock ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'} ${
                          inCart ? 'salon-card-selected' : ''
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="font-bold text-[12.5px] text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {prod.name}
                            </span>
                            <span className="font-bold text-xs tabular-nums text-slate-900 dark:text-white shrink-0">
                              ₹{sellPrice.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {prod.brand} · {prod.stockLevel} {prod.unitOfMeasure || 'pcs'} left
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                          <span className="text-[10px] font-semibold text-slate-400">Retail</span>
                          {renderCatalogCartControl(prod, 'product', inCart, {
                            isOutOfStock,
                            maxStock: prod.stockLevel,
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
            </div>
          ) : (
            <div ref={posCanvasRef} data-salon-scroll-canvas="true" className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
            <SalonZoomCanvas modeKey="pos-catalog-grid">
            <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[680px]:grid-cols-3 gap-2.5 px-0.5 pt-1 pb-2.5">
              {paginatedCatalogItems.map(entry => {
                if (entry.kind === 'service') {
                  const srv = entry.item;
                  const inCart = cartItemMap.get(`service:${srv._id}`);
                  return (
                    <div
                      key={`srv_${srv._id}`}
                      data-salon-selected={inCart ? 'true' : undefined}
                      onClick={() => handleAddToCart(srv, 'service')}
                      className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-2 relative group ${
                        inCart ? 'salon-card-selected' : ''
                      } ${highlightedPosId === srv._id ? 'salon-atlas-target-ring' : ''}`}
                    >
                      <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                        <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Item: </span>
                          <span className="font-bold text-slate-900 dark:text-zinc-100">{srv.name}</span>
                        </div>
                        <div className="text-slate-800 dark:text-zinc-200 truncate">
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                          <span className="font-medium">Service | {srv.category}</span>
                        </div>
                        <div className="text-slate-800 dark:text-zinc-200 truncate">
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Details: </span>
                          <span className="font-medium">{srv.durationMinutes} mins</span>
                        </div>
                        <div
                          className="text-slate-700 dark:text-zinc-300 line-clamp-2 break-words"
                          title={srv.description || srv.name}
                        >
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Description: </span>
                          <span>{srv.description?.trim() || 'Salon treatment service'}</span>
                        </div>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold tabular-nums text-slate-950 dark:text-zinc-100">
                          ₹{srv.price.toLocaleString('en-IN')}
                        </span>

                        {renderCatalogCartControl(srv, 'service', inCart)}
                      </div>
                    </div>
                  );
                }

                if (entry.kind === 'package') {
                  const pkg = entry.item;
                  const inCart = cartItemMap.get(`package:${pkg._id}`);
                  const includedNames = (pkg.servicesIncluded || [])
                    .map(si => (si.quantity > 1 ? `${si.quantity}× ${si.serviceName}` : si.serviceName))
                    .slice(0, 2)
                    .join(', ');
                  return (
                    <div
                      key={`pkg_${pkg._id}`}
                      data-salon-selected={inCart ? 'true' : undefined}
                      onClick={() => handleAddToCart(pkg, 'package')}
                      className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-2 relative group ${
                        inCart ? 'salon-card-selected' : ''
                      } ${highlightedPosId === pkg._id ? 'salon-atlas-target-ring' : ''}`}
                    >
                      <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                        <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Item: </span>
                          <span className="font-bold text-slate-900 dark:text-zinc-100">{pkg.name}</span>
                        </div>
                        <div className="text-slate-800 dark:text-zinc-200 truncate">
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                          <span className="font-medium">
                            Package | {pkg.category || 'Membership'}
                          </span>
                        </div>
                        <div className="text-slate-800 dark:text-zinc-200 truncate">
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Details: </span>
                          <span className="font-medium">
                            {pkg.sessionsCount} sess | {pkg.validityDays}d
                          </span>
                        </div>
                        {(includedNames || pkg.description) && (
                          <div
                            className="text-slate-700 dark:text-zinc-300 line-clamp-2 break-words"
                            title={includedNames || pkg.description}
                          >
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Description: </span>
                            <span>{includedNames || pkg.description}</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[13px] font-bold tabular-nums text-slate-950 dark:text-zinc-100 block leading-tight">
                            ₹{pkg.price.toLocaleString('en-IN')}
                          </span>
                          {pkg.savingsAmount > 0 && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums block">
                              Save ₹{pkg.savingsAmount.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>

                        {renderCatalogCartControl(pkg, 'package', inCart)}
                      </div>
                    </div>
                  );
                }

                const prod = entry.item;
                const inCart = cartItemMap.get(`product:${prod._id}`);
                const isOutOfStock = prod.stockLevel <= 0;
                const mrp = Number(prod.mrp || 0);
                const sellPrice = Number(prod.sellingPrice || prod.price || 0);
                return (
                  <div
                    key={`prod_${prod._id}`}
                    data-salon-selected={inCart ? 'true' : undefined}
                    onClick={() => !isOutOfStock && handleAddToCart(prod, 'product')}
                    className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 relative group ${
                      isOutOfStock
                        ? 'opacity-60 cursor-not-allowed'
                        : 'cursor-pointer'
                    } ${inCart ? 'salon-card-selected' : ''} ${highlightedPosId === prod._id ? 'salon-atlas-target-ring' : ''}`}
                  >
                    <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                      <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Item: </span>
                        <span className="font-bold text-slate-900 dark:text-zinc-100">{prod.name}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                        <span className="font-medium">Retail | {prod.brand}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Details: </span>
                        <span className={`font-medium ${prod.stockLevel <= prod.lowStockThreshold ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                          {prod.stockLevel} {prod.unitOfMeasure || 'pcs'} left
                        </span>
                      </div>
                      <div className="text-slate-700 dark:text-zinc-300 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Description: </span>
                        <span>{[prod.sku, prod.netContentValue ? `${prod.netContentValue}${prod.contentUnit || ''}` : ''].filter(Boolean).join(' · ') || prod.category}</span>
                      </div>
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[13px] font-bold tabular-nums text-slate-950 dark:text-zinc-100">
                          {mrp > sellPrice ? (
                            <>
                              <span className="line-through text-[10.5px] font-normal text-slate-400 mr-1">
                                ₹{mrp.toLocaleString('en-IN')}
                              </span>
                              <span>₹{sellPrice.toLocaleString('en-IN')}</span>
                            </>
                          ) : (
                            <>₹{sellPrice.toLocaleString('en-IN')}</>
                          )}
                        </span>
                      </div>

                      {renderCatalogCartControl(prod, 'product', inCart, {
                        isOutOfStock,
                        maxStock: prod.stockLevel,
                        compactOutLabel: true,
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            </SalonZoomCanvas>
            </div>
          )}
        </div>

        {/* ── RIGHT PANEL: BILLING CART & CASHIER (5 Cols) ─────────────────────────── */}
        <div className={`${mobilePosTab === 'cart' ? 'block' : 'hidden'} lg:block [@media(horizontal-viewport-segments:2)]:block [@media(horizontal-viewport-segments:2)]:col-span-1 lg:h-full lg:max-h-full lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none lg:col-span-5 space-y-3.5 pb-2 min-w-0`}>
          {/* Mobile Back to Catalog Button */}
          <button
            type="button"
            onClick={() => setMobilePosTab('catalog')}
            className="lg:hidden [@media(horizontal-viewport-segments:2)]:hidden tahoe-touch-target w-full min-h-[44px] py-2.5 px-3 rounded-2xl border border-dashed border-teal-500/50 text-teal-700 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/40 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.99]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Catalog</span>
          </button>

          <div className="p-4 rounded-2xl salon-tahoe-table-shell space-y-3.5">
            {/* Live Floor Queue: On Chair · Prev 2 · Next 2 */}
            {(liveChairQueue.inChair.length > 0 ||
              liveChairQueue.previous.length > 0 ||
              liveChairQueue.next.length > 0) && (
              <div className="pb-2.5 border-b border-slate-200/70 dark:border-white/[0.09] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Live Floor Queue
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                      {liveChairQueue.inChair.length} On Chair
                    </span>
                    {linkedAppointment && (
                      <button
                        type="button"
                        onClick={() => setLinkedAppointment(null)}
                        className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#22242c] text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition cursor-pointer"
                      >
                        Unlink
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {liveChairQueue.previous.map((appt) => {
                    const isLinked = linkedAppointment?._id === appt._id;
                    const apptTier = resolveClientMembershipTier(clients, {
                      clientId: appt.clientId,
                      clientPhone: appt.clientPhone,
                      fallbackTier: appt.membershipTier,
                    });
                    const tLabel = new Date(appt.scheduledTime).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    });
                    return (
                      <button
                        key={`prev_${appt._id}`}
                        type="button"
                        onClick={() => handleSelectQueueAppointment(appt)}
                        className={`px-2 py-1 rounded-lg border text-left text-[10.5px] leading-tight inline-flex items-center gap-1 flex-wrap transition cursor-pointer ${
                          isLinked
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50/90 dark:bg-[#181920]/70 border-slate-200/80 dark:border-white/[0.11] text-slate-700 dark:text-slate-300 hover:border-teal-400'
                        }`}
                      >
                        <span className="font-semibold tabular-nums">Prev {tLabel} ·</span>
                        <SalonClientTierName name={appt.clientName} tier={apptTier} variant="compact" />
                      </button>
                    );
                  })}
                  {liveChairQueue.inChair.map((appt) => {
                    const isLinked = linkedAppointment?._id === appt._id;
                    const apptTier = resolveClientMembershipTier(clients, {
                      clientId: appt.clientId,
                      clientPhone: appt.clientPhone,
                      fallbackTier: appt.membershipTier,
                    });
                    return (
                      <button
                        key={`chair_${appt._id}`}
                        type="button"
                        onClick={() => handleSelectQueueAppointment(appt)}
                        className={`px-2 py-1 rounded-lg border text-left text-[10.5px] leading-tight inline-flex items-center gap-1 flex-wrap transition cursor-pointer ${
                          isLinked
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-teal-50/90 dark:bg-teal-950/50 border-teal-300/80 dark:border-teal-700/70 text-teal-800 dark:text-teal-200 hover:border-teal-500'
                        }`}
                      >
                        <span className="font-bold">On Chair ·</span>
                        <SalonClientTierName name={appt.clientName} tier={apptTier} variant="compact" />
                        <span className="font-semibold opacity-80">({appt.chairNumber || appt.stylistName})</span>
                      </button>
                    );
                  })}
                  {liveChairQueue.next.map((appt) => {
                    const isLinked = linkedAppointment?._id === appt._id;
                    const apptTier = resolveClientMembershipTier(clients, {
                      clientId: appt.clientId,
                      clientPhone: appt.clientPhone,
                      fallbackTier: appt.membershipTier,
                    });
                    const tLabel = new Date(appt.scheduledTime).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    });
                    return (
                      <button
                        key={`next_${appt._id}`}
                        type="button"
                        onClick={() => handleSelectQueueAppointment(appt)}
                        className={`px-2 py-1 rounded-lg border text-left text-[10.5px] leading-tight inline-flex items-center gap-1 flex-wrap transition cursor-pointer ${
                          isLinked
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/70 text-sky-800 dark:text-sky-200 hover:border-sky-400'
                        }`}
                      >
                        <span className="font-semibold tabular-nums">Next {tLabel} ·</span>
                        <SalonClientTierName name={appt.clientName} tier={apptTier} variant="compact" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cart Header & Client Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-teal-600" />
                  <span>Billing Cart</span>
                  <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                    {cartItems.reduce((sum, item) => sum + item.quantity, 0)} items
                  </span>
                </span>

                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsWalkIn(true);
                      setSelectedClient(null);
                      setAppliedCoupon(null);
                      setAppliedCouponMeta(null);
                    }}
                    className={`tahoe-touch-target px-2.5 py-1.5 sm:px-2 sm:py-0.5 rounded-lg font-semibold transition cursor-pointer ${
                      isWalkIn
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Walk-In
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsWalkIn(false)}
                    className={`tahoe-touch-target px-2.5 py-1.5 sm:px-2 sm:py-0.5 rounded-lg font-semibold transition cursor-pointer ${
                      !isWalkIn
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Client CRM
                  </button>
                </div>
              </div>

              {/* Client Selector UI */}
              {!isWalkIn ? (
                <div className="space-y-1.5">
                  <SalonSelect
                    searchable
                    searchPlaceholder="Select registered client — type name or phone"
                    value={selectedClient?._id || ''}
                    onChange={e => {
                      const c = clients.find(item => item._id === e.target.value);
                      setSelectedClient(c || null);
                      setAppliedCoupon(null);
                      setAppliedCouponMeta(null);
                    }}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-400"
                  >
                    <option value="">Select registered client</option>
                    {clients.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.phone}) — {c.segment}
                      </option>
                    ))}
                  </SalonSelect>

                  {selectedClient && (
                    <div className="flex items-center justify-between p-2 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800/60 text-[11px]">
                      <div className="min-w-0">
                        <SalonClientTierName
                          name={selectedClient.name}
                          tier={selectedClient.membershipTier}
                          variant="card"
                        />
                        <span className="text-[10px] text-slate-500 block mt-0.5 tabular-nums">{selectedClient.phone}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300 block">
                          {getClientTierLabel(selectedClient.membershipTier)}
                        </span>
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          Wallet: ₹{(selectedClient.walletBalance || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={walkInName}
                    onChange={e => setWalkInName(e.target.value)}
                    placeholder="Guest Name"
                    className="min-w-0 px-2.5 py-2 sm:py-1 rounded-xl text-base sm:text-xs bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] text-slate-800 dark:text-slate-200"
                  />
                  <input
                    ref={walkInPhoneRef}
                    type="tel"
                    data-field-label="Walk-in Phone"
                    value={walkInPhone}
                    onChange={e => {
                      setWalkInPhone(e.target.value);
                      if (couponValidationError) setCouponValidationError(null);
                    }}
                    placeholder="Mobile (+91)"
                    className="min-w-0 px-2.5 py-2 sm:py-1 rounded-xl text-base sm:text-xs bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] tabular-nums text-slate-800 dark:text-slate-200"
                  />
                </div>
              )}
              <input
                type="text"
                value={clientGstin}
                onChange={e => setClientGstin(e.target.value.toUpperCase())}
                placeholder="Client GSTIN (Optional — for B2B tax invoice)"
                className="w-full min-w-0 px-2.5 py-2 sm:py-1 rounded-xl text-base sm:text-[11px] bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] tabular-nums text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              />
            </div>

            {/* Cart Items List */}
            <div className="space-y-2 lg:max-h-[260px] lg:overflow-y-auto lg:pr-1">
              {cartItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50/50 dark:bg-[#181920]/50 rounded-xl border border-dashed border-slate-200 dark:border-white/[0.09]">
                  <ShoppingBag className="w-6 h-6 mx-auto mb-1.5 text-slate-300 dark:text-slate-600" />
                  <span>Cart is empty. Click services, retail or packages from the catalog.</span>
                </div>
              ) : (
                cartItems.map(item => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-[#181920]/70 border border-slate-200/60 dark:border-white/[0.09] flex flex-wrap @[420px]:flex-nowrap items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 basis-[160px]">
                      <div className="flex items-center gap-1.5">
                        {item.itemType === 'package' ? (
                          <Gift className="w-3 h-3 text-amber-600 shrink-0" />
                        ) : item.itemType === 'service' ? (
                          <Scissors className="w-3 h-3 text-teal-600 shrink-0" />
                        ) : (
                          <Package className="w-3 h-3 text-indigo-600 shrink-0" />
                        )}
                        <h5 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {item.name}
                        </h5>
                      </div>
                      {item.itemType === 'package' && item.sessionsCount && (
                        <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                          Prepaid Pass · {item.sessionsCount * item.quantity} sessions · Valid {item.validityDays || 90}d
                        </div>
                      )}

                      {/* Staff attribution selector */}
                      <div className="mt-1 flex items-center flex-wrap gap-1.5 text-[10.5px]">
                        <span className="text-slate-500">Stylist:</span>
                        <SalonSelect
                          value={item.staffName || ''}
                          onChange={e => handleUpdateStaff(item.id, e.target.value)}
                          className="bg-transparent font-semibold text-teal-700 dark:text-teal-300 focus:outline-none cursor-pointer"
                        >
                          {staffList.map(st => (
                            <option key={st._id} value={st.name}>
                              {st.name} ({st.chairNumber})
                            </option>
                          ))}
                        </SalonSelect>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-[#22242c] text-[10px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {item.commissionRate ?? 0}% comm
                        </span>
                      </div>
                    </div>

                    {/* Qty & Price controls */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <div className="flex items-center gap-1 bg-white dark:bg-[#22242c] px-1 py-0.5 rounded-lg border border-slate-200 dark:border-white/[0.12]">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.id, -1)}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="tahoe-touch-target w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center text-slate-500 hover:text-slate-800 transition cursor-pointer"
                        >
                          <Minus className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                        </button>
                        <span className="text-xs font-bold tabular-nums px-1">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.id, 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="tahoe-touch-target w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center text-slate-500 hover:text-slate-800 transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                        </button>
                      </div>

                      <span className="text-xs tabular-nums font-bold text-slate-900 dark:text-white min-w-[44px] sm:min-w-[50px] text-right">
                        ₹{item.totalPrice.toLocaleString('en-IN')}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleRemoveFromCart(item.id)}
                        aria-label={`Remove ${item.name} from cart`}
                        className="tahoe-touch-target w-7 h-7 sm:w-auto sm:h-auto flex items-center justify-center text-slate-400 hover:text-rose-600 sm:p-0.5 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Promo Code Input */}
            <form noValidate onSubmit={handleApplyCoupon} className="flex items-center flex-wrap sm:flex-nowrap gap-1.5 pt-1">
              <input
                type="text"
                required
                data-field-label="Promo Code"
                placeholder="Promo code (e.g. WELCOME10, THARO500)"
                value={couponInput}
                onChange={e => setCouponInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 sm:py-1.5 rounded-xl text-base sm:text-xs bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] tabular-nums focus:outline-none"
              />
              <button
                type="submit"
                className="tahoe-touch-target shrink-0 px-3 py-2 sm:py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#22242c] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Apply
              </button>
            </form>

            {appliedCoupon ? (
              <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>Coupon {appliedCoupon} applied</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setAppliedCouponMeta(null);
                  }}
                  className="text-slate-400 hover:text-rose-600 text-xs cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">Manual Discount</span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#22242c] p-0.5 border border-slate-200/70 dark:border-white/[0.09]">
                    <button
                      type="button"
                      onClick={() => setCustomDiscountType('fixed')}
                      className={`px-2 py-0.5 rounded-md font-bold text-[10.5px] transition cursor-pointer ${
                        customDiscountType === 'fixed'
                          ? 'bg-white dark:bg-[#323440] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      ₹
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomDiscountType('percentage')}
                      className={`px-2 py-0.5 rounded-md font-bold text-[10.5px] transition cursor-pointer ${
                        customDiscountType === 'percentage'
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
                    max={customDiscountType === 'percentage' ? 100 : undefined}
                    step="any"
                    aria-label="Custom discount amount"
                    value={customDiscountValue || ''}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw) || raw <= 0) {
                        setCustomDiscountValue(0);
                        return;
                      }
                      setCustomDiscountValue(
                        customDiscountType === 'percentage' ? Math.min(100, raw) : raw
                      );
                    }}
                    placeholder="0"
                    className="w-20 min-w-0 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] text-xs font-semibold tabular-nums text-right text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>
            )}

            {/* Calculations Breakdown */}
            <div className="pt-2 border-t border-slate-100 dark:border-white/[0.08] space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-slate-900 dark:text-white">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>

              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                  <span>Discount{appliedCoupon ? ` (${appliedCoupon})` : ''}</span>
                  <span className="tabular-nums">-₹{discountAmount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px]">
                <div
                  onClick={() => setApplyGst(!applyGst)}
                  className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-700 dark:text-slate-300 font-medium"
                >
                  <TahoeSwitch
                    checked={applyGst}
                    onChange={setApplyGst}
                    label={`Apply GST (${taxPercentage}% eff.)`}
                    size="mini"
                  />
                  <span>GST ({applyGst ? `${taxPercentage}% eff.` : 'Off'})</span>
                </div>
                <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                  ₹{(cgstAmount + sgstAmount).toFixed(2)}
                </span>
              </div>

              {applyGst && (cgstAmount > 0 || sgstAmount > 0) && (
                <div className="flex items-center justify-between text-[10.5px] text-slate-400 pl-5 tabular-nums">
                  <span>Taxable: ₹{taxableAmount.toLocaleString('en-IN')}</span>
                  <span>
                    CGST ₹{cgstAmount.toFixed(2)} · SGST ₹{sgstAmount.toFixed(2)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/[0.08] text-sm font-bold text-slate-900 dark:text-white">
                <span>Grand Total</span>
                <span className="text-base tabular-nums text-teal-700 dark:text-teal-300">
                  ₹{totalAmount.toLocaleString('en-IN')}
                </span>
              </div>

              {effectiveGiftCardAmount > 0 && (
                <>
                  <div className="flex items-center justify-between text-xs font-semibold text-teal-700 dark:text-teal-300">
                    <span>Gift Card ({appliedGiftCard?.code})</span>
                    <span className="tabular-nums">−₹{effectiveGiftCardAmount.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                    <span>Remaining Balance Due</span>
                    <span className="tabular-nums">₹{netPayableAfterGiftCard.toLocaleString('en-IN')}</span>
                  </div>
                </>
              )}
            </div>

            {/* Gift Card Code Lookup & Redemption Tender */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-500">Gift Card Tender (Optional)</span>
                {appliedGiftCard && (
                  <span className="font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                    Bal: ₹{Math.round(appliedGiftCard.remainingBalance || 0).toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              {appliedGiftCard ? (
                <div className="p-2 rounded-xl bg-teal-50/75 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-teal-900 dark:text-teal-200 truncate">
                      {appliedGiftCard.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedGiftCard(null);
                        setGiftCardApplyAmount(0);
                        setGiftCardLookupError(null);
                      }}
                      className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                      Redeem Amount (₹)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={Math.min(Number(appliedGiftCard.remainingBalance || 0), totalAmount)}
                      step="0.01"
                      value={effectiveGiftCardAmount || ''}
                      onChange={(e) => {
                        const raw = Math.max(0, Number(e.target.value) || 0);
                        const cap = Math.min(Number(appliedGiftCard.remainingBalance || 0), totalAmount);
                        setGiftCardApplyAmount(Math.min(cap, raw));
                      }}
                      className="w-24 min-h-[34px] sm:min-h-[28px] px-2 rounded-lg bg-white dark:bg-[#0e0f14] border border-teal-300/80 dark:border-teal-700/60 text-base sm:text-xs font-bold tabular-nums text-right text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Gift card code (SLN-GC-...)"
                    value={giftCardInput}
                    onChange={(e) => {
                      setGiftCardInput(e.target.value.toUpperCase());
                      if (giftCardLookupError) setGiftCardLookupError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupGiftCard();
                      }
                    }}
                    className="flex-1 min-w-0 px-3 py-2 sm:py-1.5 rounded-xl text-base sm:text-xs font-mono uppercase placeholder:normal-case placeholder:font-sans bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isLookingUpGiftCard || !giftCardInput.trim()}
                    onClick={() => void handleLookupGiftCard()}
                    className="tahoe-touch-target shrink-0 px-3 py-2 sm:py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#22242c] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200 transition disabled:opacity-45 cursor-pointer"
                  >
                    {isLookingUpGiftCard ? 'Checking' : 'Lookup'}
                  </button>
                </div>
              )}
              {giftCardLookupError && (
                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  {giftCardLookupError}
                </p>
              )}
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Payment Method
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-1">
                {(['upi', 'cash', 'card', 'wallet', 'split'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`tahoe-touch-target min-h-[40px] sm:min-h-0 py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer text-center ${
                      paymentMethod === m
                        ? 'bg-teal-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-[#22242c] text-slate-600 dark:text-slate-400 hover:bg-slate-200/60'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* Dynamic QR Code Modal trigger if UPI selected */}
              {paymentMethod === 'upi' && (
                activeUpiVpa ? (
                  <div className="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800/60 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-teal-800 dark:text-teal-200 font-semibold min-w-0">
                      <QrCode className="w-4 h-4 text-teal-600 shrink-0" />
                      <span className="truncate">Dynamic UPI · {activeUpiVpa}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenUpiQr}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11.5px] cursor-pointer shrink-0 transition"
                    >
                      Display QR
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#181920]/75 border border-slate-200/80 dark:border-white/[0.09] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium min-w-0">
                      <QrCode className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">UPI ID not configured</span>
                    </div>
                    {onOpenSettings && (
                      <button
                        type="button"
                        onClick={() => onOpenSettings('payments_gst')}
                        className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11.5px] cursor-pointer shrink-0 transition"
                      >
                        Payment Settings
                      </button>
                    )}
                  </div>
                )
              )}

              {/* Split Payment Auto-Balancing Inputs */}
              {paymentMethod === 'split' && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#181920]/75 border border-slate-200/80 dark:border-white/[0.09] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Cash (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={netPayableAfterGiftCard}
                      value={splitCashAmount}
                      onChange={e => {
                        const val = Math.min(netPayableAfterGiftCard, Math.max(0, Number(e.target.value) || 0));
                        setSplitCashAmount(val);
                        setSplitOnlineAmount(
                          Math.max(0, Math.round((netPayableAfterGiftCard - val - splitCardAmount - splitWalletAmount) * 100) / 100)
                        );
                      }}
                      className="w-full min-w-0 h-9 sm:h-8 px-2.5 rounded-lg bg-white dark:bg-[#0e0f14] border border-slate-200 dark:border-white/[0.12] text-base sm:text-xs tabular-nums focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      UPI (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={netPayableAfterGiftCard}
                      value={splitOnlineAmount}
                      onChange={e => {
                        const val = Math.min(netPayableAfterGiftCard, Math.max(0, Number(e.target.value) || 0));
                        setSplitOnlineAmount(val);
                        setSplitCashAmount(
                          Math.max(0, Math.round((netPayableAfterGiftCard - val - splitCardAmount - splitWalletAmount) * 100) / 100)
                        );
                      }}
                      className="w-full min-w-0 h-9 sm:h-8 px-2.5 rounded-lg bg-white dark:bg-[#0e0f14] border border-slate-200 dark:border-white/[0.12] text-base sm:text-xs tabular-nums focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Card (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={netPayableAfterGiftCard}
                      value={splitCardAmount}
                      onChange={e => {
                        const val = Math.min(netPayableAfterGiftCard, Math.max(0, Number(e.target.value) || 0));
                        setSplitCardAmount(val);
                        setSplitOnlineAmount(
                          Math.max(0, Math.round((netPayableAfterGiftCard - splitCashAmount - val - splitWalletAmount) * 100) / 100)
                        );
                      }}
                      className="w-full min-w-0 h-9 sm:h-8 px-2.5 rounded-lg bg-white dark:bg-[#0e0f14] border border-slate-200 dark:border-white/[0.12] text-base sm:text-xs tabular-nums focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Wallet (₹){!isWalkIn && selectedClient ? ` · Avail ₹${Number(selectedClient.walletBalance ?? 0).toLocaleString('en-IN')}` : ''}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={!isWalkIn && selectedClient ? Math.min(netPayableAfterGiftCard, Number(selectedClient.walletBalance ?? 0)) : netPayableAfterGiftCard}
                      value={splitWalletAmount}
                      onChange={e => {
                        const raw = Math.max(0, Number(e.target.value) || 0);
                        const avail = !isWalkIn && selectedClient ? Number(selectedClient.walletBalance ?? 0) : netPayableAfterGiftCard;
                        const val = Math.min(netPayableAfterGiftCard, avail, raw);
                        if (!isWalkIn && selectedClient && raw > avail) {
                          showNotification(`Wallet balance is ₹${avail.toLocaleString('en-IN')}`);
                        }
                        setSplitWalletAmount(val);
                        setSplitOnlineAmount(
                          Math.max(0, Math.round((netPayableAfterGiftCard - splitCashAmount - splitCardAmount - val) * 100) / 100)
                        );
                      }}
                      className="w-full min-w-0 h-9 sm:h-8 px-2.5 rounded-lg bg-white dark:bg-[#0e0f14] border border-slate-200 dark:border-white/[0.12] text-base sm:text-xs tabular-nums focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Complete Sale & Send Invoice Online Actions */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={cartItems.length === 0 || isCheckingOut || isSendingOnline}
                onClick={() => handleCompleteSale('paid')}
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isCheckingOut
                    ? 'Processing Checkout'
                    : effectiveGiftCardAmount > 0 && netPayableAfterGiftCard === 0
                    ? `Complete Checkout • Net Payable ₹0 (Gift Card)`
                    : effectiveGiftCardAmount > 0
                    ? `Complete Checkout • Net Payable ₹${netPayableAfterGiftCard.toLocaleString('en-IN')}`
                    : `Complete Checkout • ₹${netPayableAfterGiftCard.toLocaleString('en-IN')}`}
                </span>
              </button>

              <button
                type="button"
                disabled={cartItems.length === 0 || isCheckingOut || isSendingOnline}
                onClick={() => handleCompleteSale('online_pending')}
                className="w-full py-2 rounded-xl border border-teal-600/40 dark:border-teal-500/40 bg-teal-50/70 hover:bg-teal-50 dark:bg-teal-950/40 dark:hover:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isSendingOnline
                    ? 'Sending Online Invoice'
                    : cartItems.some(ci => ci.itemType === 'package')
                      ? 'Send Package Invoice & Pay Link Online'
                      : 'Send Invoice & Pay Link Online'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Portaled Fixed Bottom Cart Action Bar on Mobile (<= 767px docked flush above 62px dock, hidden when keyboard/sheet open) */}
      {isPosCartBarVisible &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`${isDarkMode ? 'dark' : ''} fixed md:hidden [@media(horizontal-viewport-segments:2)]:hidden left-3 right-3 bottom-[calc(62px+max(0.75rem,env(safe-area-inset-bottom))+10px)] z-20 animate-in slide-in-from-bottom-2 duration-200`}
          >
            <button
              type="button"
              onClick={() => setMobilePosTab('cart')}
              className="tahoe-touch-target w-full bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white p-3 rounded-2xl shadow-xl flex items-center justify-between gap-2 font-bold text-xs border border-teal-400/30 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4 text-white" />
                </div>
                <div className="text-left min-w-0">
                  <div className="font-black text-sm truncate">
                    {totalCartQuantity} {totalCartQuantity === 1 ? 'Item' : 'Items'} in Cart
                  </div>
                  <div className="text-[10px] text-teal-100 font-normal truncate">
                    Tap to review cart &amp; checkout
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 tabular-nums shrink-0">
                <span className="text-sm font-black">
                  ₹{netPayableAfterGiftCard.toLocaleString('en-IN')}
                </span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          </div>,
          document.body
        )}
      </div>

      <SalonSplitInspector
        isOpen={isPosInspectorOpen}
        panelKey={posPanelKey}
        onClose={handleClosePosInspector}
        ariaLabel="POS Billing Inspector"
        surface={isReceiptModalOpen ? 'slate' : 'glass'}
        size={isReceiptModalOpen ? 'wide' : 'standard'}
      >
      {/* ─────────────────────────────────────────────────────────────────────────────
          POST-CHECKOUT & ONLINE PAYMENT LINK TAX INVOICE INSPECTOR
          ───────────────────────────────────────────────────────────────────────────── */}
      {isReceiptModalOpen && completedInvoice && (() => {
        const receiptTier = resolveClientMembershipTier(clients, {
          clientId: completedInvoice.clientId,
          clientPhone: completedInvoice.clientPhone,
          fallbackTier: completedInvoice.membershipTier,
        });
        const receiptCgst = Number(completedInvoice.cgstAmount || 0);
        const receiptSgst = Number(completedInvoice.sgstAmount || 0);
        const receiptIgst = Number(completedInvoice.igstAmount || 0);
        const gstTotal = receiptCgst + receiptSgst + receiptIgst;
        const isIgstReceipt = receiptIgst > 0 && receiptCgst === 0 && receiptSgst === 0;
        const receiptGiftCardAmount = Math.max(0, Number(completedInvoice.giftCardAmount || 0));
        const receiptNetPayable = Math.max(0, Number(completedInvoice.totalAmount || 0) - receiptGiftCardAmount);
        const receiptPageSlice = paginateSalonItems(
          completedInvoice.lineItems || [],
          receiptItemsPage,
          receiptSubpageSize
        );
        return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          {/* Header */}
          <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
              <SalonClientTierName
                name={completedInvoice.clientName}
                tier={receiptTier}
                variant="drawer"
              />
              <span
                className={`${SALON_STATUS_BADGE_BASE} ${
                  completedInvoice.status === 'pending'
                    ? SALON_BENTO_STATUS_SURFACES.pastelYellow
                    : SALON_BENTO_STATUS_SURFACES.sage
                }`}
              >
                {completedInvoice.status === 'pending' ? 'Pending' : 'Paid'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleClosePosInspector}
              aria-label="Close invoice receipt inspector"
              className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 2-Tab Segmented Pill Bar */}
          <div className="px-4 pb-2 shrink-0">
            <SalonSegmentedControl<'overview' | 'items'>
              layoutId={`pos-receipt-tabs-${completedInvoice._id}`}
              ariaLabel="Receipt sections"
              compact={false}
              shape="rect"
              equalWidth={true}
              className="w-full"
              buttonClassName="text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
              value={receiptPage}
              onChange={(nextPage) => {
                if (nextPage === 'items') setReceiptItemsPage(1);
                setReceiptPage(nextPage);
              }}
              options={[
                { value: 'overview', label: 'Receipt' },
                { value: 'items', label: `Line Items (${(completedInvoice.lineItems || []).length})` },
              ]}
            />
          </div>

          {receiptPage === 'overview' ? (
            <>
              <div className="px-4 pb-2 space-y-2.5 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <SalonInspectorOverviewCard title="Receipt Overview">
                  <SalonInspectorKvRow
                    label="Client Name"
                    value={completedInvoice.clientName}
                    emphasis
                  />
                  <SalonInspectorKvRow label="Invoice #" value={completedInvoice.invoiceId} tabular />
                  <SalonInspectorKvRow
                    label="Phone"
                    tabular
                    value={
                      completedInvoice.clientPhone ? (
                        <a
                          href={`tel:${completedInvoice.clientPhone.replace(/\s+/g, '')}`}
                          className="font-medium text-slate-800 dark:text-zinc-200 hover:underline tabular-nums transition"
                        >
                          {completedInvoice.clientPhone}
                        </a>
                      ) : null
                    }
                  />
                  <SalonInspectorKvRow
                    label="Email"
                    value={
                      completedInvoice.clientEmail?.trim() ? (
                        <a
                          href={`mailto:${completedInvoice.clientEmail.trim()}`}
                          className="font-medium text-slate-800 dark:text-zinc-200 hover:underline break-all transition"
                        >
                          {completedInvoice.clientEmail.trim()}
                        </a>
                      ) : null
                    }
                  />
                  <SalonInspectorKvRow
                    label="Membership Tier"
                    value={receiptTier !== 'None' ? receiptTier : 'Standard'}
                  />
                  <SalonInspectorKvRow
                    label="Client GSTIN"
                    value={completedInvoice.clientGstin?.trim() || null}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Issued"
                    value={
                      completedInvoice.createdAt
                        ? new Date(completedInvoice.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Today'
                    }
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Status"
                    value={completedInvoice.status === 'pending' ? 'Pending' : 'Paid'}
                  />
                  <SalonInspectorKvRow
                    label="Payment Mode"
                    value={formatPaymentMethodLabel(completedInvoice.paymentMethod)}
                  />
                  {completedInvoice.paymentMethod === 'split' && completedInvoice.splitDetails && (
                    <SalonInspectorKvRow
                      label="Split Tender"
                      tabular
                      value={
                        [
                          completedInvoice.splitDetails.cash
                            ? `Cash ₹${Math.round(completedInvoice.splitDetails.cash).toLocaleString('en-IN')}`
                            : null,
                          completedInvoice.splitDetails.upi
                            ? `UPI ₹${Math.round(completedInvoice.splitDetails.upi).toLocaleString('en-IN')}`
                            : null,
                          completedInvoice.splitDetails.card
                            ? `Card ₹${Math.round(completedInvoice.splitDetails.card).toLocaleString('en-IN')}`
                            : null,
                          completedInvoice.splitDetails.wallet
                            ? `Wallet ₹${Math.round(completedInvoice.splitDetails.wallet).toLocaleString('en-IN')}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || null
                      }
                    />
                  )}
                  <SalonInspectorKvRow
                    label="Payment Ref"
                    value={completedInvoice.paymentReference?.trim() || null}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Subtotal"
                    value={`₹${Math.round(completedInvoice.subtotal || 0).toLocaleString('en-IN')}`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label={`Discount${completedInvoice.couponCode ? ` (${completedInvoice.couponCode})` : completedInvoice.discountType === 'percentage' && completedInvoice.discountValue ? ` (${completedInvoice.discountValue}%)` : ''}`}
                    value={(completedInvoice.discountAmount || 0) > 0 ? `-₹${Math.round(completedInvoice.discountAmount || 0).toLocaleString('en-IN')}` : '₹0'}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label={`${isIgstReceipt ? 'IGST' : 'GST'} (${completedInvoice.taxPercentage ?? (gstTotal > 0 ? 18 : 0)}%)`}
                    value={gstTotal > 0 ? `₹${gstTotal.toFixed(2)}` : 'Exempt'}
                    tabular
                  />
                  {receiptIgst > 0 && !isIgstReceipt && (
                    <SalonInspectorKvRow
                      label="IGST"
                      value={`₹${receiptIgst.toFixed(2)}`}
                      tabular
                    />
                  )}
                  <SalonInspectorKvRow
                    label="Grand Total"
                    value={`₹${Math.round(completedInvoice.totalAmount || 0).toLocaleString('en-IN')}`}
                    emphasis
                    tabular
                  />
                  {receiptGiftCardAmount > 0 && (
                    <>
                      <SalonInspectorKvRow
                        label="Gift Card"
                        value={`-₹${Math.round(receiptGiftCardAmount).toLocaleString('en-IN')}`}
                        tabular
                      />
                      <SalonInspectorKvRow
                        label={completedInvoice.status === 'pending' ? 'Net Payable' : 'Net Paid'}
                        value={`₹${Math.round(receiptNetPayable).toLocaleString('en-IN')}`}
                        emphasis
                        tabular
                      />
                    </>
                  )}
                  <SalonInspectorKvRow
                    label="WhatsApp Receipt"
                    value={completedInvoice.whatsappReceiptSent ? 'Sent' : 'Not sent'}
                  />
                  <SalonInspectorKvRow
                    label="Notes"
                    value={completedInvoice.notes?.trim() || null}
                  />
                </SalonInspectorOverviewCard>

                {/* Visible Online Payment / Digital Invoice Share Card */}
                <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.045] border border-slate-200/80 dark:border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span>
                        {completedInvoice.status === 'pending'
                          ? 'Online Payment Link'
                          : 'Digital Tax Invoice Link'}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyCompletedPayLink}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        {copiedPayLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedPayLink ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={resolveCompletedPaymentLink(completedInvoice)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 transition"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 break-all tabular-nums">
                    {resolveCompletedPaymentLink(completedInvoice)}
                  </p>
                </div>

                {completedInvoice.status === 'pending' ? (
                  <button
                    type="button"
                    disabled={isMarkingPaid}
                    onClick={handleMarkCompletedInvoicePaid}
                    className="w-full py-2 rounded-xl bg-teal-50/80 hover:bg-teal-100/80 dark:bg-teal-950/40 dark:hover:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60 text-[11.5px] font-semibold text-teal-800 dark:text-teal-200 transition cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isMarkingPaid ? 'Marking Paid...' : 'Mark Paid at Counter & Activate Package'}
                  </button>
                ) : (
                  <div className="space-y-1.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={reviewUrlDraft}
                        onChange={(e) => setReviewUrlDraft(e.target.value)}
                        placeholder="Google Review link (optional)"
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.12] text-[11px] font-sans text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                      />
                      <button
                        type="button"
                        disabled={isSendingReview}
                        onClick={handleSendPostCheckoutReview}
                        className={`px-2.5 h-8 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                          reviewSent
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/70'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        <span>{isSendingReview ? 'Sending' : reviewSent ? 'Ready' : 'Review'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Visible Borderless Footer Actions: WhatsApp, Print A4 & Thermal Slip */}
              <div className="px-4 pb-3 sm:pb-4 lg:pb-2.5 pt-2 space-y-2 shrink-0 !bg-transparent !border-t-0">
                <button
                  type="button"
                  disabled={isSendingWaReceipt}
                  onClick={handleSendWhatsAppReceipt}
                  className={`tahoe-touch-target w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                    completedInvoice.whatsappReceiptSent
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-teal-600 hover:bg-teal-700 text-white'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isSendingWaReceipt
                      ? 'Sending WhatsApp Receipt...'
                      : completedInvoice.whatsappReceiptSent
                      ? 'Invoice Dispatched via WhatsApp'
                      : 'Send WhatsApp Bill & Receipt'}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintInvoice(completedInvoice, 'a4')}
                    className="tahoe-touch-target py-2 px-3 rounded-xl border border-slate-200/90 dark:border-white/[0.14] bg-white/70 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white dark:hover:bg-white/[0.1] transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Print / PDF (A4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintInvoice(completedInvoice, 'thermal')}
                    className="tahoe-touch-target py-2 px-3 rounded-xl border border-slate-200/90 dark:border-white/[0.14] bg-white/70 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white dark:hover:bg-white/[0.1] transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Thermal Slip</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div ref={receiptBodyRef} className="px-4 pb-3 flex-1 min-h-0 flex flex-col justify-between gap-2 overflow-hidden">
              <div className="space-y-1.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                {receiptPageSlice.pagedItems.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No line items recorded on this receipt.
                  </div>
                ) : (
                  receiptPageSlice.pagedItems.map((item, idx) => (
                    <div
                      key={item.id || `${item.name}_${idx}`}
                      className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.045] border border-slate-200/75 dark:border-white/[0.09] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {item.name}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {item.quantity} × ₹{Math.round(item.unitPrice || 0).toLocaleString('en-IN')} | {item.staffName || 'Unassigned'} ({item.commissionRate ?? 0}%)
                        </div>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                        ₹{Math.round(item.totalPrice || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {(completedInvoice.lineItems || []).length > receiptSubpageSize && (
                <div className="shrink-0 pt-2 flex items-center justify-end gap-2">
                  <SalonListPagination
                    totalItems={(completedInvoice.lineItems || []).length}
                    currentPage={receiptPageSlice.safePage}
                    pageSize={receiptSubpageSize}
                    onPageChange={setReceiptItemsPage}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        );
      })()}

      {/* ─────────────────────────────────────────────────────────────────────────────
          DYNAMIC UPI QR INSPECTOR
          ───────────────────────────────────────────────────────────────────────────── */}
      {isUPIModalOpen && !isReceiptModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">Scan &amp; Pay via Any UPI App</h3>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">Google Pay · PhonePe · Paytm · BHIM</p>
            </div>
            <button
              type="button"
              onClick={handleClosePosInspector}
              aria-label="Close QR inspector"
              className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 flex-1 flex flex-col items-center justify-center text-center space-y-4 overflow-y-auto overscroll-contain scrollbar-none">
            {activeUpiVpa && dynamicUpiUri ? (
              <>
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-col items-center justify-center shadow-inner">
                  <SalonQrSvg
                    value={dynamicUpiUri}
                    size={176}
                    fgColor="#0f172a"
                    bgColor="#ffffff"
                    accentColor="#0f766e"
                    ariaLabel={`UPI Payment QR for ${activeUpiVpa}`}
                  />
                  <span className="text-xs tabular-nums font-bold text-teal-700 mt-2">
                    {netPayableAfterGiftCard > 0
                      ? `Amount: ₹${netPayableAfterGiftCard.toLocaleString('en-IN')}`
                      : 'Open Amount (enter in UPI app)'}
                  </span>
                  <span className="text-[11.5px] text-slate-500 mt-0.5 truncate max-w-[210px]">
                    {activeUpiVpa}
                  </span>
                </div>

                <div className="w-full max-w-xs grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyUpiUri}
                    className="py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    {upiUriCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{upiUriCopied ? 'Copied Link' : 'Copy UPI Link'}</span>
                  </button>
                  {onOpenSettings ? (
                    <button
                      type="button"
                      onClick={() => onOpenSettings('payments_gst')}
                      className="py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>Payment Settings</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleClosePosInspector}
                      className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#22242c] text-xs font-semibold text-slate-700 dark:text-slate-300 transition cursor-pointer"
                    >
                      Done
                    </button>
                  )}
                </div>

                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={handleClosePosInspector}
                    className="w-full max-w-xs py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#22242c] text-xs font-semibold text-slate-700 dark:text-slate-300 transition cursor-pointer"
                  >
                    Close
                  </button>
                )}
              </>
            ) : (
              <div className="max-w-xs space-y-3 py-4">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-[#22242c] flex items-center justify-center text-slate-500">
                  <QrCode className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    UPI ID Not Configured
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add your salon UPI ID under Settings → Payments, UPI &amp; GST Invoicing to display dynamic checkout QRs.
                  </p>
                </div>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => onOpenSettings('payments_gst')}
                    className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Open Payment Settings</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      </SalonSplitInspector>
      </div>
      <SalonValidationPopover
        error={couponValidationError}
        onDismiss={() => setCouponValidationError(null)}
      />
    </div>
    </MotionConfig>
  );
};

export default SalonPOSView;
