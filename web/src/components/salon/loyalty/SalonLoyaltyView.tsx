'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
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
  Sparkles,
  Award,
  Crown,
  Gift,
  Plus,
  RefreshCw,
  Phone,
  Layers,
  X,
  DollarSign,
  PanelLeftClose,
  Edit2,
  List,
  LayoutGrid,
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonClient,
  SalonPackageTemplate,
  SalonActiveClientPackage,
  SalonLoyaltySummary,
  SalonService,
  SalonCoupon,
  SalonCouponStats,
  SalonCouponScope,
  SalonCouponLifecycleStatus,
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroSmoothSparkline,
  MicroStepDots
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';
import {
  SalonCouponsContent,
  SalonCouponInspectorForm,
  CouponFormState,
  INITIAL_COUPON_FORM,
} from './SalonCouponsSection';

interface SalonLoyaltyViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onNavigateToChats?: () => void;
  showKpiWidgets?: boolean;
}

type LoyaltyTab = 'members' | 'templates' | 'active_packages' | 'coupons';

const LOYALTY_LEFT_RAIL_STORAGE_KEY = 'salon_loyalty_left_rail_open';

export const SalonLoyaltyView: React.FC<SalonLoyaltyViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToPOS,
  onNavigateToChats,
  showKpiWidgets = true,
}) => {
  const [activeTab, setActiveTab] = useState<LoyaltyTab>(() => {
    try {
      const target = window.sessionStorage.getItem('tharo_salon_loyalty_target_tab');
      if (target === 'members' || target === 'templates' || target === 'active_packages' || target === 'coupons') {
        window.sessionStorage.removeItem('tharo_salon_loyalty_target_tab');
        return target;
      }
      if (target === 'passes') {
        window.sessionStorage.removeItem('tharo_salon_loyalty_target_tab');
        return 'active_packages';
      }
    } catch {}
    return 'members';
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleDrilldown = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          vertical?: string;
          widgetId?: string;
          targetSubTab?: string;
        }>
      ).detail;
      if (!detail || (detail.vertical && detail.vertical !== 'salon')) return;
      if (
        detail.widgetId === 'salon_loyalty_expiries' ||
        detail.widgetId === 'salon_client_packages' ||
        detail.widgetId === 'salon_loyalty_passes'
      ) {
        try {
          window.sessionStorage.removeItem('tharo_salon_loyalty_target_tab');
        } catch {}
        setActiveTab('active_packages');
      }
    };
    window.addEventListener('tharo:widget-drilldown', handleDrilldown);
    return () => window.removeEventListener('tharo:widget-drilldown', handleDrilldown);
  }, []);

  // Data states
  const [summary, setSummary] = useState<SalonLoyaltySummary>({
    totalClients: 0,
    totalPointsOutstanding: 0,
    totalWalletBalance: 0,
    tierCounts: { Platinum: 0, Gold: 0, Silver: 0, None: 0 },
    activePackagesCount: 0,
    totalPackagesEnrolled: 0,
    templatesCount: 0
  });
  const [members, setMembers] = useState<SalonClient[]>([]);
  const [templates, setTemplates] = useState<SalonPackageTemplate[]>([]);
  const [activePackages, setActivePackages] = useState<SalonActiveClientPackage[]>([]);
  const [coupons, setCoupons] = useState<SalonCoupon[]>([]);
  const [couponStats, setCouponStats] = useState<SalonCouponStats>({
    total: 0,
    active: 0,
    scheduled: 0,
    expired: 0,
    exhausted: 0,
    inactive: 0,
    totalRedemptions: 0,
  });

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedTier, setSelectedTier] = useState<string>('all');
  const [selectedPassStatus, setSelectedPassStatus] = useState<'all' | 'active' | 'expired' | 'exhausted'>('all');
  const [selectedCouponStatus, setSelectedCouponStatus] = useState<'all' | SalonCouponLifecycleStatus>('all');
  const [selectedCouponScope, setSelectedCouponScope] = useState<'all_scopes' | SalonCouponScope>('all_scopes');
  const [allClientsForEnroll, setAllClientsForEnroll] = useState<SalonClient[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [templatesPage, setTemplatesPage] = useState<number>(1);
  const [passesPage, setPassesPage] = useState<number>(1);
  const [couponsPage, setCouponsPage] = useState<number>(1);
  const [membersViewMode, setMembersViewMode] = useState<SalonViewMode>('table');
  const [templatesViewMode, setTemplatesViewMode] = useState<SalonViewMode>('grid');
  const [passesViewMode, setPassesViewMode] = useState<SalonViewMode>('table');
  const [couponsViewMode, setCouponsViewMode] = useState<SalonViewMode>('table');
  const [openFilterSections, setOpenFilterSections] = useState({
    tier: true,
    passStatus: true,
    couponStatus: true,
    couponScope: true,
    operations: true,
  });

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleResetPageOnFilter = () => {
    setCurrentPage(1);
    setTemplatesPage(1);
    setPassesPage(1);
    setCouponsPage(1);
  };

  const handleTierChange = (nextTier: string) => {
    setSelectedTier(nextTier);
    handleResetPageOnFilter();
  };

  const handlePassStatusChange = (nextStatus: 'all' | 'active' | 'expired' | 'exhausted') => {
    setSelectedPassStatus(nextStatus);
    handleResetPageOnFilter();
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    handleResetPageOnFilter();
  };

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      tmpl =>
        tmpl.name.toLowerCase().includes(q) ||
        (tmpl.description || '').toLowerCase().includes(q) ||
        (tmpl.category || '').toLowerCase().includes(q) ||
        (tmpl.badgeText || '').toLowerCase().includes(q) ||
        (tmpl.servicesIncluded || []).some(srv => srv.serviceName.toLowerCase().includes(q))
    );
  }, [templates, searchQuery]);

  const [nowRefMs, setNowRefMs] = useState<number>(() => Date.now());

  const isPassExpired = useCallback(
    (pkg: SalonActiveClientPackage) => {
      if (pkg.isExpired) return true;
      if (!pkg.expiryDate || !nowRefMs) return false;
      return new Date(pkg.expiryDate).getTime() < nowRefMs;
    },
    [nowRefMs]
  );

  const filteredActivePackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePackages.filter(pkg => {
      const expired = isPassExpired(pkg);
      const exhausted = (pkg.remainingSessions || 0) <= 0;
      const active = !expired && !exhausted && pkg.isActive !== false;
      if (selectedPassStatus === 'active' && !active) return false;
      if (selectedPassStatus === 'expired' && !(expired && !exhausted)) return false;
      if (selectedPassStatus === 'exhausted' && !exhausted) return false;
      if (!q) return true;
      return (
        pkg.clientName.toLowerCase().includes(q) ||
        pkg.clientPhone.toLowerCase().includes(q) ||
        pkg.packageName.toLowerCase().includes(q)
      );
    });
  }, [activePackages, searchQuery, selectedPassStatus, isPassExpired]);

  // Modals
  const [isAdjustPointsModalOpen, setIsAdjustPointsModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [pointsAmount, setPointsAmount] = useState<number>(100);
  const [pointsAction, setPointsAction] = useState<'credit' | 'debit'>('credit');
  const [pointsReason, setPointsReason] = useState('Birthday reward / Loyalty bonus');

  const [isTierModalOpen, setIsTierModalOpen] = useState(false);
  const [newTier, setNewTier] = useState<'Platinum' | 'Gold' | 'Silver' | 'None'>('Gold');

  const [isCreateTemplateModalOpen, setIsCreateTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SalonPackageTemplate | null>(null);
  const [serviceOptions, setServiceOptions] = useState<SalonService[]>([]);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    category: 'Hair Therapy',
    description: '',
    sessionsCount: 3,
    validityDays: 90,
    price: 3500,
    originalValue: 4500,
    badgeText: 'Popular Pass',
    serviceName: ''
  });

  const [isSellPackageModalOpen, setIsSellPackageModalOpen] = useState(false);
  const [sellForm, setSellForm] = useState({
    clientId: '',
    templateId: '',
    paymentMethod: 'UPI' as 'UPI' | 'Cash' | 'Card' | 'Wallet' | 'Complimentary',
  });
  const [sellCouponInput, setSellCouponInput] = useState('');
  const [appliedSellCoupon, setAppliedSellCoupon] = useState<{
    code: string;
    discountType: 'fixed' | 'percentage';
    value: number;
    discountAmount: number;
  } | null>(null);
  const [sellCouponError, setSellCouponError] = useState<string | null>(null);
  const [isValidatingSellCoupon, setIsValidatingSellCoupon] = useState(false);

  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<SalonCoupon | null>(null);
  const [couponForm, setCouponForm] = useState<CouponFormState>(INITIAL_COUPON_FORM);

  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'redeem' | 'delete-template' | 'delete-coupon';
    clientId?: string;
    packageId?: string;
    clientName?: string;
    templateId?: string;
    templateName?: string;
    couponId?: string;
    couponCode?: string;
    anchorEl?: HTMLElement | null;
  } | null>(null);
  const [isConfirmPending, setIsConfirmPending] = useState(false);

  const showNotice = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setNotice({ message, tone });
    setTimeout(() => setNotice(null), 3500);
  }, []);

  const latestFilterRef = useRef({
    selectedTier,
    selectedCouponStatus,
    selectedCouponScope,
    debouncedSearchQuery,
  });
  useEffect(() => {
    latestFilterRef.current = {
      selectedTier,
      selectedCouponStatus,
      selectedCouponScope,
      debouncedSearchQuery,
    };
  }, [selectedTier, selectedCouponStatus, selectedCouponScope, debouncedSearchQuery]);

  const hasInitialLoadedRef = useRef(false);

  const fetchMembersOnly = useCallback(async (tier: string, search: string) => {
    try {
      const memRes = await apiClient<{ success: boolean; members: SalonClient[] }>(
        `/api/salon/loyalty/members?tier=${tier}&search=${encodeURIComponent(search)}`
      );
      if (memRes?.members) setMembers(memRes.members);
    } catch (err) {
      console.warn('Could not load loyalty members:', err);
    }
  }, []);

  const fetchCouponsOnly = useCallback(
    async (
      status: 'all' | SalonCouponLifecycleStatus,
      scope: 'all_scopes' | SalonCouponScope,
      search: string
    ) => {
      try {
        const couponQuery = new URLSearchParams();
        if (status !== 'all') couponQuery.set('status', status);
        if (scope !== 'all_scopes') couponQuery.set('scope', scope);
        if (search) couponQuery.set('search', search);
        const couponRes = await apiClient<{
          success: boolean;
          coupons: SalonCoupon[];
          stats?: SalonCouponStats;
        }>(`/api/salon/coupons${couponQuery.toString() ? `?${couponQuery.toString()}` : ''}`);
        if (couponRes?.coupons) {
          setCoupons(couponRes.coupons);
          if (couponRes.stats) setCouponStats(couponRes.stats);
        }
      } catch (err) {
        console.warn('Could not load coupons:', err);
      }
    },
    []
  );

  const fetchLoyaltyData = useCallback(async () => {
    try {
      setLoading(true);
      const {
        selectedTier: tierVal,
        selectedCouponStatus: cStatus,
        selectedCouponScope: cScope,
        debouncedSearchQuery: searchVal,
      } = latestFilterRef.current;

      const couponQuery = new URLSearchParams();
      if (cStatus !== 'all') couponQuery.set('status', cStatus);
      if (cScope !== 'all_scopes') couponQuery.set('scope', cScope);
      if (searchVal) couponQuery.set('search', searchVal);

      const [sumRes, memRes, allMemRes, templRes, activeRes, svcRes, couponRes] = await Promise.allSettled([
        apiClient<{ success: boolean; summary: SalonLoyaltySummary }>('/api/salon/loyalty/summary'),
        apiClient<{ success: boolean; members: SalonClient[] }>(
          `/api/salon/loyalty/members?tier=${tierVal}&search=${encodeURIComponent(searchVal)}`
        ),
        apiClient<{ success: boolean; members: SalonClient[] }>('/api/salon/loyalty/members?tier=all&limit=250'),
        apiClient<{ success: boolean; templates: SalonPackageTemplate[] }>('/api/salon/packages/templates'),
        apiClient<{ success: boolean; activePackages: SalonActiveClientPackage[] }>('/api/salon/packages/active'),
        apiClient<{ services: SalonService[] }>('/api/salon/services'),
        apiClient<{ success: boolean; coupons: SalonCoupon[]; stats?: SalonCouponStats }>(
          `/api/salon/coupons${couponQuery.toString() ? `?${couponQuery.toString()}` : ''}`
        ),
      ]);

      if (sumRes.status === 'fulfilled' && sumRes.value?.summary) setSummary(sumRes.value.summary);
      if (memRes.status === 'fulfilled' && memRes.value?.members) setMembers(memRes.value.members);
      if (allMemRes.status === 'fulfilled' && allMemRes.value?.members) {
        setAllClientsForEnroll(allMemRes.value.members);
      } else if (memRes.status === 'fulfilled' && memRes.value?.members) {
        setAllClientsForEnroll(memRes.value.members);
      }
      if (templRes.status === 'fulfilled' && templRes.value?.templates) setTemplates(templRes.value.templates);
      if (activeRes.status === 'fulfilled' && activeRes.value?.activePackages) {
        setActivePackages(activeRes.value.activePackages);
        setNowRefMs(Date.now());
      }
      if (svcRes.status === 'fulfilled' && svcRes.value?.services) {
        setServiceOptions(svcRes.value.services);
        setTemplateForm(prev => ({
          ...prev,
          serviceName: prev.serviceName || svcRes.value.services[0]?.name || ''
        }));
      }
      if (couponRes.status === 'fulfilled' && couponRes.value?.coupons) {
        setCoupons(couponRes.value.coupons);
        if (couponRes.value.stats) setCouponStats(couponRes.value.stats);
      }
    } catch (err) {
      console.warn('Could not load loyalty data:', err);
    } finally {
      hasInitialLoadedRef.current = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchLoyaltyData();
    }, 0);
    const onSalonUpdate = () => {
      void fetchLoyaltyData();
    };
    window.addEventListener('salon-data-updated', onSalonUpdate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('salon-data-updated', onSalonUpdate);
    };
  }, [fetchLoyaltyData]);

  useEffect(() => {
    if (!hasInitialLoadedRef.current) return;
    if (activeTab === 'members') {
      void fetchMembersOnly(selectedTier, debouncedSearchQuery);
    }
  }, [activeTab, selectedTier, debouncedSearchQuery, fetchMembersOnly]);

  useEffect(() => {
    if (!hasInitialLoadedRef.current) return;
    if (activeTab === 'coupons') {
      void fetchCouponsOnly(selectedCouponStatus, selectedCouponScope, debouncedSearchQuery);
    }
  }, [activeTab, selectedCouponStatus, selectedCouponScope, debouncedSearchQuery, fetchCouponsOnly]);

  // Handle Points Adjustment
  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    const numericPts = Math.round(Number(pointsAmount));
    if (!Number.isFinite(numericPts) || numericPts <= 0) {
      showNotice('Enter a valid positive points amount.', 'error');
      return;
    }
    if (pointsAction === 'debit' && numericPts > (selectedClient.loyaltyPoints || 0)) {
      showNotice(
        `Cannot redeem ${numericPts} pts — ${selectedClient.name} only has ${selectedClient.loyaltyPoints || 0} pts available.`,
        'error'
      );
      return;
    }
    try {
      setSubmitting(true);
      await apiClient('/api/salon/loyalty/adjust-points', {
        method: 'POST',
        body: JSON.stringify({
          clientId: selectedClient._id,
          points: numericPts,
          type: pointsAction,
          reason: pointsReason.trim() || 'Manual adjustment'
        })
      });
      showNotice(
        `${pointsAction === 'credit' ? 'Credited' : 'Redeemed'} ${numericPts} points for ${selectedClient.name}`,
        'success'
      );
      setIsAdjustPointsModalOpen(false);
      setSelectedClient(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not adjust points', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Tier Upgrade
  const handleUpdateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    try {
      setSubmitting(true);
      await apiClient('/api/salon/loyalty/update-tier', {
        method: 'POST',
        body: JSON.stringify({
          clientId: selectedClient._id,
          membershipTier: newTier
        })
      });
      showNotice(`Updated ${selectedClient.name} to ${newTier} tier`, 'success');
      setIsTierModalOpen(false);
      setSelectedClient(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not update tier', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Create / Update Package Template
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateForm.name.trim()) {
      showNotice('Package name is required.', 'error');
      return;
    }
    const safePrice = Math.max(0, Number(templateForm.price) || 0);
    if (safePrice <= 0) {
      showNotice('Package offer price must be greater than ₹0.', 'error');
      return;
    }
    const safeSessions = Math.max(1, Math.round(Number(templateForm.sessionsCount) || 1));
    const safeValidity = Math.max(1, Math.round(Number(templateForm.validityDays) || 30));
    const safeOriginal = Math.max(safePrice, Number(templateForm.originalValue) || safePrice);
    try {
      setSubmitting(true);
      const bodyPayload = {
        ...templateForm,
        name: templateForm.name.trim(),
        price: safePrice,
        sessionsCount: safeSessions,
        validityDays: safeValidity,
        originalValue: safeOriginal,
        savingsAmount: Math.max(0, safeOriginal - safePrice),
        servicesIncluded: [{ serviceName: templateForm.serviceName || serviceOptions[0]?.name || 'Treatment Session', quantity: safeSessions }]
      };
      if (editingTemplate) {
        await apiClient(`/api/salon/packages/templates/${editingTemplate._id}`, {
          method: 'PUT',
          body: JSON.stringify(bodyPayload)
        });
        showNotice(`Updated package pass "${templateForm.name}"`, 'success');
      } else {
        await apiClient('/api/salon/packages/templates', {
          method: 'POST',
          body: JSON.stringify(bodyPayload)
        });
        showNotice(`Created package pass "${templateForm.name}"`, 'success');
      }
      setIsCreateTemplateModalOpen(false);
      setEditingTemplate(null);
      setTemplateForm({
        name: '',
        category: 'Hair Therapy',
        description: '',
        sessionsCount: 3,
        validityDays: 90,
        price: 3500,
        originalValue: 4500,
        badgeText: 'Popular Pass',
        serviceName: serviceOptions[0]?.name || ''
      });
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Failed to save template', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Redeem Session (via confirm dialog)
  const handleRedeemSession = (
    clientId: string,
    packageId: string,
    clientName: string,
    anchorEl?: HTMLElement | null
  ) => {
    setConfirmAction({
      kind: 'redeem',
      clientId,
      packageId,
      clientName,
      anchorEl: anchorEl ?? null,
    });
  };

  // Handle Delete Template (via confirm dialog)
  const handleDeleteTemplate = (
    templateId: string,
    templateName?: string,
    anchorEl?: HTMLElement | null
  ) => {
    setConfirmAction({
      kind: 'delete-template',
      templateId,
      templateName,
      anchorEl: anchorEl ?? null,
    });
  };

  const handleExecuteConfirmAction = async () => {
    if (!confirmAction) return;
    setIsConfirmPending(true);
    try {
      if (confirmAction.kind === 'redeem' && confirmAction.clientId && confirmAction.packageId) {
        await apiClient('/api/salon/packages/redeem', {
          method: 'POST',
          body: JSON.stringify({ clientId: confirmAction.clientId, packageId: confirmAction.packageId })
        });
        showNotice(`Redeemed 1 package session for ${confirmAction.clientName || 'client'}`, 'success');
      } else if (confirmAction.kind === 'delete-template' && confirmAction.templateId) {
        await apiClient(`/api/salon/packages/templates/${confirmAction.templateId}`, {
          method: 'DELETE'
        });
        if (editingTemplate?._id === confirmAction.templateId) {
          setIsCreateTemplateModalOpen(false);
          setEditingTemplate(null);
        }
        showNotice(`Deleted package template${confirmAction.templateName ? ` "${confirmAction.templateName}"` : ''}`, 'info');
      } else if (confirmAction.kind === 'delete-coupon' && confirmAction.couponId) {
        await apiClient(`/api/salon/coupons/${confirmAction.couponId}`, {
          method: 'DELETE',
        });
        if (editingCoupon?._id === confirmAction.couponId) {
          setIsCouponModalOpen(false);
          setEditingCoupon(null);
        }
        showNotice(`Deleted coupon${confirmAction.couponCode ? ` ${confirmAction.couponCode}` : ''}`, 'info');
      }
      setConfirmAction(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setIsConfirmPending(false);
    }
  };

  // Coupon CRUD handlers
  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = couponForm.code.trim().toUpperCase().replace(/\s+/g, '');
    if (cleanCode.length < 3) {
      showNotice('Coupon code must be at least 3 characters.', 'error');
      return;
    }
    if (couponForm.value <= 0) {
      showNotice('Discount value must be greater than zero.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const payload = { ...couponForm, code: cleanCode };
      if (editingCoupon) {
        await apiClient(`/api/salon/coupons/${editingCoupon._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showNotice(`Updated coupon ${cleanCode}`, 'success');
      } else {
        await apiClient('/api/salon/coupons', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showNotice(`Created coupon ${cleanCode}`, 'success');
      }
      setIsCouponModalOpen(false);
      setEditingCoupon(null);
      setCouponForm(INITIAL_COUPON_FORM);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not save coupon', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCouponTogglesRef = useRef<
    Map<string, { nextActive: boolean; prevActive: boolean; timer: number; code: string }>
  >(new Map());

  useEffect(() => {
    const pendingMap = pendingCouponTogglesRef.current;
    return () => {
      pendingMap.forEach((entry, couponId) => {
        window.clearTimeout(entry.timer);
        void apiClient(`/api/salon/coupons/${couponId}`, {
          method: 'PUT',
          keepalive: true,
          body: JSON.stringify({ active: entry.nextActive }),
        }).catch(() => {});
      });
      pendingMap.clear();
    };
  }, []);

  const handleToggleActiveCoupon = (coupon: SalonCoupon) => {
    const nextActive = !coupon.active;
    const existing = pendingCouponTogglesRef.current.get(coupon._id);
    const originalActive = existing ? existing.prevActive : coupon.active;
    if (existing) {
      window.clearTimeout(existing.timer);
    }

    // Optimistic state update + immediate user toast
    setCoupons((prev) =>
      prev.map((c) =>
        c._id === coupon._id
          ? {
              ...c,
              active: nextActive,
              lifecycleStatus: nextActive ? 'active' : 'inactive',
            }
          : c
      )
    );
    showNotice(`${coupon.code} ${nextActive ? 'activated' : 'paused'}`, 'success');

    const timer = window.setTimeout(async () => {
      pendingCouponTogglesRef.current.delete(coupon._id);
      try {
        await apiClient(`/api/salon/coupons/${coupon._id}`, {
          method: 'PUT',
          body: JSON.stringify({ active: nextActive }),
        });
        void fetchCouponsOnly(
          latestFilterRef.current.selectedCouponStatus,
          latestFilterRef.current.selectedCouponScope,
          latestFilterRef.current.debouncedSearchQuery
        );
      } catch (err: unknown) {
        setCoupons((prev) =>
          prev.map((c) => (c._id === coupon._id ? { ...c, active: originalActive } : c))
        );
        showNotice(err instanceof Error ? err.message : 'Could not update coupon status', 'error');
      }
    }, 380);

    pendingCouponTogglesRef.current.set(coupon._id, {
      nextActive,
      prevActive: originalActive,
      timer,
      code: coupon.code,
    });
  };

  const handleDeleteCoupon = (coupon: SalonCoupon, anchorEl?: HTMLElement | null) => {
    setConfirmAction({
      kind: 'delete-coupon',
      couponId: coupon._id,
      couponCode: coupon.code,
      anchorEl: anchorEl ?? null,
    });
  };

  const handleToggleCreateCoupon = () => {
    const next = !(isCouponModalOpen && !editingCoupon);
    closeAllLoyaltyInspectors();
    if (next) {
      setCouponForm(INITIAL_COUPON_FORM);
    }
    setIsCouponModalOpen(next);
  };

  const handleOpenEditCoupon = (coupon: SalonCoupon) => {
    closeAllLoyaltyInspectors();
    setEditingCoupon(coupon);
    setCouponForm({
      code: coupon.code,
      title: coupon.title || '',
      description: coupon.description || '',
      type: coupon.type || 'percentage',
      value: coupon.value || 10,
      maxDiscountAmount: coupon.maxDiscountAmount || 0,
      minSubtotal: coupon.minSubtotal || 0,
      applicableTo: coupon.applicableTo || 'all',
      validFrom: coupon.validFrom || '',
      validUntil: coupon.validUntil || '',
      perUserLimit: coupon.perUserLimit ?? 1,
      totalMaxUses: coupon.totalMaxUses ?? 0,
      active: coupon.active !== false,
    });
    setIsCouponModalOpen(true);
  };

  const handleApplySellCoupon = async () => {
    const code = sellCouponInput.trim().toUpperCase();
    setSellCouponError(null);
    if (!code) {
      setSellCouponError('Enter a coupon code.');
      return;
    }
    const selectedTmpl = templates.find(t => t._id === sellForm.templateId);
    if (!selectedTmpl) {
      setSellCouponError('Select a package template first.');
      return;
    }
    const selectedMember = (allClientsForEnroll.length > 0 ? allClientsForEnroll : members).find(
      m => m._id === sellForm.clientId
    );
    setIsValidatingSellCoupon(true);
    try {
      const res = await apiClient<{
        success: boolean;
        coupon?: {
          code: string;
          discountType: 'fixed' | 'percentage';
          value: number;
          discountAmount: number;
        };
      }>('/api/salon/invoices/validate-coupon', {
        method: 'POST',
        body: JSON.stringify({
          code,
          subtotal: selectedTmpl.price,
          clientId: sellForm.clientId || undefined,
          clientPhone: selectedMember?.phone || undefined,
          itemTypes: ['package'],
        }),
      });
      if (res?.success && res.coupon) {
        setAppliedSellCoupon(res.coupon);
        setSellCouponInput('');
        setSellCouponError(null);
      }
    } catch (err: unknown) {
      setAppliedSellCoupon(null);
      setSellCouponError(err instanceof Error ? err.message : `Coupon "${code}" is invalid`);
    } finally {
      setIsValidatingSellCoupon(false);
    }
  };

  // Handle Sell Package
  const handleSellPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellForm.clientId || !sellForm.templateId) {
      showNotice('Select both a client and a package template.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const res = await apiClient<{ success: boolean; invoice?: { invoiceId?: string; invoiceNumber?: string } }>('/api/salon/packages/sell', {
        method: 'POST',
        body: JSON.stringify({
          ...sellForm,
          ...(appliedSellCoupon ? { couponCode: appliedSellCoupon.code } : {}),
        })
      });
      const invId = res?.invoice?.invoiceId || res?.invoice?.invoiceNumber;
      const invSuffix = invId ? ` · Invoice ${invId}` : '';
      showNotice(`Assigned package pass and recorded revenue${invSuffix}`, 'success');
      setIsSellPackageModalOpen(false);
      setSellForm({ clientId: '', templateId: '', paymentMethod: 'UPI' });
      setAppliedSellCoupon(null);
      setSellCouponInput('');
      setSellCouponError(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not assign package', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const closeAllLoyaltyInspectors = () => {
    setIsAdjustPointsModalOpen(false);
    setIsTierModalOpen(false);
    setIsCreateTemplateModalOpen(false);
    setEditingTemplate(null);
    setIsSellPackageModalOpen(false);
    setIsCouponModalOpen(false);
    setEditingCoupon(null);
    setAppliedSellCoupon(null);
    setSellCouponInput('');
    setSellCouponError(null);
  };

  const handleOpenSellPackageForTemplate = (templateId: string) => {
    closeAllLoyaltyInspectors();
    if (onNavigateToPOS) {
      try {
        window.sessionStorage.setItem('tharo_salon_pos_preselect_package', templateId);
      } catch {}
      onNavigateToPOS();
      return;
    }
    setSellForm({ clientId: '', templateId, paymentMethod: 'UPI' });
    setIsSellPackageModalOpen(true);
  };

  const handleToggleAdjustPoints = (client: SalonClient) => {
    if (isAdjustPointsModalOpen && selectedClient?._id === client._id) {
      closeAllLoyaltyInspectors();
      return;
    }
    closeAllLoyaltyInspectors();
    setSelectedClient(client);
    setPointsAmount(100);
    setPointsAction('credit');
    setIsAdjustPointsModalOpen(true);
  };

  const handleToggleTier = (client: SalonClient) => {
    if (isTierModalOpen && selectedClient?._id === client._id) {
      closeAllLoyaltyInspectors();
      return;
    }
    closeAllLoyaltyInspectors();
    setSelectedClient(client);
    setNewTier(client.membershipTier || 'Gold');
    setIsTierModalOpen(true);
  };

  const handleToggleSellPackage = () => {
    if (onNavigateToPOS) {
      closeAllLoyaltyInspectors();
      try {
        window.sessionStorage.setItem('tharo_salon_pos_preselect_package', '__packages_tab__');
      } catch {}
      onNavigateToPOS();
      return;
    }
    const next = !isSellPackageModalOpen;
    closeAllLoyaltyInspectors();
    if (next) {
      setSellForm({ clientId: '', templateId: '', paymentMethod: 'UPI' });
    }
    setIsSellPackageModalOpen(next);
  };

  const handleToggleCreateTemplate = () => {
    const next = !(isCreateTemplateModalOpen && !editingTemplate);
    closeAllLoyaltyInspectors();
    if (next) {
      setTemplateForm({
        name: '',
        category: 'Hair Therapy',
        description: '',
        sessionsCount: 3,
        validityDays: 90,
        price: 3500,
        originalValue: 4500,
        badgeText: 'Popular Pass',
        serviceName: serviceOptions[0]?.name || ''
      });
    }
    setIsCreateTemplateModalOpen(next);
  };

  const handleOpenEditTemplate = (tmpl: SalonPackageTemplate) => {
    closeAllLoyaltyInspectors();
    setEditingTemplate(tmpl);
    setTemplateForm({
      name: tmpl.name,
      category: tmpl.category || 'Hair Therapy',
      description: tmpl.description || '',
      sessionsCount: tmpl.sessionsCount || 3,
      validityDays: tmpl.validityDays || 90,
      price: tmpl.price,
      originalValue: (tmpl.price || 0) + (tmpl.savingsAmount || 0),
      badgeText: tmpl.badgeText || 'Popular Pass',
      serviceName: tmpl.servicesIncluded?.[0]?.serviceName || serviceOptions[0]?.name || ''
    });
    setIsCreateTemplateModalOpen(true);
  };

  const loyaltyPanelKey = isAdjustPointsModalOpen && selectedClient
    ? `loyalty-points-${selectedClient._id}`
    : isTierModalOpen && selectedClient
    ? `loyalty-tier-${selectedClient._id}`
    : isCreateTemplateModalOpen
    ? `loyalty-template-${editingTemplate?._id || 'new'}`
    : isSellPackageModalOpen
    ? 'loyalty-sell-package'
    : isCouponModalOpen
    ? `loyalty-coupon-${editingCoupon?._id || 'new'}`
    : null;

  const isTemplatesNoFilters = activeTab === 'templates' && templatesViewMode !== 'atlas';
  const isLoyaltyInspectorOpen = Boolean(loyaltyPanelKey);
  const [highlightedLoyaltyId, triggerLoyaltyPulse] = useSalonAtlasReturnPulse();
  const loyaltyCanvasRef = useRef<HTMLDivElement>(null);
  const activeLoyaltyViewMode =
    activeTab === 'members'
      ? membersViewMode
      : activeTab === 'templates'
      ? templatesViewMode
      : activeTab === 'coupons'
      ? couponsViewMode
      : passesViewMode;
  const setActiveLoyaltyViewMode = useCallback(
    (nextMode: SalonViewMode) => {
      if (activeTab === 'members') setMembersViewMode(nextMode);
      else if (activeTab === 'templates') setTemplatesViewMode(nextMode);
      else if (activeTab === 'coupons') setCouponsViewMode(nextMode);
      else setPassesViewMode(nextMode);
    },
    [activeTab]
  );
  useSalonGridZoomGesture({
    containerRef: loyaltyCanvasRef,
    isGrid: activeLoyaltyViewMode === 'grid',
    isAtlas: activeLoyaltyViewMode === 'atlas',
    onZoomOut: () => setActiveLoyaltyViewMode('atlas'),
    onZoomIn: () => setActiveLoyaltyViewMode('grid'),
  });
  const activeLoyaltyFilterCount =
    activeTab === 'members'
      ? (selectedTier !== 'all' ? 1 : 0)
      : activeTab === 'active_packages'
      ? (selectedPassStatus !== 'all' ? 1 : 0)
      : activeTab === 'coupons'
      ? (selectedCouponStatus !== 'all' ? 1 : 0) + (selectedCouponScope !== 'all_scopes' ? 1 : 0)
      : 0;
  const filterController = useSalonFilterController(
    LOYALTY_LEFT_RAIL_STORAGE_KEY,
    true,
    isLoyaltyInspectorOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: activeLoyaltyViewMode,
    isFilterRailDocked: !isTemplatesNoFilters && filterController.isInlineDocked,
    isRightInspectorOpen: isLoyaltyInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: activeTab === 'templates' ? 178 : activeTab === 'coupons' ? 162 : 136,
    mobileCardHeight: 110,
    maxGridCols: 4,
    containerRef: loyaltyCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    layoutKey: activeTab,
  });
  useSalonAnchorPage({
    items: members,
    getItemId: (c) => `member-${c._id}`,
    activeId: highlightedLoyaltyId?.startsWith('member-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: activeTab === 'members' && membersViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredTemplates,
    getItemId: (t) => `tpl-${t._id}`,
    activeId: highlightedLoyaltyId?.startsWith('tpl-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage: templatesPage,
    onPageChange: setTemplatesPage,
    isActive: activeTab === 'templates' && templatesViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredActivePackages,
    getItemId: (_, idx) => `pass-${idx}`,
    activeId: highlightedLoyaltyId?.startsWith('pass-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage: passesPage,
    onPageChange: setPassesPage,
    isActive: activeTab === 'active_packages' && passesViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: coupons,
    getItemId: (c) => `coupon-${c._id}`,
    activeId: highlightedLoyaltyId?.startsWith('coupon-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage: couponsPage,
    onPageChange: setCouponsPage,
    isActive: activeTab === 'coupons' && couponsViewMode !== 'atlas',
  });

  const { pagedItems: paginatedMembers } = useMemo(
    () => paginateSalonItems(members, currentPage, dynamicPageSize),
    [members, currentPage, dynamicPageSize]
  );

  const { pagedItems: paginatedTemplates } = useMemo(
    () => paginateSalonItems(filteredTemplates, templatesPage, dynamicPageSize),
    [filteredTemplates, templatesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedActivePackages } = useMemo(
    () => paginateSalonItems(filteredActivePackages, passesPage, dynamicPageSize),
    [filteredActivePackages, passesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedCoupons } = useMemo(
    () => paginateSalonItems(coupons, couponsPage, dynamicPageSize),
    [coupons, couponsPage, dynamicPageSize]
  );

  const handleCloseLoyaltyDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetLoyaltyFilters = () => {
    handleTierChange('all');
    handlePassStatusChange('all');
    setSelectedCouponStatus('all');
    setSelectedCouponScope('all_scopes');
    handleSearchChange('');
  };

  const loyaltyPulse = useMemo(() => {
    let urgent7d = 0;
    let soon15d = 0;
    let healthyPasses = 0;
    let expiredCount = 0;
    let exhaustedCount = 0;
    let totalSessions = 0;
    let remainingSessions = 0;
    const enrollCounts = new Map<string, number>();

    activePackages.forEach((p) => {
      const key = (p.packageName || '').toLowerCase();
      enrollCounts.set(key, (enrollCounts.get(key) || 0) + 1);
      totalSessions += Number(p.totalSessions || 0);
      remainingSessions += Math.max(0, Number(p.remainingSessions || 0));
      const expired = isPassExpired(p);
      const exhausted = (p.remainingSessions || 0) <= 0;
      if (exhausted) {
        exhaustedCount += 1;
      } else if (expired) {
        expiredCount += 1;
      } else if (p.expiryDate) {
        const daysLeft = Math.ceil((new Date(p.expiryDate).getTime() - nowRefMs) / 86400000);
        if (daysLeft <= 7) urgent7d += 1;
        else if (daysLeft <= 15) soon15d += 1;
        else healthyPasses += 1;
      } else {
        healthyPasses += 1;
      }
    });

    const expiringSoon = urgent7d + soon15d;
    const renewalQueue = expiredCount + exhaustedCount;
    const redemptionPct =
      totalSessions > 0 ? Math.round(((totalSessions - remainingSessions) / totalSessions) * 100) : 0;

    let zeroEnrollTemplates = 0;
    let topTemplateName = templates[0]?.name || 'None yet';
    let topTemplateCount = -1;
    let discountSum = 0;
    let discountCount = 0;
    templates.forEach((t) => {
      const c = enrollCounts.get(t.name.toLowerCase()) || 0;
      if (c === 0) zeroEnrollTemplates += 1;
      if (c > topTemplateCount) {
        topTemplateCount = c;
        topTemplateName = t.name;
      }
      if (t.originalValue > 0) {
        discountSum += Math.max(0, Math.round(((t.originalValue - t.price) / t.originalValue) * 100));
        discountCount += 1;
      }
    });

    const avgDiscountPct = discountCount > 0 ? Math.round(discountSum / discountCount) : 0;
    const paidTiers = summary.tierCounts.Platinum + summary.tierCounts.Gold + summary.tierCounts.Silver;

    return {
      urgent7d,
      soon15d,
      healthyPasses,
      expiringSoon,
      expiredCount,
      exhaustedCount,
      renewalQueue,
      totalSessions,
      remainingSessions,
      redemptionPct,
      zeroEnrollTemplates,
      topTemplateName,
      avgDiscountPct,
      paidTiers,
    };
  }, [activePackages, templates, summary.tierCounts, isPassExpired, nowRefMs]);

  return (
    <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden @container animate-in fade-in duration-200">
      {/* ── Context-Aware Loyalty Bento KPI Strip (Adapts to Templates vs Members/Passes) ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        {activeTab === 'templates' ? (
          <>
            <SalonKpiCard
              label="Active Package Catalog"
              value={templates.length}
              tone={loyaltyPulse.zeroEnrollTemplates > 0 ? 'amber' : 'pink'}
              badge={
                loyaltyPulse.zeroEnrollTemplates > 0
                  ? `${loyaltyPulse.zeroEnrollTemplates} zero-sold`
                  : 'All selling'
              }
              subtext={`Top: ${loyaltyPulse.topTemplateName}`}
              tooltip={`Templates active: ${templates.length} · Zero enrollments so far: ${loyaltyPulse.zeroEnrollTemplates} · Top enrolled: ${loyaltyPulse.topTemplateName}`}
              bottomVisual={
                <MicroProportionalTrack
                  segments={[
                    {
                      pct: templates.length > 0 ? ((templates.length - loyaltyPulse.zeroEnrollTemplates) / templates.length) * 100 : 100,
                      tone: 'pink',
                      label: 'Enrolled',
                    },
                    {
                      pct: templates.length > 0 ? (loyaltyPulse.zeroEnrollTemplates / templates.length) * 100 : 0,
                      tone: 'slate',
                      label: 'Zero Sold',
                    },
                  ]}
                />
              }
            />
            <SalonKpiCard
              label="Avg Bundle Discount"
              value={`${loyaltyPulse.avgDiscountPct}%`}
              tone="purple"
              badge="Menu Savings"
              subtext="Avg savings vs à-la-carte value"
              tooltip={`Average built-in package discount across ${templates.length} catalog templates is ${loyaltyPulse.avgDiscountPct}%`}
              microVisual={<MicroGradientRing pct={loyaltyPulse.avgDiscountPct} tone="purple" />}
            />
            <SalonKpiCard
              label="Sessions in Circulation"
              value={loyaltyPulse.remainingSessions}
              tone="pink"
              badge={`${summary.activePackagesCount} passes`}
              subtext={`${loyaltyPulse.redemptionPct}% redeemed of ${loyaltyPulse.totalSessions} total`}
              tooltip={`Unused prepaid sessions outstanding: ${loyaltyPulse.remainingSessions} of ${loyaltyPulse.totalSessions} total enrolled sessions`}
              microVisual={
                <MicroStepDots
                  filled={Math.max(1, Math.round((loyaltyPulse.redemptionPct / 100) * 5))}
                  total={5}
                  tone="pink"
                />
              }
              onClick={() => setActiveTab('active_packages')}
            />
            <SalonKpiCard
              label="Deferred Liability"
              value={`₹${summary.totalWalletBalance.toLocaleString('en-IN')}`}
              tone="blue"
              badge={`${summary.totalPointsOutstanding.toLocaleString('en-IN')} pts`}
              subtext="Stored wallet & loyalty points"
              tooltip={`Client wallet balances: ₹${summary.totalWalletBalance.toLocaleString('en-IN')} · Points outstanding: ${summary.totalPointsOutstanding.toLocaleString('en-IN')}`}
              microVisual={
                <MicroSmoothSparkline
                  tone="blue"
                  values={[
                    Math.max(10, Math.round(summary.totalWalletBalance * 0.45)),
                    Math.max(12, Math.round(summary.totalWalletBalance * 0.65)),
                    Math.max(15, Math.round(summary.totalWalletBalance * 0.85)),
                    Math.max(20, summary.totalWalletBalance)
                  ]}
                />
              }
              onClick={() => {
                setActiveTab('members');
                handleTierChange('all');
              }}
            />
          </>
        ) : (
          <>
            <SalonKpiCard
              label="Expiring Passes (≤15d)"
              value={loyaltyPulse.expiringSoon}
              tone={loyaltyPulse.urgent7d > 0 ? 'coral' : loyaltyPulse.expiringSoon > 0 ? 'amber' : 'pink'}
              badge={
                loyaltyPulse.urgent7d > 0
                  ? `${loyaltyPulse.urgent7d} ≤7d urgent`
                  : `${summary.activePackagesCount} active`
              }
              subtext={`${loyaltyPulse.remainingSessions} unused sessions · Tap to audit`}
              tooltip={`Urgent (≤7d): ${loyaltyPulse.urgent7d} · Soon (8–15d): ${loyaltyPulse.soon15d} · Healthy: ${loyaltyPulse.healthyPasses}`}
              microVisual={
                <MicroStepDots
                  filled={Math.min(5, Math.max(1, loyaltyPulse.expiringSoon || 1))}
                  total={5}
                  tone={loyaltyPulse.urgent7d > 0 ? 'coral' : 'amber'}
                />
              }
              onClick={() => {
                setActiveTab('active_packages');
                handlePassStatusChange('active');
              }}
              isActive={activeTab === 'active_packages' && selectedPassStatus === 'active'}
            />
            <SalonKpiCard
              label="Deferred Wallet & Pts"
              value={`₹${summary.totalWalletBalance.toLocaleString('en-IN')}`}
              tone="purple"
              badge={`${summary.totalPointsOutstanding.toLocaleString('en-IN')} pts`}
              subtext="Pre-deposited credits & loyalty pool"
              tooltip={`Store credit wallet liability: ₹${summary.totalWalletBalance.toLocaleString('en-IN')} · Outstanding redeemable points: ${summary.totalPointsOutstanding.toLocaleString('en-IN')}`}
              bottomVisual={
                <MicroProportionalTrack
                  segments={[
                    { pct: 68, tone: 'pink', label: 'Wallet Credit' },
                    { pct: 32, tone: 'purple', label: 'Points Pool' },
                  ]}
                />
              }
              onClick={() => {
                setActiveTab('members');
                handleTierChange('all');
              }}
            />
            <SalonKpiCard
              label="Renewal Queue"
              value={loyaltyPulse.renewalQueue}
              tone={loyaltyPulse.renewalQueue > 0 ? 'pink' : 'teal'}
              badge={`${loyaltyPulse.redemptionPct}% redeemed`}
              subtext={`${loyaltyPulse.expiredCount} expired · ${loyaltyPulse.exhaustedCount} exhausted`}
              tooltip={`Ready for renewal outreach: ${loyaltyPulse.expiredCount} expired + ${loyaltyPulse.exhaustedCount} exhausted passes`}
              microVisual={<MicroGradientRing pct={loyaltyPulse.redemptionPct} tone="pink" />}
              onClick={() => {
                setActiveTab('active_packages');
                handlePassStatusChange(selectedPassStatus === 'exhausted' ? 'all' : 'exhausted');
              }}
              isActive={activeTab === 'active_packages' && selectedPassStatus === 'exhausted'}
            />
            <SalonKpiCard
              label="Membership Pyramid"
              value={loyaltyPulse.paidTiers}
              tone="purple"
              badge={`${summary.tierCounts.Platinum} Platinum`}
              subtext={`${summary.tierCounts.Gold} Gold · ${summary.tierCounts.Silver} Silver`}
              tooltip={`Platinum: ${summary.tierCounts.Platinum} · Gold: ${summary.tierCounts.Gold} · Silver: ${summary.tierCounts.Silver}`}
              microVisual={
                <MicroCapsuleBars
                  tone="purple"
                  labels={['Platinum', 'Gold', 'Silver']}
                  values={[
                    Math.max(1, summary.tierCounts.Platinum),
                    Math.max(1, summary.tierCounts.Gold),
                    Math.max(1, summary.tierCounts.Silver)
                  ]}
                />
              }
              onClick={() => {
                setActiveTab('members');
                handleTierChange(selectedTier === 'Platinum' ? 'all' : 'Platinum');
              }}
              isActive={activeTab === 'members' && selectedTier === 'Platinum'}
            />
          </>
        )}
      </SalonKpiStrip>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + LOYALTY WORKSPACE ── */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={!isTemplatesNoFilters && filterController.isDockedOpen}
            isOverlayOpen={!isTemplatesNoFilters && filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Loyalty Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeLoyaltyFilterCount > 0 || searchQuery.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetLoyaltyFilters}
                            className="tahoe-touch-target relative text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        {filterController.mode !== 'overlay' && (
                          <button
                            type="button"
                            onClick={handleCloseLoyaltyDrawer}
                            title="Close Filters Sidebar"
                            aria-label="Close Filters Sidebar"
                            className="tahoe-touch-target relative w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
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
                      layoutId={
                        activeTab === 'members'
                          ? 'salon-loyalty-members-atlas'
                          : activeTab === 'templates'
                          ? 'salon-loyalty-templates-atlas'
                          : activeTab === 'coupons'
                          ? 'salon-loyalty-coupons-atlas'
                          : 'salon-loyalty-passes-atlas'
                      }
                      domainLabel={
                        activeTab === 'members'
                          ? 'Tier'
                          : activeTab === 'templates'
                          ? 'Category'
                          : activeTab === 'coupons'
                          ? 'Applies To'
                          : 'Status'
                      }
                      hasDateValues={activeTab !== 'templates'}
                      isVisible={activeLoyaltyViewMode === 'atlas'}
                    />

                    {activeTab === 'members' && (
                      <SalonFilterDisclosureSection
                        title="Membership Tier"
                        summary={!openFilterSections.tier && selectedTier !== 'all' ? selectedTier : undefined}
                        isOpen={openFilterSections.tier}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, tier: !prev.tier }))}
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all', label: 'All Tiers', count: summary.totalClients },
                            { value: 'Platinum', label: 'Platinum', count: summary.tierCounts.Platinum },
                            { value: 'Gold', label: 'Gold', count: summary.tierCounts.Gold },
                            { value: 'Silver', label: 'Silver', count: summary.tierCounts.Silver },
                            { value: 'None', label: 'None', count: summary.tierCounts.None },
                          ].map(item => {
                            const active = selectedTier === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => handleTierChange(item.value)}
                                className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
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
                    )}

                    {activeTab === 'active_packages' && (
                      <SalonFilterDisclosureSection
                        title="Pass Status"
                        summary={
                          !openFilterSections.passStatus && selectedPassStatus !== 'all'
                            ? selectedPassStatus === 'active'
                              ? 'Active'
                              : selectedPassStatus === 'expired'
                              ? 'Expired'
                              : 'Exhausted'
                            : undefined
                        }
                        isOpen={openFilterSections.passStatus}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, passStatus: !prev.passStatus }))}
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all' as const, label: 'All Passes', count: activePackages.length },
                            {
                              value: 'active' as const,
                              label: 'Active Passes',
                              count: activePackages.filter(
                                p => p.remainingSessions > 0 && !isPassExpired(p)
                              ).length
                            },
                            {
                              value: 'expired' as const,
                              label: 'Expired Passes',
                              count: activePackages.filter(
                                p => p.remainingSessions > 0 && isPassExpired(p)
                              ).length
                            },
                            { value: 'exhausted' as const, label: 'Exhausted', count: activePackages.filter(p => p.remainingSessions <= 0).length },
                          ].map(item => {
                            const active = selectedPassStatus === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => handlePassStatusChange(item.value)}
                                className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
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
                    )}

                    {activeTab === 'coupons' && (
                      <>
                        <SalonFilterDisclosureSection
                          title="Coupon Status"
                          summary={!openFilterSections.couponStatus && selectedCouponStatus !== 'all' ? selectedCouponStatus : undefined}
                          isOpen={openFilterSections.couponStatus}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, couponStatus: !prev.couponStatus }))}
                        >
                          <div className="space-y-0.5">
                            {[
                              { value: 'all' as const, label: 'All Coupons', count: couponStats.total },
                              { value: 'active' as const, label: 'Active Now', count: couponStats.active },
                              { value: 'scheduled' as const, label: 'Scheduled', count: couponStats.scheduled },
                              { value: 'expired' as const, label: 'Expired', count: couponStats.expired },
                              { value: 'exhausted' as const, label: 'Limit Reached', count: couponStats.exhausted },
                              { value: 'inactive' as const, label: 'Paused', count: couponStats.inactive },
                            ].map(item => {
                              const active = selectedCouponStatus === item.value;
                              return (
                                <button
                                  key={item.value}
                                  type="button"
                                  onClick={() => {
                                    setSelectedCouponStatus(item.value);
                                    handleResetPageOnFilter();
                                  }}
                                  className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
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
                          title="Applies To"
                          summary={!openFilterSections.couponScope && selectedCouponScope !== 'all_scopes' ? selectedCouponScope : undefined}
                          isOpen={openFilterSections.couponScope}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, couponScope: !prev.couponScope }))}
                        >
                          <div className="space-y-0.5">
                            {[
                              { value: 'all_scopes' as const, label: 'All Scopes' },
                              { value: 'all' as const, label: 'All Bills & Packages' },
                              { value: 'packages' as const, label: 'Packages Only' },
                              { value: 'services' as const, label: 'Services Only' },
                              { value: 'retail' as const, label: 'Retail Products Only' },
                            ].map(item => {
                              const active = selectedCouponScope === item.value;
                              return (
                                <button
                                  key={item.value}
                                  type="button"
                                  onClick={() => {
                                    setSelectedCouponScope(item.value);
                                    handleResetPageOnFilter();
                                  }}
                                  className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                    active
                                      ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                  }`}
                                >
                                  <span className="truncate">{item.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </SalonFilterDisclosureSection>
                      </>
                    )}

                    {isTemplatesNoFilters && (
                      <div className="py-8 px-3 text-center text-xs text-slate-500 dark:text-slate-400 select-none">
                        No filters
                      </div>
                    )}
                  </div>
                </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Responsive Loyalty Toolbar */}
            <SalonToolbarBar compactThreshold={980} className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {(!filterController.isInlineDocked || isTemplatesNoFilters) && (
                  <SalonFiltersToggleButton
                    isOpen={!isTemplatesNoFilters && filterController.isFilterVisible}
                    disabled={isTemplatesNoFilters}
                    compact={filterController.isToolbarCompact}
                    title={isTemplatesNoFilters ? 'No filters available on Templates' : undefined}
                    onClick={() => {
                      if (!isTemplatesNoFilters) filterController.toggleFilters();
                    }}
                    activeCount={activeLoyaltyFilterCount}
                  />
                )}

                <SalonSegmentedControl
                  layoutId="salon-loyalty-tabs"
                  ariaLabel="Loyalty and package views"
                  equalWidth={false}
                  className="w-fit self-start max-w-full shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5 sm:px-3"
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'members', label: 'Members' },
                    { value: 'templates', label: 'Templates' },
                    { value: 'active_packages', label: 'Active Passes' },
                    { value: 'coupons', label: 'Coupons' },
                  ]}
                />

                {(filterController.showToolbarSearch || isTemplatesNoFilters) && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={handleSearchChange}
                    placeholder={
                      activeTab === 'members'
                        ? 'Search member, phone'
                        : activeTab === 'templates'
                        ? 'Search templates'
                        : activeTab === 'coupons'
                        ? 'Search coupon code'
                        : 'Search passes, client'
                    }
                    enableSlashShortcut={false}
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[320px]"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={
                    activeTab === 'members'
                      ? members.length
                      : activeTab === 'templates'
                      ? filteredTemplates.length
                      : activeTab === 'coupons'
                      ? coupons.length
                      : filteredActivePackages.length
                  }
                  currentPage={
                    activeTab === 'members'
                      ? currentPage
                      : activeTab === 'templates'
                      ? templatesPage
                      : activeTab === 'coupons'
                      ? couponsPage
                      : passesPage
                  }
                  pageSize={dynamicPageSize}
                  onPageChange={(next) => {
                    if (activeTab === 'members') setCurrentPage(next);
                    else if (activeTab === 'templates') setTemplatesPage(next);
                    else if (activeTab === 'coupons') setCouponsPage(next);
                    else setPassesPage(next);
                  }}
                  onOpenAtlas={() => setActiveLoyaltyViewMode('atlas')}
                />
                <SalonToolbarOverflowMenu
                  items={[
                    {
                      id: 'sell-package',
                      label: 'Sell Package to Client',
                      title: 'Sell Package to Client',
                      icon: <Gift className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />,
                      onClick: handleToggleSellPackage,
                      isActive: isSellPackageModalOpen,
                    },
                    {
                      id: 'refresh-loyalty',
                      label: 'Refresh Loyalty Data',
                      title: 'Refresh Loyalty Data',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                        />
                      ),
                      onClick: fetchLoyaltyData,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'salon-loyalty-view-mode',
                    ariaLabel: 'Loyalty view layout',
                    value: activeLoyaltyViewMode,
                    onChange: (next) => setActiveLoyaltyViewMode(next as SalonViewMode),
                    options: appendAtlasViewOption([
                      { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ]),
                  }}
                />
                {activeTab === 'coupons' ? (
                  !(isCouponModalOpen && !editingCoupon) && (
                    <SalonToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="New Coupon"
                      mobileLabel="New"
                      compact={filterController.isToolbarCompact}
                      onClick={handleToggleCreateCoupon}
                      isActive={isCouponModalOpen}
                    />
                  )
                ) : (
                  !(isCreateTemplateModalOpen && !editingTemplate) && (
                    <SalonToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="New Package"
                      mobileLabel="New"
                      compact={filterController.isToolbarCompact}
                      onClick={handleToggleCreateTemplate}
                      isActive={isCreateTemplateModalOpen}
                    />
                  )
                )}
              </div>
            </SalonToolbarBar>

      {/* ── TAB 1: MEMBERS & LOYALTY TIERS ── */}
      {activeTab === 'members' && (
        <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
          {/* Members Table / Grid */}
          <div className={`h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl overflow-hidden ${membersViewMode === 'table' || members.length === 0 ? 'salon-tahoe-table-shell' : ''}`}>
            {membersViewMode === 'atlas' && members.length > 0 ? (
              <div ref={loyaltyCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
                <SalonSemanticAtlas
                  layoutId="salon-loyalty-members-atlas"
                  domainLabel="Tier"
                  gridPageSize={dynamicPageSize}
                  items={members.map((client, index) => ({
                    id: client._id,
                    index,
                    title: client.name,
                    subtitle: client.phone,
                    metric: `${(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts`,
                    statusLabel: client.membershipTier === 'None' ? 'Standard' : client.membershipTier,
                    secondaryBadge:
                      client.walletBalance > 0
                        ? `₹${Math.round(client.walletBalance).toLocaleString('en-IN')}`
                        : `${client.totalVisits || 0} visits`,
                    statusTone:
                      client.membershipTier === 'Platinum' || client.membershipTier === 'Gold'
                        ? 'teal'
                        : 'neutral',
                    domainGroup: client.membershipTier === 'None' ? 'Standard' : client.membershipTier,
                    dateValue: client.lastVisit || client.createdAt,
                  }))}
                  onSelectItem={(item, targetPage) => {
                    const target = members[item.index];
                    setCurrentPage(targetPage);
                    setMembersViewMode('grid');
                    triggerLoyaltyPulse(`member-${item.id}`);
                    if (target) handleToggleAdjustPoints(target);
                  }}
                  onFocusGroup={(groupKey) => {
                    handleTierChange(groupKey === 'Standard' ? 'None' : groupKey);
                    setMembersViewMode('grid');
                  }}
                  onExitAtlas={() => setMembersViewMode('grid')}
                />
              </div>
            ) : membersViewMode === 'grid' && members.length > 0 ? (
              <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
                <SalonZoomCanvas modeKey="loyalty-members-grid">
                <div className={`${SALON_STANDARD_GRID_COLS_CLASS} p-2.5 sm:p-3`}>
                {paginatedMembers.map(client => (
                  <div
                    key={`grid_${client._id}`}
                    className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 ${highlightedLoyaltyId === `member-${client._id}` ? 'salon-atlas-target-ring' : ''}`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-900 dark:text-zinc-100 flex flex-wrap items-center gap-1">
                            <span className="whitespace-normal break-words leading-snug">{client.name}</span>
                            {client.segment === 'VIP' && (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded-md bg-amber-50 text-amber-700 dark:bg-white/[0.07] dark:text-zinc-300 border border-amber-200/70 dark:border-white/[0.12] font-semibold shrink-0">
                                VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 shrink-0" />
                            <span>{client.phone}</span>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                            client.membershipTier === 'Platinum'
                              ? 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/[0.12]'
                              : client.membershipTier === 'Gold'
                              ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/[0.12]'
                              : client.membershipTier === 'Silver'
                              ? 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-300 border-slate-200/80 dark:border-white/[0.1]'
                              : 'bg-slate-50 dark:bg-[#181920] text-slate-500 dark:text-zinc-500 border-slate-200 dark:border-white/[0.09]'
                          }`}
                        >
                          <Crown
                            className={`w-2.5 h-2.5 ${
                              client.membershipTier === 'Platinum'
                                ? 'dark:text-purple-300/80'
                                : client.membershipTier === 'Gold'
                                ? 'dark:text-amber-300/80'
                                : ''
                            }`}
                          />
                          <span>{client.membershipTier}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 min-[340px]:grid-cols-3 gap-1.5 p-1.5 rounded-xl salon-tahoe-inset-well text-[10.5px] tabular-nums">
                        <div className="min-w-0">
                          <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block">Points</span>
                          <span className="font-bold text-slate-900 dark:text-zinc-200">
                            {client.loyaltyPoints || 0} <span className="text-[9.5px] font-normal text-slate-400 dark:text-zinc-500">pts</span>
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block">Wallet</span>
                          <span className="font-bold text-slate-900 dark:text-zinc-200">
                            ₹{(client.walletBalance || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="col-span-2 min-[340px]:col-span-1 min-[340px]:text-right min-w-0">
                          <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block">
                            {client.totalVisits || 0} visits
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-zinc-300">
                            ₹{(client.totalSpent || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09] flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleAdjustPoints(client)}
                        className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 flex-1 py-1 px-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[10.5px] transition cursor-pointer"
                      >
                        Adjust Points
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTier(client)}
                        className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[10.5px] transition cursor-pointer"
                      >
                        Tier
                      </button>
                    </div>
                  </div>
                ))}
                </div>
                </SalonZoomCanvas>
              </div>
            ) : (
            <div ref={loyaltyCanvasRef} className="@container flex-1 min-h-0 flex flex-col">
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client Member</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Membership Tier</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Loyalty Points</th>
                    <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Prepaid Wallet</th>
                    <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Visits / Spent</th>
                    <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {members.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Award className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="font-semibold text-xs">No client members match your filter.</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedMembers.map(client => (
                      <tr key={client._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.05] transition">
                        <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                          <div className="font-bold text-slate-900 dark:text-zinc-100 flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="break-words leading-snug">{client.name}</span>
                            {client.segment === 'VIP' && (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded-md bg-amber-50 text-amber-700 dark:bg-white/[0.07] dark:text-zinc-300 border border-amber-200/70 dark:border-white/[0.12] font-semibold shrink-0">
                                VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                            <span className="break-words">{client.phone}</span>
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <span
                            className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                              client.membershipTier === 'Platinum'
                                ? 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.12]'
                                : client.membershipTier === 'Gold'
                                ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.12]'
                                : client.membershipTier === 'Silver'
                                ? 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-300 border-slate-200/80 dark:border-white/[0.1]'
                                : 'bg-slate-50 dark:bg-[#181920] text-slate-400 dark:text-zinc-500 border-transparent dark:border-white/[0.07]'
                            }`}
                          >
                            <Crown
                              className={`w-3 h-3 shrink-0 ${
                                client.membershipTier === 'Platinum'
                                  ? 'dark:text-purple-300/80'
                                  : client.membershipTier === 'Gold'
                                  ? 'dark:text-amber-300/80'
                                  : ''
                              }`}
                            />
                            <span>{client.membershipTier}</span>
                          </span>
                        </td>

                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-zinc-200">
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-zinc-200">{client.loyaltyPoints || 0}</span>
                            <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-normal ml-1">pts</span>
                          </div>
                          <div className="text-[10.5px] font-semibold text-slate-800 dark:text-zinc-200 mt-0.5 @[680px]:hidden">
                            <span className="font-semibold text-slate-500 dark:text-zinc-400">Prepaid Wallet:</span> ₹{(client.walletBalance || 0).toLocaleString()}
                          </div>
                          <div className="text-[10.5px] font-normal text-slate-500 dark:text-zinc-400 mt-0.5 @[820px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-zinc-300">Visits / Spent:</span> {client.totalVisits || 0} · ₹{(client.totalSpent || 0).toLocaleString()}
                          </div>
                        </td>

                        <td className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums text-slate-900 dark:text-zinc-200 font-semibold">
                          ₹{(client.walletBalance || 0).toLocaleString()}
                        </td>

                        <td className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-zinc-300">
                          <div><span className="font-bold text-slate-900 dark:text-zinc-200">{client.totalVisits || 0}</span> visits</div>
                          <div className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">₹{(client.totalSpent || 0).toLocaleString()} spent</div>
                        </td>

                        <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleAdjustPoints(client)}
                              className="tahoe-touch-target relative px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] transition cursor-pointer"
                            >
                              Adjust
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleTier(client)}
                              className="tahoe-touch-target relative px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] transition cursor-pointer"
                            >
                              Tier
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards for Members */}
            {paginatedMembers.length === 0 ? (
              <div className="md:hidden py-10 text-center text-slate-400">
                <Award className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                <p className="font-semibold text-xs">No client members match your filter.</p>
              </div>
            ) : (
              <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                {paginatedMembers.map(client => (
                <div key={client._id} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="font-bold text-[13px] text-slate-900 dark:text-white whitespace-normal break-words leading-snug">{client.name}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">{client.phone}</div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                        client.membershipTier === 'Platinum'
                          ? 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/[0.12]'
                          : client.membershipTier === 'Gold'
                          ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/[0.12]'
                          : client.membershipTier === 'Silver'
                          ? 'bg-slate-100 text-slate-700 dark:bg-white/[0.05] dark:text-zinc-300 border-slate-200/80 dark:border-white/[0.1]'
                          : 'bg-slate-50 text-slate-500 dark:bg-[#181920] dark:text-zinc-500 border-slate-200/80 dark:border-white/[0.08]'
                      }`}>
                        {client.membershipTier}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 bg-slate-50 dark:bg-[#181920]/70 p-1.5 rounded-lg text-[11px] tabular-nums">
                      <div className="min-w-0">
                        <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block font-sans">Points</span>
                        <span className="font-bold text-slate-900 dark:text-zinc-200">{client.loyaltyPoints || 0} pts</span>
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block font-sans">Wallet</span>
                        <span className="font-bold text-slate-900 dark:text-zinc-200">₹{(client.walletBalance || 0).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => handleToggleAdjustPoints(client)}
                      className="tahoe-touch-target relative flex-1 min-w-[96px] min-h-[36px] py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Points
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTier(client)}
                      className="tahoe-touch-target relative flex-1 min-w-[80px] min-h-[36px] py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Tier
                    </button>
                  </div>
                </div>
                ))}
              </div>
            )}
            </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: PACKAGE TEMPLATES ── */}
      {activeTab === 'templates' && (
        templatesViewMode === 'atlas' ? (
          <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
            <SalonSemanticAtlas
              layoutId="salon-loyalty-templates-atlas"
              domainLabel="Category"
              gridPageSize={dynamicPageSize}
              items={filteredTemplates.map((tmpl, index) => ({
                id: tmpl._id,
                index,
                title: tmpl.name,
                subtitle: `${tmpl.sessionsCount} sessions · ${tmpl.validityDays} days`,
                metric: `₹${Math.round(tmpl.price || 0).toLocaleString('en-IN')}`,
                statusLabel: tmpl.badgeText || tmpl.category,
                secondaryBadge: `${tmpl.sessionsCount} sessions`,
                statusTone: 'teal',
                domainGroup: tmpl.category || 'Packages',
              }))}
              onSelectItem={(item, targetPage) => {
                const target = filteredTemplates[item.index];
                setTemplatesPage(targetPage);
                setTemplatesViewMode('grid');
                triggerLoyaltyPulse(`tpl-${item.id}`);
                if (target) handleOpenEditTemplate(target);
              }}
              onExitAtlas={() => setTemplatesViewMode('grid')}
            />
          </div>
        ) : templatesViewMode === 'table' ? (
          <div ref={loyaltyCanvasRef} className="@container h-fit max-h-full lg:flex-1 lg:min-h-0 flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Package</th>
                    <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Category</th>
                    <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Sessions</th>
                    <th className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Validity</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Fee</th>
                    <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {paginatedTemplates.map(tmpl => (
                    <tr key={`tbl_${tmpl._id}`} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.05] transition">
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{tmpl.name}</div>
                        <div
                          className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                          title={tmpl.description}
                        >
                          {tmpl.description}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[640px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Category:</span> {tmpl.badgeText || tmpl.category}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[760px]:hidden tabular-nums">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Sessions:</span> {tmpl.sessionsCount} Treatments
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[860px]:hidden tabular-nums">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Validity:</span> {tmpl.validityDays} Days
                        </div>
                      </td>
                      <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-teal-700 dark:text-teal-400 font-medium break-words leading-snug">
                        {tmpl.badgeText || tmpl.category}
                      </td>
                      <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {tmpl.sessionsCount} Treatments
                      </td>
                      <td className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-slate-300 tabular-nums">
                        {tmpl.validityDays} Days
                      </td>
                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                        <span className="font-bold text-slate-950 dark:text-white">
                          ₹{tmpl.price.toLocaleString('en-IN')}
                        </span>
                        {tmpl.savingsAmount > 0 && (
                          <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 block font-medium">
                            Save ₹{tmpl.savingsAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenSellPackageForTemplate(tmpl._id)}
                            className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Gift className="w-3 h-3" />
                            <span>Sell</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditTemplate(tmpl)}
                            className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                            title="Edit package template"
                            aria-label={`Edit ${tmpl.name}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteTemplate(tmpl._id, tmpl.name, e.currentTarget)}
                            className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete package template"
                            aria-label={`Delete ${tmpl.name}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards for Package Templates */}
            <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
              {paginatedTemplates.length === 0 ? (
                <div className="col-span-full py-10 text-center text-slate-400">
                  <Gift className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                  <p className="font-semibold text-xs">No package templates match your filter.</p>
                </div>
              ) : (
                paginatedTemplates.map(tmpl => (
                  <div key={`mob_tpl_${tmpl._id}`} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5">
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <span className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900/[0.05] dark:bg-white/[0.07] text-teal-700 dark:text-teal-300">
                            {tmpl.badgeText || tmpl.category}
                          </span>
                          <div className="font-bold text-[13px] text-slate-900 dark:text-white mt-1 break-words leading-snug">
                            {tmpl.name}
                          </div>
                          {tmpl.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none">
                              {tmpl.description}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-[13px] font-extrabold text-slate-950 dark:text-white">
                            ₹{tmpl.price.toLocaleString('en-IN')}
                          </div>
                        {tmpl.savingsAmount > 0 && (
                          <div className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Save ₹{tmpl.savingsAmount.toLocaleString('en-IN')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 bg-slate-50 dark:bg-[#181920]/70 p-1.5 rounded-lg text-[11px] tabular-nums">
                      <div className="min-w-0">
                        <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block font-sans">Sessions</span>
                        <span className="font-bold text-slate-900 dark:text-zinc-200">{tmpl.sessionsCount} Treatments</span>
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="text-[9.5px] text-slate-400 dark:text-zinc-500 block font-sans">Validity</span>
                        <span className="font-bold text-slate-900 dark:text-zinc-200">{tmpl.validityDays} Days</span>
                      </div>
                    </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => handleOpenSellPackageForTemplate(tmpl._id)}
                        className="tahoe-touch-target relative flex-1 min-w-[96px] min-h-[36px] py-1.5 px-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer"
                      >
                        <Gift className="w-3 h-3 shrink-0" />
                        <span>Sell</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditTemplate(tmpl)}
                        className="tahoe-touch-target relative min-h-[36px] min-w-[36px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                        title="Edit package template"
                        aria-label={`Edit ${tmpl.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteTemplate(tmpl._id, tmpl.name, e.currentTarget)}
                        className="tahoe-touch-target relative min-h-[36px] min-w-[36px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-500 hover:text-rose-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                        title="Delete package template"
                        aria-label={`Delete ${tmpl.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
        <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
        <SalonZoomCanvas modeKey="loyalty-templates-grid">
        <div className={SALON_STANDARD_GRID_COLS_CLASS}>
          {paginatedTemplates.map(tmpl => (
            <div
              key={tmpl._id}
              className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 relative group ${highlightedLoyaltyId === `tpl-${tmpl._id}` ? 'salon-atlas-target-ring' : ''}`}
            >
              <div>
                <div className="flex items-start justify-between gap-1.5">
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200">
                    {tmpl.badgeText || tmpl.category}
                  </span>
                  <div className="flex items-center gap-0.5 opacity-85 group-hover:opacity-100 transition">
                    <button
                      type="button"
                      onClick={() => handleOpenEditTemplate(tmpl)}
                      className="tahoe-touch-target relative p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                      title="Edit package template"
                      aria-label={`Edit ${tmpl.name}`}
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteTemplate(tmpl._id, tmpl.name, e.currentTarget)}
                      className="tahoe-touch-target relative p-1 rounded-lg text-slate-400 hover:text-rose-500 transition cursor-pointer"
                      title="Delete package template"
                      aria-label={`Delete ${tmpl.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <h3 className="font-bold text-[13px] text-slate-900 dark:text-white mt-1 leading-snug whitespace-normal break-words">
                  {tmpl.name}
                </h3>
                <p
                  className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-normal break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none"
                  title={tmpl.description}
                >
                  {tmpl.description}
                </p>
              </div>

              {/* Sessions & Pricing Details */}
              <div className="px-2 py-1.5 rounded-xl salon-tahoe-inset-well space-y-0.5 text-[11px]">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Sessions:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{tmpl.sessionsCount} Treatments</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Validity:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{tmpl.validityDays} Days</span>
                </div>
                <div className="flex justify-between items-baseline pt-1 border-t border-slate-200/60 dark:border-white/[0.09]">
                  <span className="text-[10.5px] font-bold text-slate-500 dark:text-zinc-400">Package Fee:</span>
                  <div className="text-right">
                    <span className="text-sm font-black tabular-nums text-slate-900 dark:text-zinc-100">
                      ₹{tmpl.price.toLocaleString()}
                    </span>
                    {tmpl.originalValue > tmpl.price && (
                      <span className="text-[10px] text-slate-400 line-through ml-1 tabular-nums">
                        ₹{tmpl.originalValue.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
                {tmpl.savingsAmount > 0 && (
                  <div className="text-[10px] font-semibold text-slate-700 dark:text-zinc-300 text-center bg-slate-900/[0.045] dark:bg-white/[0.06] py-0.5 rounded-md">
                    Client saves ₹{tmpl.savingsAmount.toLocaleString()}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleOpenSellPackageForTemplate(tmpl._id)}
                className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.09] dark:hover:bg-white/[0.15] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] shadow-2xs flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <Gift className="w-3 h-3" />
                <span>Sell Package</span>
              </button>
            </div>
          ))}
        </div>
        </SalonZoomCanvas>
        </div>
        )
      )}

      {/* ── TAB 3: ACTIVE CLIENT PACKAGES & PASSES ── */}
      {activeTab === 'active_packages' && (
        <div className={`h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl overflow-hidden ${passesViewMode === 'table' || filteredActivePackages.length === 0 ? 'salon-tahoe-table-shell' : ''}`}>
          {passesViewMode === 'atlas' && filteredActivePackages.length > 0 ? (
            <div ref={loyaltyCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
              <SalonSemanticAtlas
                layoutId="salon-loyalty-passes-atlas"
                domainLabel="Status"
                gridPageSize={dynamicPageSize}
                items={filteredActivePackages.map((pkg, index) => {
                  const expired = isPassExpired(pkg);
                  const exhausted = pkg.remainingSessions <= 0;
                  const active = !expired && !exhausted;
                  return {
                    id: `${pkg.clientId}-${pkg.packageId}-${index}`,
                    index,
                    title: pkg.clientName,
                    subtitle: [pkg.packageName, pkg.clientPhone].filter(Boolean).join(' · '),
                    metric: `${pkg.remainingSessions}/${pkg.totalSessions} left`,
                    statusLabel: exhausted ? 'Exhausted' : expired ? 'Expired' : 'Active Pass',
                    secondaryBadge: pkg.expiryDate
                      ? `${expired ? 'Expired ' : 'Exp '}${new Date(pkg.expiryDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}`
                      : undefined,
                    statusTone: active ? 'teal' : expired ? 'amber' : 'neutral',
                    domainGroup: exhausted ? 'Exhausted' : expired ? 'Expired' : 'Active Pass',
                    dateValue: pkg.expiryDate,
                  };
                })}
                onSelectItem={(item, targetPage) => {
                  setPassesPage(targetPage);
                  setPassesViewMode('grid');
                  triggerLoyaltyPulse(`pass-${item.index}`);
                }}
                onFocusGroup={(groupKey) => {
                  setSelectedPassStatus(
                    groupKey === 'Active Pass' ? 'active' : groupKey === 'Expired' ? 'expired' : 'exhausted'
                  );
                  setPassesPage(1);
                  setPassesViewMode('grid');
                }}
                onExitAtlas={() => setPassesViewMode('grid')}
              />
            </div>
          ) : passesViewMode === 'grid' && filteredActivePackages.length > 0 ? (
            <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
              <SalonZoomCanvas modeKey="loyalty-passes-grid">
              <div className={`${SALON_STANDARD_GRID_COLS_CLASS} p-2.5 sm:p-3`}>
              {paginatedActivePackages.map((pkg, idx) => {
                const expired = isPassExpired(pkg);
                const exhausted = pkg.remainingSessions <= 0;
                const active = !expired && !exhausted;
                return (
                <div
                  key={`grid_pass_${pkg.packageId || idx}`}
                  className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 ${highlightedLoyaltyId === `pass-${(passesPage - 1) * dynamicPageSize + idx}` ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {pkg.clientName}
                        </div>
                        <div className="text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                          {pkg.clientPhone}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                          active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : expired && !exhausted
                            ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                            : 'bg-slate-100 dark:bg-white/[0.04] text-slate-500 dark:text-zinc-500 border-slate-200 dark:border-white/[0.09]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            active
                              ? 'bg-emerald-500 dark:bg-emerald-400'
                              : expired && !exhausted
                              ? 'bg-amber-500 dark:bg-amber-400'
                              : 'bg-slate-400 dark:bg-zinc-500'
                          }`}
                        />
                        {active ? (
                          'Active'
                        ) : expired && !exhausted ? (
                          'Expired'
                        ) : (
                          'Exhausted'
                        )}
                      </span>
                    </div>

                    <div className="px-2 py-1.5 rounded-xl salon-tahoe-inset-well space-y-0.5 text-[10.5px]">
                      <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-start gap-1">
                        <Gift className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                        <span className="whitespace-normal break-words leading-snug">{pkg.packageName}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 tabular-nums pt-0.5">
                        <span>
                          <strong className="text-slate-900 dark:text-zinc-200">{pkg.remainingSessions}</strong> /{' '}
                          {pkg.totalSessions} left
                        </span>
                        <span className={expired && !exhausted ? 'text-amber-600 dark:text-zinc-300 font-semibold' : ''}>
                          {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'No expiry'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {active ? (
                    <button
                      type="button"
                      onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                      className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 w-full py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[10.5px] transition cursor-pointer"
                    >
                      Redeem Session
                    </button>
                  ) : (
                    <div className="text-center text-[11px] font-medium text-slate-400 py-1">
                      {expired && !exhausted ? 'Validity Expired' : 'All Sessions Used'}
                    </div>
                  )}
                </div>
                );
              })}
              </div>
              </SalonZoomCanvas>
            </div>
          ) : (
          <div ref={loyaltyCanvasRef} className="@container flex-1 min-h-0 flex flex-col">
          <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="border-b border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Enrolled Package</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Sessions Remaining</th>
                  <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Expiry Date</th>
                  <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {filteredActivePackages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <Layers className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="font-semibold text-xs">No matching package enrollments found</p>
                      <p className="text-[11px] mt-0.5">Click Sell Package to assign a prepaid pass to a client</p>
                    </td>
                  </tr>
                ) : (
                  paginatedActivePackages.map((pkg, idx) => {
                    const expired = isPassExpired(pkg);
                    const exhausted = pkg.remainingSessions <= 0;
                    const active = !expired && !exhausted;
                    return (
                    <tr key={pkg.packageId || idx} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.05] transition">
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{pkg.clientName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5 break-words">{pkg.clientPhone}</div>
                      </td>

                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-start justify-center gap-1.5 min-w-0">
                          <Gift className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                          <span className="break-words leading-snug min-w-0">{pkg.packageName}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                        <div className="inline-flex flex-wrap items-baseline justify-center gap-1">
                          <span className="font-bold text-sm text-slate-900 dark:text-zinc-200">
                            {pkg.remainingSessions}
                          </span>
                          <span className="text-slate-400 dark:text-zinc-500">/ {pkg.totalSessions} left</span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 @[820px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-zinc-300">Expiry Date:</span>{' '}
                          {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'No expiry'}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 @[680px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-zinc-300">Status:</span>{' '}
                          {active ? 'Active Pass' : expired ? 'Expired' : 'Exhausted'}
                        </div>
                      </td>

                      <td className={`hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums ${expired && !exhausted ? 'text-amber-700 dark:text-zinc-300 font-semibold' : 'text-slate-600 dark:text-zinc-400'}`}>
                        {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'No expiry'}
                      </td>

                      <td className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span
                          className={`inline-flex items-center justify-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                            active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                              : expired && !exhausted
                              ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                              : 'bg-slate-100 dark:bg-white/[0.04] text-slate-400 dark:text-zinc-500 border-transparent dark:border-white/[0.08]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              active
                                ? 'bg-emerald-500 dark:bg-emerald-400'
                                : expired && !exhausted
                                ? 'bg-amber-500 dark:bg-amber-400'
                                : 'bg-slate-400 dark:bg-zinc-500'
                            }`}
                          />
                          {active ? (
                            'Active Pass'
                          ) : expired && !exhausted ? (
                            'Expired'
                          ) : (
                            'Exhausted'
                          )}
                        </span>
                      </td>

                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        {active ? (
                          <button
                            type="button"
                            onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                            className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] transition shadow-2xs cursor-pointer"
                          >
                            Redeem Session
                          </button>
                        ) : (
                          <span className="text-slate-400 text-xs">{expired && !exhausted ? 'Expired' : 'Completed'}</span>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile View for Active Packages */}
          {paginatedActivePackages.length === 0 ? (
            <div className="md:hidden py-10 text-center text-slate-400">
              <Layers className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
              <p className="font-semibold text-xs">No matching package enrollments found</p>
            </div>
          ) : (
            <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
              {paginatedActivePackages.map((pkg, idx) => {
                const expired = isPassExpired(pkg);
                const exhausted = pkg.remainingSessions <= 0;
                const active = !expired && !exhausted;
                return (
                <div key={pkg.packageId || idx} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="font-bold text-[13px] text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug min-w-0 flex-1">{pkg.clientName}</div>
                      <span className="font-bold tabular-nums text-slate-900 dark:text-zinc-200 text-[11px] shrink-0">
                        {pkg.remainingSessions}/{pkg.totalSessions} left
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">{pkg.packageName}</div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                    <span className={`text-[10.5px] tabular-nums ${expired && !exhausted ? 'text-amber-600 dark:text-zinc-300 font-semibold' : 'text-slate-400 dark:text-zinc-500'}`}>
                      {expired && !exhausted ? 'Expired ' : 'Exp '}
                      {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'N/A'}
                    </span>
                    {active && (
                      <button
                        type="button"
                        onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                        className="tahoe-touch-target relative min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white/[0.08] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] cursor-pointer"
                      >
                        Redeem
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
          </div>
          )}
        </div>
      )}

      {/* ── TAB 4: PROMO COUPONS & VALIDITY GOVERNANCE ── */}
      {activeTab === 'coupons' && (
        <SalonCouponsContent
          coupons={coupons}
          paginatedCoupons={paginatedCoupons}
          viewMode={couponsViewMode}
          dynamicPageSize={dynamicPageSize}
          highlightedId={highlightedLoyaltyId}
          canvasRef={loyaltyCanvasRef}
          onPageChange={setCouponsPage}
          onViewModeChange={setCouponsViewMode}
          onPulse={triggerLoyaltyPulse}
          onEditCoupon={handleOpenEditCoupon}
          onToggleActiveCoupon={handleToggleActiveCoupon}
          onDeleteCoupon={handleDeleteCoupon}
          onFilterByScope={(scope) => {
            setSelectedCouponScope(scope);
            handleResetPageOnFilter();
          }}
        />
      )}
      </div>

      <SalonSplitInspector
        isOpen={isLoyaltyInspectorOpen}
        panelKey={loyaltyPanelKey}
        onClose={closeAllLoyaltyInspectors}
        surface="glass"
        size={isCreateTemplateModalOpen || isCouponModalOpen || isSellPackageModalOpen ? 'standard' : 'compact'}
        ariaLabel="Loyalty Inspector"
      >
      {/* ── Modal: Adjust Points ── */}
      {isAdjustPointsModalOpen && selectedClient && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Adjust Loyalty Points</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              aria-label="Close points inspector"
              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`adjust-points-${selectedClient._id}-${isAdjustPointsModalOpen}`}
            onSubmit={handleAdjustPoints}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Update Balance"
            submittingLabel="Updating..."
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'points-client-card',
                content: (
                  <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{selectedClient.name}</div>
                    <div className="text-slate-400 tabular-nums text-[11px]">{selectedClient.phone}</div>
                    <div className="mt-1 text-amber-600 dark:text-amber-400 font-bold">
                      Current Balance: {selectedClient.loyaltyPoints || 0} pts
                    </div>
                  </div>
                ),
              },
              {
                id: 'points-action',
                content: (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setPointsAction('credit')}
                      className={`tahoe-touch-target relative min-h-[38px] sm:min-h-0 flex-1 min-w-[110px] py-1.5 rounded-xl font-bold transition cursor-pointer ${
                        pointsAction === 'credit'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'bg-white/75 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      + Credit (Add)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPointsAction('debit')}
                      className={`tahoe-touch-target relative min-h-[38px] sm:min-h-0 flex-1 min-w-[110px] py-1.5 rounded-xl font-bold transition cursor-pointer ${
                        pointsAction === 'debit'
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : 'bg-white/75 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      - Debit (Redeem)
                    </button>
                  </div>
                ),
              },
              {
                id: 'points-amount-reason',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Points Amount *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={pointsAmount}
                        onChange={e => setPointsAmount(Number(e.target.value))}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums font-bold text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Audit Reason / Note *
                      </label>
                      <input
                        type="text"
                        required
                        value={pointsReason}
                        onChange={e => setPointsReason(e.target.value)}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Upgrade / Change Membership Tier ── */}
      {isTierModalOpen && selectedClient && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-4 h-4 text-purple-500 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Assign Membership Tier</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              aria-label="Close tier inspector"
              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`tier-${selectedClient._id}-${isTierModalOpen}`}
            onSubmit={handleUpdateTier}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Save Tier"
            submittingLabel="Saving..."
            isSubmitting={submitting}
            submitButtonClassName="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'tier-client',
                content: (
                  <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{selectedClient.name}</div>
                    <div className="text-slate-400 tabular-nums text-[11px]">{selectedClient.phone}</div>
                  </div>
                ),
              },
              {
                id: 'tier-select',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Membership Tier
                    </label>
                    <SalonSelect
                      value={newTier}
                      onChange={e => setNewTier(e.target.value as 'Platinum' | 'Gold' | 'Silver' | 'None')}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-bold text-base sm:text-xs cursor-pointer"
                    >
                      <option value="Platinum">Platinum Tier (25% discount, complimentary valet)</option>
                      <option value="Gold">Gold Tier (Priority bookings, 15% discount, free blowout)</option>
                      <option value="Silver">Silver Tier (10% discount on retail products)</option>
                      <option value="None">Standard / Non-member</option>
                    </SalonSelect>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Create Package Template ── */}
      {isCreateTemplateModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {editingTemplate ? 'Edit Package Pass' : 'Create Reusable Package Pass'}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              aria-label="Close package template form"
              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`create-tpl-${isCreateTemplateModalOpen}-${editingTemplate?._id || 'new'}`}
            onSubmit={handleSaveTemplate}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel={editingTemplate ? 'Save Changes' : 'Create Package'}
            submittingLabel={editingTemplate ? 'Saving...' : 'Creating...'}
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'tpl-name',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Package Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bridal Glow VIP Pass (5 Sessions)"
                      value={templateForm.name}
                      onChange={e => setTemplateForm({ ...templateForm, name: e.target.value })}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                ),
              },
              {
                id: 'tpl-category-badge',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Category
                      </label>
                      <SalonSelect
                        value={templateForm.category}
                        onChange={e => setTemplateForm({ ...templateForm, category: e.target.value })}
                        className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white cursor-pointer"
                      >
                        <option value="Hair Therapy">Hair Therapy</option>
                        <option value="Bridal & Wellness">Bridal &amp; Wellness</option>
                        <option value="Men's Grooming">Men&apos;s Grooming</option>
                        <option value="Spa & Aesthetics">Spa &amp; Aesthetics</option>
                      </SalonSelect>
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Callout Label
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Popular Pass"
                        value={templateForm.badgeText}
                        onChange={e => setTemplateForm({ ...templateForm, badgeText: e.target.value })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'tpl-sessions-validity',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Sessions Included
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={templateForm.sessionsCount}
                        onChange={e => setTemplateForm({ ...templateForm, sessionsCount: Number(e.target.value) })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Validity (Days)
                      </label>
                      <input
                        type="number"
                        min="15"
                        value={templateForm.validityDays}
                        onChange={e => setTemplateForm({ ...templateForm, validityDays: Number(e.target.value) })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'tpl-pricing',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Offer Price (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        value={templateForm.price}
                        onChange={e => setTemplateForm({ ...templateForm, price: Number(e.target.value) })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums font-bold text-base sm:text-xs text-teal-600 dark:text-teal-400"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Retail Value (₹)
                      </label>
                      <input
                        type="number"
                        value={templateForm.originalValue}
                        onChange={e => setTemplateForm({ ...templateForm, originalValue: Number(e.target.value) })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-base sm:text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'tpl-service',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Primary Service
                    </label>
                    <SalonSelect
                      value={templateForm.serviceName}
                      onChange={e => setTemplateForm({ ...templateForm, serviceName: e.target.value })}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="">Select treatment</option>
                      {templateForm.serviceName &&
                        !serviceOptions.some(s => s.name === templateForm.serviceName) && (
                          <option value={templateForm.serviceName}>{templateForm.serviceName}</option>
                        )}
                      {serviceOptions.map(s => (
                        <option key={s._id} value={s.name}>
                          {s.name} · ₹{s.price}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                ),
              },
              {
                id: 'tpl-description',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Package Description
                    </label>
                    <textarea
                      rows={2}
                      value={templateForm.description}
                      onChange={e => setTemplateForm({ ...templateForm, description: e.target.value })}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white resize-none"
                    />
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Sell Package to Client ── */}
      {isSellPackageModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Enroll Client in Package Pass</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              aria-label="Close package enrollment"
              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`sell-pkg-${isSellPackageModalOpen}`}
            onSubmit={handleSellPackage}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Confirm Enrollment"
            submittingLabel="Enrolling..."
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'sell-client',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Client *
                    </label>
                    <SalonSelect
                      required
                      value={sellForm.clientId}
                      onChange={e => {
                        setSellForm({ ...sellForm, clientId: e.target.value });
                        setAppliedSellCoupon(null);
                        setSellCouponError(null);
                      }}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white cursor-pointer font-bold"
                    >
                      <option value="">Choose Client</option>
                      {(allClientsForEnroll.length > 0 ? allClientsForEnroll : members).map(m => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.phone}) · {m.membershipTier} Tier
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                ),
              },
              {
                id: 'sell-template',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Package Template *
                    </label>
                    <SalonSelect
                      required
                      value={sellForm.templateId}
                      onChange={e => {
                        setSellForm({ ...sellForm, templateId: e.target.value });
                        setAppliedSellCoupon(null);
                        setSellCouponError(null);
                      }}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white cursor-pointer font-bold"
                    >
                      <option value="">Choose Package Definition</option>
                      {templates.map(t => (
                        <option key={t._id} value={t._id}>
                          {t.name} (₹{t.price.toLocaleString('en-IN')} · {t.sessionsCount} Sessions · {t.validityDays}d)
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                ),
              },
              {
                id: 'sell-coupon-apply',
                content: (() => {
                  const chosenTmpl = templates.find(t => t._id === sellForm.templateId);
                  const baseFee = chosenTmpl?.price || 0;
                  const discountAmt = appliedSellCoupon ? Math.min(baseFee, appliedSellCoupon.discountAmount) : 0;
                  const netFee = Math.max(0, Math.round((baseFee - discountAmt) * 100) / 100);
                  return (
                    <div className="space-y-2 min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Promo Coupon Code (Optional)
                      </label>
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="PKG15, WELCOME10"
                          value={sellCouponInput}
                          onChange={e => {
                            setSellCouponInput(e.target.value.toUpperCase());
                            if (sellCouponError) setSellCouponError(null);
                          }}
                          disabled={sellForm.paymentMethod === 'Complimentary'}
                          className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white uppercase tabular-nums focus:outline-none disabled:opacity-50"
                        />
                        <button
                          type="button"
                          disabled={isValidatingSellCoupon || sellForm.paymentMethod === 'Complimentary'}
                          onClick={handleApplySellCoupon}
                          className="tahoe-touch-target relative min-h-[38px] sm:min-h-0 px-3 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {isValidatingSellCoupon ? 'Checking' : 'Apply'}
                        </button>
                      </div>
                      {sellCouponError && (
                        <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          {sellCouponError}
                        </p>
                      )}
                      {appliedSellCoupon && (
                        <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <span className="truncate">
                            {appliedSellCoupon.code} · −₹{discountAmt.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAppliedSellCoupon(null)}
                            className="tahoe-touch-target relative text-slate-500 hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                      {chosenTmpl && (
                        <div className="p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Net Payable</span>
                          <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {sellForm.paymentMethod === 'Complimentary'
                              ? '₹0 (Complimentary)'
                              : `₹${netFee.toLocaleString('en-IN')}`}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })(),
              },
              {
                id: 'sell-payment-mode',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Payment Mode (Generates Invoice &amp; Points)
                    </label>
                    <SalonSelect
                      value={sellForm.paymentMethod}
                      onChange={e =>
                        setSellForm({
                          ...sellForm,
                          paymentMethod: e.target.value as 'UPI' | 'Cash' | 'Card' | 'Wallet' | 'Complimentary',
                        })
                      }
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white cursor-pointer font-semibold"
                    >
                      <option value="UPI">UPI / QR Payment</option>
                      <option value="Card">Debit / Credit Card</option>
                      <option value="Cash">Cash Counter</option>
                      <option value="Wallet">Deduct from Client Wallet</option>
                      <option value="Complimentary">Complimentary Gift (₹0 Invoice)</option>
                    </SalonSelect>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Create / Edit Promo Coupon ── */}
      {isCouponModalOpen && (
        <SalonCouponInspectorForm
          editingCoupon={editingCoupon}
          couponForm={couponForm}
          setCouponForm={setCouponForm}
          submitting={submitting}
          onSubmit={handleSaveCoupon}
          onClose={closeAllLoyaltyInspectors}
        />
      )}
      </SalonSplitInspector>

      <SalonConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.kind === 'redeem'
            ? 'Redeem Package Session'
            : confirmAction?.kind === 'delete-coupon'
            ? 'Delete Promo Coupon'
            : 'Delete Package Template'
        }
        description={
          confirmAction?.kind === 'redeem'
            ? `Redeem 1 treatment session from ${confirmAction.clientName || 'this client'}'s pass?`
            : confirmAction?.kind === 'delete-coupon'
            ? `Delete promo coupon ${confirmAction.couponCode || ''}? Earlier invoices keep their recorded discount.`
            : `Delete package template${confirmAction?.templateName ? ` "${confirmAction.templateName}"` : ''}? Active client passes issued earlier remain valid.`
        }
        confirmLabel={
          confirmAction?.kind === 'redeem'
            ? 'Redeem Session'
            : confirmAction?.kind === 'delete-coupon'
            ? 'Delete Coupon'
            : 'Delete Template'
        }
        tone={confirmAction?.kind === 'redeem' ? 'primary' : 'danger'}
        isBusy={isConfirmPending}
        anchorEl={confirmAction?.anchorEl ?? null}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleExecuteConfirmAction}
      />

      <SalonNoticeToast
        notice={notice}
        onDismiss={() => setNotice(null)}
      />
      </div>
      </MotionConfig>
    </div>
  );
};

