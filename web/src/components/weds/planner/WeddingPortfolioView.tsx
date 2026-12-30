'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Hash,
  LayoutGrid,
  List,
  MapPin,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  matchesPortfolioLifecycleFilter,
  openWeddingPreviewTab,
  resolvePortfolioStageBucket,
  WEDDING_PORTFOLIO_STAGE_META,
  type WeddingPortfolioFilterStage,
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
import {
  paginateSalonItems,
  SALON_MOBILE_CARD_GRID_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarIconButton,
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
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { getWeddingParentSides } from '../shared/consumerHelpers';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import {
  computeWeddingInclusiveDays,
  formatWeddingDateSpan,
  WeddingPortfolioCard,
} from './WeddingPortfolioCard';
import { WeddingPortfolioMobileSwipeDeck } from './WeddingPortfolioMobileSwipeDeck';

type WeddingCommunityKey =
  | 'hindu'
  | 'jain'
  | 'sikh'
  | 'muslim'
  | 'christian'
  | 'interfaith'
  | 'other';

type PartnerRoleKey = 'bride' | 'groom' | 'partner';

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
    defaultTheme: 'royal_haveli',
    defaultCrest: '|| श्री गणेशाय नमः ||',
  },
  {
    key: 'jain',
    label: 'Jain',
    ceremoniesHint: 'Pithi, Mehendi, Sangeet, Hast Melap & Reception',
    defaultTonePack: 'pack_jain_gujarati',
    defaultTheme: 'royal_haveli',
    defaultCrest: '|| Jai Jinendra ||',
  },
  {
    key: 'sikh',
    label: 'Sikh',
    ceremoniesHint: 'Maiyan, Chooda, Jaggo, Anand Karaj & Reception',
    defaultTonePack: 'pack_punjabi_warm',
    defaultTheme: 'royal_haveli',
    defaultCrest: '|| Ik Onkar ||',
  },
  {
    key: 'muslim',
    label: 'Muslim',
    ceremoniesHint: 'Dholki, Mehendi, Nikah & Walima',
    defaultTonePack: 'pack_nikah_adaab',
    defaultTheme: 'royal_haveli',
    defaultCrest: 'Bismillah-ir-Rahman-ir-Rahim',
  },
  {
    key: 'christian',
    label: 'Christian',
    ceremoniesHint: 'Roce / Toast, Church Ceremony & Reception',
    defaultTonePack: 'pack_modern_en',
    defaultTheme: 'royal_haveli',
    defaultCrest: 'With God’s Blessings',
  },
  {
    key: 'interfaith',
    label: 'Interfaith / Fusion',
    ceremoniesHint: 'Welcome Soiree, Dual Ceremonies & Reception',
    defaultTonePack: 'pack_modern_en',
    defaultTheme: 'royal_haveli',
    defaultCrest: 'With Love & Blessings',
  },
  {
    key: 'other',
    label: 'Other / Custom',
    ceremoniesHint: 'Welcome, Main Ceremony & Celebration Dinner',
    defaultTonePack: 'pack_modern_en',
    defaultTheme: 'royal_haveli',
    defaultCrest: '',
  },
];

const PLAN_LABELS: Record<string, string> = {
  free_sandbox: 'Free Sandbox',
  single_event: '1-Event Plan',
  season_pack: 'Season Pack',
  pro_agency: 'Agency Pro',
  custom_plan: 'Custom Plan',
};

const PORTFOLIO_GRID_BREAKPOINTS: ReadonlyArray<{ minWidth: number; cols: number }> = [
  { minWidth: 1080, cols: 4 },
  { minWidth: 580, cols: 2 },
];

const PORTFOLIO_GRID_COLS_CLASS =
  'grid grid-cols-1 @[580px]:grid-cols-2 @[1080px]:grid-cols-4 gap-3 px-0.5 pt-1 pb-2.5';

interface WeddingPortfolioViewProps {
  agency: any;
  currentUser?: any;
  isDevMode?: boolean;
  weddings: any[];
  activeWeddingId: string | null;
  tonePacks: any[];
  host: string;
  onSelectWedding: (weddingId: string) => void;
  onWeddingCreated?: (wedding: any) => void;
  onRefresh: () => Promise<void> | void;
  isRefreshing?: boolean;
  onNavigateSubTab: (subTab: string) => void;
}

function resolveRoleLabel(role: PartnerRoleKey | undefined, fallback: string): string {
  if (role === 'bride') return 'Bride Name';
  if (role === 'groom') return 'Groom Name';
  if (role === 'partner') return fallback;
  return fallback;
}

function resolvePortfolioEditStatus(w: any): 'live' | 'upcoming' | 'completed' {
  const bucket = resolvePortfolioStageBucket(w);
  if (bucket === 'live') return 'live';
  if (bucket === 'completed') return 'completed';
  return 'upcoming';
}

