'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  LayoutGrid,
  List,
  MapPin,
  Minus,
  Palette,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  openWeddingPreviewTab,
  resolveWeddingLifecycleStage,
  WEDDING_LIFECYCLE_META,
  type WeddingLifecycleStage,
} from '@/weds/lib/weddingLifecycle';
import {
  COMMUNITY_TONE_RECOMMENDATIONS,
  VENUE_SETTING_OPTIONS,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import {
  WEDDING_COUNTRY_TIMEZONES,
  WeddingDietaryPresetKey,
  detectCountryFromTimezone,
  getTimezoneForCountry,
} from '@/weds/lib/weddingSetupConstants';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import {
  paginateSalonItems,
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '@/components/salon/shared/SalonStatusTheme';
import {
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle, pluralize } from './WeddingFormControls';
import { WeddingBillingCheckoutPanel } from './WeddingBillingCheckoutPanel';

type WeddingCommunityKey =
  | 'hindu'
  | 'jain'
  | 'sikh'
  | 'muslim'
  | 'christian'
  | 'interfaith'
  | 'other';

const COMMUNITY_OPTIONS: Array<{
  key: WeddingCommunityKey;
  label: string;
  ceremoniesHint: string;
  defaultTonePack: string;
  defaultTheme: string;
  defaultCrest: string;
}> = [
  {
    key: 'hindu',
    label: 'Hindu',
    ceremoniesHint: 'Haldi, Mehendi, Sangeet, Pheras & Reception',
    defaultTonePack: 'pack_marwari_roman',
    defaultTheme: 'royal_rajasthani',
    defaultCrest: '|| Shree Ganeshay Namah ||',
  },
  {
    key: 'jain',
    label: 'Jain',
    ceremoniesHint: 'Pithi, Mehendi, Sangeet, Hast Melap & Reception',
    defaultTonePack: 'pack_jain_gujarati',
    defaultTheme: 'jain_sangam',
    defaultCrest: '|| Jai Jinendra ||',
  },
  {
    key: 'sikh',
    label: 'Sikh',
    ceremoniesHint: 'Maiyan, Chooda, Jaggo, Anand Karaj & Reception',
    defaultTonePack: 'pack_punjabi_warm',
    defaultTheme: 'anand_karaj',
    defaultCrest: '|| Ik Onkar ||',
  },
  {
    key: 'muslim',
    label: 'Muslim',
    ceremoniesHint: 'Dholki, Mehendi, Nikah & Walima',
    defaultTonePack: 'pack_nikah_adaab',
    defaultTheme: 'classic_nikah',
    defaultCrest: 'Bismillah-ir-Rahman-ir-Rahim',
  },
  {
    key: 'christian',
    label: 'Christian',
    ceremoniesHint: 'Roce / Toast, Church Ceremony & Reception',
    defaultTonePack: 'pack_modern_en',
    defaultTheme: 'christian_grace',
    defaultCrest: 'With God’s Blessings',
  },
  {
    key: 'interfaith',
    label: 'Interfaith / Fusion',
    ceremoniesHint: 'Welcome Soiree, Dual Ceremonies & Reception',
    defaultTonePack: 'pack_modern_en',
    defaultTheme: 'minimal_ivory',
    defaultCrest: 'With Love & Blessings',
  },
  {
    key: 'other',
    label: 'Other / Custom',
    ceremoniesHint: 'Welcome, Main Ceremony & Celebration Dinner',
    defaultTonePack: 'pack_modern_en',
    defaultTheme: 'minimal_ivory',
    defaultCrest: '',
  },
];

interface WeddingPortfolioViewProps {
  agency: any;
  currentUser?: any;
  isDevMode?: boolean;
  weddings: any[];
  demoWedding?: any | null;
  activeWeddingId: string | null;
  demoVisibility: any;
  tonePacks: any[];
  host: string;
  showKpiWidgets: boolean;
  launchpad?: {
    hasConfiguredWaba?: boolean;
    hasRealWedding?: boolean;
    hasImportedContacts?: boolean;
    launchpadDismissed?: boolean;
  } | null;
  onSelectWedding: (weddingId: string) => void;
  onWeddingCreated?: (wedding: any) => void;
  onOpenDemoWorkspace?: (demoWedding: any) => void;
  onRefresh: () => Promise<void> | void;
  onNavigateSubTab: (subTab: string) => void;
}

const PLAN_LABELS: Record<string, string> = {
  free_sandbox: 'Free Sandbox',
  single_event: '1-Event Plan',
  season_pack: 'Season Pack',
  pro_agency: 'Agency Pro',
  custom_plan: 'Custom Plan',
};

export function WeddingPortfolioView({
  agency,
  currentUser,
  isDevMode = false,
  weddings,
  demoWedding: demoWeddingProp = null,
  activeWeddingId,
  demoVisibility,
  tonePacks,
  host,
  showKpiWidgets,
  launchpad = null,
  onSelectWedding,
  onWeddingCreated,
  onOpenDemoWorkspace,
  onRefresh,
  onNavigateSubTab,
}: WeddingPortfolioViewProps) {
  const isAgencySuperAdmin =
    !currentUser || (currentUser.agencyRole || 'super_admin') === 'super_admin';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WeddingLifecycleStage>('all');
  const [accessFilter, setAccessFilter] = useState<'all' | 'edit' | 'view'>('all');
  const [sortBy, setSortBy] = useState<'upcoming' | 'title' | 'recent'>('upcoming');
  const [stageOpen, setStageOpen] = useState(true);
  const [accessOpen, setAccessOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [rightDrawer, setRightDrawer] = useState<'view' | 'create' | 'plan' | 'edit' | 'demo' | null>(null);
  const [viewingWedding, setViewingWedding] = useState<any | null>(null);
  const [localDemoWedding, setLocalDemoWedding] = useState<any | null>(demoWeddingProp);
  const [demoLoading, setDemoLoading] = useState(false);
  const [editingWedding, setEditingWedding] = useState<any | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [showAdvancedSlug, setShowAdvancedSlug] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissingLaunchpad, setDismissingLaunchpad] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [planConfirm, setPlanConfirm] = useState<{
    anchorEl: HTMLElement | null;
    title: string;
    description: string;
    confirmLabel: string;
    payload: {
      action: 'select_plan' | 'add_custom_events' | 'dev_topup';
      planType?: string;
      customEventsCount?: number;
      maxGuestsPerWedding?: number;
    };
    successLabel: string;
  } | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const filterCtrl = useSalonFilterController(
    'wedding_portfolio_filters',
    false,
    rightDrawer !== null,
    'wedding-os-workspace'
  );
  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (accessFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'upcoming' ? 1 : 0);
  const [highlightedWeddingId, triggerWeddingPulse] = useSalonAtlasReturnPulse();

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  // Create / Edit Wedding drawer fields (SalonPagedForm — zero long scroll)
  const [partner1, setPartner1] = useState('');
  const [partner2, setPartner2] = useState('');
  const [brideParents, setBrideParents] = useState('');
  const [groomParents, setGroomParents] = useState('');
  const [subdomainSlug, setSubdomainSlug] = useState('');
  const [weddingMode, setWeddingMode] = useState<'destination' | 'local'>('destination');
  const [venueCity, setVenueCity] = useState('Udaipur');
  const [venueCountry, setVenueCountry] = useState('IN');
  const [venueTimezone, setVenueTimezone] = useState('Asia/Kolkata');
  const [venueName, setVenueName] = useState('');
  const [venueMapUrl, setVenueMapUrl] = useState('');
  const [venueSetting, setVenueSetting] = useState<WeddingVenueSetting>('palace_fort');
  const [community, setCommunity] = useState<WeddingCommunityKey>('hindu');
  const [customCommunityLabel, setCustomCommunityLabel] = useState('');
  const [dietaryPreset, setDietaryPreset] = useState<WeddingDietaryPresetKey>('non_veg_bar');
  const [autoSeedCeremonies, setAutoSeedCeremonies] = useState(true);
  const [tonePackKey, setTonePackKey] = useState('pack_marwari_roman');
  const [themePresetKey, setThemePresetKey] = useState('royal_rajasthani');
  const [sacredCrest, setSacredCrest] = useState('');
  // Lead Partner (persisted to Wedding + WeddingUser) & Optional First Family Host
  const [agencyTeamAdmins, setAgencyTeamAdmins] = useState<any[]>([]);
  const [leadPartnerName, setLeadPartnerName] = useState('');
  const [leadPartnerPhone, setLeadPartnerPhone] = useState('');
  const [initialHostName, setInitialHostName] = useState('');
  const [initialHostPhone, setInitialHostPhone] = useState('');
  const [editStatus, setEditStatus] = useState<'draft' | 'active' | 'live' | 'post_wedding' | 'archived'>('active');

  // Plan & Customized Events Builder state
  const [customEventsInput, setCustomEventsInput] = useState<string>('3');
  const customEventsCount = Math.min(100, Math.max(1, Number(customEventsInput) || 1));
  const [customGuestCap, setCustomGuestCap] = useState<number>(500);
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10)
  );

  useEffect(() => {
    setLocalDemoWedding(demoWeddingProp || null);
  }, [demoWeddingProp]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const ord = new URLSearchParams(window.location.search).get('wedding_order_id');
      if (ord && ord.startsWith('wed_ord_')) {
        setRightDrawer('plan');
      }
    } catch {
      // Ignore query parse issues
    }
  }, []);

  useEffect(() => {
    if (!viewingWedding?._id) return;
    const allKnown = (localDemoWedding || weddings.find((w) => w.isDemo))
      ? [...weddings, localDemoWedding || weddings.find((w) => w.isDemo)]
      : weddings;
    const fresh = allKnown.find((w: any) => w && String(w._id) === String(viewingWedding._id));
    if (fresh) setViewingWedding(fresh);
  }, [weddings, localDemoWedding, viewingWedding?._id]);

  const realWeddings = useMemo(() => weddings.filter((w) => !w.isDemo), [weddings]);
  const demoWedding = localDemoWedding || weddings.find((w) => w.isDemo) || null;
  const demoModeAvailable = Boolean(
    demoVisibility?.demoModeAvailable ?? demoVisibility?.demoVisible ?? isDevMode
  );

  const lifecycleCounts = useMemo(() => {
    const counts: Record<'all' | WeddingLifecycleStage, number> = {
      all: realWeddings.length,
      live: 0,
      active: 0,
      upcoming: 0,
      draft: 0,
      completed: 0,
    };
    realWeddings.forEach((w) => {
      const st = resolveWeddingLifecycleStage(w);
      counts[st] = (counts[st] || 0) + 1;
    });
    return counts;
  }, [realWeddings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = realWeddings.filter((w) => {
      const stage = resolveWeddingLifecycleStage(w);
      if (statusFilter !== 'all' && stage !== statusFilter) return false;
      if (accessFilter === 'view' && w.myAccess !== 'view') return false;
      if (accessFilter === 'edit' && w.myAccess === 'view') return false;
      if (!q) return true;
      return (
        String(w.title || '').toLowerCase().includes(q) ||
        String(w.subdomainSlug || '').toLowerCase().includes(q) ||
        String(w.venueCity || '').toLowerCase().includes(q) ||
        String(w.coupleNames?.partner1 || '').toLowerCase().includes(q) ||
        String(w.coupleNames?.partner2 || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') {
        return String(a.title || '').localeCompare(String(b.title || ''));
      }
      if (sortBy === 'recent') {
        return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
      }
      return new Date(a.startDate || 0).getTime() - new Date(b.startDate || 0).getTime();
    });
  }, [realWeddings, search, statusFilter, accessFilter, sortBy]);

  const atlasWeddingItems = useMemo(
    () =>
      filtered.map((w, index) => {
        const stage = resolveWeddingLifecycleStage(w);
        const lifecycle = WEDDING_LIFECYCLE_META[stage];
        const statusSurface =
          stage === 'live'
            ? SALON_BENTO_STATUS_SURFACES.teal
            : stage === 'active' || stage === 'upcoming'
            ? SALON_BENTO_STATUS_SURFACES.cerulean
            : stage === 'completed'
            ? SALON_BENTO_STATUS_SURFACES.sage
            : SALON_BENTO_STATUS_SURFACES.pastelYellow;
        return {
          id: String(w._id),
          index,
          title: `${w.coupleNames?.partner1 || ''} & ${w.coupleNames?.partner2 || ''}`.trim() || w.title,
          subtitle: `${w.venueCity || 'Destination'} · weds.tharo.tech/${w.subdomainSlug}`,
          metric: new Date(w.startDate).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
          statusLabel: lifecycle.label,
          statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
          secondaryBadge: w.myAccess === 'view' ? 'View Only' : 'Full Edit',
          domainGroup: lifecycle.label,
          dateValue: w.startDate,
          isSelected:
            (rightDrawer === 'view' && String(viewingWedding?._id) === String(w._id)) ||
            String(w._id) === activeWeddingId,
        };
      }),
    [filtered, rightDrawer, viewingWedding?._id, activeWeddingId]
  );

  const resetAllPortfolioFilters = () => {
    setStatusFilter('all');
    setAccessFilter('all');
    setSortBy('upcoming');
    setSearch('');
    setCurrentPage(1);
  };

  const isDemoWorkspaceActive = Boolean(
    demoWedding && activeWeddingId && String(demoWedding._id) === String(activeWeddingId)
  );

  const ent = agency?.entitlements || {};
  const credits = ent.eventCreditsRemaining ?? 0;
  const planType = ent.planType || 'free_sandbox';
  const planLabel = PLAN_LABELS[planType] || 'Custom Plan';
  const maxGuests = ent.maxGuestsPerWedding || 250;
  const realCount = realWeddings.length;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, accessFilter, sortBy]);

  useEffect(() => {
    if (rightDrawer !== 'create' && rightDrawer !== 'edit') return;
    weddingApiFetch('/planner/team')
      .then((res) => {
        if (Array.isArray(res?.admins)) setAgencyTeamAdmins(res.admins);
      })
      .catch(() => {});
  }, [rightDrawer]);

  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-portfolio',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterCtrl.isInlineDocked,
    isRightInspectorOpen: filterCtrl.isRightDocked,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 60,
    gridCardHeight: 236,
    mobileCardHeight: 170,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedWeddings, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: filtered,
    getItemId: (item) => String(item._id),
    activeId: viewingWedding?._id ? String(viewingWedding._id) : activeWeddingId,
    pageSize,
    currentPage: safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    viewingWedding?._id ? String(viewingWedding._id) : null,
    rightDrawer !== null && viewMode !== 'atlas'
  );

  const handlePlanUpdate = async (payload: {
    action: 'select_plan' | 'add_custom_events' | 'dev_topup';
    planType?: string;
    customEventsCount?: number;
    maxGuestsPerWedding?: number;
  }, successLabel: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch('/planner/agency/plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice(successLabel);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update wedding plan');
    } finally {
      setBusy(false);
    }
  };

  const openDemoModeDrawer = async () => {
    setRightDrawer('demo');
    if (demoWedding || !isAgencySuperAdmin || !demoModeAvailable) return;
    setDemoLoading(true);
    try {
      const res = await weddingApiFetch('/planner/demo');
      if (res?.wedding) {
        setLocalDemoWedding(res.wedding);
        await onRefresh();
      }
    } catch (err: any) {
      setNotice(err?.message || 'Unable to load Pre-Sale Demo sandbox');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/demo/reset', { method: 'POST' });
      if (res?.wedding) setLocalDemoWedding(res.wedding);
      setNotice('Pre-Sale Udaipur Demo reset cleanly (40 households, 5 ceremonies, 15 rooms). Real weddings untouched.');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to reset demo wedding');
    } finally {
      setBusy(false);
    }
  };

  const autoBuildSlug = (p1: string, p2: string, dateStr?: string) => {
    const c1 = p1.toLowerCase().replace(/[^a-z0-9-]+/g, '').slice(0, 12);
    const c2 = p2.toLowerCase().replace(/[^a-z0-9-]+/g, '').slice(0, 12);
    const yr = (dateStr || startDate || '').slice(0, 4);
    const yearSuffix = /^\d{4}$/.test(yr) ? `-${yr}` : '';
    if (!c1 && !c2) return '';
    return c1 && c2 ? `${c1}-${c2}${yearSuffix}` : `${c1 || c2}${yearSuffix}`;
  };

  const openCreateDrawer = () => {
    setEditingWedding(null);
    setPartner1('');
    setPartner2('');
    setBrideParents('');
    setGroomParents('');
    setSubdomainSlug('');
    setSlugTouched(false);
    setShowAdvancedSlug(false);
    setWeddingMode('destination');
    setVenueCity('Udaipur');
    setVenueCountry('IN');
    setVenueTimezone('Asia/Kolkata');
    setVenueName('');
    setVenueMapUrl('');
    setVenueSetting('palace_fort');
    setCommunity('hindu');
    setCustomCommunityLabel('');
    setDietaryPreset('non_veg_bar');
    setAutoSeedCeremonies(true);
    setTonePackKey('pack_marwari_roman');
    setThemePresetKey('royal_rajasthani');
    setSacredCrest('');
    setLeadPartnerName('');
    setLeadPartnerPhone('');
    setInitialHostName('');
    setInitialHostPhone('');
    setNotice(null);
    setRightDrawer('create');
  };

  const openViewDrawer = (w: any) => {
    setViewingWedding(w);
    setNotice(null);
    setRightDrawer('view');
  };

  const openEditDrawer = (w: any) => {
    setEditingWedding(w);
    setPartner1(w.coupleNames?.partner1 || '');
    setPartner2(w.coupleNames?.partner2 || '');
    setBrideParents(w.parentsNames?.brideParents || '');
    setGroomParents(w.parentsNames?.groomParents || '');
    setWeddingMode(w.weddingMode === 'local' ? 'local' : 'destination');
    setVenueCity(w.venueCity || 'Udaipur');
    setVenueCountry(detectCountryFromTimezone(w.venueTimezone, w.venueCountry));
    setVenueTimezone(w.venueTimezone || 'Asia/Kolkata');
    setVenueName(w.venueName || '');
    setVenueMapUrl(w.venueMapUrl || '');
    setVenueSetting((w.venueSetting as WeddingVenueSetting) || 'palace_fort');
    setCommunity((w.community as WeddingCommunityKey) || 'hindu');
    setCustomCommunityLabel(w.customCommunityLabel || '');
    setDietaryPreset((w.dietaryPreset as WeddingDietaryPresetKey) || 'non_veg_bar');
    setSacredCrest(w.sacredCrest || '');
    setStartDate(w.startDate ? new Date(w.startDate).toISOString().slice(0, 10) : startDate);
    setEndDate(w.endDate ? new Date(w.endDate).toISOString().slice(0, 10) : endDate);
    setLeadPartnerName(w.leadPartnerName || '');
    setLeadPartnerPhone(w.leadPartnerPhoneE164 || '');
    setEditStatus(w.status || 'active');
    setNotice(null);
    setRightDrawer('edit');
  };

  const handleSaveEditWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWedding?._id) return;
    setBusy(true);
    setNotice(null);
    try {
      const clampedEnd = endDate < startDate ? startDate : endDate;
      const cleanLeadPhone = leadPartnerPhone.trim();
      const res = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(editingWedding._id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          partner1: partner1.trim(),
          partner2: partner2.trim(),
          parentsNames: {
            brideParents: brideParents.trim(),
            groomParents: groomParents.trim(),
          },
          title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
          startDate,
          endDate: clampedEnd,
          weddingMode,
          community,
          customCommunityLabel: community === 'other' ? customCommunityLabel.trim() : '',
          dietaryPreset,
          venueCity: venueCity.trim(),
          venueCountry,
          venueTimezone: venueTimezone.trim() || 'Asia/Kolkata',
          venueName: venueName.trim(),
          venueMapUrl: venueMapUrl.trim(),
          venueSetting,
          sacredCrest,
          status: editStatus,
          leadPartnerName: cleanLeadPhone ? leadPartnerName.trim() : '',
          leadPartnerPhone: cleanLeadPhone,
          leadPartnerPhoneE164: cleanLeadPhone,
        }),
      });
      if (res?.wedding && String(viewingWedding?._id) === String(editingWedding._id)) {
        setViewingWedding(res.wedding);
      }
      setRightDrawer(null);
      setEditingWedding(null);
      setNotice('Wedding details and Lead Partner updated.');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update wedding details');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partner1.trim() || !partner2.trim()) {
      setNotice('Please enter both partner names.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const clampedEnd = endDate < startDate ? startDate : endDate;
      const customSlug = slugTouched && subdomainSlug.trim() ? subdomainSlug.trim().toLowerCase() : 'auto';
      const res = await weddingApiFetch('/planner/weddings', {
        method: 'POST',
        body: JSON.stringify({
          partner1: partner1.trim(),
          partner2: partner2.trim(),
          parentsNames: {
            brideParents: brideParents.trim() || undefined,
            groomParents: groomParents.trim() || undefined,
          },
          title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
          subdomainSlug: customSlug,
          startDate,
          endDate: clampedEnd,
          weddingMode,
          community,
          customCommunityLabel: community === 'other' ? customCommunityLabel.trim() || undefined : undefined,
          dietaryPreset,
          autoSeedCeremonies,
          venueCity: venueCity.trim(),
          venueCountry,
          venueTimezone: venueTimezone.trim() || 'Asia/Kolkata',
          venueName: venueName.trim() || undefined,
          venueMapUrl: venueMapUrl.trim() || undefined,
          venueSetting,
          tonePackKey,
          themePresetKey,
          sacredCrest,
          leadPartnerName: leadPartnerName.trim() || undefined,
          leadPartnerPhone: leadPartnerPhone.trim() || undefined,
          isDemo: false,
        }),
      });
      const created = res?.wedding;
      if (created?._id && initialHostName.trim() && initialHostPhone.trim()) {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(created._id)}/hosts/invite`, {
          method: 'POST',
          body: JSON.stringify({
            name: initialHostName.trim(),
            phone: initialHostPhone.trim(),
          }),
        }).catch(() => {});
      }
      setRightDrawer(null);
      setNotice(`Created "${created?.title}" — workspace is ready.`);
      if (created?._id && onWeddingCreated) {
        await onWeddingCreated(created);
      } else {
        await onRefresh();
        if (created?._id) onSelectWedding(String(created._id));
      }
    } catch (err: any) {
      setNotice(err?.message || 'Unable to create wedding');
    } finally {
      setBusy(false);
    }
  };

  const hasCreationCapacity =
    planType === 'pro_agency' ||
    credits > 0;

  const selectedCommunityMeta =
    COMMUNITY_OPTIONS.find((c) => c.key === community) || COMMUNITY_OPTIONS[0];
  const autoSlugPreview =
    (slugTouched && subdomainSlug.trim()) || autoBuildSlug(partner1, partner2, startDate) || 'couple-weds-2026';

  const editWeddingBlocks: SalonPagedFormBlock[] = editingWedding
    ? [
        {
          id: 'edit-couple',
          pageGroup: 0,
          content: (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Partner 1</span>
                  <input
                    type="text"
                    required
                    value={partner1}
                    onChange={(e) => setPartner1(e.target.value)}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Partner 2</span>
                  <input
                    type="text"
                    required
                    value={partner2}
                    onChange={(e) => setPartner2(e.target.value)}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Bride&apos;s Parents</span>
                  <input
                    type="text"
                    value={brideParents}
                    onChange={(e) => setBrideParents(e.target.value)}
                    placeholder="Mrs. & Mr. Verma"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Groom&apos;s Parents</span>
                  <input
                    type="text"
                    value={groomParents}
                    onChange={(e) => setGroomParents(e.target.value)}
                    placeholder="Mrs. & Mr. Kapoor"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
            </div>
          ),
        },
        {
          id: 'edit-dates-mode',
          pageGroup: 0,
          content: (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Start Date</span>
                  <SalonDatePicker
                    value={startDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setStartDate(nextStart);
                      if (endDate < nextStart) setEndDate(nextStart);
                    }}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-3 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">End Date</span>
                  <SalonDatePicker
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value < startDate ? startDate : e.target.value)}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-3 text-xs"
                  />
                </label>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Celebration Format</span>
                <SalonSegmentedControl
                  layoutId="edit-wedding-mode"
                  ariaLabel="Celebration format"
                  value={weddingMode}
                  onChange={(v) => setWeddingMode(v as 'destination' | 'local')}
                  options={[
                    { value: 'destination', label: 'Destination' },
                    { value: 'local', label: 'Local / City' },
                  ]}
                />
              </div>
            </div>
          ),
        },
        {
          id: 'edit-venue',
          pageGroup: 1,
          strictPageBreak: true,
          content: (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Country &amp; Timezone</span>
                  <SalonSelect
                    aria-label="Edit Wedding Country"
                    value={venueCountry}
                    onChange={(e) => {
                      const code = e.target.value;
                      setVenueCountry(code);
                      if (code !== 'CUSTOM') {
                        setVenueTimezone(getTimezoneForCountry(code, venueTimezone));
                      }
                    }}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    {WEDDING_COUNTRY_TIMEZONES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">City</span>
                  <input
                    type="text"
                    required
                    value={venueCity}
                    onChange={(e) => setVenueCity(e.target.value)}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              {venueCountry === 'CUSTOM' && (
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                    Custom IANA Timezone
                  </span>
                  <input
                    type="text"
                    value={venueTimezone}
                    onChange={(e) => setVenueTimezone(e.target.value)}
                    placeholder="e.g. Europe/Zurich"
                    className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                  />
                </label>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Status</span>
                  <SalonSelect
                    aria-label="Wedding status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="live">Live Now</option>
                    <option value="post_wedding">Post-Wedding Memories</option>
                    <option value="archived">Archived</option>
                  </SalonSelect>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Venue Setting</span>
                  <SalonSelect
                    aria-label="Edit Venue Setting"
                    value={venueSetting}
                    onChange={(e) => setVenueSetting(e.target.value as WeddingVenueSetting)}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    {VENUE_SETTING_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Primary Venue / Hotel Name</span>
                <input
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="e.g. Taj Lake Palace, Udaipur"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Primary Venue Google Maps Link</span>
                <input
                  type="url"
                  value={venueMapUrl}
                  onChange={(e) => setVenueMapUrl(e.target.value)}
                  placeholder="https://maps.google.com"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-tradition-culture',
          pageGroup: 2,
          strictPageBreak: true,
          content: (
            <div className="space-y-2.5">
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Community Tradition
                </span>
                <SalonSelect
                  aria-label="Edit Community Tradition"
                  value={community}
                  onChange={(e) => {
                    const nextComm = e.target.value as WeddingCommunityKey;
                    setCommunity(nextComm);
                    const meta = COMMUNITY_OPTIONS.find((c) => c.key === nextComm);
                    if (meta && !sacredCrest.trim()) setSacredCrest(meta.defaultCrest);
                  }}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                >
                  {COMMUNITY_OPTIONS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </SalonSelect>
              </div>
              {community === 'other' && (
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                    Custom Tradition Label
                  </span>
                  <input
                    type="text"
                    value={customCommunityLabel}
                    onChange={(e) => setCustomCommunityLabel(e.target.value)}
                    placeholder="e.g. Parsi, Sindhi, Buddhist"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              )}
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Family Dietary Preset
                </span>
                <SalonSegmentedControl
                  layoutId="edit-wedding-dietary-preset"
                  ariaLabel="Edit Family Dietary Preset"
                  value={dietaryPreset === 'custom' ? 'non_veg_bar' : dietaryPreset}
                  onChange={(v) => setDietaryPreset(v as WeddingDietaryPresetKey)}
                  options={[
                    { value: 'pure_veg', label: 'Pure Veg' },
                    { value: 'jain', label: 'Jain' },
                    { value: 'non_veg_bar', label: 'Non-Veg + Bar' },
                  ]}
                />
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Sacred Crest Line
                </span>
                <input
                  type="text"
                  value={sacredCrest}
                  onChange={(e) => setSacredCrest(e.target.value)}
                  placeholder="|| Shree Ganeshay Namah ||"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-lead-partner',
          pageGroup: 2,
          content: (
            <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Lead Partner Assignment
                </p>
                {(leadPartnerName || leadPartnerPhone) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLeadPartnerName('');
                      setLeadPartnerPhone('');
                    }}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Clear Lead
                  </button>
                )}
              </div>
              {agencyTeamAdmins.length > 0 && (
                <SalonSelect
                  aria-label="Quick-Pick Agency Lead Planner (Edit)"
                  value=""
                  onChange={(e) => {
                    const chosen = agencyTeamAdmins.find(
                      (a) => String(a.userId || a._id) === e.target.value
                    );
                    if (chosen) {
                      setLeadPartnerName(String(chosen.name || ''));
                      setLeadPartnerPhone(String(chosen.phoneE164 || ''));
                    }
                  }}
                  className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                >
                  <option value="">Quick-pick from Agency Team</option>
                  {agencyTeamAdmins.map((adm) => {
                    const id = String(adm.userId || adm._id);
                    return (
                      <option key={id} value={id}>
                        {adm.name} · {adm.phoneE164 || adm.email || 'Planner'}
                      </option>
                    );
                  })}
                </SalonSelect>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300">Partner Name</span>
                  <input
                    type="text"
                    value={leadPartnerName}
                    onChange={(e) => setLeadPartnerName(e.target.value)}
                    placeholder="e.g. Riya Kapoor"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300">WhatsApp Phone</span>
                  <input
                    type="tel"
                    value={leadPartnerPhone}
                    onChange={(e) => setLeadPartnerPhone(e.target.value)}
                    placeholder="+91 98201 11222"
                    className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                  />
                </label>
              </div>
            </div>
          ),
        },
      ]
    : [];

  const createWeddingBlocks: SalonPagedFormBlock[] = [
    {
      id: 'create-couple-parents',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Partner 1</span>
              <input
                type="text"
                required
                value={partner1}
                onChange={(e) => {
                  const v = e.target.value;
                  setPartner1(v);
                  if (!slugTouched) setSubdomainSlug(autoBuildSlug(v, partner2, startDate));
                }}
                placeholder="Priya"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Partner 2</span>
              <input
                type="text"
                required
                value={partner2}
                onChange={(e) => {
                  const v = e.target.value;
                  setPartner2(v);
                  if (!slugTouched) setSubdomainSlug(autoBuildSlug(partner1, v, startDate));
                }}
                placeholder="Pravin"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Bride&apos;s Parents</span>
              <input
                type="text"
                value={brideParents}
                onChange={(e) => setBrideParents(e.target.value)}
                placeholder="Mrs. & Mr. Verma"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Groom&apos;s Parents</span>
              <input
                type="text"
                value={groomParents}
                onChange={(e) => setGroomParents(e.target.value)}
                placeholder="Mrs. & Mr. Kapoor"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Start Date</span>
              <SalonDatePicker
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (endDate < nextStart) setEndDate(nextStart);
                  if (!slugTouched) setSubdomainSlug(autoBuildSlug(partner1, partner2, nextStart));
                }}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">End Date</span>
              <SalonDatePicker
                value={endDate}
                onChange={(e) => setEndDate(e.target.value < startDate ? startDate : e.target.value)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
              />
            </label>
          </div>
        </div>
      ),
    },
    {
      id: 'create-venue-tradition',
      pageGroup: 1,
      strictPageBreak: true,
      content: (
        <div className="space-y-2.5">
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Celebration Mode</span>
            <SalonSegmentedControl
              layoutId="create-wedding-mode"
              ariaLabel="Celebration mode"
              value={weddingMode}
              onChange={(v) => setWeddingMode(v as 'destination' | 'local')}
              options={[
                { value: 'destination', label: 'Destination' },
                { value: 'local', label: 'Local / City' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Country &amp; Timezone</span>
              <SalonSelect
                aria-label="Wedding Country"
                value={venueCountry}
                onChange={(e) => {
                  const code = e.target.value;
                  setVenueCountry(code);
                  if (code !== 'CUSTOM') {
                    setVenueTimezone(getTimezoneForCountry(code, venueTimezone));
                  }
                }}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                {WEDDING_COUNTRY_TIMEZONES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </SalonSelect>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">City</span>
              <input
                type="text"
                required
                value={venueCity}
                onChange={(e) => setVenueCity(e.target.value)}
                placeholder="Udaipur"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
          {venueCountry === 'CUSTOM' && (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Custom IANA Timezone
              </span>
              <input
                type="text"
                value={venueTimezone}
                onChange={(e) => setVenueTimezone(e.target.value)}
                placeholder="e.g. Europe/Zurich"
                className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
              />
            </label>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Primary Venue / Hotel Name</span>
            <input
              type="text"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder="e.g. Taj Lake Palace, Udaipur"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Google Maps Link (Optional)</span>
            <input
              type="url"
              value={venueMapUrl}
              onChange={(e) => setVenueMapUrl(e.target.value)}
              placeholder="https://maps.google.com"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Community Tradition (Starter Ceremonies)
            </span>
            <SalonSelect
              aria-label="Community Tradition"
              value={community}
              onChange={(e) => {
                const nextComm = e.target.value as WeddingCommunityKey;
                setCommunity(nextComm);
                if (nextComm === 'jain') setDietaryPreset('jain');
                const meta = COMMUNITY_OPTIONS.find((c) => c.key === nextComm);
                if (meta) {
                  setTonePackKey(meta.defaultTonePack);
                  setThemePresetKey(meta.defaultTheme);
                  setSacredCrest(meta.defaultCrest);
                }
              }}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              {COMMUNITY_OPTIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </SalonSelect>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              Suggested starter ceremonies: {selectedCommunityMeta.ceremoniesHint}
            </p>
          </div>
          {community === 'other' && (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Custom Tradition Label
              </span>
              <input
                type="text"
                value={customCommunityLabel}
                onChange={(e) => setCustomCommunityLabel(e.target.value)}
                placeholder="e.g. Parsi, Sindhi, Buddhist, Destination Fusion"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          )}
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Family Dietary Preset
            </span>
            <SalonSegmentedControl
              layoutId="create-wedding-dietary-preset"
              ariaLabel="Family Dietary Preset"
              value={dietaryPreset === 'custom' ? 'non_veg_bar' : dietaryPreset}
              onChange={(v) => setDietaryPreset(v as WeddingDietaryPresetKey)}
              options={[
                { value: 'pure_veg', label: 'Pure Veg' },
                { value: 'jain', label: 'Jain' },
                { value: 'non_veg_bar', label: 'Non-Veg + Bar' },
              ]}
            />
          </div>
          <WeddingTahoeToggle
            compact
            checked={autoSeedCeremonies}
            onChange={setAutoSeedCeremonies}
            label="Auto-create starter ceremonies for this tradition"
          />
        </div>
      ),
    },
    {
      id: 'create-team-advanced',
      pageGroup: 2,
      strictPageBreak: true,
      content: (
        <div className="space-y-2.5">
          <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Lead Partner / Coordinator (Optional)
              </h4>
              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                Pick an existing Agency Planner or enter Name + WhatsApp Phone below.
              </p>
            </div>
            {agencyTeamAdmins.length > 0 && (
              <SalonSelect
                aria-label="Quick-Pick Agency Lead Planner"
                value=""
                onChange={(e) => {
                  const chosen = agencyTeamAdmins.find(
                    (a) => String(a.userId || a._id) === e.target.value
                  );
                  if (chosen) {
                    setLeadPartnerName(String(chosen.name || ''));
                    setLeadPartnerPhone(String(chosen.phoneE164 || ''));
                  }
                }}
                className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="">Quick-pick from Agency Team</option>
                {agencyTeamAdmins.map((adm) => {
                  const id = String(adm.userId || adm._id);
                  return (
                    <option key={id} value={id}>
                      {adm.name} · {adm.phoneE164 || adm.email || 'Planner'}
                    </option>
                  );
                })}
              </SalonSelect>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={leadPartnerName}
                onChange={(e) => setLeadPartnerName(e.target.value)}
                placeholder="Name (e.g. Riya Kapoor)"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <input
                type="tel"
                value={leadPartnerPhone}
                onChange={(e) => setLeadPartnerPhone(e.target.value)}
                placeholder="+91 98201 11222"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                First Family Host (Optional)
              </h4>
              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                Parent or sibling invited to review theme proof and track RSVPs.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={initialHostName}
                onChange={(e) => setInitialHostName(e.target.value)}
                placeholder="e.g. Rajesh Verma"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <input
                type="tel"
                value={initialHostPhone}
                onChange={(e) => setInitialHostPhone(e.target.value)}
                placeholder="+91 98201 00001"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          {/* Advanced collapsible section: Custom URL Slug + Sacred Crest */}
          <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedSlug((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              <span className="truncate">
                Advanced · Link auto-generated (<span className="font-mono font-normal">/{autoSlugPreview}</span>)
              </span>
              {showAdvancedSlug ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            {showAdvancedSlug && (
              <div className="px-3 pb-3 pt-1 space-y-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Custom URL Slug (Leave blank to auto-generate)
                  </span>
                  <input
                    type="text"
                    value={subdomainSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSubdomainSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                    }}
                    placeholder={autoSlugPreview}
                    className="h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Venue Setting
                  </span>
                  <SalonSelect
                    aria-label="Venue Setting"
                    value={venueSetting}
                    onChange={(e) => setVenueSetting(e.target.value as WeddingVenueSetting)}
                    className="h-8 w-full rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
                  >
                    {VENUE_SETTING_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Sacred Crest Line
                  </span>
                  <input
                    type="text"
                    value={sacredCrest}
                    onChange={(e) => setSacredCrest(e.target.value)}
                    placeholder="|| Shree Ganeshay Namah ||"
                    className="h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Greeting Tone Pack
                  </span>
                  <SalonSelect
                    aria-label="Greeting Tone Pack"
                    value={tonePackKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTonePackKey(val);
                      const rec = COMMUNITY_TONE_RECOMMENDATIONS[val];
                      if (rec) {
                        setThemePresetKey(rec.themeKey);
                        setSacredCrest(rec.sacredCrest);
                      }
                    }}
                    className="h-8 w-full rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
                  >
                    {(tonePacks.length > 0
                      ? tonePacks
                      : Object.keys(COMMUNITY_TONE_RECOMMENDATIONS).map((k) => ({ packKey: k, name: k }))
                    ).map((p: any) => (
                      <option key={p.packKey} value={p.packKey}>
                        {p.name}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Invite Theme &amp; Stationery design is chosen right after setup so the family can confirm it in Host Lounge.
          </p>
        </div>
      ),
    },
  ];

  const activeOrLiveCount = realWeddings.filter((w) => {
    const st = resolveWeddingLifecycleStage(w);
    return st === 'live' || st === 'active' || st === 'upcoming';
  }).length;
  const draftCount = realWeddings.filter((w) => resolveWeddingLifecycleStage(w) === 'draft').length;
  const completedCount = Math.max(0, realCount - activeOrLiveCount - draftCount);

  const launchpadAllComplete = Boolean(
    launchpad?.hasConfiguredWaba && launchpad?.hasRealWedding && launchpad?.hasImportedContacts
  );
  const showLaunchpadCard = Boolean(
    launchpad && !launchpad.launchpadDismissed && !launchpadAllComplete
  );

  const handleDismissLaunchpad = async () => {
    setDismissingLaunchpad(true);
    try {
      await weddingApiFetch('/planner/agency', {
        method: 'PATCH',
        body: JSON.stringify({ launchpadDismissed: true }),
      });
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to dismiss launchpad.');
    } finally {
      setDismissingLaunchpad(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {showLaunchpadCard && (
        <section className="shrink-0 mb-3 rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/95 dark:bg-[#14151a] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  5-Minute Agency Launchpad
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Complete these 3 setup steps once so every wedding runs on your brand number.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={dismissingLaunchpad}
              onClick={() => void handleDismissLaunchpad()}
              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-slate-50 dark:bg-[#17181b] text-[11px] font-semibold text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <X className="w-3 h-3" />
              <span>{dismissingLaunchpad ? 'Dismissing…' : 'Dismiss'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onNavigateSubTab('wedding_setup')}
              className={`min-h-[44px] rounded-xl border p-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                launchpad?.hasConfiguredWaba
                  ? 'border-teal-500/35 bg-teal-500/[0.08] text-slate-900 dark:text-white'
                  : 'border-slate-200/85 dark:border-white/10 bg-slate-50/75 dark:bg-[#17181b] text-slate-800 dark:text-zinc-100 hover:border-teal-500/40'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">1. Connect WhatsApp Sender</p>
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                  {launchpad?.hasConfiguredWaba ? 'Agency WABA linked' : 'Open Details & Privacy → Sender'}
                </p>
              </div>
              {launchpad?.hasConfiguredWaba && (
                <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openCreateDrawer()}
              className={`min-h-[44px] rounded-xl border p-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                launchpad?.hasRealWedding
                  ? 'border-teal-500/35 bg-teal-500/[0.08] text-slate-900 dark:text-white'
                  : 'border-slate-200/85 dark:border-white/10 bg-slate-50/75 dark:bg-[#17181b] text-slate-800 dark:text-zinc-100 hover:border-teal-500/40'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">2. Create First Wedding</p>
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                  {launchpad?.hasRealWedding ? 'Client wedding ready' : 'Launch client workspace'}
                </p>
              </div>
              {launchpad?.hasRealWedding && (
                <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigateSubTab('contacts')}
              className={`min-h-[44px] rounded-xl border p-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                launchpad?.hasImportedContacts
                  ? 'border-teal-500/35 bg-teal-500/[0.08] text-slate-900 dark:text-white'
                  : 'border-slate-200/85 dark:border-white/10 bg-slate-50/75 dark:bg-[#17181b] text-slate-800 dark:text-zinc-100 hover:border-teal-500/40'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">3. Import Contacts</p>
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                  {launchpad?.hasImportedContacts ? 'Phonebook seeded' : 'Open Master Contacts'}
                </p>
              </div>
              {launchpad?.hasImportedContacts && (
                <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              )}
            </button>
          </div>
        </section>
      )}

      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Live Now"
          value={lifecycleCounts.live}
          subtext={lifecycleCounts.live > 0 ? 'Events happening live today' : 'No ceremony live right now'}
          tone="teal"
          isActive={statusFilter === 'live'}
          onClick={() => {
            setStatusFilter((s) => (s === 'live' ? 'all' : 'live'));
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="Active & Upcoming"
          value={lifecycleCounts.active + lifecycleCounts.upcoming}
          subtext={`${lifecycleCounts.active} active · ${lifecycleCounts.upcoming} upcoming`}
          tone="blue"
          isActive={statusFilter === 'active' || statusFilter === 'upcoming'}
          onClick={() => {
            setStatusFilter((s) =>
              s === 'active' ? 'upcoming' : s === 'upcoming' ? 'all' : 'active'
            );
            setCurrentPage(1);
          }}
          bottomVisual={
            realCount > 0 ? (
              <MicroProportionalTrack
                segments={[
                  {
                    label: 'Active / Live',
                    pct: Math.round((activeOrLiveCount / realCount) * 100),
                    tone: 'blue',
                  },
                  {
                    label: 'Draft',
                    pct: Math.round((draftCount / realCount) * 100),
                    tone: 'amber',
                  },
                  ...(completedCount > 0
                    ? [
                        {
                          label: 'Completed',
                          pct: Math.max(
                            1,
                            100 -
                              Math.round((activeOrLiveCount / realCount) * 100) -
                              Math.round((draftCount / realCount) * 100)
                          ),
                          tone: 'slate' as const,
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10" />
            )
          }
        />
        <SalonKpiCard
          label="Setup Drafts"
          value={lifecycleCounts.draft}
          subtext={`${lifecycleCounts.draft} preparing invite setup`}
          tone="amber"
          isActive={statusFilter === 'draft'}
          onClick={() => {
            setStatusFilter((s) => (s === 'draft' ? 'all' : 'draft'));
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="Completed / Credits Left"
          value={`${completedCount} · ${credits} cr`}
          subtext={`${planLabel} · Up to ${maxGuests.toLocaleString('en-IN')} guests (Manage)`}
          tone={credits > 0 ? 'teal' : 'amber'}
          onClick={() => setRightDrawer('plan')}
          microVisual={
            <MicroGradientRing
              pct={credits > 0 ? Math.min(100, credits * 10) : 0}
              tone={credits > 0 ? 'teal' : 'amber'}
              sizePx={36}
            />
          }
        />
      </SalonKpiStrip>

      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        {/* Strict Salon OS Left Filter Drawer — Lifecycle Stage, Access & Sort */}
        <SalonAdaptiveFilterDrawer
          mode={filterCtrl.mode}
          isDockedOpen={filterCtrl.isDockedOpen}
          isOverlayOpen={filterCtrl.isOverlayOpen}
          onCloseOverlay={filterCtrl.closeOverlay}
          ariaLabel="Filter weddings by lifecycle"
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                Filters
              </h3>
              <div className="flex items-center gap-1 shrink-0">
                {(activeFilterCount > 0 || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={resetAllPortfolioFilters}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterCtrl.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterCtrl.mode === 'docked' ? filterCtrl.toggleFilters : filterCtrl.closeOverlay}
                    aria-label="Hide Filters Panel"
                    title="Hide Filters Panel"
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                  >
                    {filterCtrl.mode === 'docked' ? (
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonAtlasFilterSection
                layoutId="wedding-portfolio-atlas"
                domainLabel="Stage"
                hasDateValues
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="Lifecycle Stage"
                isOpen={stageOpen}
                onToggle={() => setStageOpen((v) => !v)}
                summary={statusFilter === 'all' ? 'All' : WEDDING_LIFECYCLE_META[statusFilter].label}
              >
                <div className="space-y-0.5">
                  {(
                    [
                      { key: 'all', label: 'All Weddings', count: lifecycleCounts.all },
                      { key: 'live', label: 'Live Now', count: lifecycleCounts.live },
                      { key: 'active', label: 'Active', count: lifecycleCounts.active },
                      { key: 'upcoming', label: 'Upcoming', count: lifecycleCounts.upcoming },
                      { key: 'draft', label: 'Draft', count: lifecycleCounts.draft },
                      { key: 'completed', label: 'Completed', count: lifecycleCounts.completed },
                    ] as Array<{ key: 'all' | WeddingLifecycleStage; label: string; count: number }>
                  ).map((opt) => {
                    const active = statusFilter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setStatusFilter(opt.key)}
                        className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                          active
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                      </button>
                    );
                  })}
                </div>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Permission Scope"
                isOpen={accessOpen}
                onToggle={() => setAccessOpen((v) => !v)}
                summary={accessFilter === 'all' ? 'All' : accessFilter === 'edit' ? 'Full Edit' : 'View Only'}
              >
                <div className="space-y-0.5">
                  {[
                    { key: 'all' as const, label: 'All Workspaces' },
                    { key: 'edit' as const, label: 'Full Edit Access' },
                    { key: 'view' as const, label: 'View Only' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setAccessFilter(opt.key)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        accessFilter === opt.key
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Sort By"
                isOpen={sortOpen}
                onToggle={() => setSortOpen((v) => !v)}
                summary={sortBy === 'upcoming' ? 'Event Date' : sortBy === 'title' ? 'Couple Name' : 'Updated'}
              >
                <div className="space-y-0.5">
                  {[
                    { key: 'upcoming' as const, label: 'Event Date (Soonest)' },
                    { key: 'title' as const, label: 'Couple Name (A–Z)' },
                    { key: 'recent' as const, label: 'Recently Updated' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSortBy(opt.key)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        sortBy === opt.key
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </SalonFilterDisclosureSection>
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={840}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterCtrl.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterCtrl.mode !== 'docked' && filterCtrl.isOverlayOpen}
                  compact={filterCtrl.isToolbarCompact}
                  onClick={filterCtrl.toggleFilters}
                  activeCount={activeFilterCount}
                />
              )}
              {statusFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-teal-500/12 text-teal-800 dark:text-teal-200 text-xs font-semibold shrink-0">
                  <span>{WEDDING_LIFECYCLE_META[statusFilter].label}</span>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    aria-label="Clear lifecycle filter"
                    className="w-4 h-4 rounded-full hover:bg-teal-500/20 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                compact={filterCtrl.isSearchCompact}
                placeholder="Search couple, city, slug"
              />
              <SalonListPagination
                totalItems={filtered.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
                isAtlasMode={viewMode === 'atlas'}
                atlasClusterCount={new Set(atlasWeddingItems.map((i) => i.domainGroup)).size}
              />
              <SalonToolbarOverflowMenu
                compact={filterCtrl.isToolbarCompact || filterCtrl.isRightDocked ? true : undefined}
                viewToggle={{
                  layoutId: 'wedding-portfolio-view',
                  ariaLabel: 'Weddings layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'List View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[
                  ...(isAgencySuperAdmin
                    ? [
                        {
                          id: 'manage-plan-credits',
                          label: `Plan & Credits (${credits})`,
                          title: 'Select plan or add custom wedding credits',
                          icon: <CreditCard className="w-3.5 h-3.5 shrink-0" />,
                          isActive: rightDrawer === 'plan',
                          onClick: () => setRightDrawer(rightDrawer === 'plan' ? null : 'plan'),
                        },
                      ]
                    : []),
                  ...(isAgencySuperAdmin && demoModeAvailable
                    ? [
                        {
                          id: 'open-presale-demo',
                          label: isDemoWorkspaceActive ? 'Demo Mode (Active)' : 'Pre-Sale Demo Mode',
                          title: 'Open isolated 40-family Udaipur Pitch Sandbox',
                          icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
                          isActive: rightDrawer === 'demo',
                          onClick: () => void openDemoModeDrawer(),
                        },
                      ]
                    : []),
                ]}
              />
              {isAgencySuperAdmin && rightDrawer !== 'create' && (
                <SalonToolbarPrimaryButton
                  label="New Wedding"
                  mobileLabel="Add"
                  compact={filterCtrl.isToolbarCompact || filterCtrl.isRightDocked}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => openCreateDrawer()}
                />
              )}
            </div>
          </SalonToolbarBar>

          {notice && rightDrawer !== 'create' && rightDrawer !== 'edit' && (
            <div className="rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice" className="tahoe-touch-target relative cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              viewMode === 'table' && pagedWeddings.length > 0
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    filtered.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {filtered.length === 0 ? (
              <SalonEmptyState
                icon={<Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />}
                title={activeFilterCount > 0 || search.trim() ? 'No matching weddings' : 'No real client weddings yet'}
                hint={
                  activeFilterCount > 0 || search.trim()
                    ? 'Try clearing your search or lifecycle filters.'
                    : 'Create your first client wedding workspace, or open Pre-Sale Demo Mode to pitch clients with the 40-family Udaipur sandbox.'
                }
                actionLabel={
                  activeFilterCount > 0 || search.trim()
                    ? undefined
                    : isAgencySuperAdmin
                      ? 'New Wedding'
                      : undefined
                }
                actionIcon={
                  !(activeFilterCount > 0 || search.trim()) && isAgencySuperAdmin ? (
                    <Plus className="w-3.5 h-3.5" />
                  ) : undefined
                }
                onAction={
                  !(activeFilterCount > 0 || search.trim()) && isAgencySuperAdmin
                    ? () => openCreateDrawer()
                    : undefined
                }
                secondaryLabel={activeFilterCount > 0 || search.trim() ? 'Clear Filters' : undefined}
                onSecondaryAction={
                  activeFilterCount > 0 || search.trim() ? resetAllPortfolioFilters : undefined
                }
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-portfolio-atlas"
                domainLabel="Stage"
                gridPageSize={pageSize}
                items={atlasWeddingItems}
                onSelectItem={(item, targetPage) => {
                  const target = filtered[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerWeddingPulse(item.id);
                  if (target) openViewDrawer(target);
                }}
                onFocusGroup={(groupKey) => {
                  const matchedEntry = (Object.entries(WEDDING_LIFECYCLE_META) as Array<[WeddingLifecycleStage, any]>).find(
                    ([, meta]) => meta.label === groupKey
                  );
                  if (matchedEntry) {
                    setStatusFilter(matchedEntry[0]);
                    setCurrentPage(1);
                  }
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Couple &amp; Slug
                            </th>
                            <th className="hidden @[700px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              City &amp; Dates
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Status
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedWeddings.map((w) => {
                            const isSelected = String(w._id) === activeWeddingId;
                            const isViewing = rightDrawer === 'view' && String(viewingWedding?._id) === String(w._id);
                            const rowHighlighted = isViewing || (isSelected && rightDrawer === null);
                            const lifecycle = WEDDING_LIFECYCLE_META[resolveWeddingLifecycleStage(w)];
                            return (
                              <tr
                                key={String(w._id)}
                                data-salon-selected={rowHighlighted ? 'true' : undefined}
                                onClick={() => openViewDrawer(w)}
                                className={`cursor-pointer ${
                                  rowHighlighted ? 'salon-row-selected' : ''
                                }`}
                              >
                                <td className="py-2.5 px-3 align-middle text-left">
                                  <div className="flex items-center gap-2">
                                    <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                      {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                                    </p>
                                    {isSelected && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10px] font-semibold shrink-0">
                                        Active
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                                    weds.tharo.tech/{w.subdomainSlug}
                                  </p>
                                </td>
                                <td className="hidden @[700px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums text-slate-700 dark:text-zinc-300">
                                  {w.venueCity} ·{' '}
                                  {new Date(w.startDate).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="flex flex-col items-center gap-0.5">
                                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${lifecycle.badgeClass}`}>
                                      {lifecycle.label}
                                    </span>
                                    <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                                      {w.myAccess === 'view' ? 'View Only' : 'Full Edit'}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="inline-flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectWedding(String(w._id));
                                        onNavigateSubTab('dashboard');
                                      }}
                                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] hover:border-teal-300 hover:bg-teal-50/80 dark:hover:bg-teal-500/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                                    >
                                      {isSelected ? 'Open' : 'Switch'}
                                    </button>
                                    {w.subdomainSlug && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void openWeddingPreviewTab(w, host, 'guest');
                                          }}
                                          aria-label={`Preview as Guest for ${w.title}`}
                                          data-tahoe-tooltip="Preview as Guest"
                                          className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#202227] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <span>Guest</span>
                                          <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void openWeddingPreviewTab(w, host, 'host');
                                          }}
                                          aria-label={`Preview as Host for ${w.title}`}
                                          data-tahoe-tooltip="Preview as Family Host"
                                          className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#202227] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <span>Host</span>
                                          <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                        </button>
                                      </>
                                    )}
                                    {(isAgencySuperAdmin || w.myAccess === 'edit') && w.myAccess !== 'view' && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditDrawer(w);
                                        }}
                                        aria-label={`Edit ${w.title}`}
                                        data-tahoe-tooltip="Edit Wedding & Lead Partner"
                                        className="tahoe-touch-target relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#202227] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <SalonViewActionButton
                                      isSelected={isViewing}
                                      label={`Inspect ${w.title}`}
                                      tooltip="Inspect Wedding"
                                      onClick={() => openViewDrawer(w)}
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
                )}

                <SalonZoomCanvas modeKey="wedding-portfolio-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {pagedWeddings.map((w) => {
                      const isSelected = String(w._id) === activeWeddingId;
                      const isViewing = rightDrawer === 'view' && String(viewingWedding?._id) === String(w._id);
                      const cardHighlighted = isViewing || (isSelected && rightDrawer === null);
                      const lifecycle = WEDDING_LIFECYCLE_META[resolveWeddingLifecycleStage(w)];
                      return (
                        <article
                          key={String(w._id)}
                          data-salon-selected={cardHighlighted ? 'true' : undefined}
                          onClick={() => openViewDrawer(w)}
                          className={`h-full rounded-2xl salon-tahoe-grid-card p-4 flex flex-col justify-between gap-3.5 cursor-pointer ${
                            cardHighlighted ? 'salon-card-selected' : ''
                          } ${highlightedWeddingId === String(w._id) ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug whitespace-normal break-words">
                                  {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                                </h3>
                                <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                                  weds.tharo.tech/{w.subdomainSlug}
                                </p>
                              </div>
                              <div className="text-right shrink-0 space-y-0.5">
                                <span className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${lifecycle.badgeClass}`}>
                                  {lifecycle.label}
                                </span>
                                <span className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                                  {w.myAccess === 'view' ? 'View Only' : 'Full Edit'}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 opacity-70" />
                                {w.venueCity}
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <CalendarDays className="w-3.5 h-3.5 opacity-70" />
                                {new Date(w.startDate).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectWedding(String(w._id));
                                  onNavigateSubTab('dashboard');
                                }}
                                className={`flex-1 h-8 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
                                    : 'salon-tahoe-control-pill text-slate-800 dark:text-zinc-100'
                                }`}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5" />}
                                <span>{isSelected ? 'Active Workspace' : 'Open Workspace'}</span>
                              </button>
                              {(isAgencySuperAdmin || w.myAccess === 'edit') && w.myAccess !== 'view' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditDrawer(w);
                                  }}
                                  aria-label={`Edit ${w.title}`}
                                  data-tahoe-tooltip="Edit details & Lead Partner"
                                  className="h-8 w-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <SalonViewActionButton
                                isSelected={isViewing}
                                label={`Inspect ${w.title}`}
                                tooltip="Inspect Wedding"
                                onClick={() => openViewDrawer(w)}
                              />
                            </div>
                            {w.subdomainSlug && (
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void openWeddingPreviewTab(w, host, 'guest');
                                  }}
                                  className="tahoe-touch-target relative h-7 rounded-lg border border-slate-200/80 dark:border-white/12 bg-slate-50/90 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#202227] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <span>Preview Guest</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void openWeddingPreviewTab(w, host, 'host');
                                  }}
                                  className="tahoe-touch-target relative h-7 rounded-lg border border-slate-200/80 dark:border-white/12 bg-slate-50/90 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#202227] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <span>Preview Host</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </SalonZoomCanvas>
              </>
            )}
          </div>
        </div>

        {/* Non-Blocking Tahoe Right Split Inspector: View Inspector, 3-Step Launchpad, Edit Wedding, Plan & Credits, OR Pre-Sale Demo Mode */}
        <SalonSplitInspector
          isOpen={rightDrawer !== null}
          panelKey={
            rightDrawer === 'view'
              ? `wedding-view-${viewingWedding?._id || 'none'}`
              : rightDrawer === 'plan'
              ? 'wedding-plan-credits'
              : rightDrawer === 'demo'
              ? 'wedding-presale-demo'
              : rightDrawer === 'edit'
              ? `wedding-edit-${editingWedding?._id || 'none'}`
              : 'wedding-create'
          }
          onClose={() => {
            setRightDrawer(null);
          }}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel={
            rightDrawer === 'view'
              ? 'Wedding Overview'
              : rightDrawer === 'plan'
              ? 'Plan and event credits'
              : rightDrawer === 'demo'
              ? 'Pre-Sale Demo Mode'
              : rightDrawer === 'edit'
              ? 'Edit Wedding Details'
              : 'New Wedding Launchpad'
          }
        >
          {rightDrawer === 'view' && viewingWedding ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                    {viewingWedding.coupleNames?.partner1} &amp; {viewingWedding.coupleNames?.partner2}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                    weds.tharo.tech/{viewingWedding.subdomainSlug}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <SalonDrawerActionsMenu
                    ariaLabel="Wedding actions"
                    actions={[
                      ...(((isAgencySuperAdmin || viewingWedding.myAccess === 'edit') && viewingWedding.myAccess !== 'view')
                        ? [
                            {
                              id: 'edit-wedding',
                              label: 'Edit Details & Lead Partner',
                              icon: <Pencil className="w-3.5 h-3.5" />,
                              onSelect: () => openEditDrawer(viewingWedding),
                            },
                          ]
                        : []),
                      {
                        id: 'preview-guest',
                        label: 'Preview as Guest',
                        icon: <ExternalLink className="w-3.5 h-3.5" />,
                        onSelect: () => void openWeddingPreviewTab(viewingWedding, host, 'guest'),
                      },
                      {
                        id: 'preview-host',
                        label: 'Preview as Host',
                        icon: <ExternalLink className="w-3.5 h-3.5" />,
                        onSelect: () => void openWeddingPreviewTab(viewingWedding, host, 'host'),
                      },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => setRightDrawer(null)}
                    aria-label="Close"
                    data-tahoe-tooltip="Close"
                    className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none">
                <SalonInspectorOverviewCard title="Wedding Overview" className="dark:!bg-[#17181b]">
                  <SalonInspectorKvRow
                    label="Lifecycle"
                    value={WEDDING_LIFECYCLE_META[resolveWeddingLifecycleStage(viewingWedding)].label}
                    emphasis
                  />
                  <SalonInspectorKvRow
                    label="Access"
                    value={viewingWedding.myAccess === 'view' ? 'View Only' : 'Full Edit'}
                  />
                  <SalonInspectorKvRow
                    label="Format"
                    value={viewingWedding.weddingMode === 'local' ? 'Local / City' : 'Destination'}
                  />
                  <SalonInspectorKvRow label="City" value={viewingWedding.venueCity} />
                  <SalonInspectorKvRow label="Primary Venue" value={viewingWedding.venueName} />
                  <SalonInspectorKvRow
                    label="Dates"
                    tabular
                    value={`${new Date(viewingWedding.startDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })} – ${new Date(viewingWedding.endDate || viewingWedding.startDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}`}
                  />
                  <SalonInspectorKvRow label="Timezone" value={viewingWedding.venueTimezone || 'Asia/Kolkata'} />
                  <SalonInspectorKvRow label="Lead Partner" value={viewingWedding.leadPartnerName} />
                  <SalonInspectorKvRow label="Lead Phone" value={viewingWedding.leadPartnerPhoneE164} tabular />
                </SalonInspectorOverviewCard>

                {(viewingWedding.parentsNames?.brideParents || viewingWedding.parentsNames?.groomParents) && (
                  <SalonInspectorOverviewCard title="Families" className="dark:!bg-[#17181b]">
                    <SalonInspectorKvRow label="Bride's Parents" value={viewingWedding.parentsNames?.brideParents} />
                    <SalonInspectorKvRow label="Groom's Parents" value={viewingWedding.parentsNames?.groomParents} />
                  </SalonInspectorOverviewCard>
                )}
              </div>

              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onSelectWedding(String(viewingWedding._id));
                    onNavigateSubTab('dashboard');
                  }}
                  className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Open Wedding Cockpit
                </button>
                {(isAgencySuperAdmin || viewingWedding.myAccess === 'edit') && viewingWedding.myAccess !== 'view' && (
                  <button
                    type="button"
                    onClick={() => openEditDrawer(viewingWedding)}
                    className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>
            </div>
          ) : rightDrawer === 'demo' ? (
            <div className="flex flex-col flex-1 min-h-0 p-4 gap-3.5 overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Pre-Sale Demo Mode
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Isolated 40-family Udaipur pitch sandbox — never mixed into client weddings
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRightDrawer(null)}
                  aria-label="Close"
                  data-tahoe-tooltip="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 p-3 text-[11.5px] text-amber-950 dark:text-amber-100 leading-relaxed">
                Creating or running real client weddings never hides or deletes this demo sandbox. Unauthenticated outsiders always receive 404 on demo links.
              </div>

              {demoLoading ? (
                <div className="rounded-2xl bg-white/82 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 p-5 text-center space-y-2">
                  <RefreshCw className="w-4 h-4 mx-auto animate-spin text-teal-600" />
                  <p className="text-xs font-medium text-slate-600 dark:text-zinc-300">
                    Preparing 40-household Udaipur Demo...
                  </p>
                </div>
              ) : demoWedding ? (
                <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                        Sample Pitch Wedding
                      </span>
                      {isDemoWorkspaceActive && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] font-bold uppercase">
                          Active Demo
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                      {demoWedding.coupleNames?.partner1} &amp; {demoWedding.coupleNames?.partner2}
                    </h4>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                      weds.tharo.tech/{demoWedding.subdomainSlug}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-300 mt-1">
                      {demoWedding.venueCity || 'Udaipur'} · 40 families · 5 ceremonies · 15 rooms
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => void openWeddingPreviewTab(demoWedding, host, 'guest')}
                      className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Preview as Guest</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void openWeddingPreviewTab(demoWedding, host, 'host')}
                      className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Preview as Host</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRightDrawer(null);
                        if (onOpenDemoWorkspace) {
                          onOpenDemoWorkspace(demoWedding);
                        } else {
                          onSelectWedding(String(demoWedding._id));
                          onNavigateSubTab('dashboard');
                        }
                      }}
                      className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Open Demo Planner Workspace</span>
                    </button>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/75 dark:border-white/10">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResetDemo}
                      className="w-full h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/10 text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                      <span>{busy ? 'Restoring...' : 'Restore Udaipur Demo Data'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetDemo}
                  className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Initialize Udaipur Demo Sandbox</span>
                </button>
              )}
            </div>
          ) : rightDrawer === 'plan' ? (
            <div className="flex flex-col flex-1 min-h-0 p-4 gap-3.5 overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Plan &amp; Wedding Credits
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    Active: {planLabel} · {credits} {credits === 1 ? 'credit' : 'credits'} remaining · Max {maxGuests.toLocaleString('en-IN')} guests
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRightDrawer(null)}
                  aria-label="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Live Cashfree v2026-01-01 Checkout, Add-Ons & GST Tax Invoices */}
              <WeddingBillingCheckoutPanel
                compact
                preselectedWeddingId={activeWeddingId}
                onEntitledChange={onRefresh}
              />

              {isDevMode && process.env.NODE_ENV !== 'production' && (
                <div className="rounded-xl bg-white/85 dark:bg-white/[0.06] border border-teal-500/25 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Development Mode Credit Controls</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                    Grant unlimited dev credits for testing, or switch to exact 1-Event Plan to verify production billing behavior.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handlePlanUpdate(
                          { action: 'dev_topup' },
                          'Granted Dev Studio +10 event credits (Pro Agency capacity)'
                        )
                      }
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Grant +10 Dev Credits
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handlePlanUpdate(
                          { action: 'select_plan', planType: 'single_event', customEventsCount: 1 },
                          'Set to 1-Event Plan with 1 Wedding Credit (test mode)'
                        )
                      }
                      className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      Test 1-Event (1 Credit)
                    </button>
                  </div>
                </div>
              )}

              {/* Dev/Sandbox Direct Entitlement Controls (Non-Production Only) */}
              {isDevMode && process.env.NODE_ENV !== 'production' && (
              <>
              {/* Standard SaaS Event Plans */}
              <div className="space-y-2">
                <p className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Choose or Upgrade Plan
                </p>
                <div className="space-y-2">
                  {[
                    {
                      key: 'single_event',
                      name: '1-Event Plan',
                      credits: '+1 Wedding Credit',
                      meta: 'Up to 350 guests · Single celebration',
                    },
                    {
                      key: 'season_pack',
                      name: 'Season Pack (5 Events)',
                      credits: '+5 Wedding Credits',
                      meta: 'Up to 600 guests · Multi-wedding bundle',
                    },
                    {
                      key: 'pro_agency',
                      name: 'Agency Pro Studio',
                      credits: '+15 Wedding Credits',
                      meta: 'Up to 2,500 guests · Full concurrency',
                    },
                  ].map((p) => (
                    <div
                      key={p.key}
                      className={`rounded-xl bg-white/82 dark:bg-white/[0.05] border p-3 flex items-center justify-between gap-2 ${
                        planType === p.key
                          ? 'border-teal-600/60 dark:border-teal-400/50'
                          : 'border-slate-200/85 dark:border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">{p.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">{p.credits} · {p.meta}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        data-wedding-mutating="true"
                        onClick={(e) =>
                          setPlanConfirm({
                            anchorEl: e.currentTarget,
                            title: `Activate ${p.name}?`,
                            description: `Updates agency entitlements (${p.credits} · ${p.meta}).`,
                            confirmLabel: 'Confirm Plan',
                            payload: { action: 'select_plan', planType: p.key },
                            successLabel: `Activated ${p.name} (${p.credits})`,
                          })
                        }
                        className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        Add Plan
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customized Extra Events Top-Up */}
              <div className="rounded-xl bg-white/82 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Customized Event Top-Up
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Need to increase wedding capacity? Add any exact number of events to your balance
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomEventsInput(String(Math.max(1, customEventsCount - 1)))}
                    aria-label="Decrease custom events"
                    className="w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={customEventsInput}
                    onChange={(e) => setCustomEventsInput(e.target.value)}
                    onBlur={() => setCustomEventsInput(String(customEventsCount))}
                    className="w-20 h-8 text-center rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/15 text-base md:text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomEventsInput(String(Math.min(100, customEventsCount + 1)))}
                    aria-label="Increase custom events"
                    className="w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1 ml-auto">
                    {[1, 3, 5, 10].map((presetQty) => (
                      <button
                        key={presetQty}
                        type="button"
                        onClick={() => setCustomEventsInput(String(presetQty))}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                          customEventsCount === presetQty
                            ? 'bg-teal-700 dark:bg-teal-600 text-white'
                            : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        +{presetQty}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Guest Capacity Tier
                  </span>
                  <SalonSelect
                    value={String(customGuestCap)}
                    onChange={(e) => setCustomGuestCap(Number(e.target.value))}
                    className="h-8 w-36 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/15 px-2 text-base md:text-xs tabular-nums"
                  >
                    <option value="250">250 Guests</option>
                    <option value="500">500 Guests</option>
                    <option value="1000">1,000 Guests</option>
                    <option value="2500">2,500 Guests</option>
                  </SalonSelect>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  data-wedding-mutating="true"
                  onClick={(e) =>
                    setPlanConfirm({
                      anchorEl: e.currentTarget,
                      title: `Add +${customEventsCount} custom ${pluralize(customEventsCount, 'event')}?`,
                      description: `Adds ${customEventsCount} event credits capped at ${customGuestCap.toLocaleString('en-IN')} guests per wedding.`,
                      confirmLabel: `Add +${customEventsCount} Events`,
                      payload: {
                        action: 'add_custom_events',
                        customEventsCount,
                        maxGuestsPerWedding: customGuestCap,
                      },
                      successLabel: `Added +${customEventsCount} custom wedding ${customEventsCount === 1 ? 'credit' : 'credits'} (${customGuestCap} guest cap)`,
                    })
                  }
                  className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer tabular-nums"
                >
                  Add +{customEventsCount} Custom {customEventsCount === 1 ? 'Event' : 'Events'}
                </button>
              </div>
              </>
              )}
            </div>
          ) : rightDrawer === 'edit' && editingWedding ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Edit Wedding</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono truncate">
                    /{editingWedding.subdomainSlug}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRightDrawer(null)}
                  aria-label="Close"
                  data-tahoe-tooltip="Close"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <SalonPagedForm
                resetKey={`edit-${editingWedding._id}`}
                blocks={editWeddingBlocks}
                onSubmit={handleSaveEditWedding}
                onCancel={() => setRightDrawer(null)}
                cancelLabel="Cancel"
                submitLabel="Save Changes"
                submittingLabel="Saving"
                isSubmitting={busy}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
                topBanner={
                  notice ? (
                    <div className="rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                      {notice}
                    </div>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    New Wedding Launchpad
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Couple, Parents, Venue &amp; Starter Ceremonies
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRightDrawer(null);
                  }}
                  aria-label="Close"
                  data-tahoe-tooltip="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <SalonPagedForm
                  resetKey={`create-${rightDrawer}`}
                  blocks={createWeddingBlocks}
                  onSubmit={handleCreateWedding}
                  onCancel={() => setRightDrawer(null)}
                  cancelLabel="Cancel"
                  submitLabel="Create Wedding"
                  submittingLabel="Launching"
                  isSubmitting={busy}
                  submitDisabled={!partner1.trim() || !partner2.trim() || !hasCreationCapacity}
                  bodyClassName="px-4 py-2"
                  footerClassName="!bg-transparent !border-t-0 px-4 py-3"
                  topBanner={
                    !hasCreationCapacity ? (
                      <div className="rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 p-3 space-y-2 text-xs text-amber-950 dark:text-amber-200">
                        <p className="font-semibold">No wedding credits remaining on {planLabel}</p>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRightDrawer('plan')}
                            className="h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Add Plan / Credits
                          </button>
                          {isDevMode && (
                            <button
                              type="button"
                              onClick={() =>
                                handlePlanUpdate({ action: 'dev_topup' }, 'Granted +10 Dev Credits')
                              }
                              className="h-7 px-2.5 rounded-lg bg-white dark:bg-white/10 border border-amber-300/70 text-[11px] font-semibold cursor-pointer"
                            >
                              Grant +10 Dev Credits
                            </button>
                          )}
                        </div>
                      </div>
                    ) : notice ? (
                      <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                        {notice}
                      </div>
                    ) : undefined
                  }
                />
            </div>
          )}
        </SalonSplitInspector>
        <TahoeConfirmPopover
          open={Boolean(planConfirm)}
          anchorEl={planConfirm?.anchorEl}
          title={planConfirm?.title || ''}
          description={planConfirm?.description}
          confirmLabel={planConfirm?.confirmLabel || 'Confirm'}
          tone="primary"
          isBusy={busy}
          onConfirm={async () => {
            if (!planConfirm) return;
            const c = planConfirm;
            setPlanConfirm(null);
            await handlePlanUpdate(c.payload, c.successLabel);
          }}
          onCancel={() => setPlanConfirm(null)}
        />
      </div>
    </div>
  );
}
