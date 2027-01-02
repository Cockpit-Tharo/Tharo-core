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
import { useWeddingFilterController, useWeddingToolbarLayout } from './WeddingToolbarPrimitives';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import {
  useWeddingRowExpandState,
  WeddingExpandableCell,
  WeddingFoldedColumnBlock,
  WeddingMetaPipeRow,
  WeddingRowExpandButton,
} from './WeddingCompactListRow';
import {
  matchesPortfolioLifecycleFilter,
  openWeddingPreviewTab,
  resolvePortfolioStageBucket,
  WEDDING_PORTFOLIO_STAGE_META,
  type WeddingPortfolioFilterStage,
} from '@/weds/lib/weddingLifecycle';
import {
  WEDDING_COUNTRY_TIMEZONES,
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
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { getWeddingParentSides } from '../shared/consumerHelpers';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WeddingReadOnlyGuard,
  WeddingTahoeToggle,
} from './WeddingFormControls';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import {
  collectAgencyDietaryPool,
  mergeDedupeDietaryLabels,
  resolveWeddingDietaryLabels,
  WeddingDietaryMultiSelect,
} from './WeddingDietaryMultiSelect';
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

const RESERVED_PORTFOLIO_SLUGS = new Set([
  'admin',
  'api',
  'host',
  'g',
  'caterer',
  'hotel',
  'login',
  'logout',
  'auth',
  'moments',
  'upload',
  'crew',
  'planner',
  'planner-live',
  'weds',
  'hq',
  'settings',
  'demo',
  'assets',
  '_next',
  'static',
  'favicon',
  'manifest',
  'robots',
  'sitemap',
]);