export function WeddingPortfolioView({
  agency,
  currentUser,
  weddings,
  activeWeddingId,
  tonePacks,
  host,
  onSelectWedding,
  onWeddingCreated,
  onRefresh,
  isRefreshing = false,
}: WeddingPortfolioViewProps) {
  const isAgencySuperAdmin = Boolean(
    currentUser && (currentUser.agencyRole || '') === 'super_admin'
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<WeddingPortfolioFilterStage>('all');
  const [accessFilter, setAccessFilter] = useState<'all' | 'edit' | 'view'>('all');
  const [sortBy, setSortBy] = useState<'upcoming' | 'title' | 'recent'>('upcoming');
  const [stageOpen, setStageOpen] = useState(true);
  const [accessOpen, setAccessOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [swipeFocusId, setSwipeFocusId] = useState<string | null>(null);
  const [rightDrawer, setRightDrawer] = useState<'view' | 'create' | 'edit' | null>(null);
  const [viewingWedding, setViewingWedding] = useState<any | null>(null);
  const [editingWedding, setEditingWedding] = useState<any | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [showAdvancedSlug, setShowAdvancedSlug] = useState(false);
  const [showRoleSelector, setShowRoleSelector] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    wedding: any;
    anchorEl?: HTMLElement | null;
    anchorRect?: DOMRect | null;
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

  // Create / Edit Wedding drawer fields
  const [partner1, setPartner1] = useState('');
  const [partner2, setPartner2] = useState('');
  const [partner1Role, setPartner1Role] = useState<PartnerRoleKey>('bride');
  const [partner2Role, setPartner2Role] = useState<PartnerRoleKey>('groom');
  const [brideFather, setBrideFather] = useState('');
  const [brideMother, setBrideMother] = useState('');
  const [groomFather, setGroomFather] = useState('');
  const [groomMother, setGroomMother] = useState('');
  const [hashtag, setHashtag] = useState('');
  const [estimatedGuests, setEstimatedGuests] = useState('');
  const [estimatedRoomBlocks, setEstimatedRoomBlocks] = useState('');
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
  const [themePresetKey, setThemePresetKey] = useState('royal_haveli');
  const [sacredCrest, setSacredCrest] = useState('');
  const [agencyTeamAdmins, setAgencyTeamAdmins] = useState<any[]>([]);
  const [leadPartnerName, setLeadPartnerName] = useState('');
  const [leadPartnerPhone, setLeadPartnerPhone] = useState('');
  const [initialHostName, setInitialHostName] = useState('');
  const [initialHostPhone, setInitialHostPhone] = useState('');
  const [editStatus, setEditStatus] = useState<'live' | 'upcoming' | 'completed'>('upcoming');
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10)
  );

  // Sync live viewing wedding snapshot if background refresh runs
  useEffect(() => {
    if (!viewingWedding?._id) return;
    const fresh = weddings.find((w: any) => w && String(w._id) === String(viewingWedding._id));
    if (fresh) {
      setViewingWedding(fresh);
    } else {
      setViewingWedding(null);
      setRightDrawer((prev) => (prev === 'view' ? null : prev));
    }
  }, [weddings, viewingWedding?._id]);

  const realWeddings = useMemo(() => weddings.filter((w) => !w.isDemo), [weddings]);

  const lifecycleCounts = useMemo(() => {
    const counts: Record<WeddingPortfolioFilterStage, number> = {
      all: realWeddings.length,
      live: 0,
      upcoming: 0,
      completed: 0,
    };
    realWeddings.forEach((w) => {
      const st = resolvePortfolioStageBucket(w);
      counts[st] = (counts[st] || 0) + 1;
    });
    return counts;
  }, [realWeddings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = realWeddings.filter((w) => {
      if (!matchesPortfolioLifecycleFilter(w, statusFilter)) return false;
      if (accessFilter === 'view' && w.myAccess !== 'view') return false;
      if (accessFilter === 'edit' && w.myAccess === 'view') return false;
      if (!q) return true;
      const p = w.parentsNames || {};
      return (
        String(w.title || '').toLowerCase().includes(q) ||
        String(w.subdomainSlug || '').toLowerCase().includes(q) ||
        String(w.venueCity || '').toLowerCase().includes(q) ||
        String(w.venueName || '').toLowerCase().includes(q) ||
        String(w.hashtag || '').toLowerCase().includes(q) ||
        String(w.coupleNames?.partner1 || '').toLowerCase().includes(q) ||
        String(w.coupleNames?.partner2 || '').toLowerCase().includes(q) ||
        String(p.brideFather || '').toLowerCase().includes(q) ||
        String(p.brideMother || '').toLowerCase().includes(q) ||
        String(p.groomFather || '').toLowerCase().includes(q) ||
        String(p.groomMother || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') {
        return String(a.title || '').localeCompare(String(b.title || ''));
      }
      if (sortBy === 'recent') {
        return (
          new Date(b.updatedAt || b.createdAt || 0).getTime() -
          new Date(a.updatedAt || a.createdAt || 0).getTime()
        );
      }
      return new Date(a.startDate || 0).getTime() - new Date(b.startDate || 0).getTime();
    });
  }, [realWeddings, search, statusFilter, accessFilter, sortBy]);

  const atlasWeddingItems = useMemo(
    () =>
      filtered.map((w, index) => {
        const bucket = resolvePortfolioStageBucket(w);
        const stageMeta = WEDDING_PORTFOLIO_STAGE_META[bucket];
        const statusSurface =
          bucket === 'live'
            ? SALON_BENTO_STATUS_SURFACES.teal
            : bucket === 'upcoming'
            ? SALON_BENTO_STATUS_SURFACES.cerulean
            : SALON_BENTO_STATUS_SURFACES.sage;
        const hashLabel = w.hashtag ? `${w.hashtag} · ` : '';
        return {
          id: String(w._id),
          index,
          title:
            `${w.coupleNames?.partner1 || ''} & ${w.coupleNames?.partner2 || ''}`.trim() || w.title,
          subtitle: `${hashLabel}${w.venueCity || 'Destination'} · /${w.subdomainSlug}`,
          metric: formatWeddingDateSpan(w.startDate, w.endDate),
          statusLabel: stageMeta.label,
          statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
          secondaryBadge: w.myAccess === 'view' ? 'View Only' : 'Full Edit',
          domainGroup: stageMeta.label,
          dateValue: w.startDate,
          isSelected: String(w._id) === activeWeddingId,
        };
      }),
    [filtered, activeWeddingId]
  );

  const resetAllPortfolioFilters = () => {
    setStatusFilter('all');
    setAccessFilter('all');
    setSortBy('upcoming');
    setSearch('');
    setCurrentPage(1);
  };

  const ent = agency?.entitlements || {};
  const credits = ent.eventCreditsRemaining ?? 0;
  const planType = ent.planType || 'free_sandbox';
  const planLabel = PLAN_LABELS[planType] || 'Custom Plan';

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
    layoutKey: 'wedding-portfolio-dossier',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterCtrl.isInlineDocked,
    isRightInspectorOpen: filterCtrl.isRightDocked,
    hasKpiRow: false,
    tableRowHeight: 78,
    gridCardHeight: 495,
    mobileCardHeight: 240,
    maxGridCols: 4,
    minRows: 1,
    gridBreakpoints: PORTFOLIO_GRID_BREAKPOINTS,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedWeddings, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: filtered,
    getItemId: (item) => String(item._id),
    activeId:
      viewMode === 'table' && viewingWedding?._id
        ? String(viewingWedding._id)
        : activeWeddingId,
    pageSize,
    currentPage: safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    viewingWedding?._id ? String(viewingWedding._id) : null,
    rightDrawer !== null && viewMode === 'table'
  );

  const autoBuildSlug = (p1: string, p2: string, dateStr?: string) => {
    const clean = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9.-]+/g, '')
        .replace(/\.{2,}/g, '.')
        .replace(/^[.-]+|[.-]+$/g, '')
        .slice(0, 12);
    const c1 = clean(p1);
    const c2 = clean(p2);
    const yr = (dateStr || startDate || '').slice(0, 4);
    const yearSuffix = /^\d{4}$/.test(yr) ? `-${yr}` : '';
    if (!c1 && !c2) return '';
    return c1 && c2 ? `${c1}-${c2}${yearSuffix}` : `${c1 || c2}${yearSuffix}`;
  };

  const openCreateDrawer = () => {
    setEditingWedding(null);
    setPartner1('');
    setPartner2('');
    setPartner1Role('bride');
    setPartner2Role('groom');
    setShowRoleSelector(false);
    setBrideFather('');
    setBrideMother('');
    setGroomFather('');
    setGroomMother('');
    setHashtag('');
    setEstimatedGuests('');
    setEstimatedRoomBlocks('');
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
    setThemePresetKey('royal_haveli');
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
    const parents = getWeddingParentSides(w);
    setEditingWedding(w);
    setPartner1(w.coupleNames?.partner1 || '');
    setPartner2(w.coupleNames?.partner2 || '');
    const p1r = (w.coupleNames?.partner1Role as PartnerRoleKey) || 'bride';
    const p2r = (w.coupleNames?.partner2Role as PartnerRoleKey) || 'groom';
    setPartner1Role(p1r);
    setPartner2Role(p2r);
    setShowRoleSelector(p1r !== 'bride' || p2r !== 'groom');
    setBrideFather(parents.brideFather);
    setBrideMother(parents.brideMother);
    setGroomFather(parents.groomFather);
    setGroomMother(parents.groomMother);
    setHashtag(w.hashtag || '');
    setEstimatedGuests(
      w.estimatedGuests !== undefined && w.estimatedGuests !== null ? String(w.estimatedGuests) : ''
    );
    setEstimatedRoomBlocks(
      w.estimatedRoomBlocks !== undefined && w.estimatedRoomBlocks !== null
        ? String(w.estimatedRoomBlocks)
        : ''
    );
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
    setStartDate(
      w.startDate
        ? new Date(w.startDate).toISOString().slice(0, 10)
        : new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    );
    setEndDate(
      w.endDate
        ? new Date(w.endDate).toISOString().slice(0, 10)
        : w.startDate
          ? new Date(w.startDate).toISOString().slice(0, 10)
          : new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10)
    );
    setLeadPartnerName(w.leadPartnerName || '');
    setLeadPartnerPhone(w.leadPartnerPhoneE164 || '');
    setEditStatus(resolvePortfolioEditStatus(w));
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
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(editingWedding._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            partner1: partner1.trim(),
            partner2: partner2.trim(),
            coupleRoles: { partner1Role, partner2Role },
            parentsNames: {
              brideFather: brideFather.trim(),
              brideMother: brideMother.trim(),
              groomFather: groomFather.trim(),
              groomMother: groomMother.trim(),
            },
            hashtag: hashtag.trim(),
            estimatedGuests: estimatedGuests.trim() === '' ? null : Number(estimatedGuests),
            estimatedRoomBlocks:
              estimatedRoomBlocks.trim() === '' ? null : Number(estimatedRoomBlocks),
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
            leadPartnerName: leadPartnerName.trim(),
            leadPartnerPhone: cleanLeadPhone,
            leadPartnerPhoneE164: cleanLeadPhone,
          }),
        }
      );
      if (res?.wedding && String(viewingWedding?._id) === String(editingWedding._id)) {
        setViewingWedding(res.wedding);
      }
      setRightDrawer(null);
      setEditingWedding(null);
      setNotice('Wedding details updated.');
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
      setNotice('Please enter both Bride & Groom names.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const clampedEnd = endDate < startDate ? startDate : endDate;
      const customSlug =
        slugTouched && subdomainSlug.trim() ? subdomainSlug.trim().toLowerCase() : 'auto';
      const res = await weddingApiFetch('/planner/weddings', {
        method: 'POST',
        body: JSON.stringify({
          partner1: partner1.trim(),
          partner2: partner2.trim(),
          coupleRoles: { partner1Role, partner2Role },
          parentsNames: {
            brideFather: brideFather.trim() || undefined,
            brideMother: brideMother.trim() || undefined,
            groomFather: groomFather.trim() || undefined,
            groomMother: groomMother.trim() || undefined,
          },
          hashtag: hashtag.trim() || undefined,
          estimatedGuests:
            estimatedGuests.trim() !== '' ? Number(estimatedGuests) : undefined,
          estimatedRoomBlocks:
            estimatedRoomBlocks.trim() !== '' ? Number(estimatedRoomBlocks) : undefined,
          title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
          subdomainSlug: customSlug,
          startDate,
          endDate: clampedEnd,
          weddingMode,
          community,
          customCommunityLabel:
            community === 'other' ? customCommunityLabel.trim() || undefined : undefined,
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

  const handleConfirmDeleteWedding = async () => {
    const targetWedding = deleteTarget?.wedding;
    if (!targetWedding?._id) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch<{
        deleted: boolean;
        title?: string;
        creditRefunded?: boolean;
      }>(`/planner/weddings/${encodeURIComponent(String(targetWedding._id))}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      if (String(viewingWedding?._id) === String(targetWedding._id)) {
        setViewingWedding(null);
        setRightDrawer(null);
      }
      if (String(editingWedding?._id) === String(targetWedding._id)) {
        setEditingWedding(null);
        setRightDrawer(null);
      }
      setNotice(
        res?.creditRefunded
          ? `Deleted "${res?.title || targetWedding.title}" and refunded 1 unused event credit.`
          : `Deleted "${res?.title || targetWedding.title}".`
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to delete wedding');
    } finally {
      setBusy(false);
    }
  };

  const hasCreationCapacity = planType === 'pro_agency' || credits > 0;
  const selectedCommunityMeta =
    COMMUNITY_OPTIONS.find((c) => c.key === community) || COMMUNITY_OPTIONS[0];
  const autoSlugPreview =
    (slugTouched && subdomainSlug.trim()) ||
    autoBuildSlug(partner1, partner2, startDate) ||
    'couple-weds-2026';

  const p1FieldLabel = resolveRoleLabel(partner1Role, 'Partner 1 Name');
  const p2FieldLabel = resolveRoleLabel(partner2Role, 'Partner 2 Name');

  // Granular 1-row blocks WITHOUT forced strictPageBreak so WeddingPagedForm fills Page 1 completely
  const editWeddingBlocks: WeddingPagedFormBlock[] = editingWedding
    ? [
        {
          id: 'edit-couple-row',
          content: (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
                  Couple Details
                </span>
                <button
                  type="button"
                  onClick={() => setShowRoleSelector((v) => !v)}
                  className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  {showRoleSelector ? 'Hide Roles' : 'Customize Roles'}
                </button>
              </div>
              {showRoleSelector && (
                <div className="grid grid-cols-2 gap-2">
                  <SalonSelect
                    aria-label="Partner 1 Role"
                    value={partner1Role}
                    onChange={(e) => setPartner1Role(e.target.value as PartnerRoleKey)}
                    className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                  >
                    <option value="bride">Role: Bride</option>
                    <option value="groom">Role: Groom</option>
                    <option value="partner">Role: Partner 1</option>
                  </SalonSelect>
                  <SalonSelect
                    aria-label="Partner 2 Role"
                    value={partner2Role}
                    onChange={(e) => setPartner2Role(e.target.value as PartnerRoleKey)}
                    className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                  >
                    <option value="groom">Role: Groom</option>
                    <option value="bride">Role: Bride</option>
                    <option value="partner">Role: Partner 2</option>
                  </SalonSelect>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                    {p1FieldLabel}
                  </span>
                  <input
                    type="text"
                    required
                    value={partner1}
                    onChange={(e) => setPartner1(e.target.value)}
                    placeholder="Priya"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                    {p2FieldLabel}
                  </span>
                  <input
                    type="text"
                    required
                    value={partner2}
                    onChange={(e) => setPartner2(e.target.value)}
                    placeholder="Pravin"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
            </div>
          ),
        },
        {
          id: 'edit-bride-parents-row',
          content: (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Bride&apos;s Father
                </span>
                <input
                  type="text"
                  value={brideFather}
                  onChange={(e) => setBrideFather(e.target.value)}
                  placeholder="Shri Ashok Verma"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Bride&apos;s Mother
                </span>
                <input
                  type="text"
                  value={brideMother}
                  onChange={(e) => setBrideMother(e.target.value)}
                  placeholder="Smt. Sunita Verma"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-groom-parents-row',
          content: (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Groom&apos;s Father
                </span>
                <input
                  type="text"
                  value={groomFather}
                  onChange={(e) => setGroomFather(e.target.value)}
                  placeholder="Shri Raj Kapoor"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Groom&apos;s Mother
                </span>
                <input
                  type="text"
                  value={groomMother}
                  onChange={(e) => setGroomMother(e.target.value)}
                  placeholder="Smt. Meera Kapoor"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-dates-row',
          content: (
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
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">End Date</span>
                <SalonDatePicker
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value < startDate ? startDate : e.target.value)}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs"
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-hashtag-mode-row',
          content: (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  #WeddingHashtag
                </span>
                <input
                  type="text"
                  value={hashtag}
                  onChange={(e) => setHashtag(e.target.value)}
                  placeholder="#PriyaPravinKiShaadi"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Format</span>
                <SalonSegmentedControl
                  layoutId="edit-wedding-mode"
                  ariaLabel="Celebration format"
                  value={weddingMode}
                  onChange={(v) => setWeddingMode(v as 'destination' | 'local')}
                  options={[
                    { value: 'destination', label: 'Destination' },
                    { value: 'local', label: 'Local' },
                  ]}
                />
              </div>
            </div>
          ),
        },
        {
          id: 'edit-scale-row',
          content: (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Est. Guest Count
                </span>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={estimatedGuests}
                  onChange={(e) => setEstimatedGuests(e.target.value)}
                  placeholder="350"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Est. Room Blocks
                </span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={estimatedRoomBlocks}
                  onChange={(e) => setEstimatedRoomBlocks(e.target.value)}
                  placeholder="95"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-status-setting-row',
          content: (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Status</span>
                <SalonSelect
                  aria-label="Wedding status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'live' | 'upcoming' | 'completed')}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="live">Live Now</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                </SalonSelect>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Venue Setting</span>
                <SalonSelect
                  aria-label="Edit Venue Setting"
                  value={venueSetting}
                  onChange={(e) => setVenueSetting(e.target.value as WeddingVenueSetting)}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  {VENUE_SETTING_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            </div>
          ),
        },
        {
          id: 'edit-country-city-row',
          content: (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                    Country &amp; Timezone
                  </span>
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
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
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
            </div>
          ),
        },
        {
          id: 'edit-venue-name-row',
          content: (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Primary Venue / Hotel Name
              </span>
              <input
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. Taj Lake Palace, Udaipur"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          ),
        },
        {
          id: 'edit-venue-map-row',
          content: (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Google Maps Link (Optional)
              </span>
              <input
                type="url"
                value={venueMapUrl}
                onChange={(e) => setVenueMapUrl(e.target.value)}
                placeholder="https://maps.google.com"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          ),
        },
        {
          id: 'edit-tradition-row',
          content: (
            <div className="space-y-2">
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
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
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
            </div>
          ),
        },
        {
          id: 'edit-dietary-row',
          content: (
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Family Dietary Preset
              </span>
              <SalonSegmentedControl
                layoutId="edit-wedding-dietary-preset"
                ariaLabel="Edit Family Dietary Preset"
                value={dietaryPreset}
                onChange={(v) => setDietaryPreset(v as WeddingDietaryPresetKey)}
                options={[
                  { value: 'pure_veg', label: 'Pure Veg' },
                  { value: 'jain', label: 'Jain' },
                  { value: 'non_veg_bar', label: 'Non-Veg + Bar' },
                  ...(dietaryPreset === 'custom' ? [{ value: 'custom', label: 'Custom' }] : []),
                ]}
              />
            </div>
          ),
        },
        {
          id: 'edit-crest-row',
          content: (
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
          ),
        },
        {
          id: 'edit-lead-partner-card',
          content: (
            <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2">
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
                    className="tahoe-touch-target relative text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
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
                  className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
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
                  placeholder="Riya Kapoor"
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
          ),
        },
      ]
    : [];

  // Create Wedding Drawer blocks: granular per-row packing fills Page 1 completely with zero blank gaps
  const createWeddingBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'create-couple-row',
      content: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
              Couple Identity
            </span>
            <button
              type="button"
              onClick={() => setShowRoleSelector((v) => !v)}
              className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
            >
              {showRoleSelector ? 'Hide Roles' : 'Customize Roles'}
            </button>
          </div>
          {showRoleSelector && (
            <div className="grid grid-cols-2 gap-2">
              <SalonSelect
                aria-label="Partner 1 Role"
                value={partner1Role}
                onChange={(e) => setPartner1Role(e.target.value as PartnerRoleKey)}
                className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
              >
                <option value="bride">Role: Bride</option>
                <option value="groom">Role: Groom</option>
                <option value="partner">Role: Partner 1</option>
              </SalonSelect>
              <SalonSelect
                aria-label="Partner 2 Role"
                value={partner2Role}
                onChange={(e) => setPartner2Role(e.target.value as PartnerRoleKey)}
                className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
              >
                <option value="groom">Role: Groom</option>
                <option value="bride">Role: Bride</option>
                <option value="partner">Role: Partner 2</option>
              </SalonSelect>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                {p1FieldLabel}
              </span>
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
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                {p2FieldLabel}
              </span>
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
        </div>
      ),
    },
    {
      id: 'create-bride-parents-row',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Bride&apos;s Father
            </span>
            <input
              type="text"
              value={brideFather}
              onChange={(e) => setBrideFather(e.target.value)}
              placeholder="Shri Ashok Verma"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Bride&apos;s Mother
            </span>
            <input
              type="text"
              value={brideMother}
              onChange={(e) => setBrideMother(e.target.value)}
              placeholder="Smt. Sunita Verma"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'create-groom-parents-row',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Groom&apos;s Father
            </span>
            <input
              type="text"
              value={groomFather}
              onChange={(e) => setGroomFather(e.target.value)}
              placeholder="Shri Raj Kapoor"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Groom&apos;s Mother
            </span>
            <input
              type="text"
              value={groomMother}
              onChange={(e) => setGroomMother(e.target.value)}
              placeholder="Smt. Meera Kapoor"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'create-dates-row',
      content: (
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
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs text-slate-900 dark:text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">End Date</span>
            <SalonDatePicker
              value={endDate}
              onChange={(e) => setEndDate(e.target.value < startDate ? startDate : e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs text-slate-900 dark:text-white"
            />
          </label>
        </div>
      ),
    },
    {
      id: 'create-hashtag-mode-row',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              #WeddingHashtag
            </span>
            <input
              type="text"
              value={hashtag}
              onChange={(e) => setHashtag(e.target.value)}
              placeholder="#PriyaPravin2027"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Format</span>
            <SalonSegmentedControl
              layoutId="create-wedding-mode"
              ariaLabel="Celebration mode"
              value={weddingMode}
              onChange={(v) => setWeddingMode(v as 'destination' | 'local')}
              options={[
                { value: 'destination', label: 'Destination' },
                { value: 'local', label: 'Local' },
              ]}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'create-scale-row',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Est. Guest Count
            </span>
            <input
              type="number"
              min={0}
              max={50000}
              value={estimatedGuests}
              onChange={(e) => setEstimatedGuests(e.target.value)}
              placeholder="350"
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Est. Room Blocks
            </span>
            <input
              type="number"
              min={0}
              max={10000}
              value={estimatedRoomBlocks}
              onChange={(e) => setEstimatedRoomBlocks(e.target.value)}
              placeholder="95"
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'create-country-city-row',
      content: (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Country &amp; Timezone
              </span>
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
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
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
        </div>
      ),
    },
    {
      id: 'create-venue-name-row',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Primary Venue / Hotel Name
          </span>
          <input
            type="text"
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder="e.g. Taj Lake Palace, Udaipur"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'create-venue-map-row',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Google Maps Link (Optional)
          </span>
          <input
            type="url"
            value={venueMapUrl}
            onChange={(e) => setVenueMapUrl(e.target.value)}
            placeholder="https://maps.google.com"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'create-tradition-row',
      content: (
        <div className="space-y-2">
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Community Tradition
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
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              {COMMUNITY_OPTIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </SalonSelect>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              Starter ceremonies: {selectedCommunityMeta.ceremoniesHint}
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
                placeholder="e.g. Parsi, Sindhi, Buddhist"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          )}
        </div>
      ),
    },
    {
      id: 'create-dietary-row',
      content: (
        <div className="space-y-2">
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
      id: 'create-lead-partner-card',
      content: (
        <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2">
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              Lead Partner / Coordinator (Optional)
            </h4>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              Pick from Agency Team or enter Name + WhatsApp Phone.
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
              className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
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
              placeholder="Riya Kapoor"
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
      ),
    },
    {
      id: 'create-initial-host-card',
      content: (
        <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2">
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              First Family Host (Optional)
            </h4>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              Parent or sibling invited to review invite proof and track RSVPs.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={initialHostName}
              onChange={(e) => setInitialHostName(e.target.value)}
              placeholder="Rajesh Verma"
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
      ),
    },
    {
      id: 'create-advanced-card',
      content: (
        <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAdvancedSlug((v) => !v)}
            className="tahoe-touch-target relative w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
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
                  Custom URL Slug
                </span>
                <input
                  type="text"
                  value={subdomainSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSubdomainSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9.-]/g, '')
                        .replace(/\.{2,}/g, '.')
                    );
                  }}
                  placeholder={autoSlugPreview}
                  className="h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs font-mono text-slate-900 dark:text-white"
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
                  className="h-8 w-full rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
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
                  className="h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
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
                  className="h-8 w-full rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  {(tonePacks.length > 0
                    ? tonePacks
                    : Object.keys(COMMUNITY_TONE_RECOMMENDATIONS).map((k) => ({
                        packKey: k,
                        name: k,
                      }))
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
      ),
    },
  ];

  const deleteConfirmDescription = (() => {
    if (!deleteTarget?.wedding) return '';
    const w = deleteTarget.wedding;
    const hhCount = Number(w.stats?.householdsCount || 0);
    const willRefund = !w.isDemo && !w.isPublished && hhCount === 0;
    return willRefund
      ? 'Permanently deletes this wedding and all setup items. Since it is unpublished with 0 families, 1 event credit will be refunded to your studio.'
      : 'Permanently deletes this wedding, guest families, ceremonies, rooms, pickups, and uploaded media. Event credit is not refunded once families exist or invites are published.';
  })();

  const viewingParents = viewingWedding ? getWeddingParentSides(viewingWedding) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        {/* Left Filter Drawer — Strictly 4 Lifecycle Stages (All | Live | Upcoming | Completed) */}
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
                    onClick={
                      filterCtrl.mode === 'docked'
                        ? filterCtrl.toggleFilters
                        : filterCtrl.closeOverlay
                    }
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
                summary={
                  statusFilter === 'all'
                    ? 'All'
                    : WEDDING_PORTFOLIO_STAGE_META[statusFilter].label
                }
              >
                <div className="space-y-0.5">
                  {(
                    [
                      { key: 'all', label: 'All Weddings', count: lifecycleCounts.all },
                      { key: 'live', label: 'Live', count: lifecycleCounts.live },
                      { key: 'upcoming', label: 'Upcoming', count: lifecycleCounts.upcoming },
                      { key: 'completed', label: 'Completed', count: lifecycleCounts.completed },
                    ] as Array<{ key: WeddingPortfolioFilterStage; label: string; count: number }>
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
                summary={
                  accessFilter === 'all'
                    ? 'All'
                    : accessFilter === 'edit'
                    ? 'Full Edit'
                    : 'View Only'
                }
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
                summary={
                  sortBy === 'upcoming'
                    ? 'Event Date'
                    : sortBy === 'title'
                    ? 'Couple Name'
                    : 'Updated'
                }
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
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {!filterCtrl.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterCtrl.mode !== 'docked' && filterCtrl.isOverlayOpen}
                  compact={filterCtrl.isToolbarCompact}
                  onClick={filterCtrl.toggleFilters}
                  activeCount={activeFilterCount}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                compact={filterCtrl.isSearchCompact}
                placeholder="Search couple, hashtag, city, slug"
                className="flex-1 min-w-0 max-w-[320px]"
              />
            </div>
            <div className="flex items-center justify-end gap-1.5 min-w-0 shrink-0 ml-auto">
              <div className={viewMode === 'grid' ? 'hidden md:flex items-center' : 'flex items-center'}>
                <SalonListPagination
                  totalItems={filtered.length}
                  currentPage={safePage}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  onOpenAtlas={() => setViewMode('atlas')}
                  isAtlasMode={viewMode === 'atlas'}
                  atlasClusterCount={new Set(atlasWeddingItems.map((i) => i.domainGroup)).size}
                />
              </div>
              <SalonToolbarIconButton
                icon={
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRefreshing || localRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                }
                label="Refresh weddings"
                title="Refresh weddings"
                onClick={async () => {
                  setLocalRefreshing(true);
                  try {
                    await Promise.resolve(onRefresh());
                  } finally {
                    setLocalRefreshing(false);
                  }
                }}
              />
              <SalonToolbarOverflowMenu
                compact={false}
                viewToggle={{
                  layoutId: 'wedding-portfolio-view',
                  ariaLabel: 'Weddings layout',
                  value: viewMode,
                  onChange: (next) => {
                    const nv = next as 'table' | 'grid' | 'atlas';
                    setViewMode(nv);
                    if (nv !== 'table' && rightDrawer === 'view') {
                      setRightDrawer(null);
                      setViewingWedding(null);
                    }
                  },
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'List View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[]}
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
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="tahoe-touch-target relative cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-2 @container ${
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
                title={
                  activeFilterCount > 0 || search.trim()
                    ? 'No matching weddings'
                    : 'No client weddings yet'
                }
                hint={
                  activeFilterCount > 0 || search.trim()
                    ? 'Try clearing your search or lifecycle filters.'
                    : 'Create your first client wedding workspace to configure ceremonies, stationery, rooms, and guest invites.'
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
                  setCurrentPage(targetPage);
                  setSwipeFocusId(item.id);
                  setViewMode('grid');
                  triggerWeddingPulse(item.id);
                }}
                onFocusGroup={(groupKey) => {
                  const lower = String(groupKey || '').toLowerCase();
                  if (lower === 'live' || lower === 'upcoming' || lower === 'completed') {
                    setStatusFilter(lower as WeddingPortfolioFilterStage);
                    setCurrentPage(1);
                  }
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : viewMode === 'table' ? (
              <>
                {/* Desktop 6-Column Rich Table (Zero Horizontal Scroll + Row Click -> View Drawer) */}
                <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                  <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                    <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Couple &amp; Identity
                          </th>
                          <th className="hidden @[780px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Families (Parents)
                          </th>
                          <th className="hidden @[580px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Venue &amp; Dates
                          </th>
                          <th className="hidden @[960px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Tradition &amp; Ops
                          </th>
                          <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Lead &amp; Status
                          </th>
                          <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedWeddings.map((w) => {
                          const isSelected = String(w._id) === activeWeddingId;
                          const isViewing =
                            rightDrawer === 'view' && String(viewingWedding?._id) === String(w._id);
                          const rowHighlighted = isViewing || (isSelected && rightDrawer === null);
                          const stageBucket = resolvePortfolioStageBucket(w);
                          const stageMeta = WEDDING_PORTFOLIO_STAGE_META[stageBucket];
                          const parents = getWeddingParentSides(w);
                          const daysCount = computeWeddingInclusiveDays(w);
                          const dateSpan = formatWeddingDateSpan(w.startDate, w.endDate);
                          const stats = w.stats || {};
                          const canEdit =
                            (isAgencySuperAdmin || w.myAccess === 'edit') &&
                            w.myAccess !== 'view';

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
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                                  </p>
                                  {isSelected && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10px] font-semibold shrink-0">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                  {w.hashtag && (
                                    <span className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300">
                                      {w.hashtag}
                                    </span>
                                  )}
                                  <span className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400">
                                    /{w.subdomainSlug}
                                  </span>
                                </div>
                                {/* Zero-data-loss @container inline summaries when drawers dock */}
                                <div className="@[580px]:hidden text-[10.5px] text-slate-600 dark:text-zinc-300 mt-1">
                                  Venue &amp; Dates: {w.venueCity} · {dateSpan}
                                </div>
                                <div className="@[780px]:hidden text-[10.5px] text-slate-600 dark:text-zinc-300">
                                  Parents: {parents.brideDisplay || '—'} / {parents.groomDisplay || '—'}
                                </div>
                                <div className="@[960px]:hidden text-[10.5px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                  Ops: {Number(stats.ceremoniesCount || 0)} Events ·{' '}
                                  {Number(stats.confirmedGuests || 0)} RSVP ·{' '}
                                  {Number(stats.roomsAssigned || 0)}/{Number(stats.roomsTotal || 0)} Rooms
                                </div>
                              </td>

                              <td className="hidden @[780px]:table-cell py-2.5 px-3 align-middle text-left">
                                <div className="space-y-1 text-[11px] leading-snug">
                                  <div className="whitespace-normal break-words">
                                    <span className="font-semibold text-slate-500 dark:text-zinc-400">
                                      Bride:{' '}
                                    </span>
                                    <span className="text-slate-800 dark:text-zinc-200">
                                      {parents.brideFather || parents.brideMother
                                        ? [
                                            parents.brideFather ? `F: ${parents.brideFather}` : '',
                                            parents.brideMother ? `M: ${parents.brideMother}` : '',
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')
                                        : parents.brideDisplay || '—'}
                                    </span>
                                  </div>
                                  <div className="whitespace-normal break-words">
                                    <span className="font-semibold text-slate-500 dark:text-zinc-400">
                                      Groom:{' '}
                                    </span>
                                    <span className="text-slate-800 dark:text-zinc-200">
                                      {parents.groomFather || parents.groomMother
                                        ? [
                                            parents.groomFather ? `F: ${parents.groomFather}` : '',
                                            parents.groomMother ? `M: ${parents.groomMother}` : '',
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')
                                        : parents.groomDisplay || '—'}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              <td className="hidden @[580px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums">
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {w.venueCity}
                                  {w.venueCountry && w.venueCountry !== 'CUSTOM'
                                    ? `, ${w.venueCountry}`
                                    : ''}
                                </div>
                                {w.venueName && (
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                    {w.venueName}
                                  </div>
                                )}
                                <div className="text-[10.5px] text-slate-600 dark:text-zinc-300 mt-0.5">
                                  {dateSpan} ({daysCount}d)
                                </div>
                              </td>

                              <td className="hidden @[960px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums">
                                <div className="text-[11px] font-medium text-slate-800 dark:text-zinc-200 capitalize">
                                  {w.community === 'other' && w.customCommunityLabel
                                    ? w.customCommunityLabel
                                    : w.community || 'Hindu'}{' '}
                                  · {w.weddingMode === 'local' ? 'Local' : 'Destination'}
                                </div>
                                <div className="text-[10.5px] text-slate-600 dark:text-zinc-300 mt-0.5">
                                  {Number(stats.ceremoniesCount || 0)} Events ·{' '}
                                  {Number(stats.confirmedGuests || 0)}/
                                  {Number(stats.totalGuests || w.estimatedGuests || 0)} RSVP ·{' '}
                                  {Number(stats.roomsAssigned || 0)}/
                                  {Number(stats.roomsTotal || w.estimatedRoomBlocks || 0)} Rooms
                                </div>
                              </td>

                              <td className="py-2.5 px-3 align-middle text-center">
                                <div className="flex flex-col items-center gap-0.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${stageMeta.badgeClass}`}
                                  >
                                    {stageMeta.label}
                                  </span>
                                  <span className="text-[10.5px] font-medium text-slate-600 dark:text-zinc-300">
                                    {w.leadPartnerName || 'No Lead Assigned'}
                                  </span>
                                  <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                                    {w.myAccess === 'view' ? 'View Only' : 'Full Edit'}
                                  </span>
                                </div>
                              </td>

                              <td className="py-2.5 px-3 align-middle text-center">
                                <div className="inline-flex items-center justify-center gap-1 flex-nowrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectWedding(String(w._id));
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
                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditDrawer(w);
                                      }}
                                      aria-label={`Edit ${w.title}`}
                                      data-tahoe-tooltip="Edit Wedding"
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

                {/* < 1024px Card Stack for List View toggle (tapping opens Viewing Drawer) */}
                <div className={`lg:hidden ${SALON_MOBILE_CARD_GRID_CLASS}`}>
                  {pagedWeddings.map((w) => {
                    const isSelected = String(w._id) === activeWeddingId;
                    const isViewing =
                      rightDrawer === 'view' && String(viewingWedding?._id) === String(w._id);
                    const stageMeta = WEDDING_PORTFOLIO_STAGE_META[resolvePortfolioStageBucket(w)];
                    const canEdit =
                      (isAgencySuperAdmin || w.myAccess === 'edit') && w.myAccess !== 'view';
                    return (
                      <article
                        key={String(w._id)}
                        data-salon-selected={isViewing || isSelected ? 'true' : undefined}
                        onClick={() => openViewDrawer(w)}
                        className={`rounded-2xl salon-tahoe-grid-card p-3.5 space-y-2.5 cursor-pointer ${
                          isViewing || isSelected ? 'salon-card-selected' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-snug">
                              {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {w.hashtag ? `${w.hashtag} · ` : ''}
                              {w.venueCity}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${stageMeta.badgeClass}`}
                          >
                            {stageMeta.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                          {formatWeddingDateSpan(w.startDate, w.endDate)} ·{' '}
                          {Number(w.stats?.ceremoniesCount || 0)} Events ·{' '}
                          {Number(w.stats?.confirmedGuests || 0)} RSVP
                        </div>
                        <div
                          className="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectWedding(String(w._id))}
                            className="tahoe-touch-target relative flex-1 min-h-[40px] rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                          >
                            {isSelected ? 'Open' : 'Switch'}
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditDrawer(w)}
                              aria-label={`Edit ${w.title}`}
                              className="tahoe-touch-target relative min-h-[40px] w-10 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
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
                      </article>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                {/* Phone (< 768px): Hinge / Bumble-Style Stacked Horizontal Swipe Deck */}
                <div className="md:hidden">
                  <WeddingPortfolioMobileSwipeDeck
                    weddings={filtered}
                    host={host}
                    activeWeddingId={activeWeddingId}
                    highlightedWeddingId={highlightedWeddingId}
                    isAgencySuperAdmin={isAgencySuperAdmin}
                    focusWeddingId={swipeFocusId}
                    onSelectWedding={onSelectWedding}
                    onEditWedding={openEditDrawer}
                    onRequestDeleteWedding={(w, anchorRect) =>
                      setDeleteTarget({ wedding: w, anchorRect })
                    }
                  />
                </div>

                {/* Tablet & Expanded Desktop (>= 768px): 4-Across Elongated Full-Dossier Cards (Zero View Drawer) */}
                <div className="hidden md:block">
                  <SalonZoomCanvas modeKey="wedding-portfolio-grid">
                    <div className={PORTFOLIO_GRID_COLS_CLASS}>
                      {pagedWeddings.map((w) => {
                        const isSelected = String(w._id) === activeWeddingId;
                        const canEdit =
                          (isAgencySuperAdmin || w.myAccess === 'edit') &&
                          w.myAccess !== 'view';
                        return (
                          <WeddingPortfolioCard
                            key={String(w._id)}
                            wedding={w}
                            host={host}
                            isSelected={isSelected}
                            isHighlighted={highlightedWeddingId === String(w._id)}
                            isAgencySuperAdmin={isAgencySuperAdmin}
                            canEdit={canEdit}
                            onSelectWedding={onSelectWedding}
                            onEditWedding={openEditDrawer}
                            onRequestDeleteWedding={(target, anchorRect) =>
                              setDeleteTarget({ wedding: target, anchorRect })
                            }
                          />
                        );
                      })}
                    </div>
                  </SalonZoomCanvas>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Split Inspector: List View Viewing Drawer (with Edit & Delete), Create Wedding, or Edit Wedding */}
        <SalonSplitInspector
          isOpen={rightDrawer !== null}
          panelKey={
            rightDrawer === 'view'
              ? `wedding-view-${viewingWedding?._id || 'none'}`
              : rightDrawer === 'edit'
              ? `wedding-edit-${editingWedding?._id || 'none'}`
              : 'wedding-create'
          }
          onClose={() => {
            setRightDrawer(null);
            setViewingWedding(null);
          }}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel={
            rightDrawer === 'view'
              ? 'Wedding Overview'
              : rightDrawer === 'edit'
              ? 'Edit Wedding Details'
              : 'New Wedding'
          }
        >
          {rightDrawer === 'view' && viewingWedding ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                    {viewingWedding.coupleNames?.partner1} &amp; {viewingWedding.coupleNames?.partner2}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    {viewingWedding.hashtag && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-teal-700 dark:text-teal-300">
                        <Hash className="w-2.5 h-2.5" />
                        {String(viewingWedding.hashtag).replace(/^#+/, '')}
                      </span>
                    )}
                    <span className="font-mono truncate">
                      weds.tharo.tech/{viewingWedding.subdomainSlug}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <SalonDrawerActionsMenu
                    ariaLabel="Wedding actions"
                    actions={[
                      ...((isAgencySuperAdmin || viewingWedding.myAccess === 'edit') &&
                      viewingWedding.myAccess !== 'view'
                        ? [
                            {
                              id: 'edit-wedding',
                              label: 'Edit Wedding Details',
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
                      ...(isAgencySuperAdmin && !viewingWedding.isDemo
                        ? [
                            {
                              id: 'delete-wedding',
                              label: 'Delete Wedding',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              tone: 'danger' as const,
                              onSelect: (anchorRect: DOMRect | null) =>
                                setDeleteTarget({
                                  wedding: viewingWedding,
                                  anchorRect,
                                }),
                            },
                          ]
                        : []),
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setRightDrawer(null);
                      setViewingWedding(null);
                    }}
                    aria-label="Close"
                    data-tahoe-tooltip="Close"
                    className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none">
                <SalonInspectorOverviewCard title="Wedding Overview" className="dark:!bg-[#17181b]">
                  <SalonInspectorKvRow
                    label="Lifecycle"
                    value={
                      WEDDING_PORTFOLIO_STAGE_META[resolvePortfolioStageBucket(viewingWedding)].label
                    }
                    emphasis
                  />
                  <SalonInspectorKvRow
                    label="Hashtag"
                    value={viewingWedding.hashtag || '—'}
                  />
                  <SalonInspectorKvRow
                    label="Format"
                    value={viewingWedding.weddingMode === 'local' ? 'Local / City' : 'Destination'}
                  />
                  <SalonInspectorKvRow
                    label="Location"
                    value={`${viewingWedding.venueCity}${
                      viewingWedding.venueCountry && viewingWedding.venueCountry !== 'CUSTOM'
                        ? `, ${viewingWedding.venueCountry}`
                        : ''
                    }`}
                  />
                  <SalonInspectorKvRow label="Primary Venue" value={viewingWedding.venueName || '—'} />
                  <SalonInspectorKvRow
                    label="Dates"
                    tabular
                    value={`${formatWeddingDateSpan(
                      viewingWedding.startDate,
                      viewingWedding.endDate
                    )} (${computeWeddingInclusiveDays(viewingWedding)}d)`}
                  />
                  <SalonInspectorKvRow
                    label="Timezone"
                    value={viewingWedding.venueTimezone || 'Asia/Kolkata'}
                  />
                  <SalonInspectorKvRow
                    label="Est. Scale"
                    tabular
                    value={`${viewingWedding.estimatedGuests ?? '—'} Guests · ${
                      viewingWedding.estimatedRoomBlocks ?? '—'
                    } Rooms`}
                  />
                  <SalonInspectorKvRow
                    label="Lead Partner"
                    value={viewingWedding.leadPartnerName || '—'}
                  />
                  <SalonInspectorKvRow
                    label="Lead Phone"
                    value={viewingWedding.leadPartnerPhoneE164 || '—'}
                    tabular
                  />
                </SalonInspectorOverviewCard>

                <SalonInspectorOverviewCard title="Live Ops Summary" className="dark:!bg-[#17181b]">
                  <SalonInspectorKvRow
                    label="Ceremonies"
                    value={`${Number(viewingWedding.stats?.ceremoniesCount || 0)} Events`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Guest RSVPs"
                    value={`${Number(viewingWedding.stats?.confirmedGuests || 0)} / ${Number(
                      viewingWedding.stats?.totalGuests || viewingWedding.estimatedGuests || 0
                    )}`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Rooms Allotted"
                    value={`${Number(viewingWedding.stats?.roomsAssigned || 0)} / ${Number(
                      viewingWedding.stats?.roomsTotal || viewingWedding.estimatedRoomBlocks || 0
                    )}`}
                    tabular
                  />
                </SalonInspectorOverviewCard>

                <SalonInspectorOverviewCard title="Families & Parents" className="dark:!bg-[#17181b]">
                  <SalonInspectorKvRow
                    label="Bride's Father"
                    value={viewingParents?.brideFather || viewingParents?.brideDisplay || '—'}
                  />
                  <SalonInspectorKvRow
                    label="Bride's Mother"
                    value={viewingParents?.brideMother || '—'}
                  />
                  <SalonInspectorKvRow
                    label="Groom's Father"
                    value={viewingParents?.groomFather || viewingParents?.groomDisplay || '—'}
                  />
                  <SalonInspectorKvRow
                    label="Groom's Mother"
                    value={viewingParents?.groomMother || '—'}
                  />
                </SalonInspectorOverviewCard>
              </div>

              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectWedding(String(viewingWedding._id))}
                  className="tahoe-touch-target relative flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Open Cockpit
                </button>
                {(isAgencySuperAdmin || viewingWedding.myAccess === 'edit') &&
                  viewingWedding.myAccess !== 'view' && (
                    <button
                      type="button"
                      onClick={() => openEditDrawer(viewingWedding)}
                      className="tahoe-touch-target relative h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                {isAgencySuperAdmin && !viewingWedding.isDemo && (
                  <button
                    type="button"
                    onClick={(e) =>
                      setDeleteTarget({ wedding: viewingWedding, anchorEl: e.currentTarget })
                    }
                    aria-label="Delete wedding"
                    data-tahoe-tooltip="Delete Wedding"
                    className="tahoe-touch-target relative h-9 w-9 rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100/80 inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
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
              <WeddingPagedForm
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
          ) : rightDrawer === 'create' ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">New Wedding</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Couple, 4 Parents, Venue &amp; Scale Details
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

              <WeddingPagedForm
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
                      <button
                        type="button"
                        onClick={() => {
                          setRightDrawer(null);
                          if (typeof window !== 'undefined') {
                            window.dispatchEvent(
                              new CustomEvent('tharo:open-wedding-settings', {
                                detail: { section: 'billing', anchorId: 'wedding-billing-credits' },
                              })
                            );
                          }
                        }}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Open Billing &amp; Credits in Settings
                      </button>
                    </div>
                  ) : notice ? (
                    <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                      {notice}
                    </div>
                  ) : undefined
                }
              />
            </div>
          ) : null}
        </SalonSplitInspector>

        <TahoeConfirmPopover
          open={Boolean(deleteTarget)}
          anchorEl={deleteTarget?.anchorEl}
          anchorRect={deleteTarget?.anchorRect}
          title={`Delete "${deleteTarget?.wedding?.title || 'Wedding'}"?`}
          description={deleteConfirmDescription}
          confirmLabel="Delete Wedding"
          tone="danger"
          isBusy={busy}
          onConfirm={() => void handleConfirmDeleteWedding()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </div>
  );
}
