'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
  getLoyaltyPassStatusMeta,
} from '../shared/SalonStatusTheme';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '../shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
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
  SalonSortState,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  toggleSalonSortState,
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
  Award,
  Check,
  Crown,
  Gift,
  Plus,
  RefreshCw,
  Eye,
  SlidersHorizontal,
  Phone,
  Layers,
  X,
  Trash2,
  PanelLeftClose,
  Edit2,
  List,
  LayoutGrid,
} from 'lucide-react';
import {
  SalonClientTierName,
  getClientTierLabel,
  getClientTierNameClass,
  getClientTierTooltip,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import { SalonPhoneInline, formatSalonPhone } from '../shared/salonPhone';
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
  SalonGiftCard,
  SalonGiftCardStatus,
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
import {
  SalonGiftCardsContent,
  SalonGiftCardIssueForm,
  SalonGiftCardInspectorDrawer,
  GiftCardFormState,
  INITIAL_GIFT_CARD_FORM,
  resolveEffectiveGiftCardStatus,
} from './SalonGiftCardsSection';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonLoyaltyViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: (packageTemplateId?: string) => void;
  onNavigateToChats?: () => void;
  showKpiWidgets?: boolean;
  drilldown?: SalonDrilldownPayload<'loyalty'> | null;
  onConsumeDrilldown?: () => void;
}

type LoyaltyTab = 'members' | 'templates' | 'active_packages' | 'coupons' | 'gift_cards';

const LOYALTY_LEFT_RAIL_STORAGE_KEY = 'salon_loyalty_left_rail_open';