const COMMUNITY_OPTIONS: Array<{
  key: WeddingCommunityKey;
  label: string;
  ceremoniesHint: string;
}> = [
  {
    key: 'hindu',
    label: 'Hindu',
    ceremoniesHint: 'Haldi, Mehendi, Sangeet, Pheras & Reception',
  },
  {
    key: 'jain',
    label: 'Jain',
    ceremoniesHint: 'Pithi, Mehendi, Sangeet, Hast Melap & Reception',
  },
  {
    key: 'sikh',
    label: 'Sikh',
    ceremoniesHint: 'Maiyan, Chooda, Jaggo, Anand Karaj & Reception',
  },
  {
    key: 'muslim',
    label: 'Muslim',
    ceremoniesHint: 'Dholki, Mehendi, Nikah & Walima',
  },
  {
    key: 'christian',
    label: 'Christian',
    ceremoniesHint: 'Roce / Toast, Church Ceremony & Reception',
  },
  {
    key: 'interfaith',
    label: 'Interfaith / Fusion',
    ceremoniesHint: 'Welcome Soiree, Dual Ceremonies & Reception',
  },
  {
    key: 'other',
    label: 'Other / Custom',
    ceremoniesHint: 'Welcome, Main Ceremony & Celebration Dinner',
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
  tonePacks?: any[];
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
  const [accessOpen, setAccessOpen] = useState(true);
  const [sortOpen, setSortOpen] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('grid');
  const rowExpand = useWeddingRowExpandState();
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

  const filterCtrl = useWeddingFilterController(
    'wedding_portfolio_filters',
    false,
    rightDrawer !== null,
    'wedding-os-workspace'
  );
  const portfolioToolbar = useWeddingToolbarLayout(filterCtrl, 840);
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
  const [weddingMode, setWeddingMode] = useState<'destination' | 'local' | ''>('');
  const [venueCity, setVenueCity] = useState('');
  const [venueCountry, setVenueCountry] = useState('IN');
  const [venueTimezone, setVenueTimezone] = useState('Asia/Kolkata');
  const [venueName, setVenueName] = useState('');
  const [venueMapUrl, setVenueMapUrl] = useState('');
  const [community, setCommunity] = useState<WeddingCommunityKey>('hindu');
  const [customCommunityLabel, setCustomCommunityLabel] = useState('');
  const [dietaryPresets, setDietaryPresets] = useState<string[]>([]);
  const [sessionCustomDietary, setSessionCustomDietary] = useState<string[]>([]);
  const [autoSeedCeremonies, setAutoSeedCeremonies] = useState(true);
  const [agencyTeamAdmins, setAgencyTeamAdmins] = useState<any[]>([]);
  const [leadPartnerName, setLeadPartnerName] = useState('');
  const [leadPartnerPhone, setLeadPartnerPhone] = useState('');
  const [editStatus, setEditStatus] = useState<'live' | 'upcoming' | 'completed'>('upcoming');
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10)
  );
  const [discardConfirm, setDiscardConfirm] = useState<{
    anchorEl?: HTMLElement | null;
    onDiscard: () => void;
  } | null>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const initialFormSnapshotRef = useRef<string>('');
  const formDirtyRef = useRef<boolean>(false);

  // Sync live viewing wedding snapshot if background refresh runs (never resets active Add/Edit inputs)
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

  // Update editingWedding reference silently on background SSE without resetting form drafts when dirty
  useEffect(() => {
    if (rightDrawer !== 'edit' || !editingWedding?._id || formDirtyRef.current) return;
    const fresh = weddings.find((w: any) => w && String(w._id) === String(editingWedding._id));
    if (fresh && fresh !== editingWedding) {
      setEditingWedding(fresh);
    }
  }, [weddings, rightDrawer, editingWedding]);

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
        const hashLabel = w.hashtag ? `${w.hashtag} · ` : '';
        return {
          id: String(w._id),
          index,
          title:
            `${w.coupleNames?.partner1 || ''} & ${w.coupleNames?.partner2 || ''}`.trim() || w.title,
          subtitle: `${hashLabel}${w.venueCity || 'Destination'} · /${w.subdomainSlug}`,
          metric: formatWeddingDateSpan(w.startDate, w.endDate),
          statusLabel: stageMeta.label,
          statusBadgeClass: stageMeta.badgeClass,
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
    workspaceId: 'wedding-os-workspace',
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

  const normalizeSlugInput = (raw: string, allowExistingDots = false) => {
    const cleaned = String(raw || '')
      .toLowerCase()
      .replace(allowExistingDots ? /[^a-z0-9.-]+/g : /[^a-z0-9-]+/g, '-')
      .replace(/-{2,}/g, '-');
    return allowExistingDots ? cleaned.replace(/\.{2,}/g, '.') : cleaned;
  };

  const finalizeSlugValue = (raw: string) =>
    String(raw || '')
      .toLowerCase()
      .trim()
      .replace(/^[.-]+|[.-]+$/g, '');

  const autoBuildSlug = (p1: string, p2: string, dateStr?: string) => {
    const clean = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/-{2,}/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 14);
    const c1 = clean(p1);
    const c2 = clean(p2);
    const yr = (dateStr || startDate || '').slice(0, 4);
    const yearSuffix = /^\d{4}$/.test(yr) ? `-${yr}` : '';
    if (!c1 && !c2) return '';
    return c1 && c2 ? `${c1}-${c2}${yearSuffix}` : `${c1 || c2}${yearSuffix}`;
  };

  const buildFormSnapshot = (vals: {
    partner1: string;
    partner2: string;
    partner1Role: PartnerRoleKey;
    partner2Role: PartnerRoleKey;
    brideFather: string;
    brideMother: string;
    groomFather: string;
    groomMother: string;
    hashtag: string;
    estimatedGuests: string;
    estimatedRoomBlocks: string;
    subdomainSlug: string;
    weddingMode: 'destination' | 'local' | '';
    venueCity: string;
    venueCountry: string;
    venueTimezone: string;
    venueName: string;
    venueMapUrl: string;
    community: WeddingCommunityKey;
    customCommunityLabel: string;
    dietaryPresets: string[];
    autoSeedCeremonies: boolean;
    leadPartnerName: string;
    leadPartnerPhone: string;
    editStatus: 'live' | 'upcoming' | 'completed';
    startDate: string;
    endDate: string;
  }) => JSON.stringify(vals);

  const currentFormSnapshot = useMemo(
    () =>
      buildFormSnapshot({
        partner1,
        partner2,
        partner1Role,
        partner2Role,
        brideFather,
        brideMother,
        groomFather,
        groomMother,
        hashtag,
        estimatedGuests,
        estimatedRoomBlocks,
        subdomainSlug,
        weddingMode,
        venueCity,
        venueCountry,
        venueTimezone,
        venueName,
        venueMapUrl,
        community,
        customCommunityLabel,
        dietaryPresets,
        autoSeedCeremonies,
        leadPartnerName,
        leadPartnerPhone,
        editStatus,
        startDate,
        endDate,
      }),
    [
      partner1,
      partner2,
      partner1Role,
      partner2Role,
      brideFather,
      brideMother,
      groomFather,
      groomMother,
      hashtag,
      estimatedGuests,
      estimatedRoomBlocks,
      subdomainSlug,
      weddingMode,
      venueCity,
      venueCountry,
      venueTimezone,
      venueName,
      venueMapUrl,
      community,
      customCommunityLabel,
      dietaryPresets,
      autoSeedCeremonies,
      leadPartnerName,
      leadPartnerPhone,
      editStatus,
      startDate,
      endDate,
    ]
  );

  const isDrawerDirty =
    (rightDrawer === 'create' || rightDrawer === 'edit') &&
    initialFormSnapshotRef.current !== '' &&
    currentFormSnapshot !== initialFormSnapshotRef.current;

  useEffect(() => {
    formDirtyRef.current = isDrawerDirty;
  }, [isDrawerDirty]);

  const confirmIfDirty = (action: () => void, anchorEl?: HTMLElement | null) => {
    if (!isDrawerDirty) {
      action();
      return;
    }
    setDiscardConfirm({
      anchorEl: anchorEl || drawerCloseBtnRef.current,
      onDiscard: () => {
        setDiscardConfirm(null);
        action();
      },
    });
  };

  const availableDietaryOptions = useMemo(
    () => collectAgencyDietaryPool(agency, weddings, dietaryPresets, sessionCustomDietary),
    [agency, weddings, dietaryPresets, sessionCustomDietary]
  );

  const openCreateDrawer = () => {
    const defStart = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const defEnd = new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10);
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
    setWeddingMode('');
    setVenueCity('');
    setVenueCountry('IN');
    setVenueTimezone('Asia/Kolkata');
    setVenueName('');
    setVenueMapUrl('');
    setCommunity('hindu');
    setCustomCommunityLabel('');
    setDietaryPresets([]);
    setAutoSeedCeremonies(true);
    setLeadPartnerName('');
    setLeadPartnerPhone('');
    setEditStatus('upcoming');
    setStartDate(defStart);
    setEndDate(defEnd);
    setNotice(null);
    initialFormSnapshotRef.current = buildFormSnapshot({
      partner1: '',
      partner2: '',
      partner1Role: 'bride',
      partner2Role: 'groom',
      brideFather: '',
      brideMother: '',
      groomFather: '',
      groomMother: '',
      hashtag: '',
      estimatedGuests: '',
      estimatedRoomBlocks: '',
      subdomainSlug: '',
      weddingMode: '',
      venueCity: '',
      venueCountry: 'IN',
      venueTimezone: 'Asia/Kolkata',
      venueName: '',
      venueMapUrl: '',
      community: 'hindu',
      customCommunityLabel: '',
      dietaryPresets: [],
      autoSeedCeremonies: true,
      leadPartnerName: '',
      leadPartnerPhone: '',
      editStatus: 'upcoming',
      startDate: defStart,
      endDate: defEnd,
    });
    setRightDrawer('create');
  };

  const openViewDrawer = (w: any) => {
    confirmIfDirty(() => {
      setViewingWedding(w);
      setNotice(null);
      setRightDrawer('view');
    });
  };

  const openEditDrawer = (w: any) => {
    confirmIfDirty(() => {
      const parents = getWeddingParentSides(w);
      const p1 = w.coupleNames?.partner1 || '';
      const p2 = w.coupleNames?.partner2 || '';
      const p1r = (w.coupleNames?.partner1Role as PartnerRoleKey) || 'bride';
      const p2r = (w.coupleNames?.partner2Role as PartnerRoleKey) || 'groom';
      const nextEstGuests =
        w.estimatedGuests !== undefined && w.estimatedGuests !== null ? String(w.estimatedGuests) : '';
      const nextEstRooms =
        w.estimatedRoomBlocks !== undefined && w.estimatedRoomBlocks !== null
          ? String(w.estimatedRoomBlocks)
          : '';
      const nextMode: 'destination' | 'local' | '' =
        w.weddingMode === 'local' ? 'local' : w.weddingMode === 'destination' ? 'destination' : '';
      const nextCity = w.venueCity || '';
      const nextCountry = detectCountryFromTimezone(w.venueTimezone, w.venueCountry);
      const nextTz = w.venueTimezone || 'Asia/Kolkata';
      const nextVenueName = w.venueName || '';
      const nextVenueMap = w.venueMapUrl || '';
      const nextComm = (w.community as WeddingCommunityKey) || 'hindu';
      const nextCustomComm = w.customCommunityLabel || '';
      const nextDietary = resolveWeddingDietaryLabels(w);
      const nextSlug = String(w.subdomainSlug || '');
      const nextStart = w.startDate
        ? new Date(w.startDate).toISOString().slice(0, 10)
        : new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const nextEnd = w.endDate
        ? new Date(w.endDate).toISOString().slice(0, 10)
        : nextStart;
      const nextLeadName = w.leadPartnerName || '';
      const nextLeadPhone = w.leadPartnerPhoneE164 || '';
      const nextStatus = resolvePortfolioEditStatus(w);

      setEditingWedding(w);
      setPartner1(p1);
      setPartner2(p2);
      setPartner1Role(p1r);
      setPartner2Role(p2r);
      setShowRoleSelector(p1r !== 'bride' || p2r !== 'groom');
      setBrideFather(parents.brideFather);
      setBrideMother(parents.brideMother);
      setGroomFather(parents.groomFather);
      setGroomMother(parents.groomMother);
      setHashtag(w.hashtag || '');
      setEstimatedGuests(nextEstGuests);
      setEstimatedRoomBlocks(nextEstRooms);
      setSubdomainSlug(nextSlug);
      setSlugTouched(false);
      setShowAdvancedSlug(false);
      setWeddingMode(nextMode);
      setVenueCity(nextCity);
      setVenueCountry(nextCountry);
      setVenueTimezone(nextTz);
      setVenueName(nextVenueName);
      setVenueMapUrl(nextVenueMap);
      setCommunity(nextComm);
      setCustomCommunityLabel(nextCustomComm);
      setDietaryPresets(nextDietary);
      setStartDate(nextStart);
      setEndDate(nextEnd);
      setLeadPartnerName(nextLeadName);
      setLeadPartnerPhone(nextLeadPhone);
      setEditStatus(nextStatus);
      setNotice(null);

      initialFormSnapshotRef.current = buildFormSnapshot({
        partner1: p1,
        partner2: p2,
        partner1Role: p1r,
        partner2Role: p2r,
        brideFather: parents.brideFather,
        brideMother: parents.brideMother,
        groomFather: parents.groomFather,
        groomMother: parents.groomMother,
        hashtag: w.hashtag || '',
        estimatedGuests: nextEstGuests,
        estimatedRoomBlocks: nextEstRooms,
        subdomainSlug: nextSlug,
        weddingMode: nextMode,
        venueCity: nextCity,
        venueCountry: nextCountry,
        venueTimezone: nextTz,
        venueName: nextVenueName,
        venueMapUrl: nextVenueMap,
        community: nextComm,
        customCommunityLabel: nextCustomComm,
        dietaryPresets: nextDietary,
        autoSeedCeremonies,
        leadPartnerName: nextLeadName,
        leadPartnerPhone: nextLeadPhone,
        editStatus: nextStatus,
        startDate: nextStart,
        endDate: nextEnd,
      });
      setRightDrawer('edit');
    });
  };

  const slugValidationError = useMemo(() => {
    const raw = finalizeSlugValue(subdomainSlug);
    if (!raw) {
      return rightDrawer === 'edit' ? 'Custom URL slug cannot be blank.' : null;
    }
    if (raw.length < 2 || raw.length > 80) {
      return 'Use 2 to 80 lowercase letters, numbers, or hyphens.';
    }
    const allowExistingDotSlug =
      rightDrawer === 'edit' &&
      raw === String(editingWedding?.subdomainSlug || '').toLowerCase().trim();
    const pattern = allowExistingDotSlug
      ? /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
      : /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (!pattern.test(raw)) {
      return 'Use lowercase letters, numbers, and single hyphens between words.';
    }
    if (RESERVED_PORTFOLIO_SLUGS.has(raw)) {
      return 'This URL slug is reserved by Wedding OS. Choose another slug.';
    }
    const duplicate = weddings.find(
      (item) =>
        item &&
        String(item._id) !== String(editingWedding?._id || '') &&
        String(item.subdomainSlug || '').toLowerCase().trim() === raw
    );
    if (duplicate) {
      return 'This URL slug is already used by another wedding in your studio.';
    }
    return null;
  }, [subdomainSlug, rightDrawer, editingWedding?._id, editingWedding?.subdomainSlug, weddings]);

  const validateNumericBounds = (): string | null => {
    if (estimatedGuests.trim() !== '') {
      const g = Number(estimatedGuests);
      if (!Number.isInteger(g) || g < 0 || g > 50000) {
        return 'Estimated guests must be a whole number between 0 and 50,000.';
      }
    }
    if (estimatedRoomBlocks.trim() !== '') {
      const r = Number(estimatedRoomBlocks);
      if (!Number.isInteger(r) || r < 0 || r > 10000) {
        return 'Estimated room blocks must be a whole number between 0 and 10,000.';
      }
    }
    return null;
  };

  const handleSaveEditWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWedding?._id) return;
    if (!partner1.trim() || !partner2.trim()) {
      setNotice('Please enter both partner names.');
      return;
    }
    if (!weddingMode) {
      setNotice('Please select a Wedding Type.');
      return;
    }
    if (!venueCity.trim()) {
      setNotice('Please enter the primary city.');
      return;
    }
    const numErr = validateNumericBounds();
    if (numErr) {
      setNotice(numErr);
      return;
    }
    if (slugValidationError) {
      setShowAdvancedSlug(true);
      setNotice(slugValidationError);
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const clampedEnd = endDate < startDate ? startDate : endDate;
      const cleanLeadPhone = leadPartnerPhone.trim();
      const finalizedSlug = finalizeSlugValue(subdomainSlug);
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
            estimatedGuests:
              estimatedGuests.trim() === '' ? null : Math.round(Number(estimatedGuests)),
            estimatedRoomBlocks:
              estimatedRoomBlocks.trim() === '' ? null : Math.round(Number(estimatedRoomBlocks)),
            ...(finalizedSlug && finalizedSlug !== String(editingWedding.subdomainSlug || '')
              ? { subdomainSlug: finalizedSlug }
              : {}),
            title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
            startDate,
            endDate: clampedEnd,
            weddingMode,
            community,
            customCommunityLabel: community === 'other' ? customCommunityLabel.trim() : '',
            dietaryPresets,
            venueCity: venueCity.trim(),
            venueCountry,
            venueTimezone: venueTimezone.trim() || 'Asia/Kolkata',
            venueName: venueName.trim(),
            venueMapUrl: venueMapUrl.trim(),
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
      initialFormSnapshotRef.current = '';
      formDirtyRef.current = false;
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
      setNotice('Please enter both partner names.');
      return;
    }
    if (!weddingMode) {
      setNotice('Please select a Wedding Type.');
      return;
    }
    if (!venueCity.trim()) {
      setNotice('Please enter the primary city.');
      return;
    }
    const numErr = validateNumericBounds();
    if (numErr) {
      setNotice(numErr);
      return;
    }
    const cleanedSlugInput = finalizeSlugValue(subdomainSlug);
    if (slugTouched && cleanedSlugInput && slugValidationError) {
      setShowAdvancedSlug(true);
      setNotice(slugValidationError);
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const clampedEnd = endDate < startDate ? startDate : endDate;
      const customSlug = slugTouched && cleanedSlugInput ? cleanedSlugInput : 'auto';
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
            estimatedGuests.trim() !== '' ? Math.round(Number(estimatedGuests)) : undefined,
          estimatedRoomBlocks:
            estimatedRoomBlocks.trim() !== '' ? Math.round(Number(estimatedRoomBlocks)) : undefined,
          title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
          subdomainSlug: customSlug,
          startDate,
          endDate: clampedEnd,
          weddingMode,
          community,
          customCommunityLabel:
            community === 'other' ? customCommunityLabel.trim() || undefined : undefined,
          dietaryPresets,
          autoSeedCeremonies,
          venueCity: venueCity.trim(),
          venueCountry,
          venueTimezone: venueTimezone.trim() || 'Asia/Kolkata',
          venueName: venueName.trim() || undefined,
          venueMapUrl: venueMapUrl.trim() || undefined,
          leadPartnerName: leadPartnerName.trim() || undefined,
          leadPartnerPhone: leadPartnerPhone.trim() || undefined,
          isDemo: false,
        }),
      });
      const created = res?.wedding;
      initialFormSnapshotRef.current = '';
      formDirtyRef.current = false;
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
    finalizeSlugValue(subdomainSlug) ||
    autoBuildSlug(partner1, partner2, startDate) ||
    '';

  const p1FieldLabel = resolveRoleLabel(partner1Role, 'Partner 1 Name');
  const p2FieldLabel = resolveRoleLabel(partner2Role, 'Partner 2 Name');

  // Unified Add & Edit drawer form blocks packed sequentially so Page 1 fills cleanly
  const buildWeddingFormBlocks = (mode: 'create' | 'edit'): WeddingPagedFormBlock[] => {
    const effectiveSlugPreview =
      mode === 'edit'
        ? finalizeSlugValue(subdomainSlug)
        : finalizeSlugValue(subdomainSlug) || autoSlugPreview;
    const allowExistingEditDots =
      mode === 'edit' && String(editingWedding?.subdomainSlug || '').includes('.');

    return [
      {
        id: `${mode}-couple-row`,
        content: (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
                {mode === 'edit' ? 'Couple Details' : 'Couple Identity'}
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
                  hoverHighlightTone="mint"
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
                  hoverHighlightTone="mint"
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
                  {p1FieldLabel} <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={partner1}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPartner1(v);
                    if (mode === 'create' && !slugTouched) {
                      setSubdomainSlug(autoBuildSlug(v, partner2, startDate));
                    }
                  }}
                  placeholder="Enter partner name"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  {p2FieldLabel} <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={partner2}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPartner2(v);
                    if (mode === 'create' && !slugTouched) {
                      setSubdomainSlug(autoBuildSlug(partner1, v, startDate));
                    }
                  }}
                  placeholder="Enter partner name"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        ),
      },
      {
        id: `${mode}-bride-parents-row`,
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
                placeholder="Enter father's name"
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
                placeholder="Enter mother's name"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
        ),
      },
      {
        id: `${mode}-groom-parents-row`,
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
                placeholder="Enter father's name"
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
                placeholder="Enter mother's name"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
        ),
      },
      {
        id: `${mode}-dates-row`,
        content: (
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Start Date
              </span>
              <SalonDatePicker
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (endDate < nextStart) setEndDate(nextStart);
                  if (mode === 'create' && !slugTouched) {
                    setSubdomainSlug(autoBuildSlug(partner1, partner2, nextStart));
                  }
                }}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                End Date
              </span>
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
        id: `${mode}-wedding-type-row`,
        content: (
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Wedding Type <span className="text-rose-500">*</span>
            </span>
            <SalonSelect
              aria-label="Wedding Type"
              required
              hoverHighlightTone="mint"
              value={weddingMode}
              onChange={(e) => setWeddingMode(e.target.value as 'destination' | 'local' | '')}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="">Select wedding type</option>
              <option value="destination">Destination Wedding</option>
              <option value="local">Local Wedding</option>
            </SalonSelect>
          </div>
        ),
      },
      {
        id: `${mode}-hashtag-status-row`,
        content:
          mode === 'edit' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  #WeddingHashtag
                </span>
                <input
                  type="text"
                  value={hashtag}
                  onChange={(e) => setHashtag(e.target.value)}
                  placeholder="Enter hashtag (optional)"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Status
                </span>
                <SalonSelect
                  aria-label="Wedding status"
                  hoverHighlightTone="mint"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'live' | 'upcoming' | 'completed')}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="live">Live</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                </SalonSelect>
              </div>
            </div>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                #WeddingHashtag
              </span>
              <input
                type="text"
                value={hashtag}
                onChange={(e) => setHashtag(e.target.value)}
                placeholder="Enter hashtag (optional)"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          ),
      },
      {
        id: `${mode}-scale-row`,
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
                step={1}
                value={estimatedGuests}
                onChange={(e) => setEstimatedGuests(e.target.value)}
                placeholder="Enter estimated guests"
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
                step={1}
                value={estimatedRoomBlocks}
                onChange={(e) => setEstimatedRoomBlocks(e.target.value)}
                placeholder="Enter room blocks"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>
        ),
      },
      {
        id: `${mode}-country-city-row`,
        content: (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Country &amp; Timezone
                </span>
                <SalonSelect
                  aria-label="Wedding Country"
                  hoverHighlightTone="mint"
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
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  City <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={venueCity}
                  onChange={(e) => setVenueCity(e.target.value)}
                  placeholder="Enter primary city"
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
                  placeholder="Enter IANA timezone"
                  className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                />
              </label>
            )}
          </div>
        ),
      },
      {
        id: `${mode}-venue-name-row`,
        content: (
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Primary Venue / Hotel Name
            </span>
            <input
              type="text"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder="Enter primary venue or hotel name"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        ),
      },
      {
        id: `${mode}-venue-map-row`,
        content: (
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Google Maps Link (Optional)
            </span>
            <input
              type="url"
              value={venueMapUrl}
              onChange={(e) => setVenueMapUrl(e.target.value)}
              placeholder="Enter Google Maps URL (optional)"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        ),
      },
      {
        id: `${mode}-tradition-row`,
        content: (
          <div className="space-y-2">
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Community Tradition
              </span>
              <SalonSelect
                aria-label="Community Tradition"
                hoverHighlightTone="mint"
                value={community}
                onChange={(e) => setCommunity(e.target.value as WeddingCommunityKey)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
              >
                {COMMUNITY_OPTIONS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </SalonSelect>
              {mode === 'create' && autoSeedCeremonies && (
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                  Starter ceremonies: {selectedCommunityMeta.ceremoniesHint}
                </p>
              )}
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
                  placeholder="Enter custom tradition"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            )}
          </div>
        ),
      },
      {
        id: `${mode}-dietary-row`,
        content: (
          <div className="space-y-2">
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Dietary Options
              </span>
              <WeddingDietaryMultiSelect
                value={dietaryPresets}
                availableOptions={availableDietaryOptions}
                onChange={setDietaryPresets}
                onAddCustomOption={(label) =>
                  setSessionCustomDietary((prev) => mergeDedupeDietaryLabels(prev, [label]))
                }
                placeholder="Select or add dietary options"
                ariaLabel="Dietary Options"
              />
            </div>
            {mode === 'create' && (
              <WeddingTahoeToggle
                compact
                checked={autoSeedCeremonies}
                onChange={setAutoSeedCeremonies}
                label="Auto-create starter ceremonies for this tradition"
              />
            )}
          </div>
        ),
      },
      {
        id: `${mode}-lead-partner-card`,
        content: (
          <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Lead Partner / Coordinator (Optional)
                </h4>
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                  Pick from Agency Team or enter coordinator name and phone.
                </p>
              </div>
              {(leadPartnerName || leadPartnerPhone) && (
                <button
                  type="button"
                  onClick={() => {
                    setLeadPartnerName('');
                    setLeadPartnerPhone('');
                  }}
                  className="tahoe-touch-target relative text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                >
                  Clear Lead
                </button>
              )}
            </div>
            {agencyTeamAdmins.length > 0 && (
              <SalonSelect
                aria-label="Quick-Pick Agency Lead Planner"
                hoverHighlightTone="mint"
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
                placeholder="Enter coordinator name"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <input
                type="tel"
                value={leadPartnerPhone}
                onChange={(e) => setLeadPartnerPhone(e.target.value)}
                placeholder="Enter WhatsApp phone"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: `${mode}-advanced-card`,
        content: (
          <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 overflow-hidden">
            <button
              type="button"
              aria-expanded={showAdvancedSlug}
              onClick={() => setShowAdvancedSlug((v) => !v)}
              className="tahoe-touch-target relative w-full px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
            >
              <span>Advanced</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-slate-500 dark:text-zinc-400 shrink-0">
                <span>URL slug</span>
                {showAdvancedSlug ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
              </span>
            </button>
            {showAdvancedSlug && (
              <div className="px-3 pb-3 pt-2 space-y-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                    Custom URL Slug
                  </span>
                  {mode === 'create' && slugTouched && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlugTouched(false);
                        setSubdomainSlug(autoBuildSlug(partner1, partner2, startDate));
                      }}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Reset to auto
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  aria-label="Custom URL Slug"
                  value={subdomainSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSubdomainSlug(normalizeSlugInput(e.target.value, allowExistingEditDots));
                  }}
                  placeholder={autoSlugPreview || 'Enter custom URL slug'}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/[0.12] px-3 text-base md:text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition"
                />
                {slugValidationError ? (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {slugValidationError}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 break-all leading-relaxed">
                    {effectiveSlugPreview ? (
                      <>
                        Portal link:{' '}
                        <span className="font-mono text-slate-700 dark:text-zinc-200">
                          weds.tharo.tech/{effectiveSlugPreview}
                        </span>
                      </>
                    ) : (
                      'Slug generates automatically from couple names and wedding year.'
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        ),
      },
    ];
  };

  const editWeddingBlocks: WeddingPagedFormBlock[] = editingWedding
    ? buildWeddingFormBlocks('edit')
    : [];

  // Create Wedding Drawer blocks: granular per-row packing fills Page 1 completely with zero blank gaps
  const createWeddingBlocks: WeddingPagedFormBlock[] = buildWeddingFormBlocks('create');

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
          <SalonToolbarBar
            workspaceId="wedding-os-workspace"
            compact={portfolioToolbar.isCompact}
            nowrap={portfolioToolbar.useSingleRow}
            onWidthChange={portfolioToolbar.setToolbarWidth}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {!filterCtrl.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterCtrl.mode !== 'docked' && filterCtrl.isOverlayOpen}
                  compact={portfolioToolbar.isCompact}
                  onClick={filterCtrl.toggleFilters}
                  activeCount={activeFilterCount}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                compact={portfolioToolbar.isCompact}
                placeholder="Search couple, hashtag, city, slug"
                className="flex-1 min-w-0 max-w-[320px]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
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
                compact={portfolioToolbar.isOverflowCompact}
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
                  compact={portfolioToolbar.isCompact}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => openCreateDrawer()}
                />
              )}
            </div>
          </SalonToolbarBar>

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
                <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden min-w-0 w-full">
                  <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                    <table data-tahoe-grid-table="true" className="w-full table-fixed text-xs border-collapse">
                      <thead className="sticky top-0 z-20">
                        <tr>
                          <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                            Couple &amp; Identity
                          </th>
                          <th className="hidden @[780px]:table-cell w-[18%] py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                            Families (Parents)
                          </th>
                          <th className="hidden @[580px]:table-cell w-[18%] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Venue &amp; Dates
                          </th>
                          <th className="hidden @[960px]:table-cell w-[16%] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Tradition &amp; Ops
                          </th>
                          <th className="w-[138px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Lead &amp; Status
                          </th>
                          <th className="w-[172px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedWeddings.map((w) => {
                          const wid = String(w._id);
                          const isSelected = wid === activeWeddingId;
                          const isViewing =
                            rightDrawer === 'view' && String(viewingWedding?._id) === wid;
                          const rowHighlighted = isViewing || (isSelected && rightDrawer === null);
                          const isExpanded = rowExpand.isRowExpanded(wid);
                          const canExpand = rowExpand.canRowExpand(wid);
                          const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                          const stageBucket = resolvePortfolioStageBucket(w);
                          const stageMeta = WEDDING_PORTFOLIO_STAGE_META[stageBucket];
                          const parents = getWeddingParentSides(w);
                          const daysCount = computeWeddingInclusiveDays(w);
                          const dateSpan = formatWeddingDateSpan(w.startDate, w.endDate);
                          const stats = w.stats || {};
                          const canEdit =
                            (isAgencySuperAdmin || w.myAccess === 'edit') &&
                            w.myAccess !== 'view';
                          const brideParentsSegments =
                            parents.brideFather || parents.brideMother
                              ? [
                                  parents.brideFather ? `F: ${parents.brideFather}` : '',
                                  parents.brideMother ? `M: ${parents.brideMother}` : '',
                                ]
                              : [parents.brideDisplay || '—'];
                          const groomParentsSegments =
                            parents.groomFather || parents.groomMother
                              ? [
                                  parents.groomFather ? `F: ${parents.groomFather}` : '',
                                  parents.groomMother ? `M: ${parents.groomMother}` : '',
                                ]
                              : [parents.groomDisplay || '—'];
                          const communityLabel =
                            w.community === 'other' && w.customCommunityLabel
                              ? w.customCommunityLabel
                              : w.community || 'Hindu';
                          const modeLabel =
                            w.weddingMode === 'local' ? 'Local Wedding' : 'Destination Wedding';
                          const venueFullLabel = `${w.venueCity || ''}${
                            w.venueCountry && w.venueCountry !== 'CUSTOM' ? `, ${w.venueCountry}` : ''
                          }`;

                          return (
                            <tr
                              key={wid}
                              data-salon-selected={rowHighlighted ? 'true' : undefined}
                              onClick={() => openViewDrawer(w)}
                              className={`cursor-pointer ${
                                rowHighlighted ? 'salon-row-selected' : ''
                              }`}
                            >
                              <td className={`py-2.5 px-3 ${tdAlign} text-left min-w-0`}>
                                <WeddingExpandableCell
                                  rowKey={wid}
                                  expanded={isExpanded}
                                  onCanExpandChange={rowExpand.reportCanExpand}
                                >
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
                                  <WeddingMetaPipeRow
                                    className="mt-0.5 text-[10.5px]"
                                    segments={[
                                      w.hashtag ? (
                                        <span className="font-semibold text-teal-700 dark:text-teal-300">
                                          {w.hashtag}
                                        </span>
                                      ) : null,
                                      w.subdomainSlug ? (
                                        <span className="font-mono text-slate-500 dark:text-zinc-400">
                                          /{w.subdomainSlug}
                                        </span>
                                      ) : null,
                                    ]}
                                  />
                                  <WeddingFoldedColumnBlock
                                    className="mt-1"
                                    entries={[
                                      {
                                        columnLabel: 'Venue & Dates',
                                        visibleWhenClass: '@[580px]:hidden',
                                        content: (
                                          <WeddingMetaPipeRow
                                            as="span"
                                            className="tabular-nums"
                                            segments={[
                                              venueFullLabel,
                                              w.venueName || null,
                                              `${dateSpan} (${daysCount}d)`,
                                            ]}
                                          />
                                        ),
                                      },
                                      {
                                        columnLabel: 'Families (Parents)',
                                        visibleWhenClass: '@[780px]:hidden',
                                        content: (
                                          <WeddingMetaPipeRow
                                            as="span"
                                            segments={[
                                              <>
                                                <span className="font-medium">Bride:</span>{' '}
                                                <WeddingMetaPipeRow as="span" segments={brideParentsSegments} />
                                              </>,
                                              <>
                                                <span className="font-medium">Groom:</span>{' '}
                                                <WeddingMetaPipeRow as="span" segments={groomParentsSegments} />
                                              </>,
                                            ]}
                                          />
                                        ),
                                      },
                                      {
                                        columnLabel: 'Tradition & Ops',
                                        visibleWhenClass: '@[960px]:hidden',
                                        content: (
                                          <WeddingMetaPipeRow
                                            as="span"
                                            className="tabular-nums"
                                            segments={[
                                              <span key="comm" className="capitalize">{communityLabel}</span>,
                                              modeLabel,
                                              `${Number(stats.ceremoniesCount || 0)} Events`,
                                              `${Number(stats.confirmedGuests || 0)}/${Number(
                                                stats.totalGuests || w.estimatedGuests || 0
                                              )} RSVP`,
                                              `${Number(stats.roomsAssigned || 0)}/${Number(
                                                stats.roomsTotal || w.estimatedRoomBlocks || 0
                                              )} Rooms`,
                                            ]}
                                          />
                                        ),
                                      },
                                    ]}
                                  />
                                </WeddingExpandableCell>
                              </td>

                              <td className={`hidden @[780px]:table-cell py-2.5 px-3 ${tdAlign} text-left`}>
                                <div className="space-y-1 text-[11px] leading-snug">
                                  <div className="whitespace-normal break-words">
                                    <span className="font-semibold text-slate-500 dark:text-zinc-400">
                                      Bride:{' '}
                                    </span>
                                    <WeddingMetaPipeRow
                                      as="span"
                                      className="text-slate-800 dark:text-zinc-200"
                                      segments={brideParentsSegments}
                                    />
                                  </div>
                                  <div className="whitespace-normal break-words">
                                    <span className="font-semibold text-slate-500 dark:text-zinc-400">
                                      Groom:{' '}
                                    </span>
                                    <WeddingMetaPipeRow
                                      as="span"
                                      className="text-slate-800 dark:text-zinc-200"
                                      segments={groomParentsSegments}
                                    />
                                  </div>
                                </div>
                              </td>

                              <td className={`hidden @[580px]:table-cell py-2.5 px-3 ${tdAlign} text-center tabular-nums`}>
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {venueFullLabel}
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

                              <td className={`hidden @[960px]:table-cell py-2.5 px-3 ${tdAlign} text-center tabular-nums`}>
                                <WeddingMetaPipeRow
                                  className="text-[11px] font-medium text-slate-800 dark:text-zinc-200 text-center"
                                  segments={[
                                    <span key="comm" className="capitalize">{communityLabel}</span>,
                                    modeLabel,
                                  ]}
                                />
                                <WeddingMetaPipeRow
                                  className="text-[10.5px] text-slate-600 dark:text-zinc-300 mt-0.5 text-center"
                                  segments={[
                                    `${Number(stats.ceremoniesCount || 0)} Events`,
                                    `${Number(stats.confirmedGuests || 0)}/${Number(
                                      stats.totalGuests || w.estimatedGuests || 0
                                    )} RSVP`,
                                    `${Number(stats.roomsAssigned || 0)}/${Number(
                                      stats.roomsTotal || w.estimatedRoomBlocks || 0
                                    )} Rooms`,
                                  ]}
                                />
                              </td>

                              <td className={`py-2.5 px-3 ${tdAlign} text-center`}>
                                <div className="flex flex-col items-center gap-0.5">
                                  <span className={stageMeta.badgeClass}>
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

                              <td className={`py-2.5 px-2 ${tdAlign} text-center`}>
                                <div className="inline-flex items-center justify-center gap-1 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectWedding(wid);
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
                                  <WeddingRowExpandButton
                                    expanded={isExpanded}
                                    canExpand={canExpand}
                                    onToggle={() => rowExpand.toggleRowExpand(wid)}
                                    rowLabel={w.title}
                                  />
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
                          <span className={`${stageMeta.badgeClass} shrink-0`}>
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
        <WeddingSplitInspector
          isOpen={rightDrawer !== null}
          panelKey={
            rightDrawer === 'view'
              ? `wedding-view-${viewingWedding?._id || 'none'}`
              : rightDrawer === 'edit'
              ? `wedding-edit-${editingWedding?._id || 'none'}`
              : 'wedding-create'
          }
          onClose={() => {
            if (rightDrawer === 'view') {
              setRightDrawer(null);
              setViewingWedding(null);
              return;
            }
            confirmIfDirty(() => {
              setRightDrawer(null);
              setEditingWedding(null);
            }, drawerCloseBtnRef.current);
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
                    label="Wedding Type"
                    value={
                      viewingWedding.weddingMode === 'local'
                        ? 'Local Wedding'
                        : 'Destination Wedding'
                    }
                  />
                  <SalonInspectorKvRow
                    label="Tradition"
                    value={
                      viewingWedding.community === 'other' && viewingWedding.customCommunityLabel
                        ? viewingWedding.customCommunityLabel
                        : String(viewingWedding.community || 'Hindu')
                    }
                  />
                  <SalonInspectorKvRow
                    label="Dietary Options"
                    value={resolveWeddingDietaryLabels(viewingWedding).join(', ') || 'None specified'}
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
            <WeddingReadOnlyGuard
              isReadOnly={
                editingWedding.myAccess === 'view' ||
                (!isAgencySuperAdmin && editingWedding.myAccess !== 'edit')
              }
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Edit Wedding</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono truncate">
                    weds.tharo.tech/{editingWedding.subdomainSlug}
                  </p>
                </div>
                <button
                  ref={drawerCloseBtnRef}
                  type="button"
                  onClick={(e) =>
                    confirmIfDirty(() => {
                      setRightDrawer(null);
                      setEditingWedding(null);
                    }, e.currentTarget)
                  }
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
                onCancel={() =>
                  confirmIfDirty(() => {
                    setRightDrawer(null);
                    setEditingWedding(null);
                  }, drawerCloseBtnRef.current)
                }
                cancelLabel="Cancel"
                submitLabel="Save Changes"
                submittingLabel="Saving"
                isSubmitting={busy}
                submitDisabled={!partner1.trim() || !partner2.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </WeddingReadOnlyGuard>
          ) : rightDrawer === 'create' ? (
            <WeddingReadOnlyGuard
              isReadOnly={!isAgencySuperAdmin}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">New Wedding</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Couple, Parents, Venue &amp; Scale
                  </p>
                </div>
                <button
                  ref={drawerCloseBtnRef}
                  type="button"
                  onClick={(e) => confirmIfDirty(() => setRightDrawer(null), e.currentTarget)}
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
                onCancel={() =>
                  confirmIfDirty(() => setRightDrawer(null), drawerCloseBtnRef.current)
                }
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
                  ) : undefined
                }
              />
            </WeddingReadOnlyGuard>
          ) : null}
        </WeddingSplitInspector>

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

        <TahoeConfirmPopover
          open={Boolean(discardConfirm)}
          anchorEl={discardConfirm?.anchorEl}
          title="Discard Unsaved Changes?"
          description="You have unsaved changes in this wedding form. Closing now will discard them."
          cancelLabel="Keep Editing"
          confirmLabel="Discard"
          tone="warning"
          onConfirm={() => discardConfirm?.onDiscard()}
          onCancel={() => setDiscardConfirm(null)}
        />
        <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
      </div>
    </div>
  );
}