export const SalonLoyaltyView: React.FC<SalonLoyaltyViewProps> = ({
  tenant,
  onNavigateToPOS,
  showKpiWidgets = true,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const loyaltySummaryKey = buildSalonCacheKey(tenantCacheId, '/api/salon/loyalty/summary');
  const loyaltyMembersKey = buildSalonCacheKey(tenantCacheId, '/api/salon/loyalty/members');
  const pkgTemplatesKey = buildSalonCacheKey(tenantCacheId, '/api/salon/packages/templates');
  const activePkgsKey = buildSalonCacheKey(tenantCacheId, '/api/salon/packages/active');
  const servicesKey = buildSalonCacheKey(tenantCacheId, '/api/salon/services');
  const couponsKey = buildSalonCacheKey(tenantCacheId, '/api/salon/coupons');
  const giftCardsKey = buildSalonCacheKey(tenantCacheId, '/api/salon/gift-cards');
  const cachedInitialSummary = getSalonCached<SalonLoyaltySummary>(loyaltySummaryKey);
  const cachedInitialMembers = getSalonCached<SalonClient[]>(loyaltyMembersKey);
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<LoyaltyTab>(() => {
    try {
      const target = window.sessionStorage.getItem('tharo_salon_loyalty_target_tab');
      if (
        target === 'members' ||
        target === 'templates' ||
        target === 'active_packages' ||
        target === 'coupons' ||
        target === 'gift_cards'
      ) {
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
  const [loading, setLoading] = useState(() => !cachedInitialSummary && !cachedInitialMembers);

  // Data states
  const [summary, setSummary] = useState<SalonLoyaltySummary>(() =>
    cachedInitialSummary || {
      totalClients: 0,
      totalPointsOutstanding: 0,
      totalWalletBalance: 0,
      tierCounts: { Platinum: 0, Gold: 0, Silver: 0, None: 0 },
      activePackagesCount: 0,
      totalPackagesEnrolled: 0,
      templatesCount: 0
    }
  );
  const [members, setMembers] = useState<SalonClient[]>(() => cachedInitialMembers || []);
  const [templates, setTemplates] = useState<SalonPackageTemplate[]>(
    () => getSalonCached<SalonPackageTemplate[]>(pkgTemplatesKey) || []
  );
  const [activePackages, setActivePackages] = useState<SalonActiveClientPackage[]>(
    () => getSalonCached<SalonActiveClientPackage[]>(activePkgsKey) || []
  );
  const [coupons, setCoupons] = useState<SalonCoupon[]>(
    () => getSalonCached<SalonCoupon[]>(couponsKey) || []
  );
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
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState<string>('all');
  const [selectedPassStatus, setSelectedPassStatus] = useState<
    'all' | 'active' | 'expiring_soon' | 'expired' | 'exhausted' | 'expired_or_exhausted'
  >('all');
  const [selectedCouponStatus, setSelectedCouponStatus] = useState<'all' | SalonCouponLifecycleStatus>('all');
  const [selectedCouponScope, setSelectedCouponScope] = useState<'all_scopes' | SalonCouponScope>('all_scopes');
  const [allClientsForEnroll, setAllClientsForEnroll] = useState<SalonClient[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [templatesPage, setTemplatesPage] = useState<number>(1);
  const [passesPage, setPassesPage] = useState<number>(1);
  const [couponsPage, setCouponsPage] = useState<number>(1);
  const [membersViewMode, setMembersViewMode] = useState<SalonViewMode>('table');
  const [templatesViewMode, setTemplatesViewMode] = useState<SalonViewMode>('table');
  const [passesViewMode, setPassesViewMode] = useState<SalonViewMode>('table');
  const [couponsViewMode, setCouponsViewMode] = useState<SalonViewMode>('table');
  const [giftCards, setGiftCards] = useState<SalonGiftCard[]>(
    () => getSalonCached<SalonGiftCard[]>(giftCardsKey) || []
  );
  const [selectedGiftCardStatus, setSelectedGiftCardStatus] = useState<'all' | SalonGiftCardStatus>('all');
  const [giftCardsPage, setGiftCardsPage] = useState<number>(1);
  const [giftCardsViewMode, setGiftCardsViewMode] = useState<SalonViewMode>('table');
  const [memberSort, setMemberSort] = useState<SalonSortState<'name' | 'tier' | 'points' | 'wallet' | 'spent'>>({
    field: 'points',
    direction: 'desc',
  });
  const [templateSort, setTemplateSort] = useState<
    SalonSortState<'name' | 'sessions' | 'validity' | 'fee'>
  >({ field: 'name', direction: 'asc' });
  const [passSort, setPassSort] = useState<
    SalonSortState<'client' | 'package' | 'remaining' | 'expiry' | 'status'>
  >({ field: 'expiry', direction: 'asc' });
  const [couponSort, setCouponSort] = useState<
    SalonSortState<'code' | 'discount' | 'validity' | 'usage' | 'status'>
  >({ field: 'code', direction: 'asc' });
  const [giftCardSort, setGiftCardSort] = useState<
    SalonSortState<'code' | 'balance' | 'expiry' | 'status'>
  >({ field: 'code', direction: 'asc' });
  const [openFilterSections, setOpenFilterSections] = useState({
    tier: true,
    templateCategory: true,
    passStatus: true,
    couponStatus: true,
    couponScope: true,
    giftCardStatus: true,
    sort: true,
  });

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.subTab) {
        setActiveTab(drilldown.subTab);
      }
      if (drilldown.passStatus) {
        setSelectedPassStatus(drilldown.passStatus);
        setPassesPage(1);
      }
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, onConsumeDrilldown]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, trimmed ? 350 : 0);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleResetPageOnFilter = () => {
    setCurrentPage(1);
    setTemplatesPage(1);
    setPassesPage(1);
    setCouponsPage(1);
    setGiftCardsPage(1);
  };

  const handleTierChange = (nextTier: string) => {
    setSelectedTier(nextTier);
    handleResetPageOnFilter();
  };

  const handlePassStatusChange = (
    nextStatus: 'all' | 'active' | 'expiring_soon' | 'expired' | 'exhausted' | 'expired_or_exhausted'
  ) => {
    setSelectedPassStatus(nextStatus);
    handleResetPageOnFilter();
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    handleResetPageOnFilter();
  };

  const sortedMembers = useMemo(() => {
    const tierOrder: Record<string, number> = { Platinum: 3, Gold: 2, Silver: 1, None: 0 };
    const dir = memberSort.direction === 'asc' ? 1 : -1;
    return [...members].sort((a, b) => {
      if (memberSort.field === 'tier') {
        return ((tierOrder[a.membershipTier || 'None'] || 0) - (tierOrder[b.membershipTier || 'None'] || 0)) * dir || a.name.localeCompare(b.name);
      }
      if (memberSort.field === 'points') {
        return ((a.loyaltyPoints || 0) - (b.loyaltyPoints || 0)) * dir || a.name.localeCompare(b.name);
      }
      if (memberSort.field === 'wallet') {
        return ((a.walletBalance || 0) - (b.walletBalance || 0)) * dir || a.name.localeCompare(b.name);
      }
      if (memberSort.field === 'spent') {
        return ((a.totalSpent || 0) - (b.totalSpent || 0)) * dir || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name) * dir;
    });
  }, [members, memberSort]);

  const templateCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tmpl of templates) {
      const cat = (tmpl.category || 'Packages').trim() || 'Packages';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([value, count]) => ({ value, label: value, count }));
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dir = templateSort.direction === 'asc' ? 1 : -1;
    const base = templates.filter((tmpl) => {
      const tmplCat = (tmpl.category || 'Packages').trim() || 'Packages';
      if (selectedTemplateCategory !== 'all' && tmplCat !== selectedTemplateCategory) {
        return false;
      }
      if (!q) return true;
      return (
        tmpl.name.toLowerCase().includes(q) ||
        (tmpl.description || '').toLowerCase().includes(q) ||
        (tmpl.category || '').toLowerCase().includes(q) ||
        (tmpl.badgeText || '').toLowerCase().includes(q) ||
        (tmpl.servicesIncluded || []).some(srv => srv.serviceName.toLowerCase().includes(q))
      );
    });
    return [...base].sort((a, b) => {
      if (templateSort.field === 'sessions') return ((a.sessionsCount || 0) - (b.sessionsCount || 0)) * dir;
      if (templateSort.field === 'validity') return ((a.validityDays || 0) - (b.validityDays || 0)) * dir;
      if (templateSort.field === 'fee') return ((a.price || 0) - (b.price || 0)) * dir;
      return a.name.localeCompare(b.name) * dir;
    });
  }, [templates, selectedTemplateCategory, searchQuery, templateSort]);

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
    const dir = passSort.direction === 'asc' ? 1 : -1;
    return activePackages
      .filter(pkg => {
        const expired = isPassExpired(pkg);
        const exhausted = (pkg.remainingSessions || 0) <= 0;
        const active = !expired && !exhausted && pkg.isActive !== false;
        const daysLeft = pkg.expiryDate
          ? Math.ceil((new Date(pkg.expiryDate).getTime() - nowRefMs) / 86400000)
          : Number.POSITIVE_INFINITY;
        const expiringSoon = !expired && !exhausted && Boolean(pkg.expiryDate) && daysLeft <= 15;
        if (selectedPassStatus === 'active' && !active) return false;
        if (selectedPassStatus === 'expiring_soon' && !expiringSoon) return false;
        if (selectedPassStatus === 'expired' && !(expired && !exhausted)) return false;
        if (selectedPassStatus === 'exhausted' && !exhausted) return false;
        if (selectedPassStatus === 'expired_or_exhausted' && !(expired || exhausted)) return false;
        if (!q) return true;
        return (
          pkg.clientName.toLowerCase().includes(q) ||
          pkg.clientPhone.toLowerCase().includes(q) ||
          pkg.packageName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (passSort.field === 'client') return (a.clientName || '').localeCompare(b.clientName || '') * dir;
        if (passSort.field === 'package') return (a.packageName || '').localeCompare(b.packageName || '') * dir;
        if (passSort.field === 'remaining') return ((a.remainingSessions || 0) - (b.remainingSessions || 0)) * dir;
        if (passSort.field === 'status') {
          const getRank = (p: SalonActiveClientPackage) => {
            if ((p.remainingSessions || 0) <= 0) return 2;
            if (isPassExpired(p)) return 1;
            return 0;
          };
          return (getRank(a) - getRank(b)) * dir;
        }
        const aMs = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bMs = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
        return (aMs - bMs) * dir;
      });
  }, [activePackages, searchQuery, selectedPassStatus, isPassExpired, passSort, nowRefMs]);

  const sortedCoupons = useMemo(() => {
    const dir = couponSort.direction === 'asc' ? 1 : -1;
    const statusRank: Record<string, number> = {
      active: 0,
      scheduled: 1,
      expired: 2,
      exhausted: 3,
      inactive: 4,
    };
    return [...coupons].sort((a, b) => {
      if (couponSort.field === 'discount') return ((a.value || 0) - (b.value || 0)) * dir;
      if (couponSort.field === 'validity') {
        const aMs = a.validUntil ? new Date(a.validUntil).getTime() : Number.MAX_SAFE_INTEGER;
        const bMs = b.validUntil ? new Date(b.validUntil).getTime() : Number.MAX_SAFE_INTEGER;
        return (aMs - bMs) * dir;
      }
      if (couponSort.field === 'usage') return ((a.usedCount || 0) - (b.usedCount || 0)) * dir;
      if (couponSort.field === 'status') {
        const aRank = statusRank[a.lifecycleStatus || (a.active ? 'active' : 'inactive')] ?? 5;
        const bRank = statusRank[b.lifecycleStatus || (b.active ? 'active' : 'inactive')] ?? 5;
        return (aRank - bRank) * dir || (a.code || '').localeCompare(b.code || '');
      }
      return (a.code || '').localeCompare(b.code || '') * dir;
    });
  }, [coupons, couponSort]);

  const sortedGiftCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const statusRank: Record<string, number> = { active: 0, expired: 1, redeemed: 2, void: 3 };
    const dir = giftCardSort.direction === 'asc' ? 1 : -1;
    const filtered = giftCards.filter((c) => {
      const eff = resolveEffectiveGiftCardStatus(c, nowRefMs);
      if (selectedGiftCardStatus !== 'all' && eff !== selectedGiftCardStatus) return false;
      if (q) {
        const hay = `${c.code} ${c.recipientName || ''} ${c.purchaserName || ''} ${c.recipientPhone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => {
      if (giftCardSort.field === 'balance') {
        return ((a.remainingBalance || 0) - (b.remainingBalance || 0)) * dir;
      }
      if (giftCardSort.field === 'expiry') {
        const aMs = a.expiresAt ? new Date(a.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bMs = b.expiresAt ? new Date(b.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
        return (aMs - bMs) * dir;
      }
      if (giftCardSort.field === 'status') {
        const aR = statusRank[resolveEffectiveGiftCardStatus(a, nowRefMs)] ?? 4;
        const bR = statusRank[resolveEffectiveGiftCardStatus(b, nowRefMs)] ?? 4;
        return (aR - bR) * dir || (a.code || '').localeCompare(b.code || '');
      }
      return (a.code || '').localeCompare(b.code || '') * dir;
    });
  }, [giftCards, selectedGiftCardStatus, searchQuery, giftCardSort, nowRefMs]);

  const giftCardStats = useMemo(() => {
    let active = 0;
    let redeemed = 0;
    let expired = 0;
    let voidCount = 0;
    let liability = 0;
    for (const c of giftCards) {
      const eff = resolveEffectiveGiftCardStatus(c, nowRefMs);
      if (eff === 'active') {
        active += 1;
        liability += Math.max(0, Number(c.remainingBalance || 0));
      } else if (eff === 'redeemed') redeemed += 1;
      else if (eff === 'expired') expired += 1;
      else voidCount += 1;
    }
    return {
      total: giftCards.length,
      active,
      redeemed,
      expired,
      voidCount,
      liability: Math.round(liability),
    };
  }, [giftCards, nowRefMs]);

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
  const [viewingTemplate, setViewingTemplate] = useState<SalonPackageTemplate | null>(null);
  const [serviceOptions, setServiceOptions] = useState<SalonService[]>([]);
  const [pkgDefaultGstRate, setPkgDefaultGstRate] = useState<number>(18);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    category: 'Hair Therapy',
    description: '',
    sessionsCount: 3,
    validityDays: 90,
    price: 3500,
    originalValue: 4500,
    badgeText: 'Popular Pass',
    serviceName: '',
    includedServices: [] as string[],
  });

  const [isSellPackageModalOpen, setIsSellPackageModalOpen] = useState(false);
  const [sellForm, setSellForm] = useState({
    clientId: '',
    templateId: '',
    paymentMethod: 'UPI' as 'UPI' | 'Cash' | 'Card' | 'Wallet' | 'Split' | 'Complimentary',
  });
  const [sellApplyGst, setSellApplyGst] = useState(true);
  const [sellSplit, setSellSplit] = useState({
    cash: '0',
    upi: '0',
    card: '0',
    wallet: '0',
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

  const [isIssueGiftCardOpen, setIsIssueGiftCardOpen] = useState(false);
  const [viewingGiftCard, setViewingGiftCard] = useState<SalonGiftCard | null>(null);
  const [giftCardForm, setGiftCardForm] = useState<GiftCardFormState>(INITIAL_GIFT_CARD_FORM);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const clientDirectory = useMemo(
    () => [...allClientsForEnroll, ...members],
    [allClientsForEnroll, members]
  );
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'redeem' | 'delete-template' | 'delete-coupon' | 'void-gift-card';
    clientId?: string;
    packageId?: string;
    clientName?: string;
    templateId?: string;
    templateName?: string;
    couponId?: string;
    couponCode?: string;
    giftCardId?: string;
    giftCardCode?: string;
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
      if (!getSalonCached(loyaltySummaryKey) && !getSalonCached(loyaltyMembersKey)) {
        setLoading(true);
      }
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

      const [sumRes, memRes, allMemRes, templRes, activeRes, svcRes, couponRes, invSettingsRes, giftCardRes] = await Promise.allSettled([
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
        apiClient<{ settings?: { defaultGstRate?: number } }>('/api/salon/inventory/settings'),
        apiClient<{ success: boolean; giftCards?: SalonGiftCard[] }>('/api/salon/gift-cards'),
      ]);

      if (sumRes.status === 'fulfilled' && sumRes.value?.summary) {
        setSalonCached(loyaltySummaryKey, sumRes.value.summary);
        setSummary(sumRes.value.summary);
      }
      if (memRes.status === 'fulfilled' && memRes.value?.members) {
        if (tierVal === 'all' && !searchVal) {
          setSalonCached(loyaltyMembersKey, memRes.value.members);
        }
        setMembers(memRes.value.members);
      }
      if (allMemRes.status === 'fulfilled' && allMemRes.value?.members) {
        setSalonCached(loyaltyMembersKey, allMemRes.value.members);
        setAllClientsForEnroll(allMemRes.value.members);
      } else if (memRes.status === 'fulfilled' && memRes.value?.members) {
        setAllClientsForEnroll(memRes.value.members);
      }
      if (templRes.status === 'fulfilled' && templRes.value?.templates) {
        setSalonCached(pkgTemplatesKey, templRes.value.templates);
        setTemplates(templRes.value.templates);
      }
      if (activeRes.status === 'fulfilled' && activeRes.value?.activePackages) {
        setSalonCached(activePkgsKey, activeRes.value.activePackages);
        setActivePackages(activeRes.value.activePackages);
        setNowRefMs(Date.now());
      }
      if (svcRes.status === 'fulfilled' && svcRes.value?.services) {
        setSalonCached(servicesKey, svcRes.value.services);
        setServiceOptions(svcRes.value.services);
        setTemplateForm(prev => ({
          ...prev,
          serviceName: prev.serviceName || svcRes.value.services[0]?.name || ''
        }));
      }
      if (couponRes.status === 'fulfilled' && couponRes.value?.coupons) {
        if (!couponQuery.toString()) {
          setSalonCached(couponsKey, couponRes.value.coupons);
        }
        setCoupons(couponRes.value.coupons);
        if (couponRes.value.stats) setCouponStats(couponRes.value.stats);
      }
      if (invSettingsRes.status === 'fulfilled' && invSettingsRes.value?.settings?.defaultGstRate !== undefined) {
        const rate = Number(invSettingsRes.value.settings.defaultGstRate);
        if (Number.isFinite(rate) && rate >= 0) setPkgDefaultGstRate(rate);
      }
      if (giftCardRes.status === 'fulfilled' && Array.isArray(giftCardRes.value?.giftCards)) {
        setSalonCached(giftCardsKey, giftCardRes.value.giftCards);
        setGiftCards(giftCardRes.value.giftCards);
      }
    } catch (err) {
      console.warn('Could not load loyalty data:', err);
    } finally {
      hasInitialLoadedRef.current = true;
      setLoading(false);
    }
  }, [loyaltySummaryKey, loyaltyMembersKey, pkgTemplatesKey, activePkgsKey, servicesKey, couponsKey, giftCardsKey]);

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
      const timer = window.setTimeout(() => {
        void fetchMembersOnly(selectedTier, debouncedSearchQuery);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, selectedTier, debouncedSearchQuery, fetchMembersOnly]);

  useEffect(() => {
    if (!hasInitialLoadedRef.current) return;
    if (activeTab === 'coupons') {
      const timer = window.setTimeout(() => {
        void fetchCouponsOnly(selectedCouponStatus, selectedCouponScope, debouncedSearchQuery);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, selectedCouponStatus, selectedCouponScope, debouncedSearchQuery, fetchCouponsOnly]);

  // Handle Points Adjustment
  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setFormError(null);
    const numericPts = Math.round(Number(pointsAmount));
    if (!Number.isFinite(numericPts) || numericPts <= 0) {
      setFormError('Enter a valid positive points amount.');
      return;
    }
    if (pointsAction === 'debit' && numericPts > (selectedClient.loyaltyPoints || 0)) {
      setFormError(
        `Cannot redeem ${numericPts} pts — ${selectedClient.name} only has ${selectedClient.loyaltyPoints || 0} pts available.`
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
      setFormError(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Could not adjust points');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Tier Upgrade
  const handleUpdateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setFormError(null);
    try {
      setSubmitting(true);
      await apiClient('/api/salon/loyalty/update-tier', {
        method: 'POST',
        body: JSON.stringify({
          clientId: selectedClient._id,
          membershipTier: newTier
        })
      });
      showNotice(`Updated ${selectedClient.name} to ${getClientTierLabel(newTier)} tier`, 'success');
      setIsTierModalOpen(false);
      setSelectedClient(null);
      setFormError(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Could not update tier');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Create / Update Package Template
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!templateForm.name.trim()) {
      setFormError('Package name is required.');
      return;
    }
    const safePrice = Math.max(0, Number(templateForm.price) || 0);
    if (safePrice <= 0) {
      setFormError('Package offer price must be greater than ₹0.');
      return;
    }
    const safeSessions = Math.max(1, Math.round(Number(templateForm.sessionsCount) || 1));
    const safeValidity = Math.max(1, Math.round(Number(templateForm.validityDays) || 30));
    const safeOriginal = Math.max(safePrice, Number(templateForm.originalValue) || safePrice);
    try {
      setSubmitting(true);
      const normalizedIncluded = Array.from(
        new Set(
          [
            ...(Array.isArray(templateForm.includedServices) ? templateForm.includedServices : []),
          ]
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      const bodyPayload = {
        ...templateForm,
        name: templateForm.name.trim(),
        price: safePrice,
        sessionsCount: safeSessions,
        validityDays: safeValidity,
        originalValue: safeOriginal,
        savingsAmount: Math.max(0, safeOriginal - safePrice),
        includedServices: normalizedIncluded,
        servicesIncluded: [{ serviceName: templateForm.serviceName || normalizedIncluded[0] || serviceOptions[0]?.name || 'Treatment Session', quantity: safeSessions }]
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
      setFormError(null);
      setTemplateForm({
        name: '',
        category: 'Hair Therapy',
        description: '',
        sessionsCount: 3,
        validityDays: 90,
        price: 3500,
        originalValue: 4500,
        badgeText: 'Popular Pass',
        serviceName: serviceOptions[0]?.name || '',
        includedServices: [],
      });
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save template');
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
        if (viewingTemplate?._id === confirmAction.templateId) {
          setViewingTemplate(null);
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
      } else if (confirmAction.kind === 'void-gift-card' && confirmAction.giftCardId) {
        const res = await apiClient<{ success: boolean; giftCard?: SalonGiftCard }>(
          `/api/salon/gift-cards/${confirmAction.giftCardId}/void`,
          { method: 'PATCH', body: JSON.stringify({}) }
        );
        if (res?.giftCard) {
          setGiftCards((prev) =>
            prev.map((c) => (c._id === res.giftCard!._id ? res.giftCard! : c))
          );
          if (viewingGiftCard?._id === res.giftCard._id) {
            setViewingGiftCard(res.giftCard);
          }
        }
        showNotice(`Voided gift card${confirmAction.giftCardCode ? ` ${confirmAction.giftCardCode}` : ''}`, 'info');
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
    setFormError(null);
    const cleanCode = couponForm.code.trim().toUpperCase().replace(/\s+/g, '');
    if (cleanCode.length < 3) {
      setFormError('Coupon code must be at least 3 characters.');
      return;
    }
    if (couponForm.value <= 0) {
      setFormError('Discount value must be greater than zero.');
      return;
    }
    if (couponForm.type === 'percentage' && couponForm.value > 100) {
      setFormError('Percentage discount cannot exceed 100%.');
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
      setFormError(null);
      setCouponForm(INITIAL_COUPON_FORM);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Could not save coupon');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCouponTogglesRef = useRef<
    Map<string, { nextActive: boolean; prevActive: boolean; timer: number; code: string }>
  >(new Map());

  useEffect(() => {
    const flushPendingCouponToggles = () => {
      const pendingMap = pendingCouponTogglesRef.current;
      if (pendingMap.size === 0) return;
      pendingMap.forEach((entry, couponId) => {
        window.clearTimeout(entry.timer);
        void apiClient(`/api/salon/coupons/${couponId}`, {
          method: 'PUT',
          keepalive: true,
          body: JSON.stringify({ active: entry.nextActive }),
        })
          .then(() => {
            window.dispatchEvent(new CustomEvent('salon-data-updated'));
          })
          .catch(() => {});
      });
      pendingMap.clear();
    };
    window.addEventListener('pagehide', flushPendingCouponToggles);
    return () => {
      window.removeEventListener('pagehide', flushPendingCouponToggles);
      flushPendingCouponToggles();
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
      firstVisitOnly: Boolean(coupon.firstVisitOnly),
      validDaysOfWeek: Array.isArray(coupon.validDaysOfWeek) ? coupon.validDaysOfWeek : [],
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
    setFormError(null);
    if (!sellForm.clientId || !sellForm.templateId) {
      setFormError('Select both a client and a package template.');
      return;
    }

    const chosenTmpl = templates.find((t) => t._id === sellForm.templateId);
    const chosenClient = (allClientsForEnroll.length > 0 ? allClientsForEnroll : members).find(
      (m) => m._id === sellForm.clientId
    );
    const baseFee = chosenTmpl?.price || 0;
    const discountAmt = appliedSellCoupon ? Math.min(baseFee, appliedSellCoupon.discountAmount) : 0;
    const taxableBeforeGst = Math.max(0, Math.round((baseFee - discountAmt) * 100) / 100);
    const gstPct = sellApplyGst ? pkgDefaultGstRate : 0;
    const gstAmt = Math.round(taxableBeforeGst * gstPct) / 100;
    const netPayable = Math.round((taxableBeforeGst + gstAmt) * 100) / 100;

    let splitDetailsPayload: { cash: number; upi: number; card: number; wallet: number } | undefined;
    if (sellForm.paymentMethod === 'Split' && netPayable > 0) {
      const cashVal = Math.max(0, Math.round((Number(sellSplit.cash) || 0) * 100) / 100);
      const upiVal = Math.max(0, Math.round((Number(sellSplit.upi) || 0) * 100) / 100);
      const cardVal = Math.max(0, Math.round((Number(sellSplit.card) || 0) * 100) / 100);
      const walletVal = Math.max(0, Math.round((Number(sellSplit.wallet) || 0) * 100) / 100);
      const splitSum = Math.round((cashVal + upiVal + cardVal + walletVal) * 100) / 100;
      if (Math.abs(splitSum - netPayable) > 1) {
        setFormError(
          `Split tenders (₹${splitSum.toLocaleString('en-IN')}) must equal net payable ₹${netPayable.toLocaleString('en-IN')}.`
        );
        return;
      }
      if (walletVal > 0 && (chosenClient?.walletBalance || 0) < walletVal) {
        setFormError(
          `Wallet tender (₹${walletVal.toLocaleString('en-IN')}) exceeds client's ₹${(chosenClient?.walletBalance || 0).toLocaleString('en-IN')} balance.`
        );
        return;
      }
      splitDetailsPayload = { cash: cashVal, upi: upiVal, card: cardVal, wallet: walletVal };
    }

    try {
      setSubmitting(true);
      const res = await apiClient<{ success: boolean; invoice?: { invoiceId?: string; invoiceNumber?: string } }>('/api/salon/packages/sell', {
        method: 'POST',
        body: JSON.stringify({
          ...sellForm,
          applyGst: sellApplyGst,
          taxPercentage: gstPct,
          ...(splitDetailsPayload ? { splitDetails: splitDetailsPayload } : {}),
          ...(appliedSellCoupon ? { couponCode: appliedSellCoupon.code } : {}),
        })
      });
      const invId = res?.invoice?.invoiceId || res?.invoice?.invoiceNumber;
      const invSuffix = invId ? ` · Invoice ${invId}` : '';
      showNotice(`Assigned package pass and recorded revenue${invSuffix}`, 'success');
      setIsSellPackageModalOpen(false);
      setFormError(null);
      setSellForm({ clientId: '', templateId: '', paymentMethod: 'UPI' });
      setSellSplit({ cash: '0', upi: '0', card: '0', wallet: '0' });
      setSellApplyGst(true);
      setAppliedSellCoupon(null);
      setSellCouponInput('');
      setSellCouponError(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Could not assign package');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleIssueGiftCard = () => {
    const next = !isIssueGiftCardOpen;
    closeAllLoyaltyInspectors();
    if (next) {
      setGiftCardForm(INITIAL_GIFT_CARD_FORM);
    }
    setIsIssueGiftCardOpen(next);
  };

  const handleInspectGiftCard = (card: SalonGiftCard) => {
    if (viewingGiftCard?._id === card._id && !isIssueGiftCardOpen) {
      setViewingGiftCard(null);
      return;
    }
    closeAllLoyaltyInspectors();
    setViewingGiftCard(card);
  };

  const handleVoidGiftCard = (card: SalonGiftCard, anchorEl?: HTMLElement | null) => {
    setConfirmAction({
      kind: 'void-gift-card',
      giftCardId: card._id,
      giftCardCode: card.code,
      anchorEl: anchorEl ?? null,
    });
  };

  const handleIssueGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const bal = Math.round(Number(giftCardForm.initialBalance || 0) * 100) / 100;
    if (!Number.isFinite(bal) || bal <= 0) {
      setFormError('Gift card balance must be greater than ₹0.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await apiClient<{ success: boolean; giftCard?: SalonGiftCard; error?: string }>(
        '/api/salon/gift-cards',
        {
          method: 'POST',
          body: JSON.stringify({
            ...(giftCardForm.code.trim() ? { code: giftCardForm.code.trim().toUpperCase() } : {}),
            initialBalance: bal,
            paymentMethod: giftCardForm.paymentMethod || 'upi',
            ...(giftCardForm.expiresAt
              ? { expiresAt: giftCardForm.expiresAt }
              : { validityDays: Math.max(1, Number(giftCardForm.validityDays || 365)) }),
            ...(giftCardForm.purchaserName.trim() ? { purchaserName: giftCardForm.purchaserName.trim() } : {}),
            ...(giftCardForm.recipientName.trim() ? { recipientName: giftCardForm.recipientName.trim() } : {}),
            ...(giftCardForm.recipientPhone.trim() ? { recipientPhone: giftCardForm.recipientPhone.trim() } : {}),
            ...(giftCardForm.notes.trim() ? { notes: giftCardForm.notes.trim() } : {}),
          }),
        }
      );
      if (!res?.success || !res.giftCard) {
        throw new Error(res?.error || 'Failed to issue gift card');
      }
      setGiftCards((prev) => [res.giftCard!, ...prev]);
      setIsIssueGiftCardOpen(false);
      setViewingGiftCard(res.giftCard);
      setGiftCardForm(INITIAL_GIFT_CARD_FORM);
      showNotice(`Issued gift card ${res.giftCard.code} (₹${bal.toLocaleString('en-IN')})`, 'success');
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to issue gift card');
    } finally {
      setSubmitting(false);
    }
  };

  const closeAllLoyaltyInspectors = () => {
    setFormError(null);
    setIsAdjustPointsModalOpen(false);
    setIsTierModalOpen(false);
    setIsCreateTemplateModalOpen(false);
    setEditingTemplate(null);
    setViewingTemplate(null);
    setIsSellPackageModalOpen(false);
    setIsCouponModalOpen(false);
    setEditingCoupon(null);
    setIsIssueGiftCardOpen(false);
    setViewingGiftCard(null);
    setAppliedSellCoupon(null);
    setSellCouponInput('');
    setSellCouponError(null);
  };

  const handleToggleViewTemplate = (tmpl: SalonPackageTemplate) => {
    if (
      viewingTemplate?._id === tmpl._id &&
      !isCreateTemplateModalOpen &&
      !isSellPackageModalOpen &&
      !isAdjustPointsModalOpen &&
      !isTierModalOpen &&
      !isCouponModalOpen
    ) {
      setViewingTemplate(null);
      return;
    }
    closeAllLoyaltyInspectors();
    setViewingTemplate(tmpl);
  };

  const handleOpenSellPackageForTemplate = (templateId: string) => {
    closeAllLoyaltyInspectors();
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
        serviceName: serviceOptions[0]?.name || '',
        includedServices: [],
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
      serviceName: tmpl.servicesIncluded?.[0]?.serviceName || serviceOptions[0]?.name || '',
      includedServices: Array.isArray(tmpl.includedServices) ? tmpl.includedServices : [],
    });
    setIsCreateTemplateModalOpen(true);
  };

  const renderTemplateActionBar = (tmpl: SalonPackageTemplate, layout: 'card' | 'table') => {
    const isCard = layout === 'card';
    const baseBtnCls = isCard
      ? 'tahoe-touch-target relative w-full h-[30px] px-1.5 rounded-lg font-semibold text-[11px] inline-flex items-center justify-center gap-1 min-w-0 whitespace-nowrap transition cursor-pointer'
      : 'tahoe-touch-target relative h-7 px-2.5 rounded-lg font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer';
    return (
        <div
          className={
            isCard
              ? 'mt-auto grid grid-cols-[1.35fr_0.8fr_0.85fr] gap-2 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]'
              : SALON_TABLE_ACTION_GROUP_CLASS
          }
          onClick={(e) => e.stopPropagation()}
        >
          {!isCard && (
            <SalonViewActionButton
              variant="boxed"
              isSelected={viewingTemplate?._id === tmpl._id && !isCreateTemplateModalOpen && !isSellPackageModalOpen}
              onClick={() => handleToggleViewTemplate(tmpl)}
              label={`View package template ${tmpl.name}`}
            />
          )}
          <button
            type="button"
          onClick={() => handleOpenSellPackageForTemplate(tmpl._id)}
          className={`${baseBtnCls} bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.1] dark:hover:bg-white/[0.16] border border-transparent dark:border-white/[0.14] text-white dark:text-zinc-100`}
        >
          {!isCard && <Gift className="w-3 h-3 shrink-0" />}
          <span className="truncate">{isCard ? 'Sell Package' : 'Sell'}</span>
        </button>
        <button
          type="button"
          onClick={() => handleOpenEditTemplate(tmpl)}
          className={`${baseBtnCls} bg-white/90 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:bg-white/[0.05] dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 dark:hover:text-sky-300 border border-slate-200/85 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200`}
          title="Edit package template"
          aria-label={`Edit ${tmpl.name}`}
        >
          {!isCard && <Edit2 className="w-3 h-3 shrink-0" />}
          <span className="truncate">Edit</span>
        </button>
        <button
          type="button"
          onClick={(e) => handleDeleteTemplate(tmpl._id, tmpl.name, e.currentTarget)}
          className={`${baseBtnCls} bg-white/90 hover:bg-rose-50/90 hover:border-rose-300/85 dark:bg-white/[0.05] dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 border border-slate-200/85 dark:border-white/[0.12] text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300`}
          title="Delete package template"
          aria-label={`Delete ${tmpl.name}`}
        >
          {!isCard && <Trash2 className="w-3 h-3 shrink-0" />}
          <span className="truncate">Delete</span>
        </button>
      </div>
    );
  };

  const liveViewingTemplate = useMemo(() => {
    if (!viewingTemplate) return null;
    return templates.find((t) => t._id === viewingTemplate._id) || viewingTemplate;
  }, [templates, viewingTemplate]);

  const loyaltyPanelKey = isAdjustPointsModalOpen && selectedClient
    ? `loyalty-points-${selectedClient._id}`
    : isTierModalOpen && selectedClient
    ? `loyalty-tier-${selectedClient._id}`
    : isCreateTemplateModalOpen
    ? `loyalty-template-${editingTemplate?._id || 'new'}`
    : liveViewingTemplate
    ? `loyalty-template-detail-${liveViewingTemplate._id}`
    : isSellPackageModalOpen
    ? 'loyalty-sell-package'
    : isCouponModalOpen
    ? `loyalty-coupon-${editingCoupon?._id || 'new'}`
    : isIssueGiftCardOpen
    ? 'loyalty-gift-card-issue'
    : viewingGiftCard
    ? `loyalty-gift-card-detail-${viewingGiftCard._id}`
    : null;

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
      : activeTab === 'gift_cards'
      ? giftCardsViewMode
      : passesViewMode;
  const setActiveLoyaltyViewMode = useCallback(
    (nextMode: SalonViewMode) => {
      if (activeTab === 'members') setMembersViewMode(nextMode);
      else if (activeTab === 'templates') setTemplatesViewMode(nextMode);
      else if (activeTab === 'coupons') setCouponsViewMode(nextMode);
      else if (activeTab === 'gift_cards') setGiftCardsViewMode(nextMode);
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
      ? (selectedTier !== 'all' ? 1 : 0) +
        (memberSort.field !== 'points' || memberSort.direction !== 'desc' ? 1 : 0)
      : activeTab === 'templates'
      ? (selectedTemplateCategory !== 'all' ? 1 : 0) +
        (templateSort.field !== 'name' || templateSort.direction !== 'asc' ? 1 : 0)
      : activeTab === 'active_packages'
      ? (selectedPassStatus !== 'all' ? 1 : 0) +
        (passSort.field !== 'expiry' || passSort.direction !== 'asc' ? 1 : 0)
      : activeTab === 'coupons'
      ? (selectedCouponStatus !== 'all' ? 1 : 0) +
        (selectedCouponScope !== 'all_scopes' ? 1 : 0) +
        (couponSort.field !== 'code' || couponSort.direction !== 'asc' ? 1 : 0)
      : activeTab === 'gift_cards'
      ? (selectedGiftCardStatus !== 'all' ? 1 : 0) +
        (giftCardSort.field !== 'code' || giftCardSort.direction !== 'asc' ? 1 : 0)
      : 0;
  const filterController = useSalonFilterController(
    LOYALTY_LEFT_RAIL_STORAGE_KEY,
    false,
    isLoyaltyInspectorOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: activeLoyaltyViewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isLoyaltyInspectorOpen || filterController.isRightDocked,
    rightInspectorSize: 'standard',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: activeTab === 'templates' ? 236 : activeTab === 'members' ? 168 : activeTab === 'coupons' ? 206 : 196,
    mobileCardHeight: 110,
    maxGridCols: 4,
    rowFillTolerance: 0.85,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    containerRef: loyaltyCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    layoutKey: `${activeTab}-${activeLoyaltyViewMode}`,
  });
  const activeMemberId =
    (isAdjustPointsModalOpen || isTierModalOpen) && selectedClient
      ? selectedClient._id
      : null;
  const activeTemplateId = isCreateTemplateModalOpen
    ? editingTemplate?._id || null
    : liveViewingTemplate?._id || null;
  const activePassId =
    confirmAction?.kind === 'redeem' && confirmAction.packageId
      ? confirmAction.packageId
      : null;
  const activeCouponId = isCouponModalOpen && editingCoupon ? editingCoupon._id : null;
  const activeGiftCardId = viewingGiftCard ? viewingGiftCard._id : null;
  const activeLoyaltySelectedKey =
    activeTab === 'members'
      ? activeMemberId
        ? `member-${activeMemberId}`
        : null
      : activeTab === 'templates'
      ? activeTemplateId
        ? `tpl-${activeTemplateId}`
        : null
      : activeTab === 'coupons'
      ? activeCouponId
        ? `coupon-${activeCouponId}`
        : null
      : activeTab === 'gift_cards'
      ? activeGiftCardId
        ? `giftcard-${activeGiftCardId}`
        : null
      : activePassId
      ? `pass-${activePassId}`
      : null;

  useSalonAnchorPage({
    items: sortedMembers,
    getItemId: (c) => `member-${c._id}`,
    activeId: activeMemberId ? `member-${activeMemberId}` : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: activeTab === 'members' && membersViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredTemplates,
    getItemId: (t) => `tpl-${t._id}`,
    activeId: activeTemplateId ? `tpl-${activeTemplateId}` : null,
    pageSize: dynamicPageSize,
    currentPage: templatesPage,
    onPageChange: setTemplatesPage,
    isActive: activeTab === 'templates' && templatesViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredActivePackages,
    getItemId: (pkg, idx) => pkg.packageId || `pass-${idx}`,
    activeId: activePassId,
    pageSize: dynamicPageSize,
    currentPage: passesPage,
    onPageChange: setPassesPage,
    isActive: activeTab === 'active_packages' && passesViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: sortedCoupons,
    getItemId: (c) => `coupon-${c._id}`,
    activeId: activeCouponId ? `coupon-${activeCouponId}` : null,
    pageSize: dynamicPageSize,
    currentPage: couponsPage,
    onPageChange: setCouponsPage,
    isActive: activeTab === 'coupons' && couponsViewMode !== 'atlas',
  });
  useSalonScrollSelectedIntoView(
    loyaltyCanvasRef,
    activeLoyaltySelectedKey,
    activeLoyaltyViewMode === 'grid'
  );

  const { pagedItems: paginatedMembers, safePage: safeMembersPage } = useMemo(
    () => paginateSalonItems(sortedMembers, currentPage, dynamicPageSize),
    [sortedMembers, currentPage, dynamicPageSize]
  );

  const { pagedItems: paginatedTemplates, safePage: safeTemplatesPage } = useMemo(
    () => paginateSalonItems(filteredTemplates, templatesPage, dynamicPageSize),
    [filteredTemplates, templatesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedActivePackages, safePage: safePassesPage } = useMemo(
    () => paginateSalonItems(filteredActivePackages, passesPage, dynamicPageSize),
    [filteredActivePackages, passesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedCoupons, safePage: safeCouponsPage } = useMemo(
    () => paginateSalonItems(sortedCoupons, couponsPage, dynamicPageSize),
    [sortedCoupons, couponsPage, dynamicPageSize]
  );

  const { pagedItems: paginatedGiftCards, safePage: safeGiftCardsPage } = useMemo(
    () => paginateSalonItems(sortedGiftCards, giftCardsPage, dynamicPageSize),
    [sortedGiftCards, giftCardsPage, dynamicPageSize]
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
    setSelectedTemplateCategory('all');
    handlePassStatusChange('all');
    setSelectedCouponStatus('all');
    setSelectedCouponScope('all_scopes');
    setSelectedGiftCardStatus('all');
    setMemberSort({ field: 'points', direction: 'desc' });
    setTemplateSort({ field: 'name', direction: 'asc' });
    setPassSort({ field: 'expiry', direction: 'asc' });
    setCouponSort({ field: 'code', direction: 'asc' });
    setGiftCardSort({ field: 'code', direction: 'asc' });
    handleSearchChange('');
    setActiveDrilldownLabel(null);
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
    <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible @container animate-in fade-in duration-200">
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
              value={`${templates.length} Bundles`}
              tone="purple"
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
        ) : activeTab === 'coupons' ? (
          <>
            <SalonKpiCard
              label="All Promo Coupons"
              value={couponStats.total}
              tone="purple"
              badge={`${couponStats.totalRedemptions} used`}
              subtext={`${couponStats.active} active · ${couponStats.inactive} paused`}
              tooltip={`Total promo coupons: ${couponStats.total} (${couponStats.active} active, ${couponStats.scheduled} scheduled, ${couponStats.expired} expired, ${couponStats.inactive} paused)`}
              microVisual={
                <MicroCapsuleBars
                  tone="purple"
                  labels={['Active', 'Sched', 'Exp', 'Paused']}
                  values={[
                    Math.max(1, couponStats.active),
                    Math.max(1, couponStats.scheduled),
                    Math.max(1, couponStats.expired),
                    Math.max(1, couponStats.inactive),
                  ]}
                />
              }
              onClick={() => {
                setSelectedCouponStatus('all');
                setSelectedCouponScope('all_scopes');
                handleResetPageOnFilter();
              }}
              isActive={selectedCouponStatus === 'all' && selectedCouponScope === 'all_scopes'}
            />
            <SalonKpiCard
              label="Active Coupons"
              value={couponStats.active}
              tone="pink"
              badge={`${couponStats.active}/${couponStats.total} live`}
              subtext="Live promo codes · Tap to filter"
              tooltip={`${couponStats.active} currently active promo coupons out of ${couponStats.total}`}
              microVisual={
                <MicroGradientRing
                  pct={couponStats.total > 0 ? Math.round((couponStats.active / couponStats.total) * 100) : 0}
                  tone="pink"
                />
              }
              onClick={() => {
                setSelectedCouponStatus((prev) => (prev === 'active' ? 'all' : 'active'));
                handleResetPageOnFilter();
              }}
              isActive={selectedCouponStatus === 'active'}
            />
            <SalonKpiCard
              label="Scheduled Campaigns"
              value={couponStats.scheduled}
              tone="blue"
              badge={couponStats.scheduled > 0 ? 'Upcoming' : 'None queued'}
              subtext="Future start date · Tap to filter"
              tooltip={`${couponStats.scheduled} scheduled coupons awaiting their start date`}
              microVisual={
                <MicroStepDots
                  filled={Math.min(5, Math.max(couponStats.scheduled > 0 ? 1 : 0, couponStats.scheduled))}
                  total={5}
                  tone="blue"
                />
              }
              onClick={() => {
                setSelectedCouponStatus((prev) => (prev === 'scheduled' ? 'all' : 'scheduled'));
                handleResetPageOnFilter();
              }}
              isActive={selectedCouponStatus === 'scheduled'}
            />
            <SalonKpiCard
              label="Expired & Exhausted"
              value={couponStats.expired}
              tone={couponStats.expired > 0 ? 'amber' : 'teal'}
              badge={couponStats.exhausted > 0 ? `${couponStats.exhausted} limit hit` : 'Clean'}
              subtext="Past validity date · Tap to filter"
              tooltip={`${couponStats.expired} expired coupons · ${couponStats.exhausted} coupons at redemption limit`}
              bottomVisual={
                <MicroProportionalTrack
                  segments={[
                    {
                      pct: couponStats.total > 0 ? (couponStats.active / couponStats.total) * 100 : 100,
                      tone: 'pink',
                      label: 'Active',
                    },
                    {
                      pct: couponStats.total > 0 ? (couponStats.expired / couponStats.total) * 100 : 0,
                      tone: 'amber',
                      label: 'Expired',
                    },
                  ]}
                />
              }
              onClick={() => {
                setSelectedCouponStatus((prev) => (prev === 'expired' ? 'all' : 'expired'));
                handleResetPageOnFilter();
              }}
              isActive={selectedCouponStatus === 'expired'}
            />
          </>
        ) : activeTab === 'gift_cards' ? (
          <>
            <SalonKpiCard
              label="Issued Gift Cards"
              value={giftCardStats.total}
              tone="teal"
              badge={`${giftCardStats.active} active`}
              subtext={`${giftCardStats.redeemed} redeemed · ${giftCardStats.expired} expired`}
              onClick={() => setSelectedGiftCardStatus('all')}
              isActive={selectedGiftCardStatus === 'all'}
            />
            <SalonKpiCard
              label="Active Voucher Balance"
              value={`₹${giftCardStats.liability.toLocaleString('en-IN')}`}
              tone="purple"
              badge="Outstanding"
              subtext="Redeemable at POS checkout"
              onClick={() => setSelectedGiftCardStatus('active')}
              isActive={selectedGiftCardStatus === 'active'}
            />
            <SalonKpiCard
              label="Redeemed Cards"
              value={giftCardStats.redeemed}
              tone="pink"
              badge="Settled"
              subtext="Zero remaining balance"
              onClick={() => setSelectedGiftCardStatus('redeemed')}
              isActive={selectedGiftCardStatus === 'redeemed'}
            />
            <SalonKpiCard
              label="Voided & Expired"
              value={giftCardStats.voidCount + giftCardStats.expired}
              tone="amber"
              badge={`${giftCardStats.voidCount} voided`}
              subtext={`${giftCardStats.expired} past validity`}
              onClick={() => setSelectedGiftCardStatus('expired')}
              isActive={selectedGiftCardStatus === 'expired'}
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
              subtext={`${loyaltyPulse.remainingSessions} unused sessions`}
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
                handlePassStatusChange(
                  activeTab === 'active_packages' && selectedPassStatus === 'expiring_soon'
                    ? 'all'
                    : 'expiring_soon'
                );
              }}
              isActive={activeTab === 'active_packages' && selectedPassStatus === 'expiring_soon'}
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
              badge={loyaltyPulse.renewalQueue > 0 ? 'Outreach due' : 'Up to date'}
              subtext={`${loyaltyPulse.expiredCount} expired · ${loyaltyPulse.exhaustedCount} exhausted`}
              tooltip={`Ready for renewal outreach: ${loyaltyPulse.expiredCount} expired + ${loyaltyPulse.exhaustedCount} exhausted passes (${loyaltyPulse.redemptionPct}% redeemed)`}
              microVisual={<MicroGradientRing pct={loyaltyPulse.redemptionPct} tone="pink" />}
              onClick={() => {
                setActiveTab('active_packages');
                handlePassStatusChange(
                  activeTab === 'active_packages' && selectedPassStatus === 'expired_or_exhausted'
                    ? 'all'
                    : 'expired_or_exhausted'
                );
              }}
              isActive={activeTab === 'active_packages' && selectedPassStatus === 'expired_or_exhausted'}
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
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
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
                      <>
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

                        <SalonFilterSortSection
                          isOpen={openFilterSections.sort}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                          activeValue={memberSort.field}
                          activeDirection={memberSort.direction}
                          defaultValue="points"
                          onSelect={(field) => {
                            setCurrentPage(1);
                            setMemberSort((prev) =>
                              toggleSalonSortState(
                                prev,
                                field,
                                field === 'name' ? 'asc' : 'desc'
                              )
                            );
                          }}
                          options={[
                            { value: 'points', label: 'Loyalty Points' },
                            { value: 'name', label: 'Client Name' },
                            { value: 'tier', label: 'Membership Tier' },
                            { value: 'wallet', label: 'Prepaid Wallet' },
                            { value: 'spent', label: 'Lifetime Spend' },
                          ]}
                        />
                      </>
                    )}

                    {activeTab === 'active_packages' && (
                      <>
                        <SalonFilterDisclosureSection
                          title="Pass Status"
                          summary={
                            !openFilterSections.passStatus && selectedPassStatus !== 'all'
                              ? selectedPassStatus === 'active'
                                ? 'Active'
                                : selectedPassStatus === 'expiring_soon'
                                ? 'Expiring ≤15d'
                                : selectedPassStatus === 'expired'
                                ? 'Expired'
                                : selectedPassStatus === 'exhausted'
                                ? 'Exhausted'
                                : 'Renewal Queue'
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
                                  p => (p.remainingSessions || 0) > 0 && !isPassExpired(p) && p.isActive !== false
                                ).length
                              },
                              {
                                value: 'expiring_soon' as const,
                                label: 'Expiring ≤15d',
                                count: loyaltyPulse.expiringSoon,
                              },
                              {
                                value: 'expired' as const,
                                label: 'Expired Passes',
                                count: activePackages.filter(
                                  p => (p.remainingSessions || 0) > 0 && isPassExpired(p)
                                ).length
                              },
                              { value: 'exhausted' as const, label: 'Exhausted', count: activePackages.filter(p => (p.remainingSessions || 0) <= 0).length },
                              {
                                value: 'expired_or_exhausted' as const,
                                label: 'Renewal Queue',
                                count: loyaltyPulse.renewalQueue,
                              },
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

                        <SalonFilterSortSection
                          isOpen={openFilterSections.sort}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                          activeValue={passSort.field}
                          activeDirection={passSort.direction}
                          defaultValue="expiry"
                          onSelect={(field) => {
                            setPassesPage(1);
                            setPassSort((prev) =>
                              toggleSalonSortState(prev, field, field === 'remaining' ? 'desc' : 'asc')
                            );
                          }}
                          options={[
                            { value: 'expiry', label: 'Expiry Date' },
                            { value: 'client', label: 'Client Name' },
                            { value: 'package', label: 'Enrolled Package' },
                            { value: 'remaining', label: 'Sessions Remaining' },
                            { value: 'status', label: 'Status' },
                          ]}
                        />
                      </>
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
                          summary={
                            !openFilterSections.couponScope && selectedCouponScope !== 'all_scopes'
                              ? selectedCouponScope === 'all'
                                ? 'Storewide (All Items)'
                                : selectedCouponScope
                              : undefined
                          }
                          isOpen={openFilterSections.couponScope}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, couponScope: !prev.couponScope }))}
                        >
                          <div className="space-y-0.5">
                            {[
                              { value: 'all_scopes' as const, label: 'All Scopes' },
                              { value: 'all' as const, label: 'Storewide (All Items)' },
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

                        <SalonFilterSortSection
                          isOpen={openFilterSections.sort}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                          activeValue={couponSort.field}
                          activeDirection={couponSort.direction}
                          defaultValue="code"
                          onSelect={(field) => {
                            setCouponsPage(1);
                            setCouponSort((prev) =>
                              toggleSalonSortState(
                                prev,
                                field,
                                field === 'discount' || field === 'usage' ? 'desc' : 'asc'
                              )
                            );
                          }}
                          options={[
                            { value: 'code', label: 'Coupon Code' },
                            { value: 'discount', label: 'Discount Value' },
                            { value: 'validity', label: 'Expiry Date' },
                            { value: 'usage', label: 'Usage Count' },
                            { value: 'status', label: 'Status' },
                          ]}
                        />
                      </>
                    )}

                    {activeTab === 'templates' && (
                      <>
                        <SalonFilterDisclosureSection
                          title="Category"
                          summary={
                            !openFilterSections.templateCategory && selectedTemplateCategory !== 'all'
                              ? selectedTemplateCategory
                              : undefined
                          }
                          isOpen={openFilterSections.templateCategory}
                          onToggle={() =>
                            setOpenFilterSections((prev) => ({
                              ...prev,
                              templateCategory: !prev.templateCategory,
                            }))
                          }
                        >
                          <div className="space-y-0.5">
                            {[
                              { value: 'all', label: 'All Categories', count: templates.length },
                              ...templateCategoryOptions,
                            ].map((item) => {
                              const active = selectedTemplateCategory === item.value;
                              return (
                                <button
                                  key={item.value}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTemplateCategory(item.value);
                                    setTemplatesPage(1);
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

                        <SalonFilterSortSection
                          isOpen={openFilterSections.sort}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                          activeValue={templateSort.field}
                          activeDirection={templateSort.direction}
                          defaultValue="name"
                          onSelect={(field) => {
                            setTemplatesPage(1);
                            setTemplateSort((prev) =>
                              toggleSalonSortState(
                                prev,
                                field,
                                field === 'name' ? 'asc' : 'desc'
                              )
                            );
                          }}
                          options={[
                            { value: 'name', label: 'Package Name' },
                            { value: 'sessions', label: 'Sessions Count' },
                            { value: 'validity', label: 'Validity Days' },
                            { value: 'fee', label: 'Package Fee' },
                          ]}
                        />
                      </>
                    )}
                    {activeTab === 'gift_cards' && (
                      <>
                        <SalonFilterDisclosureSection
                          title="Card Status"
                          summary={!openFilterSections.giftCardStatus && selectedGiftCardStatus !== 'all' ? selectedGiftCardStatus : undefined}
                          isOpen={openFilterSections.giftCardStatus}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, giftCardStatus: !prev.giftCardStatus }))}
                        >
                          <div className="space-y-0.5">
                            {[
                              { value: 'all' as const, label: 'All Cards', count: giftCardStats.total },
                              { value: 'active' as const, label: 'Active', count: giftCardStats.active },
                              { value: 'redeemed' as const, label: 'Redeemed', count: giftCardStats.redeemed },
                              { value: 'expired' as const, label: 'Expired', count: giftCardStats.expired },
                              { value: 'void' as const, label: 'Voided', count: giftCardStats.voidCount },
                            ].map((item) => {
                              const active = selectedGiftCardStatus === item.value;
                              return (
                                <button
                                  key={item.value}
                                  type="button"
                                  onClick={() => {
                                    setSelectedGiftCardStatus(item.value);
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

                        <SalonFilterSortSection
                          isOpen={openFilterSections.sort}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                          activeValue={giftCardSort.field}
                          activeDirection={giftCardSort.direction}
                          defaultValue="code"
                          onSelect={(field) => {
                            setGiftCardsPage(1);
                            setGiftCardSort((prev) =>
                              toggleSalonSortState(
                                prev,
                                field,
                                field === 'balance' ? 'desc' : 'asc'
                              )
                            );
                          }}
                          options={[
                            { value: 'code', label: 'Card Code' },
                            { value: 'balance', label: 'Remaining Balance' },
                            { value: 'expiry', label: 'Expiry Date' },
                            { value: 'status', label: 'Status' },
                          ]}
                        />
                      </>
                    )}
                  </div>
                </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
            {/* Unified Responsive Loyalty Toolbar (Desktop/Tablet >= 768px untouched) */}
            <div className="hidden md:block shrink-0">
              <SalonToolbarBar compactThreshold={980} className="shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact={filterController.isToolbarCompact}
                      onClick={filterController.toggleFilters}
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
                      { value: 'gift_cards', label: 'Gift Cards' },
                    ]}
                  />

                  {filterController.showToolbarSearch && (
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
                          : activeTab === 'gift_cards'
                          ? 'Search card code, recipient'
                          : 'Search passes, client'
                      }
                      enableSlashShortcut={false}
                      compact={filterController.isSearchCompact}
                      className="flex-1 min-w-0 max-w-[320px]"
                    />
                  )}
                  <SalonDrilldownFilterPill
                    label={activeDrilldownLabel}
                    onClear={handleResetLoyaltyFilters}
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <SalonListPagination
                    totalItems={
                      activeTab === 'members'
                        ? sortedMembers.length
                        : activeTab === 'templates'
                        ? filteredTemplates.length
                        : activeTab === 'coupons'
                        ? sortedCoupons.length
                        : activeTab === 'gift_cards'
                        ? sortedGiftCards.length
                        : filteredActivePackages.length
                    }
                    currentPage={
                      activeTab === 'members'
                        ? safeMembersPage
                        : activeTab === 'templates'
                        ? safeTemplatesPage
                        : activeTab === 'coupons'
                        ? safeCouponsPage
                        : activeTab === 'gift_cards'
                        ? safeGiftCardsPage
                        : safePassesPage
                    }
                    pageSize={dynamicPageSize}
                    onPageChange={(next) => {
                      if (activeTab === 'members') setCurrentPage(next);
                      else if (activeTab === 'templates') setTemplatesPage(next);
                      else if (activeTab === 'coupons') setCouponsPage(next);
                      else if (activeTab === 'gift_cards') setGiftCardsPage(next);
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
                    !(isCouponModalOpen && !editingCoupon) && coupons.length > 0 && (
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="New Coupon"
                        mobileLabel="New"
                        compact={filterController.isToolbarCompact || isLoyaltyInspectorOpen}
                        onClick={handleToggleCreateCoupon}
                        isActive={isCouponModalOpen}
                      />
                    )
                  ) : activeTab === 'gift_cards' ? (
                    !isIssueGiftCardOpen && giftCards.length > 0 && (
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="Issue Gift Card"
                        mobileLabel="Issue"
                        compact={filterController.isToolbarCompact || isLoyaltyInspectorOpen}
                        onClick={handleToggleIssueGiftCard}
                        isActive={isIssueGiftCardOpen}
                      />
                    )
                  ) : (
                    !(isCreateTemplateModalOpen && !editingTemplate) &&
                    ((activeTab === 'templates' && templates.length > 0) ||
                      (activeTab === 'active_packages' && activePackages.length > 0) ||
                      (activeTab === 'members' && clientDirectory.length > 0)) && (
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="New Package"
                        mobileLabel="New"
                        compact={filterController.isToolbarCompact || isLoyaltyInspectorOpen}
                        onClick={handleToggleCreateTemplate}
                        isActive={isCreateTemplateModalOpen}
                      />
                    )
                  )}
                </div>
              </SalonToolbarBar>
            </div>

            {/* Mobile Non-Overlapping 2-Tier Loyalty Toolbar (< 768px) */}
            <div className="md:hidden shrink-0 space-y-2">
              <div data-no-ptr="true" className="w-full overflow-x-auto scrollbar-none pb-0.5">
                <SalonSegmentedControl
                  layoutId="salon-loyalty-tabs-mobile"
                  ariaLabel="Loyalty and package views"
                  equalWidth={false}
                  className="w-fit shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5"
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'members', label: 'Members' },
                    { value: 'templates', label: 'Templates' },
                    { value: 'active_packages', label: 'Passes' },
                    { value: 'coupons', label: 'Coupons' },
                    { value: 'gift_cards', label: 'Gift Cards' },
                  ]}
                />
              </div>

              <SalonToolbarBar compact className="!flex-col !items-stretch !gap-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0 w-full">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact
                      onClick={filterController.toggleFilters}
                      activeCount={activeLoyaltyFilterCount}
                    />
                    <SalonToolbarOverflowMenu
                      compact
                      items={[
                        {
                          id: 'sell-package-mobile',
                          label: 'Sell Package to Client',
                          title: 'Sell Package to Client',
                          icon: <Gift className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />,
                          onClick: handleToggleSellPackage,
                          isActive: isSellPackageModalOpen,
                        },
                        {
                          id: 'refresh-loyalty-mobile',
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
                        layoutId: 'salon-loyalty-view-mode-mobile',
                        ariaLabel: 'Loyalty view layout',
                        value: activeLoyaltyViewMode,
                        onChange: (next) => setActiveLoyaltyViewMode(next as SalonViewMode),
                        options: appendAtlasViewOption([
                          { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                          { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                        ]),
                      }}
                    />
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
                          : activeTab === 'gift_cards'
                          ? 'Search card code'
                          : 'Search passes'
                      }
                      enableSlashShortcut={false}
                      compact
                      className="min-w-0 max-w-full"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1 shrink-0 ml-auto">
                    <SalonListPagination
                      totalItems={
                        activeTab === 'members'
                          ? sortedMembers.length
                          : activeTab === 'templates'
                          ? filteredTemplates.length
                          : activeTab === 'coupons'
                          ? sortedCoupons.length
                          : activeTab === 'gift_cards'
                          ? sortedGiftCards.length
                          : filteredActivePackages.length
                      }
                      currentPage={
                        activeTab === 'members'
                          ? safeMembersPage
                          : activeTab === 'templates'
                          ? safeTemplatesPage
                          : activeTab === 'coupons'
                          ? safeCouponsPage
                          : activeTab === 'gift_cards'
                          ? safeGiftCardsPage
                          : safePassesPage
                      }
                      pageSize={dynamicPageSize}
                      onPageChange={(next) => {
                        if (activeTab === 'members') setCurrentPage(next);
                        else if (activeTab === 'templates') setTemplatesPage(next);
                        else if (activeTab === 'coupons') setCouponsPage(next);
                        else if (activeTab === 'gift_cards') setGiftCardsPage(next);
                        else setPassesPage(next);
                      }}
                      onOpenAtlas={() => setActiveLoyaltyViewMode('atlas')}
                    />
                    {activeTab === 'coupons' ? (
                      !(isCouponModalOpen && !editingCoupon) && coupons.length > 0 && (
                        <SalonToolbarPrimaryButton
                          icon={<Plus className="w-3.5 h-3.5" />}
                          label="New Coupon"
                          mobileLabel="New"
                          compact
                          onClick={handleToggleCreateCoupon}
                          isActive={isCouponModalOpen}
                        />
                      )
                    ) : activeTab === 'gift_cards' ? (
                      !isIssueGiftCardOpen && giftCards.length > 0 && (
                        <SalonToolbarPrimaryButton
                          icon={<Plus className="w-3.5 h-3.5" />}
                          label="Issue Gift Card"
                          mobileLabel="Issue"
                          compact
                          onClick={handleToggleIssueGiftCard}
                          isActive={isIssueGiftCardOpen}
                        />
                      )
                    ) : (
                      !(isCreateTemplateModalOpen && !editingTemplate) &&
                      ((activeTab === 'templates' && templates.length > 0) ||
                        (activeTab === 'active_packages' && activePackages.length > 0) ||
                        (activeTab === 'members' && clientDirectory.length > 0)) && (
                        <SalonToolbarPrimaryButton
                          icon={<Plus className="w-3.5 h-3.5" />}
                          label="New Package"
                          mobileLabel="New"
                          compact
                          onClick={handleToggleCreateTemplate}
                          isActive={isCreateTemplateModalOpen}
                        />
                      )
                    )}
                  </div>
                </div>

                {(Boolean(activeDrilldownLabel) || activeLoyaltyFilterCount > 0) && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] min-w-0 w-full">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto scrollbar-none">
                      {activeDrilldownLabel ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-300 text-[11px] font-semibold truncate">
                          Showing: {activeDrilldownLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold truncate">
                          {activeLoyaltyFilterCount} filter{activeLoyaltyFilterCount === 1 ? '' : 's'} active
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleResetLoyaltyFilters}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white bg-slate-900/[0.05] dark:bg-white/[0.08] cursor-pointer"
                    >
                      <span>Clear</span>
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </SalonToolbarBar>
            </div>

      {/* ── TAB 1: MEMBERS & LOYALTY TIERS ── */}
      {activeTab === 'members' && (
        <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible">
          {/* Members Table / Grid */}
          <div className={`${sortedMembers.length > 0 ? 'lg:flex-1 lg:min-h-0' : 'h-fit max-h-full lg:min-h-0 overflow-hidden'} flex flex-col rounded-2xl`}>
            {sortedMembers.length === 0 ? (
              <SalonEmptyState
                icon={<Award className="w-5 h-5" />}
                title={clientDirectory.length === 0 ? 'No loyalty members yet' : 'No matching loyalty members'}
                hint={
                  clientDirectory.length === 0
                    ? 'Client profiles, loyalty points, membership tiers, and prepaid wallets appear here once you add or bill your first client'
                    : 'Adjust your search keywords or membership tier filter to view matching clients'
                }
                actionLabel={
                  clientDirectory.length === 0 && templates.length === 0 ? 'Create First Package' : undefined
                }
                onAction={
                  clientDirectory.length === 0 && templates.length === 0
                    ? () => {
                        setActiveTab('templates');
                        handleToggleCreateTemplate();
                      }
                    : undefined
                }
                secondaryLabel={clientDirectory.length > 0 ? 'Clear Filters' : undefined}
                onSecondaryAction={clientDirectory.length > 0 ? handleResetLoyaltyFilters : undefined}
              />
            ) : membersViewMode === 'atlas' && sortedMembers.length > 0 ? (
              <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 salon-grid-shadow-canvas @container">
                <SalonSemanticAtlas
                  layoutId="salon-loyalty-members-atlas"
                  domainLabel="Tier"
                  gridPageSize={dynamicPageSize}
                  items={sortedMembers.map((client, index) => {
                    const tierLabel =
                      client.membershipTier === 'None' ? 'Standard' : client.membershipTier;
                    const tierSurface =
                      client.membershipTier === 'Platinum'
                        ? SALON_BENTO_STATUS_SURFACES.obsidian
                        : client.membershipTier === 'Gold'
                        ? SALON_BENTO_STATUS_SURFACES.pastelYellow
                        : SALON_BENTO_STATUS_SURFACES.slate;
                    return {
                      id: client._id,
                      index,
                      title: client.name,
                      titleClassName: getClientTierNameClass(client.membershipTier) || undefined,
                      titleTooltip: getClientTierTooltip(client.membershipTier),
                      subtitle: formatSalonPhone(client.phone, ''),
                      metric: `${(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts`,
                      statusLabel: tierLabel,
                      statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${tierSurface}`,
                      secondaryBadge:
                        client.walletBalance > 0
                          ? `Wallet ₹${Math.round(client.walletBalance).toLocaleString('en-IN')}`
                          : `${client.totalVisits || 0} ${(client.totalVisits || 0) === 1 ? 'visit' : 'visits'}`,
                      secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
                      statusTone:
                        client.membershipTier === 'Platinum' || client.membershipTier === 'Gold'
                          ? 'teal'
                          : 'neutral',
                      domainGroup: tierLabel,
                      dateValue: client.lastVisit || client.createdAt,
                      isSelected: activeMemberId === client._id,
                    };
                  })}
                  onSelectItem={(item, targetPage) => {
                    const target = sortedMembers[item.index];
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
            ) : membersViewMode === 'grid' && sortedMembers.length > 0 ? (
              <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none salon-grid-shadow-canvas @container">
                <SalonZoomCanvas modeKey="loyalty-members-grid">
                <div className={`${SALON_STANDARD_GRID_COLS_CLASS} pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2`}>
                {paginatedMembers.map(client => {
                  const isMemberSelected = activeMemberId === client._id;
                  return (
                  <div
                    key={`grid_${client._id}`}
                    data-salon-selected={isMemberSelected ? 'true' : undefined}
                    className={`@container h-full p-3 md:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 ${
                      isMemberSelected ? 'salon-card-selected' : ''
                    } ${highlightedLoyaltyId === `member-${client._id}` ? 'salon-atlas-target-ring' : ''}`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      {/* Mobile 2-row header (eliminates name badge / phone collision) */}
                      <div className="md:hidden pb-1.5 border-b border-slate-100 dark:border-white/[0.06] space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <SalonClientTierName
                            name={client.name}
                            tier={client.membershipTier}
                            variant="card"
                            className="max-w-[65%] truncate shrink-0"
                          />
                          <span
                            className={`text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                              client.membershipTier && client.membershipTier !== 'None'
                                ? 'text-slate-700 dark:text-zinc-200'
                                : 'text-slate-400 dark:text-zinc-500'
                            }`}
                          >
                            {getClientTierLabel(client.membershipTier)}
                          </span>
                        </div>
                        <SalonPhoneInline
                          phone={client.phone}
                          className="text-xs text-slate-500 dark:text-zinc-400"
                          iconClassName="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0"
                        />
                      </div>

                      {/* Desktop/Tablet 1-row header (>= 768px untouched) */}
                      <div className="hidden md:flex items-center gap-1.5 min-w-0">
                        <SalonClientTierName
                          name={client.name}
                          tier={client.membershipTier}
                          variant="card"
                          className="max-w-[58%] truncate shrink-0"
                        />
                        <span aria-hidden="true" className="text-slate-300 dark:text-white/25 shrink-0">|</span>
                        <SalonPhoneInline
                          phone={client.phone}
                          className="text-[11.5px] text-slate-600 dark:text-zinc-300"
                          iconClassName="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0"
                        />
                      </div>

                      <div className="space-y-0.5 text-[11.5px] leading-snug tabular-nums min-w-0">
                        <div className="truncate text-slate-600 dark:text-zinc-400">
                          Points:{' '}
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            {(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts
                          </span>
                        </div>
                        <div className="truncate text-slate-600 dark:text-zinc-400">
                          Wallet:{' '}
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            ₹{(client.walletBalance || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="truncate text-slate-600 dark:text-zinc-400">
                          Total Visits:{' '}
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            {client.totalVisits || 0}
                          </span>
                        </div>
                        <div className="truncate text-slate-600 dark:text-zinc-400">
                          Lifetime Spend:{' '}
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            ₹{(client.totalSpent || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleAdjustPoints(client)}
                        className="tahoe-touch-target relative w-full h-[30px] px-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/90 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] inline-flex items-center justify-center whitespace-nowrap transition cursor-pointer"
                      >
                        Adjust Points
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTier(client)}
                        className="tahoe-touch-target relative w-full h-[30px] px-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/90 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] inline-flex items-center justify-center whitespace-nowrap transition cursor-pointer"
                      >
                        Tier
                      </button>
                    </div>
                  </div>
                  );
                })}
                </div>
                </SalonZoomCanvas>
              </div>
            ) : (
            <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="@container lg:flex-1 lg:min-h-0 flex flex-col lg:overflow-hidden">
            <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
            <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Client Member"
                        direction={memberSort.field === 'name' ? memberSort.direction : null}
                        onClick={() => {
                          setCurrentPage(1);
                          setMemberSort((prev) => toggleSalonSortState(prev, 'name', 'asc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Membership Tier"
                        direction={memberSort.field === 'tier' ? memberSort.direction : null}
                        onClick={() => {
                          setCurrentPage(1);
                          setMemberSort((prev) => toggleSalonSortState(prev, 'tier', 'desc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Loyalty Points"
                        direction={memberSort.field === 'points' ? memberSort.direction : null}
                        onClick={() => {
                          setCurrentPage(1);
                          setMemberSort((prev) => toggleSalonSortState(prev, 'points', 'desc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Prepaid Wallet"
                        direction={memberSort.field === 'wallet' ? memberSort.direction : null}
                        onClick={() => {
                          setCurrentPage(1);
                          setMemberSort((prev) => toggleSalonSortState(prev, 'wallet', 'desc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Visits / Spent"
                        direction={memberSort.field === 'spent' ? memberSort.direction : null}
                        onClick={() => {
                          setCurrentPage(1);
                          setMemberSort((prev) => toggleSalonSortState(prev, 'spent', 'desc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {sortedMembers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Award className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="font-semibold text-xs">No client members match your filter.</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedMembers.map(client => {
                      const isMemberSelected = activeMemberId === client._id;
                      const tierBadgeCls =
                        getClientTierNameClass(client.membershipTier) ||
                        'inline-block px-2 py-0.5 rounded-md bg-[linear-gradient(125deg,#f8fafc_0%,#edf2f7_52%,#e2e8f0_100%)] text-slate-700 border border-slate-200/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:bg-[linear-gradient(125deg,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0.06)_55%,rgba(148,163,184,0.12)_100%)] dark:text-zinc-200 dark:border-white/15';
                      return (
                      <tr
                        key={client._id}
                        data-salon-selected={isMemberSelected ? 'true' : undefined}
                        className={isMemberSelected ? 'salon-row-selected' : undefined}
                      >
                        <td className="py-2.5 px-3 text-left align-middle">
                          <div className="text-[12.5px] font-semibold leading-snug text-slate-900 dark:text-white whitespace-normal break-words">
                            {client.name}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                            <span className="break-words">{client.phone}</span>
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <span className={`text-[11px] font-semibold leading-snug ${tierBadgeCls}`}>
                            {getClientTierLabel(client.membershipTier)}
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

                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                            <button
                              type="button"
                              onClick={() => handleToggleAdjustPoints(client)}
                              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/90 hover:bg-teal-50/85 hover:border-teal-300/85 hover:text-teal-700 dark:bg-white/[0.05] dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 dark:hover:text-teal-300 border border-slate-200/85 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] transition cursor-pointer shrink-0"
                            >
                              Adjust
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleTier(client)}
                              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/90 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:bg-white/[0.05] dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 dark:hover:text-sky-300 border border-slate-200/85 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] transition cursor-pointer shrink-0"
                            >
                              Tier
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Single-Row List View for Members (< md) & Tablet Cards (768px-1023px) */}
            {paginatedMembers.length === 0 ? (
              <div className="lg:hidden py-10 text-center text-slate-400">
                <Award className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                <p className="font-semibold text-xs">No client members match your filter.</p>
              </div>
            ) : (
              <>
                <SalonMobileListContainer>
                  {paginatedMembers.map((client) => {
                    const isMemberSelected = activeMemberId === client._id;
                    return (
                      <SalonMobileListRow
                        key={`mob_list_mem_${client._id}`}
                        isSelected={isMemberSelected}
                        onClick={() => handleToggleAdjustPoints(client)}
                        title={<SalonClientTierName name={client.name} tier={client.membershipTier} variant="table" />}
                        subtitle={`${client.phone} · ${(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts · ₹${(client.walletBalance || 0).toLocaleString('en-IN')}`}
                        statusPill={
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              client.membershipTier && client.membershipTier !== 'None'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60'
                                : 'bg-slate-50 dark:bg-white/[0.04] text-slate-500 dark:text-zinc-400 border-slate-200/80 dark:border-white/[0.08]'
                            }`}
                          >
                            {getClientTierLabel(client.membershipTier)}
                          </span>
                        }
                        actions={[
                          {
                            id: 'points',
                            label: 'Adjust Points',
                            icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                            tone: 'primary',
                            onClick: () => handleToggleAdjustPoints(client),
                          },
                          {
                            id: 'tier',
                            label: 'Assign Tier',
                            icon: <Crown className="w-3.5 h-3.5" />,
                            onClick: () => handleToggleTier(client),
                          },
                        ]}
                      />
                    );
                  })}
                </SalonMobileListContainer>

                <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2`}>
                {paginatedMembers.map(client => {
                  const isMemberSelected = activeMemberId === client._id;
                  return (
                <div
                  key={client._id}
                  data-salon-selected={isMemberSelected ? 'true' : undefined}
                  className={`p-3 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 ${
                    isMemberSelected ? 'salon-card-selected' : ''
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <SalonClientTierName
                          name={client.name}
                          tier={client.membershipTier}
                          variant="card"
                          className="max-w-[65%] truncate shrink-0"
                        />
                        <span
                          className={`text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                            client.membershipTier && client.membershipTier !== 'None'
                              ? 'text-slate-700 dark:text-zinc-200'
                              : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        >
                          {getClientTierLabel(client.membershipTier)}
                        </span>
                      </div>
                      <SalonPhoneInline
                        phone={client.phone}
                        className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5"
                        iconClassName="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] text-[11px] tabular-nums">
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

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => handleToggleAdjustPoints(client)}
                      className="tahoe-touch-target relative flex-1 min-w-[96px] min-h-[40px] lg:min-h-[36px] py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Points
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTier(client)}
                      className="tahoe-touch-target relative flex-1 min-w-[80px] min-h-[40px] lg:min-h-[36px] py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Tier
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
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: PACKAGE TEMPLATES ── */}
      {activeTab === 'templates' && (
        filteredTemplates.length === 0 ? (
          <SalonEmptyState
            icon={<Gift className="w-5 h-5" />}
            title={templates.length === 0 ? 'No package templates created yet' : 'No matching package templates'}
            hint={
              templates.length === 0
                ? 'Bundle treatments into multi-session prepaid packages with automatic savings and validity tracking'
                : 'Adjust your search keywords or package category filter to view matching passes'
            }
            actionLabel={templates.length === 0 ? 'Create First Package' : undefined}
            onAction={templates.length === 0 ? () => handleToggleCreateTemplate() : undefined}
            secondaryLabel={templates.length > 0 ? 'Clear Filters' : undefined}
            onSecondaryAction={templates.length > 0 ? handleResetLoyaltyFilters : undefined}
          />
        ) : templatesViewMode === 'atlas' ? (
          <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 salon-grid-shadow-canvas @container">
            <SalonSemanticAtlas
              layoutId="salon-loyalty-templates-atlas"
              domainLabel="Category"
              gridPageSize={dynamicPageSize}
              items={filteredTemplates.map((tmpl, index) => {
                const isInactive = tmpl.isActive === false;
                const badgeLabel = tmpl.badgeText?.trim();
                const statusSurface = isInactive
                  ? SALON_BENTO_STATUS_SURFACES.cancelled
                  : badgeLabel
                  ? SALON_BENTO_STATUS_SURFACES.sage
                  : SALON_BENTO_STATUS_SURFACES.slate;
                return {
                  id: tmpl._id,
                  index,
                  title: tmpl.name,
                  subtitle: `${tmpl.validityDays}d validity${
                    tmpl.servicesIncluded?.length
                      ? ` · ${tmpl.servicesIncluded.length} ${
                          tmpl.servicesIncluded.length === 1 ? 'service' : 'services'
                        }`
                      : ''
                  }`,
                  metric: `₹${Math.round(tmpl.price || 0).toLocaleString('en-IN')}`,
                  statusLabel: badgeLabel || (isInactive ? 'Inactive' : tmpl.category || 'Packages'),
                  statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
                  secondaryBadge: `${tmpl.sessionsCount} ${
                    tmpl.sessionsCount === 1 ? 'session' : 'sessions'
                  }`,
                  secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
                  statusTone: isInactive ? 'rose' : 'teal',
                  domainGroup: tmpl.category || 'Packages',
                  isSelected: activeTemplateId === tmpl._id,
                };
              })}
              onSelectItem={(item, targetPage) => {
                const target = filteredTemplates[item.index];
                setTemplatesPage(targetPage);
                setTemplatesViewMode('grid');
                triggerLoyaltyPulse(`tpl-${item.id}`);
                if (target) handleOpenEditTemplate(target);
              }}
              onFocusGroup={(groupKey) => {
                setSelectedTemplateCategory(groupKey);
                setTemplatesPage(1);
                setTemplatesViewMode('grid');
              }}
              onExitAtlas={() => setTemplatesViewMode('grid')}
            />
          </div>
        ) : templatesViewMode === 'table' ? (
          <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="@container lg:flex-1 lg:min-h-0 flex flex-col lg:overflow-hidden">
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
            <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Package"
                        direction={templateSort.field === 'name' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'name', 'asc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      Category
                    </th>
                    <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Sessions"
                        direction={templateSort.field === 'sessions' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'sessions', 'desc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Validity"
                        direction={templateSort.field === 'validity' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'validity', 'desc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Fee"
                        direction={templateSort.field === 'fee' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'fee', 'desc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {paginatedTemplates.map(tmpl => {
                    const isTplSelected =
                      (liveViewingTemplate?._id === tmpl._id && !isCreateTemplateModalOpen) ||
                      (isCreateTemplateModalOpen && editingTemplate?._id === tmpl._id);
                    return (
                    <tr
                      key={`tbl_${tmpl._id}`}
                      data-salon-selected={isTplSelected ? 'true' : undefined}
                      onClick={() => handleToggleViewTemplate(tmpl)}
                      className={`cursor-pointer ${
                        isTplSelected ? 'salon-row-selected' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 text-left align-middle">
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
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        {renderTemplateActionBar(tmpl, 'table')}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile List (< md) & Tablet Cards (768px-1023px) for Package Templates */}
            {paginatedTemplates.length > 0 && (
              <SalonMobileListContainer>
                {paginatedTemplates.map((tmpl) => {
                  const isTplSelected =
                    (liveViewingTemplate?._id === tmpl._id && !isCreateTemplateModalOpen) ||
                    (isCreateTemplateModalOpen && editingTemplate?._id === tmpl._id);
                  return (
                    <SalonMobileListRow
                      key={`mob_list_tpl_${tmpl._id}`}
                      isSelected={isTplSelected}
                      onClick={() => handleToggleViewTemplate(tmpl)}
                      title={tmpl.name}
                      subtitle={`${tmpl.sessionsCount} sessions · ${tmpl.validityDays}d · ${tmpl.badgeText || tmpl.category}`}
                      trailingMetric={`₹${tmpl.price.toLocaleString('en-IN')}`}
                      actions={[
                        {
                          id: 'view',
                          label: 'View Package',
                          icon: <Eye className="w-3.5 h-3.5" />,
                          onClick: () => handleToggleViewTemplate(tmpl),
                        },
                        {
                          id: 'edit',
                          label: 'Edit Template',
                          icon: <Edit2 className="w-3.5 h-3.5" />,
                          onClick: () => handleOpenEditTemplate(tmpl),
                        },
                        {
                          id: 'delete',
                          label: 'Delete Template',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          onClick: () => handleDeleteTemplate(tmpl._id, tmpl.name, document.body),
                        },
                      ]}
                    />
                  );
                })}
              </SalonMobileListContainer>
            )}
            <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2`}>
              {paginatedTemplates.length === 0 ? (
                <div className="col-span-full py-10 text-center text-slate-400">
                  <Gift className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                  <p className="font-semibold text-xs">No package templates match your filter.</p>
                </div>
              ) : (
                paginatedTemplates.map(tmpl => {
                  const isTplSelected =
                    (liveViewingTemplate?._id === tmpl._id && !isCreateTemplateModalOpen) ||
                    (isCreateTemplateModalOpen && editingTemplate?._id === tmpl._id);
                  return (
                  <div
                    key={`mob_tpl_${tmpl._id}`}
                    data-salon-selected={isTplSelected ? 'true' : undefined}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleToggleViewTemplate(tmpl)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleViewTemplate(tmpl);
                      }
                    }}
                    className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                      isTplSelected ? 'salon-card-selected' : ''
                    }`}
                  >
                    <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                      <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Package: </span>
                        <span className="font-bold text-slate-900 dark:text-white">{tmpl.name}</span>
                      </div>
                      {tmpl.description && (
                        <div className="text-slate-700 dark:text-zinc-300 line-clamp-2 break-words" title={tmpl.description}>
                          <span className="text-slate-500 dark:text-zinc-400 font-normal">Description: </span>
                          <span>{tmpl.description}</span>
                        </div>
                      )}
                      <div className="text-slate-800 dark:text-zinc-200 truncate">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                        <span className="font-medium text-teal-700 dark:text-teal-300">{tmpl.badgeText || tmpl.category}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Sessions: </span>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">{tmpl.sessionsCount} Treatments</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Validity: </span>
                        <span className="font-medium">{tmpl.validityDays} days</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Package Fee: </span>
                        <span className="font-black text-slate-950 dark:text-white">₹{tmpl.price.toLocaleString('en-IN')}</span>
                        {tmpl.originalValue > tmpl.price && (
                          <span className="text-[10px] text-slate-400 line-through ml-1.5">
                            ₹{tmpl.originalValue.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      {tmpl.savingsAmount > 0 && (
                        <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Client Saves ₹{tmpl.savingsAmount.toLocaleString('en-IN')}
                        </div>
                      )}
                    </div>

                    {renderTemplateActionBar(tmpl, 'card')}
                  </div>
                  );
                })
              )}
            </div>
          </div>
          </div>
        ) : (
        <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2 salon-grid-shadow-canvas @container">
        <SalonZoomCanvas modeKey="loyalty-templates-grid">
        <div className={SALON_STANDARD_GRID_COLS_CLASS}>
          {paginatedTemplates.map(tmpl => {
            const isTplSelected =
              (liveViewingTemplate?._id === tmpl._id && !isCreateTemplateModalOpen) ||
              (isCreateTemplateModalOpen && editingTemplate?._id === tmpl._id);
            return (
            <div
              key={tmpl._id}
              data-salon-selected={isTplSelected ? 'true' : undefined}
              role="button"
              tabIndex={0}
              onClick={() => handleToggleViewTemplate(tmpl)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleToggleViewTemplate(tmpl);
                }
              }}
              className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 relative group cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                isTplSelected ? 'salon-card-selected' : ''
              } ${highlightedLoyaltyId === `tpl-${tmpl._id}` ? 'salon-atlas-target-ring' : ''}`}
            >
              <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                  <span className="text-slate-500 dark:text-zinc-400 font-normal">Package: </span>
                  <span className="font-bold text-slate-900 dark:text-white">{tmpl.name}</span>
                </div>
                <div
                  className="text-slate-700 dark:text-zinc-300 line-clamp-2 break-words"
                  title={tmpl.description}
                >
                  <span className="text-slate-500 dark:text-zinc-400 font-normal">Description: </span>
                  <span>{tmpl.description?.trim() || 'Bundled salon sessions'}</span>
                </div>
                <div className="text-slate-800 dark:text-zinc-200 truncate">
                  <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                  <span className="font-medium text-teal-700 dark:text-teal-300">{tmpl.badgeText || tmpl.category}</span>
                </div>
                <div className="text-slate-800 dark:text-zinc-200">
                  <span className="text-slate-500 dark:text-zinc-400 font-normal">Sessions: </span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">{tmpl.sessionsCount} Treatments</span>
                </div>
                <div className="text-slate-800 dark:text-zinc-200">
                  <span className="text-slate-500 dark:text-zinc-400 font-normal">Validity: </span>
                  <span className="font-medium">{tmpl.validityDays} days</span>
                </div>
                <div className="text-slate-800 dark:text-zinc-200 pt-0.5">
                  <span className="text-slate-500 dark:text-zinc-400 font-normal">Package Fee: </span>
                  <span className="font-black text-slate-950 dark:text-white">
                    ₹{tmpl.price.toLocaleString('en-IN')}
                  </span>
                  {tmpl.originalValue > tmpl.price && (
                    <span className="text-[10px] text-slate-400 line-through ml-1.5">
                      ₹{tmpl.originalValue.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
                {tmpl.savingsAmount > 0 && (
                  <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    Client Saves ₹{tmpl.savingsAmount.toLocaleString('en-IN')}
                  </div>
                )}
              </div>

              {renderTemplateActionBar(tmpl, 'card')}
            </div>
            );
          })}
        </div>
        </SalonZoomCanvas>
        </div>
        )
      )}

      {/* ── TAB 3: ACTIVE CLIENT PACKAGES & PASSES ── */}
      {activeTab === 'active_packages' && (
        <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible">
        <div className={`${filteredActivePackages.length > 0 ? 'lg:flex-1 lg:min-h-0' : 'h-fit max-h-full lg:min-h-0 overflow-hidden'} flex flex-col rounded-2xl`}>
          {filteredActivePackages.length === 0 ? (
            <SalonEmptyState
              icon={<Layers className="w-5 h-5" />}
              title={activePackages.length === 0 ? 'No active client passes yet' : 'No matching package enrollments'}
              hint={
                activePackages.length === 0
                  ? templates.length === 0
                    ? 'Create a package template first so you can enroll clients in multi-session passes'
                    : 'Enroll a client in any package template to track session balance, redemptions, and expiry'
                  : 'Adjust your search keywords or pass status filter to view matching enrollments'
              }
              actionLabel={
                activePackages.length === 0
                  ? templates.length === 0
                    ? 'Create First Package'
                    : 'Enroll First Client Pass'
                  : undefined
              }
              onAction={
                activePackages.length === 0
                  ? () => {
                      if (templates.length === 0) {
                        setActiveTab('templates');
                        handleToggleCreateTemplate();
                      } else {
                        handleOpenSellPackageForTemplate(templates[0]._id);
                      }
                    }
                  : undefined
              }
              secondaryLabel={activePackages.length > 0 ? 'Clear Filters' : undefined}
              onSecondaryAction={activePackages.length > 0 ? handleResetLoyaltyFilters : undefined}
            />
          ) : passesViewMode === 'atlas' && filteredActivePackages.length > 0 ? (
            <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 salon-grid-shadow-canvas @container">
              <SalonSemanticAtlas
                layoutId="salon-loyalty-passes-atlas"
                domainLabel="Status"
                gridPageSize={dynamicPageSize}
                items={filteredActivePackages.map((pkg, index) => {
                  const expired = isPassExpired(pkg);
                  const exhausted = pkg.remainingSessions <= 0;
                  const active = !expired && !exhausted;
                  const passMeta = getLoyaltyPassStatusMeta(active, expired, exhausted);
                  const tier = resolveClientMembershipTier(clientDirectory, {
                    clientId: pkg.clientId,
                    clientPhone: pkg.clientPhone,
                  });
                  return {
                    id: `${pkg.clientId}-${pkg.packageId}-${index}`,
                    index,
                    title: pkg.clientName,
                    titleClassName: getClientTierNameClass(tier) || undefined,
                    titleTooltip: getClientTierTooltip(tier),
                    subtitle: [pkg.packageName, formatSalonPhone(pkg.clientPhone, '')].filter(Boolean).join(' · '),
                    metric: `${pkg.remainingSessions}/${pkg.totalSessions} left`,
                    statusLabel: passMeta.label,
                    statusBadgeClass: passMeta.badgeClass,
                    secondaryBadge: pkg.expiryDate
                      ? `${expired ? 'Expired ' : 'Exp '}${new Date(pkg.expiryDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}`
                      : undefined,
                    secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
                    statusTone: active ? 'teal' : expired ? 'amber' : 'neutral',
                    domainGroup: passMeta.label,
                    dateValue: pkg.expiryDate,
                    isSelected: Boolean(activePassId && pkg.packageId === activePassId),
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
            <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none salon-grid-shadow-canvas @container">
              <SalonZoomCanvas modeKey="loyalty-passes-grid">
              <div className={`${SALON_STANDARD_GRID_COLS_CLASS} pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2`}>
              {paginatedActivePackages.map((pkg, idx) => {
                const expired = isPassExpired(pkg);
                const exhausted = pkg.remainingSessions <= 0;
                const active = !expired && !exhausted;
                const isPassSelected = Boolean(activePassId && pkg.packageId === activePassId);
                const tier = resolveClientMembershipTier(clientDirectory, {
                  clientId: pkg.clientId,
                  clientPhone: pkg.clientPhone,
                });
                const passMeta = getLoyaltyPassStatusMeta(active, expired, exhausted);
                const expiryDisplay = pkg.expiryDate
                  ? new Date(pkg.expiryDate).toLocaleDateString('en-GB')
                  : 'No expiry';
                return (
                <div
                  key={`grid_pass_${pkg.packageId || idx}`}
                  data-salon-selected={isPassSelected ? 'true' : undefined}
                  className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 ${
                    isPassSelected ? 'salon-card-selected' : ''
                  } ${highlightedLoyaltyId === `pass-${(safePassesPage - 1) * dynamicPageSize + idx}` ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="pb-1.5 mb-0.5 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 min-w-0">
                      <SalonClientTierName
                        name={pkg.clientName}
                        tier={tier}
                        variant="card"
                        className="min-w-0 truncate"
                      />
                      <span className={`${passMeta.badgeClass} shrink-0`}>
                        {passMeta.label}
                      </span>
                    </div>

                    <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                      <SalonPhoneInline
                        phone={pkg.clientPhone}
                        className="text-slate-700 dark:text-zinc-200 font-medium"
                        iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                      />
                      <div
                        className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words"
                        title={`Enrolled Package: ${pkg.packageName}`}
                      >
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Enrolled Package: </span>
                        <span className="font-medium">{pkg.packageName}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Sessions Remaining: </span>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          {pkg.remainingSessions}/{pkg.totalSessions} left
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Expiry Date: </span>
                        <span className={`font-medium ${expired && !exhausted ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                          {expiryDisplay}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
                    {active ? (
                      <button
                        type="button"
                        onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                        className="tahoe-touch-target relative h-[30px] w-full px-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] inline-flex items-center justify-center transition cursor-pointer"
                      >
                        Redeem Session
                      </button>
                    ) : (
                      <div className="h-[30px] flex items-center justify-center text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                        {expired && !exhausted ? 'Validity Expired' : 'All Sessions Used'}
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
              </div>
              </SalonZoomCanvas>
            </div>
          ) : (
          <div ref={loyaltyCanvasRef} data-salon-scroll-canvas="true" className="@container lg:flex-1 lg:min-h-0 flex flex-col lg:overflow-hidden">
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="border-b border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Client"
                      direction={passSort.field === 'client' ? passSort.direction : null}
                      onClick={() => {
                        setPassesPage(1);
                        setPassSort((prev) => toggleSalonSortState(prev, 'client', 'asc'));
                      }}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Enrolled Package"
                      direction={passSort.field === 'package' ? passSort.direction : null}
                      onClick={() => {
                        setPassesPage(1);
                        setPassSort((prev) => toggleSalonSortState(prev, 'package', 'asc'));
                      }}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Sessions Remaining"
                      direction={passSort.field === 'remaining' ? passSort.direction : null}
                      onClick={() => {
                        setPassesPage(1);
                        setPassSort((prev) => toggleSalonSortState(prev, 'remaining', 'desc'));
                      }}
                    />
                  </th>
                  <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Expiry Date"
                      direction={passSort.field === 'expiry' ? passSort.direction : null}
                      onClick={() => {
                        setPassesPage(1);
                        setPassSort((prev) => toggleSalonSortState(prev, 'expiry', 'asc'));
                      }}
                    />
                  </th>
                  <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Status"
                      direction={passSort.field === 'status' ? passSort.direction : null}
                      onClick={() => {
                        setPassesPage(1);
                        setPassSort((prev) => toggleSalonSortState(prev, 'status', 'asc'));
                      }}
                    />
                  </th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Action</th>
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
                    const isPassSelected = Boolean(activePassId && pkg.packageId === activePassId);
                    const tier = resolveClientMembershipTier(clientDirectory, {
                      clientId: pkg.clientId,
                      clientPhone: pkg.clientPhone,
                    });
                    return (
                    <tr
                      key={pkg.packageId || idx}
                      data-salon-selected={isPassSelected ? 'true' : undefined}
                      className={isPassSelected ? 'salon-row-selected' : undefined}
                    >
                      <td className="py-2.5 px-3 text-left align-middle">
                        <SalonClientTierName name={pkg.clientName} tier={tier} variant="table" />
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
                        {(() => {
                          const passMeta = getLoyaltyPassStatusMeta(active, expired, exhausted);
                          return (
                            <span className={passMeta.badgeClass}>
                              {passMeta.label}
                            </span>
                          );
                        })()}
                      </td>

                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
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

          {/* Mobile List (< md) & Tablet Cards (768px-1023px) for Active Packages */}
          {paginatedActivePackages.length === 0 ? (
            <div className="lg:hidden py-10 text-center text-slate-400">
              <Layers className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
              <p className="font-semibold text-xs">No matching package enrollments found</p>
            </div>
          ) : (
            <>
              <SalonMobileListContainer>
                {paginatedActivePackages.map((pkg, idx) => {
                  const expired = isPassExpired(pkg);
                  const exhausted = pkg.remainingSessions <= 0;
                  const active = !expired && !exhausted;
                  const tier = resolveClientMembershipTier(clientDirectory, {
                    clientId: pkg.clientId,
                    clientPhone: pkg.clientPhone,
                  });
                  const passMeta = getLoyaltyPassStatusMeta(active, expired, exhausted);
                  const expiryDisplay = pkg.expiryDate
                    ? new Date(pkg.expiryDate).toLocaleDateString('en-GB')
                    : 'No expiry';
                  return (
                    <SalonMobileListRow
                      key={`mob_list_pkg_${pkg.packageId || idx}`}
                      onClick={
                        active
                          ? () => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName)
                          : undefined
                      }
                      title={<SalonClientTierName name={pkg.clientName} tier={tier} variant="table" />}
                      subtitle={`${pkg.packageName} · ${pkg.remainingSessions}/${pkg.totalSessions} left · ${expiryDisplay}`}
                      statusPill={<span className={passMeta.badgeClass}>{passMeta.label}</span>}
                      actions={
                        active
                          ? [
                              {
                                id: 'redeem',
                                label: 'Redeem Session',
                                icon: <Check className="w-3.5 h-3.5" />,
                                tone: 'primary',
                                onClick: () =>
                                  handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName),
                              },
                            ]
                          : []
                      }
                    />
                  );
                })}
              </SalonMobileListContainer>
              <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2`}>
              {paginatedActivePackages.map((pkg, idx) => {
                const expired = isPassExpired(pkg);
                const exhausted = pkg.remainingSessions <= 0;
                const active = !expired && !exhausted;
                const tier = resolveClientMembershipTier(clientDirectory, {
                  clientId: pkg.clientId,
                  clientPhone: pkg.clientPhone,
                });
                const passMeta = getLoyaltyPassStatusMeta(active, expired, exhausted);
                const expiryDisplay = pkg.expiryDate
                  ? new Date(pkg.expiryDate).toLocaleDateString('en-GB')
                  : 'No expiry';
                return (
                <div key={pkg.packageId || idx} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 min-w-0">
                      <SalonClientTierName
                        name={pkg.clientName}
                        tier={tier}
                        variant="card"
                        className="min-w-0 flex-1 truncate"
                      />
                      <span className={`${passMeta.badgeClass} shrink-0`}>
                        {passMeta.label}
                      </span>
                    </div>
                    <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                      <SalonPhoneInline
                        phone={pkg.clientPhone}
                        className="text-slate-700 dark:text-zinc-200 font-medium"
                        iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                      />
                      <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words leading-snug">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Enrolled Package: </span>
                        <span className="font-medium">{pkg.packageName}</span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Sessions Remaining: </span>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          {pkg.remainingSessions}/{pkg.totalSessions} left
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-zinc-200">
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Expiry Date: </span>
                        <span className={`font-medium ${expired && !exhausted ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                          {expiryDisplay}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-slate-100 dark:border-white/[0.07]">
                    {active ? (
                      <button
                        type="button"
                        onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                        className="tahoe-touch-target relative min-h-[34px] w-full px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white/[0.08] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] cursor-pointer"
                      >
                        Redeem Session
                      </button>
                    ) : (
                      <div className="text-center text-[11px] font-medium text-slate-400 dark:text-zinc-500 py-1">
                        {expired && !exhausted ? 'Validity Expired' : 'All Sessions Used'}
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
            </>
          )}
          </div>
          </div>
          )}
        </div>
        </div>
      )}

      {/* ── TAB 4: PROMO COUPONS & VALIDITY GOVERNANCE ── */}
      {activeTab === 'coupons' && (
        <SalonCouponsContent
          coupons={sortedCoupons}
          totalCouponsCount={coupons.length}
          paginatedCoupons={paginatedCoupons}
          viewMode={couponsViewMode}
          dynamicPageSize={dynamicPageSize}
          highlightedId={highlightedLoyaltyId}
          selectedCouponId={activeCouponId}
          canvasRef={loyaltyCanvasRef}
          couponSort={couponSort}
          onSortCoupon={(field) => {
            setCouponsPage(1);
            setCouponSort((prev) =>
              toggleSalonSortState(
                prev,
                field,
                field === 'discount' || field === 'usage' ? 'desc' : 'asc'
              )
            );
          }}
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
          onCreateCoupon={() => handleToggleCreateCoupon()}
          onResetFilters={handleResetLoyaltyFilters}
        />
      )}

      {/* ── TAB 5: DIGITAL & PHYSICAL GIFT CARDS ── */}
      {activeTab === 'gift_cards' && (
        <SalonGiftCardsContent
          giftCards={sortedGiftCards}
          totalGiftCardsCount={giftCards.length}
          paginatedGiftCards={paginatedGiftCards}
          viewMode={giftCardsViewMode}
          dynamicPageSize={dynamicPageSize}
          highlightedId={highlightedLoyaltyId}
          selectedGiftCardId={activeGiftCardId}
          nowRefMs={nowRefMs}
          canvasRef={loyaltyCanvasRef}
          giftCardSort={giftCardSort}
          onSortGiftCard={(field) => {
            setGiftCardsPage(1);
            setGiftCardSort((prev) =>
              toggleSalonSortState(prev, field, field === 'balance' ? 'desc' : 'asc')
            );
          }}
          onPageChange={setGiftCardsPage}
          onViewModeChange={setGiftCardsViewMode}
          onPulse={triggerLoyaltyPulse}
          onInspectCard={handleInspectGiftCard}
          onVoidCard={handleVoidGiftCard}
          onFilterByStatus={(st) => {
            setSelectedGiftCardStatus(st);
            handleResetPageOnFilter();
          }}
          onIssueGiftCard={() => handleToggleIssueGiftCard()}
          onResetFilters={handleResetLoyaltyFilters}
        />
      )}
      </div>

      <SalonSplitInspector
        isOpen={isLoyaltyInspectorOpen}
        panelKey={loyaltyPanelKey}
        onClose={closeAllLoyaltyInspectors}
        surface="slate"
        size={
          isCreateTemplateModalOpen ||
          isCouponModalOpen ||
          isIssueGiftCardOpen ||
          Boolean(viewingGiftCard) ||
          isSellPackageModalOpen ||
          Boolean(liveViewingTemplate)
            ? 'standard'
            : 'compact'
        }
        ariaLabel="Loyalty Inspector"
      >
      {/* ── View Drawer: Package Template (Image 1 Pattern) ── */}
      {loyaltyPanelKey?.startsWith('loyalty-template-detail-') && liveViewingTemplate && (() => {
        const tmpl = liveViewingTemplate;
        const priceNum = Number(tmpl.price || 0);
        const savingsNum = Number(tmpl.savingsAmount || 0);
        const originalNum = priceNum + savingsNum;
        const savingsPct = originalNum > 0 && savingsNum > 0 ? Math.round((savingsNum / originalNum) * 100) : 0;
        const sessionsCount = Math.max(1, Number(tmpl.sessionsCount || 1));
        const perSessionRate = Math.round(priceNum / sessionsCount);
        const isActiveTpl = tmpl.isActive !== false;
        const includedServicesText =
          tmpl.servicesIncluded && tmpl.servicesIncluded.length > 0
            ? tmpl.servicesIncluded
                .map((s) => `${s.quantity || sessionsCount}× ${s.serviceName}`)
                .join(', ')
            : null;

        return (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Header: Package Name + Status Pill + Close X */}
            <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                <h2 className="text-[15px] font-bold tracking-tight leading-snug text-slate-900 dark:text-white whitespace-normal break-words">
                  {tmpl.name}
                </h2>
                <span
                  className={`${SALON_STATUS_BADGE_BASE} ${
                    isActiveTpl
                      ? SALON_BENTO_STATUS_SURFACES.sage
                      : SALON_BENTO_STATUS_SURFACES.pastelYellow
                  }`}
                >
                  {isActiveTpl ? 'Active' : 'Inactive'}
                </span>
              </div>
              <button
                type="button"
                onClick={closeAllLoyaltyInspectors}
                aria-label="Close package template details"
                className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Sectioned Overview Cards */}
            <div
              data-testid="loyalty-template-overview-body"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-3 space-y-2.5"
            >
              <SalonInspectorOverviewCard title="Package Overview">
                <SalonInspectorKvRow label="Package Name" value={tmpl.name} emphasis />
                <SalonInspectorKvRow label="Category" value={tmpl.category || 'Hair Therapy'} />
                <SalonInspectorKvRow label="Callout Label" value={tmpl.badgeText || null} />
                <SalonInspectorKvRow
                  label="Sessions"
                  value={`${sessionsCount} Treatments`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Validity"
                  value={`${tmpl.validityDays || 90} Days`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Primary Service"
                  value={includedServicesText}
                />
                {Array.isArray(tmpl.includedServices) && tmpl.includedServices.length > 0 && (
                  <SalonInspectorKvRow
                    label="Eligible Services"
                    value={tmpl.includedServices.join(', ')}
                  />
                )}
                <SalonInspectorKvRow
                  label="Description"
                  value={tmpl.description?.trim() || null}
                />
              </SalonInspectorOverviewCard>

              <SalonInspectorOverviewCard title="Pricing & Value">
                <SalonInspectorKvRow
                  label="Offer Price"
                  value={`₹${priceNum.toLocaleString('en-IN')}`}
                  emphasis
                  tabular
                />
                <SalonInspectorKvRow
                  label="Retail Value"
                  value={`₹${originalNum.toLocaleString('en-IN')}`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Client Savings"
                  value={
                    savingsNum > 0 ? (
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        ₹{savingsNum.toLocaleString('en-IN')}{savingsPct > 0 ? ` (${savingsPct}% Off)` : ''}
                      </span>
                    ) : (
                      '₹0'
                    )
                  }
                  emphasis={savingsNum > 0}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Rate / Session"
                  value={`₹${perSessionRate.toLocaleString('en-IN')}`}
                  tabular
                />
              </SalonInspectorOverviewCard>
            </div>
          </div>
        );
      })()}
      {/* ── Modal: Adjust Points ── */}
      {isAdjustPointsModalOpen && selectedClient && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Adjust Loyalty Points</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              aria-label="Close points inspector"
              className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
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
            topBanner={
              formError ? (
                <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                  {formError}
                </div>
              ) : undefined
            }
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
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white"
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
              <h3 className="text-base md:text-sm font-semibold text-slate-900 dark:text-white truncate">Assign Membership Tier</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              aria-label="Close tier inspector"
              className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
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
            topBanner={
              formError ? (
                <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                  {formError}
                </div>
              ) : undefined
            }
            cancelButtonClassName="h-10 md:h-9 px-4 text-sm md:text-xs font-medium"
            submitButtonClassName="h-10 md:h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm md:text-xs font-medium cursor-pointer disabled:opacity-50"
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'tier-client',
                content: (
                  <div className="px-3.5 py-2.5 md:p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-0.5">
                    <div className="text-sm md:text-xs font-semibold text-slate-900 dark:text-white truncate">{selectedClient.name}</div>
                    <div className="text-xs md:text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">{selectedClient.phone}</div>
                  </div>
                ),
              },
              {
                id: 'tier-select',
                content: (
                  <div className="min-w-0">
                    <label className="block text-xs md:text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1.5 md:mb-1">
                      Select Membership Tier
                    </label>
                    <SalonSelect
                      value={newTier}
                      onChange={e => setNewTier(e.target.value as 'Platinum' | 'Gold' | 'Silver' | 'None')}
                      className="w-full min-w-0 min-h-[44px] md:min-h-[36px] h-auto py-2.5 px-3 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-medium text-sm md:text-xs leading-snug cursor-pointer"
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
              className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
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
            topBanner={
              formError ? (
                <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                  {formError}
                </div>
              ) : undefined
            }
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
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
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
                        className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white cursor-pointer"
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
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white"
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
                        required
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
                        min="1"
                        required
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
                        min="1"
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
                  <div className="space-y-2.5 min-w-0">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Primary Service
                      </label>
                      <SalonSelect
                        searchable
                        searchPlaceholder="Select treatment — type name"
                        value={templateForm.serviceName}
                        onChange={e => setTemplateForm({ ...templateForm, serviceName: e.target.value })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white cursor-pointer"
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

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Eligible Redeem Services (Whitelist)
                        </label>
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                          {templateForm.includedServices.length === 0
                            ? 'All services'
                            : `${templateForm.includedServices.length} selected`}
                        </span>
                      </div>
                      <div className="max-h-24 overflow-y-auto scrollbar-none p-2 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex flex-wrap gap-1.5">
                        {serviceOptions.length === 0 ? (
                          <span className="text-[11px] text-slate-400">No catalog services loaded</span>
                        ) : (
                          serviceOptions.map((s) => {
                            const selected = templateForm.includedServices.includes(s.name);
                            return (
                              <button
                                key={`inc-${s._id}`}
                                type="button"
                                onClick={() =>
                                  setTemplateForm((prev) => {
                                    const exists = prev.includedServices.includes(s.name);
                                    return {
                                      ...prev,
                                      includedServices: exists
                                        ? prev.includedServices.filter((n) => n !== s.name)
                                        : [...prev.includedServices, s.name],
                                    };
                                  })
                                }
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                  selected
                                    ? 'bg-[#0f766e] text-white border-[#0f766e] dark:bg-teal-600 dark:border-teal-500'
                                    : 'bg-white/90 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 border-slate-200/85 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.1]'
                                }`}
                              >
                                {s.name}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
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
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white resize-none"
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
            <div className="flex items-center gap-1.5 shrink-0">
              {onNavigateToPOS && (
                <button
                  type="button"
                  onClick={() => onNavigateToPOS(sellForm.templateId || '__packages_tab__')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer transition whitespace-nowrap"
                >
                  Open in POS
                </button>
              )}
              <button
                type="button"
                onClick={closeAllLoyaltyInspectors}
                aria-label="Close package enrollment"
                className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <SalonPagedForm
            resetKey={`sell-pkg-${isSellPackageModalOpen}`}
            onSubmit={handleSellPackage}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Confirm Enrollment"
            submittingLabel="Enrolling..."
            isSubmitting={submitting}
            topBanner={
              formError ? (
                <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                  {formError}
                </div>
              ) : undefined
            }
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
                      searchable
                      searchPlaceholder="Choose Client — type name or phone"
                      value={sellForm.clientId}
                      onChange={e => {
                        setSellForm({ ...sellForm, clientId: e.target.value });
                        setAppliedSellCoupon(null);
                        setSellCouponError(null);
                      }}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white cursor-pointer font-bold"
                    >
                      <option value="">Choose Client</option>
                      {(allClientsForEnroll.length > 0 ? allClientsForEnroll : members).map(m => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.phone}) · {getClientTierLabel(m.membershipTier)}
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
                      searchable
                      searchPlaceholder="Choose Package Definition — type name"
                      value={sellForm.templateId}
                      onChange={e => {
                        setSellForm({ ...sellForm, templateId: e.target.value });
                        setAppliedSellCoupon(null);
                        setSellCouponError(null);
                      }}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white cursor-pointer font-bold"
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
                  const taxableBeforeGst = Math.max(0, Math.round((baseFee - discountAmt) * 100) / 100);
                  const gstPct = sellForm.paymentMethod === 'Complimentary' ? 0 : (sellApplyGst ? pkgDefaultGstRate : 0);
                  const gstAmt = Math.round(taxableBeforeGst * gstPct) / 100;
                  const netFee = Math.round((taxableBeforeGst + gstAmt) * 100) / 100;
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
                          className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white uppercase tabular-nums focus:outline-none disabled:opacity-50"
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
                        <div className="p-2.5 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-1 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={sellApplyGst}
                                disabled={sellForm.paymentMethod === 'Complimentary'}
                                onChange={(e) => setSellApplyGst(e.target.checked)}
                                className="rounded accent-teal-600"
                              />
                              <span>Include GST ({pkgDefaultGstRate}%)</span>
                            </label>
                            <span className="tabular-nums">
                              {gstPct > 0 ? `+₹${gstAmt.toLocaleString('en-IN')}` : '₹0'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Net Payable</span>
                            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {sellForm.paymentMethod === 'Complimentary'
                                ? '₹0 (Complimentary)'
                                : `₹${netFee.toLocaleString('en-IN')}`}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })(),
              },
              {
                id: 'sell-payment-mode',
                content: (() => {
                  const chosenTmpl = templates.find(t => t._id === sellForm.templateId);
                  const chosenClient = (allClientsForEnroll.length > 0 ? allClientsForEnroll : members).find(
                    m => m._id === sellForm.clientId
                  );
                  const baseFee = chosenTmpl?.price || 0;
                  const discountAmt = appliedSellCoupon ? Math.min(baseFee, appliedSellCoupon.discountAmount) : 0;
                  const taxableBeforeGst = Math.max(0, Math.round((baseFee - discountAmt) * 100) / 100);
                  const gstPct = sellForm.paymentMethod === 'Complimentary' ? 0 : (sellApplyGst ? pkgDefaultGstRate : 0);
                  const netFee = Math.round((taxableBeforeGst + Math.round(taxableBeforeGst * gstPct) / 100) * 100) / 100;
                  const splitTotal = Math.round(
                    ((Number(sellSplit.cash) || 0) +
                      (Number(sellSplit.upi) || 0) +
                      (Number(sellSplit.card) || 0) +
                      (Number(sellSplit.wallet) || 0)) *
                      100
                  ) / 100;
                  const remaining = Math.round((netFee - splitTotal) * 100) / 100;

                  return (
                    <div className="space-y-2.5 min-w-0">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Mode (Generates Invoice &amp; Points)
                        </label>
                        <SalonSelect
                          value={sellForm.paymentMethod}
                          onChange={e => {
                            const nextMode = e.target.value as 'UPI' | 'Cash' | 'Card' | 'Wallet' | 'Split' | 'Complimentary';
                            setSellForm({
                              ...sellForm,
                              paymentMethod: nextMode,
                            });
                            if (nextMode === 'Split' && netFee > 0) {
                              setSellSplit({
                                cash: '0',
                                upi: String(netFee),
                                card: '0',
                                wallet: '0',
                              });
                            }
                          }}
                          className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-0 text-base lg:text-xs text-slate-900 dark:text-white cursor-pointer font-semibold"
                        >
                          <option value="UPI">UPI / QR Payment</option>
                          <option value="Card">Debit / Credit Card</option>
                          <option value="Cash">Cash Counter</option>
                          <option value="Wallet">Deduct from Client Wallet</option>
                          <option value="Split">Split Payment (Cash + UPI + Card + Wallet)</option>
                          <option value="Complimentary">Complimentary Gift (₹0 Invoice)</option>
                        </SalonSelect>
                      </div>

                      {sellForm.paymentMethod === 'Split' && (
                        <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/85 dark:border-white/10 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-slate-700 dark:text-zinc-200">4-Way Split Breakdown</span>
                            <span
                              className={`tabular-nums ${
                                Math.abs(remaining) <= 1
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {Math.abs(remaining) <= 1
                                ? 'Balanced'
                                : remaining > 0
                                ? `₹${remaining.toLocaleString('en-IN')} left`
                                : `Over by ₹${Math.abs(remaining).toLocaleString('en-IN')}`}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400 mb-0.5">
                                Cash (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={sellSplit.cash}
                                onChange={(e) => setSellSplit((prev) => ({ ...prev, cash: e.target.value }))}
                                className="w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400 mb-0.5">
                                UPI (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={sellSplit.upi}
                                onChange={(e) => setSellSplit((prev) => ({ ...prev, upi: e.target.value }))}
                                className="w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400 mb-0.5">
                                Card (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={sellSplit.card}
                                onChange={(e) => setSellSplit((prev) => ({ ...prev, card: e.target.value }))}
                                className="w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400 mb-0.5">
                                Wallet (Bal: ₹{Math.round(chosenClient?.walletBalance || 0).toLocaleString('en-IN')})
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={sellSplit.wallet}
                                onChange={(e) => setSellSplit((prev) => ({ ...prev, wallet: e.target.value }))}
                                className="w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })(),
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
          formError={formError}
          onSubmit={handleSaveCoupon}
          onClose={closeAllLoyaltyInspectors}
        />
      )}

      {/* ── Modal: Issue New Gift Card ── */}
      {isIssueGiftCardOpen && (
        <SalonGiftCardIssueForm
          form={giftCardForm}
          setForm={setGiftCardForm}
          submitting={submitting}
          formError={formError}
          onSubmit={handleIssueGiftCard}
          onClose={closeAllLoyaltyInspectors}
        />
      )}

      {/* ── Inspector: View Gift Card + QR + Void ── */}
      {viewingGiftCard && !isIssueGiftCardOpen && (
        <SalonGiftCardInspectorDrawer
          card={viewingGiftCard}
          nowRefMs={nowRefMs}
          onClose={closeAllLoyaltyInspectors}
          onVoidCard={handleVoidGiftCard}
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
            : confirmAction?.kind === 'void-gift-card'
            ? 'Void Gift Card'
            : 'Delete Package Template'
        }
        description={
          confirmAction?.kind === 'redeem'
            ? `Redeem 1 treatment session from ${confirmAction.clientName || 'this client'}'s pass?`
            : confirmAction?.kind === 'delete-coupon'
            ? `Delete promo coupon ${confirmAction.couponCode || ''}? Earlier invoices keep their recorded discount.`
            : confirmAction?.kind === 'void-gift-card'
            ? `Void gift card ${confirmAction.giftCardCode || ''}? Unused balance can no longer be redeemed at POS.`
            : `Delete package template${confirmAction?.templateName ? ` "${confirmAction.templateName}"` : ''}? Active client passes issued earlier remain valid.`
        }
        confirmLabel={
          confirmAction?.kind === 'redeem'
            ? 'Redeem Session'
            : confirmAction?.kind === 'delete-coupon'
            ? 'Delete Coupon'
            : confirmAction?.kind === 'void-gift-card'
            ? 'Void Card'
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

