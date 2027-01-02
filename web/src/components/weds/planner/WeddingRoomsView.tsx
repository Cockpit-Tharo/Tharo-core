'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  Ban,
  BedDouble,
  Building2,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquareText,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { weddingApiDownload, weddingApiFetch, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import {
  DEFAULT_HOSPITALITY_CONFIG,
  HOSPITALITY_COLUMN_DESCRIPTIONS,
  HOSPITALITY_ROW_SCOPE_OPTIONS,
  HospitalityRowScope,
  HospitalitySheetConfig,
  mergeHospitalityConfig,
} from '@/weds/lib/hospitalityConfig';
import { buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { WeddingHeaderSummaryWidget } from './WeddingHeaderSummaryWidget';
import {
  useWeddingRowExpandState,
  WeddingExpandableCell,
  WeddingFoldedColumnBlock,
  WeddingMetaPipeRow,
  WeddingRowExpandButton,
} from './WeddingCompactListRow';
import {
  useWeddingFilterController,
  useWeddingToolbarLayout,
  WeddingToolbarActionButton,
} from './WeddingToolbarPrimitives';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import {
  paginateSalonItems,
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortableHeader,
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
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import {
  formatGuestOrigin,
  formatGuestSide,
  HAMPER_STATUS_OPTIONS,
  WEDDING_STATUS_TONE_CLASSES,
  getHamperStatusLabel,
  getHamperStatusTone,
  getRoomVisibilityTone,
  getWeddingStatusClass,
  type HamperStatusValue,
} from './WeddingStatusTheme';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle, pluralize } from './WeddingFormControls';
import {
  CANONICAL_ROOM_VISIBILITY_LABELS,
  doesHouseholdNeedRoom,
  normalizeRsvpStatus,
} from '../shared/weddingStatusCanonical';

export interface WeddingRoomsViewProps {
  wedding: any;
  rooms: any[];
  households: any[];
  showKpiWidgets?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  onRefresh: () => Promise<void> | void;
  onOpenIssues?: (roomId?: string) => void;
  openIssuesCount?: number;
}

function normalizeWaPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

type StayUnitType = 'room' | 'villa' | 'cottage' | 'suite' | 'tent';
type RoomPreferredSide = 'any' | 'bride' | 'groom';
type RoomStatusFilter = 'all' | 'allocated' | 'available' | 'checked_in' | 'maintenance';

const UNIT_TYPE_LABELS: Record<StayUnitType, string> = {
  room: 'Room',
  villa: 'Villa',
  cottage: 'Cottage',
  suite: 'Suite',
  tent: 'Tent',
};

function formatUnitType(raw?: string): string {
  const key = String(raw || 'room').toLowerCase() as StayUnitType;
  return UNIT_TYPE_LABELS[key] || 'Room';
}

function doesHouseholdNeedRoomClient(hh: any): boolean {
  return doesHouseholdNeedRoom(hh, { onlyConfirmed: true });
}

function getRoomHotelLabel(room: any): string {
  return String(room?.hotelName || '').trim() || 'Main Resort';
}

function getRoomWingLabel(room: any): string {
  return String(room?.wing || '').trim() || 'Main Wing';
}

function getEffectiveRoomVisibility(room: any): 'available' | 'published' | 'checked_in' | 'maintenance' {
  if (room?.visibility === 'maintenance') return 'maintenance';
  if (room?.keyHandedOver || room?.visibility === 'checked_in') return 'checked_in';
  if (
    room?.assignedHouseholdId ||
    room?.visibility === 'published' ||
    room?.visibility === 'draft_assigned' ||
    room?.visibility === 'allocated'
  ) {
    return 'published';
  }
  return 'available';
}

function getEffectiveHamperStatus(room: any): HamperStatusValue {
  const st = String(room?.hamperStatus || '').trim() as HamperStatusValue;
  if (st === 'pending' || st === 'packed' || st === 'placed_in_room' || st === 'handed_over') {
    return st;
  }
  if (st === 'not_needed') {
    if (room?.hamperPlaced && !room?.hamperUpdatedAt) return 'placed_in_room';
    return 'not_needed';
  }
  return room?.hamperPlaced ? 'placed_in_room' : 'not_needed';
}

function getRoomStatusDisplay(room: any): {
  vis: 'available' | 'published' | 'checked_in' | 'maintenance';
  label: string;
  badgeClass: string;
} {
  const effVis = getEffectiveRoomVisibility(room);
  return {
    vis: effVis,
    label: CANONICAL_ROOM_VISIBILITY_LABELS[effVis],
    badgeClass: getWeddingStatusClass(getRoomVisibilityTone(effVis)),
  };
}

function formatKeyHandoverTime(iso?: string | Date | null, tz = 'Asia/Kolkata'): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: tz,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return '';
  }
}

export function WeddingRoomsView({
  wedding,
  rooms,
  households,
  headerWidgetSlot,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onOpenIssues,
  openIssuesCount = 0,
}: WeddingRoomsViewProps) {
  const { t } = useWeddingLocale();
  const [busy, setBusy] = useState(false);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>('all');
  const [hotelFilter, setHotelFilter] = useState('all');
  const [wingFilter, setWingFilter] = useState('all');
  const [unitTypeFilter, setUnitTypeFilter] = useState<'all' | StayUnitType>('all');
  const [hamperFilter, setHamperFilter] = useState<'all' | 'unfulfilled' | HamperStatusValue>('all');
  const [elderOnlyFilter, setElderOnlyFilter] = useState(false);
  const [earlyOnlyFilter, setEarlyOnlyFilter] = useState(false);
  const [queueAssignRoomByHhId, setQueueAssignRoomByHhId] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState<'room' | 'hotel' | 'status'>('room');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('table');
  const rowExpand = useWeddingRowExpandState();
  const [currentPage, setCurrentPage] = useState(1);
  const [statusOpen, setStatusOpen] = useState(true);
  const [hotelOpen, setHotelOpen] = useState(false);
  const [wingOpen, setWingOpen] = useState(false);
  const [unitTypeOpen, setUnitTypeOpen] = useState(false);
  const [hamperOpen, setHamperOpen] = useState(false);
  const [specialOpen, setSpecialOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);
  const [highlightedRoomId, triggerRoomPulse] = useSalonAtlasReturnPulse();
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const sheetsMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const deskChevronRef = useRef<HTMLButtonElement | null>(null);
  const deskCopyTimerRef = useRef<number | null>(null);

  // Swap mode & Drawer state (strict View vs Edit separation)
  const [swapMode, setSwapMode] = useState(false);
  const [swapSelection, setSwapSelection] = useState<string[]>([]);
  const [drawerMode, setDrawerMode] = useState<'view' | 'edit' | 'add_range' | 'needs_queue' | 'hotel_id_zip' | 'hotel_desk_links' | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string; anchorEl: HTMLElement } | null>(null);
  const [sheetsMenuAnchorEl, setSheetsMenuAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [downloadingRooming, setDownloadingRooming] = useState(false);

  // Check-In & ID Pack ZIP & Hospitality Desk Links state
  const [zipHotelFilter, setZipHotelFilter] = useState<string>('all');
  const [zipTowerFilter, setZipTowerFilter] = useState<string>('');
  const [zipRowScope, setZipRowScope] = useState<HospitalityRowScope>('assigned');
  const [zipShowColumnsOverride, setZipShowColumnsOverride] = useState(false);
  const [zipConfigOverride, setZipConfigOverride] = useState<HospitalitySheetConfig>(DEFAULT_HOSPITALITY_CONFIG);
  const [zipDownloading, setZipDownloading] = useState(false);
  const [deskLinks, setDeskLinks] = useState<
    Array<{
      _id: string;
      hotelName: string;
      token?: string;
      hasPin: boolean;
      enabled: boolean;
      useWeddingDefault?: boolean;
      customConfig?: HospitalitySheetConfig;
    }>
  >([]);
  const [deskHotelNames, setDeskHotelNames] = useState<string[]>([]);
  const [deskWingsByHotel, setDeskWingsByHotel] = useState<Record<string, string[]>>({});
  const [weddingHospitalityConfig, setWeddingHospitalityConfig] =
    useState<HospitalitySheetConfig>(DEFAULT_HOSPITALITY_CONFIG);
  const [deskConfigMode, setDeskConfigMode] = useState<'default' | 'custom'>('default');
  const [deskDraftConfig, setDeskDraftConfig] = useState<HospitalitySheetConfig>(DEFAULT_HOSPITALITY_CONFIG);
  const [deskConfigSaving, setDeskConfigSaving] = useState(false);
  const [deskTargetHotel, setDeskTargetHotel] = useState<string>('');
  const [deskPinInput, setDeskPinInput] = useState<string>('');
  const [deskCopiedId, setDeskCopiedId] = useState<string | null>(null);
  const [revokeDeskTarget, setRevokeDeskTarget] = useState<{ id: string; label: string; anchorEl: HTMLElement } | null>(null);
  const [deskMenuAnchorEl, setDeskMenuAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [deskSelectedHotel, setDeskSelectedHotel] = useState<string>('');
  const [deskPopoverCopied, setDeskPopoverCopied] = useState<boolean>(false);
  const [deskConfirmTarget, setDeskConfirmTarget] = useState<{
    action: 'rotate' | 'disable';
    hotelName: string;
    linkId?: string;
    anchorEl: HTMLElement;
  } | null>(null);

  // Add Room Range / Specific Numbers state
  const [rangeInputType, setRangeInputType] = useState<'range' | 'list'>('range');
  const [addHotelName, setAddHotelName] = useState(() => wedding?.venueName || 'Main Resort');

  useEffect(() => {
    setAddHotelName(wedding?.venueName || 'Main Resort');
    setDrawerMode(null);
    setSelectedRoomId(null);
    setDeleteTarget(null);
    setSheetsMenuAnchorEl(null);
    setDeskMenuAnchorEl(null);
    setDeskConfirmTarget(null);
    setDeskSelectedHotel('');
    setDeskTargetHotel('');
    setDeskPinInput('');
    setDeskLinks([]);
    setDeskHotelNames([]);
    setDeskWingsByHotel({});
    setWeddingHospitalityConfig(DEFAULT_HOSPITALITY_CONFIG);
    setDeskDraftConfig(DEFAULT_HOSPITALITY_CONFIG);
    setDeskConfigMode('default');
    setZipHotelFilter('all');
    setZipTowerFilter('');
    setZipRowScope('assigned');
    setZipShowColumnsOverride(false);
    setZipConfigOverride(DEFAULT_HOSPITALITY_CONFIG);
  }, [wedding?._id]);

  useEffect(() => {
    return () => {
      if (deskCopyTimerRef.current) {
        window.clearTimeout(deskCopyTimerRef.current);
      }
    };
  }, []);
  const [addWing, setAddWing] = useState('Main Wing');
  const [addFloor, setAddFloor] = useState('1st Floor');
  const [addUnitType, setAddUnitType] = useState<StayUnitType>('room');
  const [addCategory, setAddCategory] = useState<'standard' | 'deluxe' | 'suite'>('deluxe');
  const [addStartRoomInput, setAddStartRoomInput] = useState('101');
  const [addEndRoomInput, setAddEndRoomInput] = useState('115');
  const [addSpecificList, setAddSpecificList] = useState('');
  const [addCapacityInput, setAddCapacityInput] = useState('2');
  const addStartRoom = Math.max(1, Number(addStartRoomInput) || 101);
  const addEndRoom = Math.max(addStartRoom, Number(addEndRoomInput) || addStartRoom);
  const addCapacity = Math.min(10, Math.max(1, Number(addCapacityInput) || 2));
  const [addPreferredSide, setAddPreferredSide] = useState<RoomPreferredSide>('any');
  const [addElderFriendly, setAddElderFriendly] = useState(false);
  const [addEarlyManual, setAddEarlyManual] = useState(false);

  // Edit single room form state
  const [editHotelName, setEditHotelName] = useState('');
  const [editWing, setEditWing] = useState('');
  const [editFloor, setEditFloor] = useState('');
  const [editUnitType, setEditUnitType] = useState<StayUnitType>('room');
  const [editCategory, setEditCategory] = useState<'standard' | 'deluxe' | 'suite'>('deluxe');
  const [editAssignedHhId, setEditAssignedHhId] = useState('');
  const [editVisibility, setEditVisibility] = useState<'available' | 'published' | 'checked_in' | 'maintenance'>('published');
  const [editElderFriendly, setEditElderFriendly] = useState(false);
  const [editAccessible, setEditAccessible] = useState(false);
  const [editEarlyReserved, setEditEarlyReserved] = useState(false);
  const [editLateCheckoutReserved, setEditLateCheckoutReserved] = useState(false);
  const [editCapacityInput, setEditCapacityInput] = useState('2');
  const [editExtraBedsInput, setEditExtraBedsInput] = useState('0');
  const [editPreferredSide, setEditPreferredSide] = useState<RoomPreferredSide>('any');
  const [editHamperStatus, setEditHamperStatus] = useState<HamperStatusValue>('not_needed');
  const [editHamperTier, setEditHamperTier] = useState('');
  const [editHamperNotes, setEditHamperNotes] = useState('');
  const [editHostNote, setEditHostNote] = useState('');

  const householdById = useMemo(() => {
    const map = new Map<string, any>();
    for (const h of households) map.set(String(h._id), h);
    return map;
  }, [households]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => String(r._id) === selectedRoomId) || null,
    [rooms, selectedRoomId]
  );

  // Auto-Wired "Needs Room" Queue: confirmed/attending households needing a room with 0 rooms assigned
  const needsRoomQueue = useMemo(
    () =>
      households.filter((h) => {
        const hasAssignedRoom = rooms.some((r) => String(r.assignedHouseholdId || '') === String(h._id));
        const hasRoom = hasAssignedRoom || (Array.isArray(h.roomIds) && h.roomIds.length > 0);
        if (hasRoom) return false;
        if (normalizeRsvpStatus(h.rsvpStatus) !== 'confirmed') return false;
        return doesHouseholdNeedRoomClient(h);
      }),
    [households, rooms]
  );

  const openAvailableRooms = useMemo(
    () =>
      rooms
        .filter((r) => !r.assignedHouseholdId && r.visibility !== 'maintenance')
        .sort((a, b) => {
          const hCmp = getRoomHotelLabel(a).localeCompare(getRoomHotelLabel(b));
          if (hCmp !== 0) return hCmp;
          return String(a.roomNumber || '').localeCompare(String(b.roomNumber || ''), undefined, {
            numeric: true,
          });
        }),
    [rooms]
  );

  const roomsByHouseholdId = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const r of rooms) {
      if (!r.assignedHouseholdId) continue;
      const hhId = String(r.assignedHouseholdId);
      const list = map.get(hhId) || [];
      list.push(r);
      map.set(hhId, list);
    }
    return map;
  }, [rooms]);

  const hotelCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rooms) {
      const h = getRoomHotelLabel(r);
      map.set(h, (map.get(h) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rooms]);

  const hotels = useMemo(() => hotelCounts.map((h) => h.name), [hotelCounts]);

  const wingCounts = useMemo(() => {
    const map = new Map<string, number>();
    const scoped =
      hotelFilter === 'all' ? rooms : rooms.filter((r) => getRoomHotelLabel(r) === hotelFilter);
    for (const r of scoped) {
      const w = getRoomWingLabel(r);
      map.set(w, (map.get(w) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rooms, hotelFilter]);

  const wings = useMemo(() => wingCounts.map((w) => w.name), [wingCounts]);

  useEffect(() => {
    if (wingFilter !== 'all' && !wings.includes(wingFilter)) {
      setWingFilter('all');
    }
  }, [wingFilter, wings]);

  const metrics = useMemo(() => {
    const allocated = rooms.filter((r) => Boolean(r.assignedHouseholdId) && r.visibility !== 'maintenance').length;
    const maintenance = rooms.filter((r) => r.visibility === 'maintenance').length;
    const available = rooms.filter((r) => !r.assignedHouseholdId && r.visibility !== 'maintenance').length;
    const checkedInCount = rooms.filter((r) => r.visibility === 'checked_in' || r.keyHandedOver).length;
    const unfulfilledHampers = rooms.filter((r) => {
      const st = getEffectiveHamperStatus(r);
      return st === 'pending' || st === 'packed';
    }).length;
    return {
      total: rooms.length,
      allocated,
      available,
      maintenance,
      checkedInCount,
      unfulfilledHampers,
      needsQueueCount: needsRoomQueue.length,
    };
  }, [rooms, needsRoomQueue]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, hotelFilter, wingFilter, unitTypeFilter, hamperFilter, elderOnlyFilter, earlyOnlyFilter, statusFilter, sortBy, sortDir]);

  const toggleSort = (col: 'room' | 'hotel' | 'status') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const filteredRooms = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = rooms.filter((r) => {
      if (hotelFilter !== 'all' && getRoomHotelLabel(r) !== hotelFilter) return false;
      if (wingFilter !== 'all' && getRoomWingLabel(r) !== wingFilter) return false;
      if (unitTypeFilter !== 'all' && String(r.unitType || 'room') !== unitTypeFilter) return false;
      const effHamper = getEffectiveHamperStatus(r);
      if (hamperFilter === 'unfulfilled' && effHamper !== 'pending' && effHamper !== 'packed') return false;
      if (hamperFilter !== 'all' && hamperFilter !== 'unfulfilled' && effHamper !== hamperFilter) return false;
      if (elderOnlyFilter && !r.elderFriendly) return false;
      if (earlyOnlyFilter && !r.earlyArrivalReserved) return false;
      const effVis = getEffectiveRoomVisibility(r);
      if (statusFilter === 'allocated' && (!r.assignedHouseholdId || effVis === 'maintenance')) return false;
      if (statusFilter === 'available' && effVis !== 'available') return false;
      if (statusFilter === 'checked_in' && effVis !== 'checked_in') return false;
      if (statusFilter === 'maintenance' && effVis !== 'maintenance') return false;
      if (!q) return true;
      const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
      return (
        String(r.roomNumber || '').toLowerCase().includes(q) ||
        getRoomHotelLabel(r).toLowerCase().includes(q) ||
        getRoomWingLabel(r).toLowerCase().includes(q) ||
        String(r.floor || '').toLowerCase().includes(q) ||
        String(hh?.householdName || '').toLowerCase().includes(q)
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    const statusOrder: Record<string, number> = {
      checked_in: 0,
      published: 1,
      available: 2,
      maintenance: 3,
    };
    return [...list].sort((a, b) => {
      if (sortBy === 'hotel') {
        const cmp = getRoomHotelLabel(a).localeCompare(getRoomHotelLabel(b));
        if (cmp !== 0) return cmp * mult;
      } else if (sortBy === 'status') {
        const ra = statusOrder[getEffectiveRoomVisibility(a)] ?? 9;
        const rb = statusOrder[getEffectiveRoomVisibility(b)] ?? 9;
        if (ra !== rb) return (ra - rb) * mult;
      }
      return String(a.roomNumber || '').localeCompare(String(b.roomNumber || ''), undefined, { numeric: true }) * mult;
    });
  }, [rooms, debouncedSearch, hotelFilter, wingFilter, unitTypeFilter, hamperFilter, elderOnlyFilter, earlyOnlyFilter, statusFilter, sortBy, sortDir, householdById]);

  const filterController = useWeddingFilterController(
    'tharo_wedding_rooms_filters_open',
    true,
    drawerMode !== null,
    'wedding-os-workspace'
  );
  const roomsToolbar = useWeddingToolbarLayout(filterController, 1020);

  // Only stack Hospitality Desk below the Rooms widget when a shell-level right companion
  // (Pipo AI, WhatsApp Split View, or Guest Issues) or genuinely narrow workspace shrinks the page header;
  // local Add/Edit/Swap room drawers sit below the header and leave full header width intact.
  const stackHeaderRightControls =
    filterController.isPipoOpen ||
    filterController.canvasWidth < 880;

  useEffect(() => {
    setDeskMenuAnchorEl(null);
  }, [stackHeaderRightControls]);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-rooms',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'standard',
    deterministicTransition: true,
    extraTopOffset: 0,
    hasKpiRow: false,
    tableRowHeight: 58,
    gridCardHeight: 196,
    mobileCardHeight: 150,
    maxGridCols: 4,
    workspaceId: 'wedding-os-workspace',
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedRooms, safePage } = useMemo(
    () => paginateSalonItems(filteredRooms, currentPage, pageSize),
    [filteredRooms, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: filteredRooms,
    getItemId: (item) => String(item._id),
    activeId: selectedRoomId,
    pageSize,
    currentPage: safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    selectedRoomId,
    drawerMode !== null && viewMode !== 'atlas'
  );

  const atlasRoomItems = useMemo(
    () =>
      filteredRooms.map((r, index) => {
        const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
        const badge = getRoomStatusDisplay(r);
        const hotelLabel = getRoomHotelLabel(r);
        return {
          id: String(r._id),
          index,
          title: `${formatUnitType(r.unitType)} ${r.roomNumber}`,
          subtitle: hh ? `${hh.householdName} · ${hotelLabel}` : `${hotelLabel} · Open Unit`,
          metric: getRoomWingLabel(r),
          statusLabel: badge.label,
          statusBadgeClass: badge.badgeClass,
          secondaryBadge: r.elderFriendly ? 'Elder Friendly' : undefined,
          domainGroup: hotelLabel,
          isSelected: selectedRoomId === String(r._id) && drawerMode !== null,
        };
      }),
    [filteredRooms, householdById, selectedRoomId, drawerMode]
  );

  const openViewRoom = (room: any) => {
    setSelectedRoomId(String(room._id));
    setDrawerMode('view');
  };

  const openEditRoom = (room: any, prefillHouseholdId?: string) => {
    setSelectedRoomId(String(room._id));
    setEditHotelName(String(room.hotelName || ''));
    setEditWing(String(room.wing || ''));
    setEditFloor(String(room.floor || ''));
    setEditUnitType((room.unitType as StayUnitType) || 'room');
    setEditCategory(room.roomType || 'deluxe');
    const effVis = getEffectiveRoomVisibility(room);
    setEditAssignedHhId(
      prefillHouseholdId !== undefined
        ? prefillHouseholdId
        : effVis === 'maintenance'
        ? ''
        : room.assignedHouseholdId
        ? String(room.assignedHouseholdId)
        : ''
    );
    setEditVisibility(prefillHouseholdId ? 'published' : effVis);
    setEditElderFriendly(Boolean(room.elderFriendly));
    setEditAccessible(Boolean(room.isAccessible));
    setEditEarlyReserved(Boolean(room.earlyArrivalReserved));
    setEditLateCheckoutReserved(Boolean(room.lateCheckoutReserved));
    setEditCapacityInput(String(room.capacity || 2));
    setEditExtraBedsInput(String(room.extraBedCount || 0));
    setEditPreferredSide((room.preferredSide as RoomPreferredSide) || 'any');
    setEditHamperStatus(getEffectiveHamperStatus(room));
    setEditHamperTier(String(room.hamperTier || ''));
    setEditHamperNotes(String(room.hamperNotes || ''));
    setEditHostNote(String(room.hostPreferenceNote || ''));
    setDrawerMode('edit');
  };

  const loadHotelDeskLinks = async () => {
    if (!wedding?._id) return;
    try {
      const res = await weddingApiFetch<{
        hotelNames: string[];
        wingsByHotel?: Record<string, string[]>;
        hospitalityConfig?: HospitalitySheetConfig;
        links: any[];
      }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links`
      );
      const nextDefaultCfg = mergeHospitalityConfig(DEFAULT_HOSPITALITY_CONFIG, res.hospitalityConfig);
      setDeskHotelNames(res.hotelNames || []);
      setDeskWingsByHotel(res.wingsByHotel || {});
      setWeddingHospitalityConfig(nextDefaultCfg);
      setDeskLinks(res.links || []);
      if (!deskTargetHotel && (res.hotelNames?.[0] || hotels[0])) {
        setDeskTargetHotel(res.hotelNames?.[0] || hotels[0] || '');
      }
    } catch (err: any) {
      setNotice(err?.message || 'Could not load hospitality desk links.');
    }
  };

  useEffect(() => {
    if (wedding?._id) {
      void loadHotelDeskLinks();
    }
  }, [wedding?._id]);

  // Keep draft Hospitality Desk columns/scope aligned when switching target property or config mode
  useEffect(() => {
    const targetLink = deskLinks.find(
      (l) => String(l.hotelName || '').toLowerCase() === String(deskTargetHotel || '').toLowerCase()
    );
    if (targetLink && targetLink.useWeddingDefault === false && targetLink.customConfig) {
      setDeskConfigMode('custom');
      setDeskDraftConfig(mergeHospitalityConfig(weddingHospitalityConfig, targetLink.customConfig));
    } else {
      setDeskConfigMode('default');
      setDeskDraftConfig(weddingHospitalityConfig);
    }
  }, [deskTargetHotel, deskLinks, weddingHospitalityConfig]);

  // Sync ZIP preview columns with the selected hotel's active desk profile when hotel filter changes
  useEffect(() => {
    if (zipHotelFilter === 'all') {
      setZipConfigOverride(weddingHospitalityConfig);
    } else {
      const matched = deskLinks.find(
        (l) => String(l.hotelName || '').toLowerCase() === zipHotelFilter.toLowerCase()
      );
      setZipConfigOverride(
        matched && matched.useWeddingDefault === false && matched.customConfig
          ? mergeHospitalityConfig(weddingHospitalityConfig, matched.customConfig)
          : weddingHospitalityConfig
      );
    }
  }, [zipHotelFilter, deskLinks, weddingHospitalityConfig]);

  const availableZipTowers = useMemo(() => {
    if (zipHotelFilter !== 'all') {
      const fromLinks = deskWingsByHotel[zipHotelFilter] || [];
      const fromRooms = rooms
        .filter((r) => String(r.hotelName || '').toLowerCase() === zipHotelFilter.toLowerCase())
        .map((r) => String(r.wing || '').trim())
        .filter(Boolean);
      return Array.from(new Set([...fromLinks, ...fromRooms])).sort((a, b) => a.localeCompare(b));
    }
    const allWings = [
      ...Object.values(deskWingsByHotel).flat(),
      ...rooms.map((r) => String(r.wing || '').trim()).filter(Boolean),
    ];
    return Array.from(new Set(allWings)).sort((a, b) => a.localeCompare(b));
  }, [zipHotelFilter, deskWingsByHotel, rooms]);

  const markDeskPopoverCopied = () => {
    setDeskPopoverCopied(true);
    if (deskCopyTimerRef.current) {
      window.clearTimeout(deskCopyTimerRef.current);
    }
    deskCopyTimerRef.current = window.setTimeout(() => {
      setDeskPopoverCopied(false);
      deskCopyTimerRef.current = null;
    }, 1800);
  };

  const getHospitalityDeskUrl = (token?: string) => {
    if (!token || !wedding?.subdomainSlug) return '';
    const hostVal = typeof window !== 'undefined' ? window.location.host : 'weds.localhost';
    const path = buildWeddingHref(hostVal, wedding.subdomainSlug, `hotel?t=${encodeURIComponent(token)}`);
    return typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
  };

  const availableDeskHotels = useMemo(
    () =>
      Array.from(
        new Set([
          ...deskHotelNames,
          ...hotels,
          ...deskLinks.map((l) => String(l.hotelName || '').trim()).filter(Boolean),
        ])
      ).sort(),
    [deskHotelNames, hotels, deskLinks]
  );

  const resolvedDeskHotel = useMemo(() => {
    if (deskSelectedHotel && availableDeskHotels.includes(deskSelectedHotel)) {
      return deskSelectedHotel;
    }
    if (hotelFilter !== 'all' && availableDeskHotels.includes(hotelFilter)) {
      return hotelFilter;
    }
    const firstEnabled = deskLinks.find((l) => l.enabled && l.token)?.hotelName;
    if (firstEnabled) return firstEnabled;
    return availableDeskHotels[0] || '';
  }, [deskSelectedHotel, availableDeskHotels, hotelFilter, deskLinks]);

  const activeDeskLink = useMemo(
    () =>
      deskLinks.find(
        (l) => String(l.hotelName || '').toLowerCase() === String(resolvedDeskHotel || '').toLowerCase()
      ) || null,
    [deskLinks, resolvedDeskHotel]
  );

  const activeDeskUrl = useMemo(
    () => (activeDeskLink?.enabled && activeDeskLink?.token ? getHospitalityDeskUrl(activeDeskLink.token) : ''),
    [activeDeskLink, wedding?.subdomainSlug]
  );

  const copyActiveDeskLink = async () => {
    if (!activeDeskUrl) return;
    if (await copyTextSafe(activeDeskUrl)) {
      markDeskPopoverCopied();
      setNotice(`Hospitality desk link copied for ${resolvedDeskHotel || 'hotel property'}.`);
    }
  };

  const handleDownloadRoomingXlsx = async () => {
    if (!wedding?._id || downloadingRooming) return;
    setDownloadingRooming(true);
    setNotice(null);
    try {
      const slugSafe =
        String(wedding?.subdomainSlug || wedding?.title || 'wedding')
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || 'wedding';
      await weddingApiDownload(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/exports/hotel?format=xlsx`,
        `${slugSafe}-rooming-sheet.xlsx`
      );
      setSheetsMenuAnchorEl(null);
      setNotice('Downloaded Rooming Sheet (.xlsx).');
    } catch (err: any) {
      setNotice(err?.message || 'Could not download Rooming Sheet (.xlsx).');
    } finally {
      setDownloadingRooming(false);
    }
  };

  const handleDownloadHotelIdZip = async () => {
    setZipDownloading(true);
    try {
      const bodyPayload: Record<string, any> = {
        rowScope: zipRowScope,
        configOverride: zipConfigOverride,
      };
      if (zipHotelFilter !== 'all') bodyPayload.hotelName = zipHotelFilter;
      if (zipTowerFilter.trim()) bodyPayload.tower = zipTowerFilter.trim();
      const res = await fetch(
        `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(wedding._id)}/exports/hotel-id-zip`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Could not generate Check-In & ID Pack ZIP.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = zipHotelFilter !== 'all' ? `-${zipHotelFilter.replace(/[^a-zA-Z0-9]+/g, '_')}` : '';
      a.download = `${wedding?.subdomainSlug || 'wedding'}-checkin-id-pack${suffix}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Downloaded Check-In & ID Pack (.zip) with custom manifest CSV & DPDP notice.');
    } catch (err: any) {
      setNotice(err?.message || 'Could not download Check-In & ID Pack (.zip).');
    } finally {
      setZipDownloading(false);
    }
  };

  const handleSaveHospitalityColumns = async () => {
    if (!wedding?._id) return;
    setDeskConfigSaving(true);
    try {
      if (deskConfigMode === 'default') {
        const saved = await weddingApiFetch<{ hospitalityConfig: HospitalitySheetConfig }>(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/hospitality-config`,
          { method: 'PATCH', body: JSON.stringify({ hospitalityConfig: deskDraftConfig }) }
        );
        if (saved?.hospitalityConfig) {
          setWeddingHospitalityConfig(saved.hospitalityConfig);
        }
        // If this property had custom overrides before, switch it back to wedding default
        const existingTargetLink = deskLinks.find(
          (l) => String(l.hotelName || '').toLowerCase() === String(deskTargetHotel || '').toLowerCase()
        );
        if (existingTargetLink && existingTargetLink.useWeddingDefault === false && deskTargetHotel) {
          await weddingApiFetch(
            `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links`,
            {
              method: 'POST',
              body: JSON.stringify({
                hotelName: deskTargetHotel,
                enabled: existingTargetLink.enabled,
                useWeddingDefault: true,
              }),
            }
          );
        }
        setNotice('Saved default Hospitality Desk & Check-In Pack columns for this wedding.');
      } else {
        const target = (deskTargetHotel || resolvedDeskHotel || hotels[0] || '').trim();
        if (!target) return;
        const existingTargetLink = deskLinks.find(
          (l) => String(l.hotelName || '').toLowerCase() === target.toLowerCase()
        );
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links`,
          {
            method: 'POST',
            body: JSON.stringify({
              hotelName: target,
              enabled: existingTargetLink ? existingTargetLink.enabled : true,
              useWeddingDefault: false,
              customConfig: deskDraftConfig,
            }),
          }
        );
        setNotice(`Saved custom Hospitality columns & permissions for ${target}.`);
      }
      await loadHotelDeskLinks();
    } catch (err: any) {
      setNotice(err?.message || 'Could not save hospitality configuration.');
    } finally {
      setDeskConfigSaving(false);
    }
  };

  const handleSaveHotelDeskLink = async (opts?: {
    hotelName?: string;
    rotate?: boolean;
    clearPin?: boolean;
    copyAfter?: boolean;
  }) => {
    const target = (opts?.hotelName || deskTargetHotel || resolvedDeskHotel || hotels[0] || '').trim();
    if (!target) return;
    setBusy(true);
    try {
      const payload: Record<string, any> = { hotelName: target, enabled: true };
      if (opts?.rotate) payload.rotate = true;
      if (opts?.clearPin) payload.clearPin = true;
      else if (deskPinInput.trim()) payload.pin = deskPinInput.trim();
      const saved = await weddingApiFetch<{ link?: { token?: string } }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      setDeskPinInput('');
      if (opts?.copyAfter && saved?.link?.token) {
        const newUrl = getHospitalityDeskUrl(saved.link.token);
        if (newUrl && (await copyTextSafe(newUrl))) {
          markDeskPopoverCopied();
          setNotice(
            opts?.rotate
              ? `Hospitality desk link rotated and copied for ${target}.`
              : `Hospitality desk link copied for ${target}.`
          );
        } else {
          setNotice(`Hospitality desk link updated for ${target}.`);
        }
      } else if (opts?.rotate) {
        setNotice(`Previous hospitality desk link expired and a new link was issued for ${target}.`);
      } else {
        setNotice(`Hospitality desk link enabled for ${target}.`);
      }
      setDeskConfirmTarget(null);
      await loadHotelDeskLinks();
    } catch (err: any) {
      setNotice(err?.message || 'Could not update hospitality desk link.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeHotelDeskLink = async (overrideTarget?: { id: string; label: string }) => {
    const target = overrideTarget || revokeDeskTarget;
    if (!target) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links/${encodeURIComponent(target.id)}`,
        { method: 'DELETE' }
      );
      setNotice(`Disabled hospitality desk link for ${target.label}.`);
      setRevokeDeskTarget(null);
      setDeskConfirmTarget(null);
      await loadHotelDeskLinks();
    } catch (err: any) {
      setNotice(err?.message || 'Could not disable hospitality desk link.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyHotelDeskUrl = async (link: { _id: string; token?: string }) => {
    const full = getHospitalityDeskUrl(link.token);
    if (!full) return;
    if (await copyTextSafe(full)) {
      setDeskCopiedId(link._id);
      setTimeout(() => setDeskCopiedId(null), 1800);
    }
  };

  const handleDownloadSampleSheet = () => {
    const csv = [
      'hotelName,wing,floor,unitType,roomNumber,roomType,capacity,preferredSide,elderFriendly,earlyArrivalReserved',
      `${wedding?.venueName || 'Grand Heritage Palace'},Lakeview Wing,1st Floor,room,101,deluxe,2,bride,true,false`,
      `${wedding?.venueName || 'Grand Heritage Palace'},Lakeview Wing,1st Floor,room,102,deluxe,2,bride,false,false`,
      `${wedding?.venueName || 'Grand Heritage Palace'},Royal Villas,Poolside,villa,V-01,suite,4,any,true,true`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${wedding?.subdomainSlug || 'wedding'}-rooms-sample.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUploadRoomSheet = async (file: File) => {
    setBusy(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (wedding?.venueName) form.append('defaultHotelName', wedding.venueName);
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/import-file`,
        { method: 'POST', body: form }
      );
      setNotice(`Imported ${res.createdCount || 0} stay units from ${file.name}.`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to import rooming sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddRoomRange = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const payload =
        rangeInputType === 'list'
          ? {
              hotelName: addHotelName.trim() || 'Main Resort',
              wing: addWing.trim() || 'Main Wing',
              floor: addFloor.trim() || '1',
              unitType: addUnitType,
              roomType: addUnitType === 'suite' || addUnitType === 'villa' ? 'suite' : addCategory,
              roomListText: addSpecificList,
              capacity: addCapacity,
              preferredSide: addPreferredSide,
              elderFriendly: addElderFriendly,
              earlyArrivalReserved: addEarlyManual,
            }
          : {
              hotelName: addHotelName.trim() || 'Main Resort',
              wing: addWing.trim() || 'Main Wing',
              floor: addFloor.trim() || '1',
              unitType: addUnitType,
              roomType: addUnitType === 'suite' || addUnitType === 'villa' ? 'suite' : addCategory,
              startRoom: Number(addStartRoom),
              endRoom: Number(addEndRoom),
              capacity: addCapacity,
              preferredSide: addPreferredSide,
              elderFriendly: addElderFriendly,
              earlyArrivalReserved: addEarlyManual,
            };

      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/bulk-range`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      setNotice(`Added ${res.createdCount || 0} stay units to ${addHotelName || 'hotel inventory'}.`);
      setDrawerMode(null);
      setAddSpecificList('');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to create rooms.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPatchRoom = async (
    room: any,
    patch: Record<string, any>,
    successMsg: string
  ): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/${encodeURIComponent(room._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ ...patch, expectedVersion: room.version }),
        }
      );
      setNotice(successMsg);
      await onRefresh();
      return true;
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (err?.status === 409 || /conflict|version|concurrent|modified/i.test(msg)) {
        setNotice(
          `Room ${room.roomNumber} was just updated by another teammate. Latest data has been reloaded — please review and retry.`
        );
      } else {
        setNotice(msg || 'Unable to update room.');
      }
      await onRefresh();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    const forceCleared = editVisibility === 'maintenance' || editVisibility === 'available';
    const resolvedHhId = forceCleared ? null : editAssignedHhId || null;
    const resolvedVisibility =
      editVisibility === 'maintenance'
        ? 'maintenance'
        : !resolvedHhId
        ? 'available'
        : editVisibility === 'checked_in'
        ? 'checked_in'
        : 'published';
    const ok = await handleQuickPatchRoom(
      selectedRoom,
      {
        hotelName: editHotelName.trim(),
        wing: editWing.trim(),
        floor: editFloor.trim(),
        unitType: editUnitType,
        roomType: editUnitType === 'suite' || editUnitType === 'villa' ? 'suite' : editCategory,
        capacity: Math.max(1, Math.min(10, Number(editCapacityInput) || 2)),
        extraBedCount: Math.max(0, Math.min(4, Number(editExtraBedsInput) || 0)),
        preferredSide: editPreferredSide,
        assignedHouseholdId: resolvedHhId,
        visibility: resolvedVisibility,
        elderFriendly: editElderFriendly,
        isAccessible: editAccessible,
        earlyArrivalReserved: editEarlyReserved,
        lateCheckoutReserved: editLateCheckoutReserved,
        hamperStatus: editHamperStatus,
        hamperPlaced: editHamperStatus === 'placed_in_room' || editHamperStatus === 'handed_over',
        hamperTier: editHamperTier.trim(),
        hamperNotes: editHamperNotes.trim(),
        hostPreferenceNote: editHostNote,
      },
      `Saved Room ${selectedRoom.roomNumber}.`
    );
    if (ok) {
      setDrawerMode('view');
    }
  };

  const handleSwapClick = async (roomId: string) => {
    if (swapSelection.includes(roomId)) {
      setSwapSelection(swapSelection.filter((x) => x !== roomId));
      return;
    }
    const next = [...swapSelection, roomId];
    if (next.length < 2) {
      setSwapSelection(next);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/swap`, {
        method: 'POST',
        body: JSON.stringify({ roomIdA: next[0], roomIdB: next[1] }),
      });
      setSwapSelection([]);
      setSwapMode(false);
      setNotice('Swapped room assignments atomically.');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to swap rooms.');
      setSwapSelection([]);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoom = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' }
      );
      setDeleteTarget(null);
      if (selectedRoomId === deleteTarget.id) setDrawerMode(null);
      setNotice(`Deleted ${deleteTarget.label}.`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to delete room.');
    } finally {
      setBusy(false);
    }
  };

  const activeFiltersCount =
    (hotelFilter !== 'all' ? 1 : 0) +
    (wingFilter !== 'all' ? 1 : 0) +
    (unitTypeFilter !== 'all' ? 1 : 0) +
    (hamperFilter !== 'all' ? 1 : 0) +
    (elderOnlyFilter ? 1 : 0) +
    (earlyOnlyFilter ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  const resetAllRoomFilters = () => {
    setHotelFilter('all');
    setWingFilter('all');
    setUnitTypeFilter('all');
    setHamperFilter('all');
    setElderOnlyFilter(false);
    setEarlyOnlyFilter(false);
    setStatusFilter('all');
    setSortBy('room');
    setSortDir('asc');
    setSearch('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  const addRangeBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'room-r-mode',
      content: (
        <SalonSegmentedControl
          layoutId="wedding-room-range-mode"
          ariaLabel="Room entry style"
          value={rangeInputType}
          onChange={(v) => setRangeInputType(v as 'range' | 'list')}
          options={[
            { value: 'range', label: 'Number Range (101–115)' },
            { value: 'list', label: 'Specific Units (V-01, 104)' },
          ]}
        />
      ),
    },
    {
      id: 'room-r-hotel',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Hotel / Property Name</span>
          <input
            type="text"
            required
            value={addHotelName}
            onChange={(e) => setAddHotelName(e.target.value)}
            placeholder="e.g. Taj Lake Palace"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'room-r-wing-floor',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Wing / Block</span>
            <input
              type="text"
              value={addWing}
              onChange={(e) => setAddWing(e.target.value)}
              placeholder="Lakeview Wing"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Floor / Level</span>
            <input
              type="text"
              value={addFloor}
              onChange={(e) => setAddFloor(e.target.value)}
              placeholder="1st Floor / Poolside"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'room-r-numbers',
      content: rangeInputType === 'range' ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Start Room #</span>
            <input
              type="number"
              min={1}
              value={addStartRoomInput}
              onChange={(e) => setAddStartRoomInput(e.target.value)}
              onBlur={() => setAddStartRoomInput(String(addStartRoom))}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">End Room #</span>
            <input
              type="number"
              min={addStartRoom}
              value={addEndRoomInput}
              onChange={(e) => setAddEndRoomInput(e.target.value)}
              onBlur={() => setAddEndRoomInput(String(addEndRoom))}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
            Room / Villa Numbers (comma-separated)
          </span>
          <input
            type="text"
            required
            value={addSpecificList}
            onChange={(e) => setAddSpecificList(e.target.value)}
            placeholder="104, 107, V-01, V-02, Cottage-3"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'room-r-type-cap',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Unit Type</span>
            <SalonSelect
              value={addUnitType}
              onChange={(e) => setAddUnitType(e.target.value as StayUnitType)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="room">Room</option>
              <option value="suite">Suite</option>
              <option value="villa">Villa</option>
              <option value="cottage">Cottage</option>
              <option value="tent">Tent</option>
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Capacity (Guests)</span>
            <input
              type="number"
              min={1}
              max={10}
              value={addCapacityInput}
              onChange={(e) => setAddCapacityInput(e.target.value)}
              onBlur={() => setAddCapacityInput(String(addCapacity))}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      ),
    },
    ...(addUnitType === 'room'
      ? [
          {
            id: 'room-r-tier',
            content: (
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Room Tier</span>
                <SalonSelect
                  value={addCategory}
                  onChange={(e) => setAddCategory(e.target.value as 'standard' | 'deluxe' | 'suite')}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="standard">Standard</option>
                  <option value="deluxe">Deluxe</option>
                </SalonSelect>
              </label>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    {
      id: 'room-r-side',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Preferred Family Side</span>
          <SalonSelect
            value={addPreferredSide}
            onChange={(e) => setAddPreferredSide(e.target.value as RoomPreferredSide)}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="any">Any Family Side</option>
            <option value="bride">Bride Side</option>
            <option value="groom">Groom Side</option>
          </SalonSelect>
        </label>
      ),
    },
    {
      id: 'room-r-elder',
      content: (
        <WeddingTahoeToggle
          compact
          checked={addElderFriendly}
          onChange={setAddElderFriendly}
          label="Elder / Lift-Adjacent Friendly"
          description="Prioritized for households with senior or mobility flags"
        />
      ),
    },
    {
      id: 'room-r-early',
      content: (
        <WeddingTahoeToggle
          compact
          checked={addEarlyManual}
          onChange={setAddEarlyManual}
          label="Early Check-In Hold"
          description="Flagged for families arriving before standard hotel check-in time"
        />
      ),
    },
  ];

  const editRoomBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'edit-room-hh',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Assigned Household</span>
          <SalonSelect
            value={editAssignedHhId}
            onChange={(e) => {
              const nextId = e.target.value;
              setEditAssignedHhId(nextId);
              if (nextId && (editVisibility === 'available' || editVisibility === 'maintenance')) {
                setEditVisibility('published');
              } else if (!nextId && editVisibility !== 'maintenance') {
                setEditVisibility('available');
              }
            }}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="">Unassigned (Available)</option>
            {households
              .filter((h) => normalizeRsvpStatus(h.rsvpStatus) !== 'declined')
              .map((h) => (
                <option key={String(h._id)} value={String(h._id)}>
                  {h.householdName} ({h.members?.length || 1} guests · {formatGuestSide(h.side)}
                  {h.earlyArrivalRequested ? ' · Early Check-In' : ''})
                </option>
              ))}
          </SalonSelect>
        </label>
      ),
    },
    {
      id: 'edit-room-vis',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Room Status</span>
          <SalonSelect
            value={editVisibility}
            onChange={(e) => {
              const nextVis = e.target.value as 'available' | 'published' | 'checked_in' | 'maintenance';
              setEditVisibility(nextVis);
              if (nextVis === 'maintenance' || nextVis === 'available') {
                setEditAssignedHhId('');
              }
            }}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="available">Available</option>
            <option value="published">Assigned</option>
            <option value="checked_in">Checked In (Key Handed Over)</option>
            <option value="maintenance">Maintenance Hold</option>
          </SalonSelect>
          {editVisibility === 'maintenance' && (
            <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
              Maintenance hold automatically unassigns any occupant and resets key handover.
            </span>
          )}
        </label>
      ),
    },
    {
      id: 'edit-room-hotel-floor',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Hotel / Property</span>
            <input
              type="text"
              value={editHotelName}
              onChange={(e) => setEditHotelName(e.target.value)}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Floor / Level</span>
            <input
              type="text"
              value={editFloor}
              onChange={(e) => setEditFloor(e.target.value)}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'edit-room-wing-type',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Wing</span>
            <input
              type="text"
              value={editWing}
              onChange={(e) => setEditWing(e.target.value)}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Unit Type</span>
            <SalonSelect
              value={editUnitType}
              onChange={(e) => setEditUnitType(e.target.value as StayUnitType)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="room">Room</option>
              <option value="suite">Suite</option>
              <option value="villa">Villa</option>
              <option value="cottage">Cottage</option>
              <option value="tent">Tent</option>
            </SalonSelect>
          </label>
        </div>
      ),
    },
    ...(editUnitType === 'room'
      ? [
          {
            id: 'edit-room-tier',
            content: (
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Room Tier</span>
                <SalonSelect
                  aria-label="Edit Room Tier"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as 'standard' | 'deluxe' | 'suite')}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="standard">Standard</option>
                  <option value="deluxe">Deluxe</option>
                  <option value="suite">Suite</option>
                </SalonSelect>
              </label>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    {
      id: 'edit-room-cap-beds',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Capacity (Guests)</span>
            <input
              type="number"
              min={1}
              max={10}
              value={editCapacityInput}
              onChange={(e) => setEditCapacityInput(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Extra Beds</span>
            <input
              type="number"
              min={0}
              max={4}
              value={editExtraBedsInput}
              onChange={(e) => setEditExtraBedsInput(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'edit-room-side',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Preferred Side</span>
          <SalonSelect
            value={editPreferredSide}
            onChange={(e) => setEditPreferredSide(e.target.value as RoomPreferredSide)}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="any">Any Side</option>
            <option value="bride">Bride Side</option>
            <option value="groom">Groom Side</option>
          </SalonSelect>
        </label>
      ),
    },
    {
      id: 'edit-room-hamper',
      content: (
        <div className="rounded-xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Welcome Hamper Tracker
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <SalonSelect
              aria-label="Welcome Hamper Status"
              value={editHamperStatus}
              onChange={(e) => setEditHamperStatus(e.target.value as HamperStatusValue)}
              className="h-8 w-full rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
            >
              {HAMPER_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SalonSelect>
            <input
              type="text"
              value={editHamperTier}
              onChange={(e) => setEditHamperTier(e.target.value)}
              placeholder="Tier (e.g. Royal / Standard)"
              className="h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="text"
            value={editHamperNotes}
            onChange={(e) => setEditHamperNotes(e.target.value)}
            placeholder="Hamper note (e.g. Jain dry fruits, sugar-free)"
            className="w-full h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-white"
          />
        </div>
      ),
    },
    {
      id: 'edit-room-flags-1',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <WeddingTahoeToggle
            compact
            checked={editAccessible}
            onChange={setEditAccessible}
            label="Accessible Unit"
          />
          <WeddingTahoeToggle
            compact
            checked={editLateCheckoutReserved}
            onChange={setEditLateCheckoutReserved}
            label="Late Check-Out"
          />
        </div>
      ),
    },
    {
      id: 'edit-room-note',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Host / Desk Note</span>
          <input
            type="text"
            value={editHostNote}
            onChange={(e) => setEditHostNote(e.target.value)}
            placeholder="e.g. Baby crib + fruit basket before 1 PM"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'edit-room-flags-2',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <WeddingTahoeToggle compact checked={editElderFriendly} onChange={setEditElderFriendly} label="Elder Friendly" />
          <WeddingTahoeToggle compact checked={editEarlyReserved} onChange={setEditEarlyReserved} label="Early Check-In" />
        </div>
      ),
    },
  ];

  const isDeskPopoverOpen = Boolean(
    deskMenuAnchorEl && deskChevronRef.current && deskMenuAnchorEl === deskChevronRef.current
  );
  const deskStatusBadgeClass = `inline-flex items-center justify-center rounded-[7px] px-2 py-0.5 text-[10.5px] font-semibold border whitespace-nowrap shrink-0 leading-tight shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] ${
    WEDDING_STATUS_TONE_CLASSES[activeDeskUrl ? 'emerald' : 'neutral']
  }`;
  const deskWhatsAppHref = activeDeskUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `Namaste! Here is the live Hospitality Desk Check-In link${
          resolvedDeskHotel ? ` for ${resolvedDeskHotel}` : ''
        } (${wedding?.title || 'Wedding'}): ${activeDeskUrl}${
          activeDeskLink?.hasPin ? ' (4-digit PIN protected)' : ''
        }`
      )}`
    : '';

  const deskHeaderMiniWidget = (
    <div
      data-testid="rooms-hospitality-desk-widget"
      className="w-[184px] max-w-full rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/[0.11] shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:shadow-none px-3 py-2 flex flex-col justify-between gap-1 shrink-0"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <Building2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
        <span className="text-[12px] font-semibold text-slate-800 dark:text-zinc-100 whitespace-nowrap leading-snug">
          {t('label_hospitality_desk_widget')}
        </span>
      </div>

      <p
        className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 truncate leading-tight"
        title={resolvedDeskHotel || t('sub_hospitality_desk_portal')}
      >
        {resolvedDeskHotel || t('sub_hospitality_desk_portal')}
      </p>

      <div className="flex items-stretch h-[26px] rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/[0.09] overflow-hidden shrink-0">
        {activeDeskUrl ? (
          <a
            href={activeDeskUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setDeskMenuAnchorEl(null)}
            data-testid="rooms-hospitality-desk-open-btn"
            data-tahoe-tooltip={t('cta_open_hospitality_desk')}
            className="flex-1 min-w-0 px-2 rounded-l-lg inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
          >
            <span className="truncate">{t('cta_open_desk')}</span>
            <ExternalLink className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0" />
          </a>
        ) : (
          <button
            type="button"
            data-tahoe-popover-child={isDeskPopoverOpen ? 'true' : undefined}
            onClick={() => {
              const trigger = deskChevronRef.current;
              if (!trigger) return;
              setSheetsMenuAnchorEl(null);
              setDeskMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
            }}
            data-testid="rooms-hospitality-desk-open-btn"
            data-tahoe-tooltip={t('msg_hospitality_desk_disabled_hint')}
            className="flex-1 min-w-0 px-2 rounded-l-lg inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
          >
            <span className="truncate">{t('cta_enable_desk_link')}</span>
          </button>
        )}
        <div
          aria-hidden="true"
          className="w-px self-stretch bg-slate-200/80 dark:bg-white/[0.10] shrink-0"
        />
        <button
          ref={stackHeaderRightControls ? undefined : deskChevronRef}
          type="button"
          disabled={busy}
          aria-haspopup="menu"
          aria-expanded={isDeskPopoverOpen}
          aria-controls={isDeskPopoverOpen ? 'rooms-hospitality-desk-popover-menu' : undefined}
          aria-label={t('tooltip_hospitality_desk_actions')}
          data-tahoe-tooltip={t('tooltip_hospitality_desk_actions')}
          data-testid="rooms-hospitality-desk-chevron-btn"
          onClick={() => {
            const trigger = deskChevronRef.current;
            if (!trigger) return;
            setSheetsMenuAnchorEl(null);
            setDeskMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
          }}
          className={`w-7 rounded-r-lg inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
            isDeskPopoverOpen
              ? 'bg-slate-900/[0.08] dark:bg-white/[0.12] text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isDeskPopoverOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>
    </div>
  );

  const deskHeaderSplitPill = (
    <div
      data-testid="rooms-hospitality-desk-split-pill"
      className="inline-flex items-stretch max-w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/90 dark:border-white/[0.11] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-none shrink-0"
    >
      {activeDeskUrl ? (
        <a
          href={activeDeskUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setDeskMenuAnchorEl(null)}
          data-testid="rooms-hospitality-desk-open-btn"
          data-tahoe-tooltip={t('cta_open_hospitality_desk')}
          className="tahoe-touch-target relative focus:z-10 h-9 px-3 rounded-l-xl inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] active:bg-slate-900/[0.07] dark:active:bg-white/[0.10] transition-colors whitespace-nowrap min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
        >
          <Building2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
          <span className="truncate">{t('cta_open_hospitality_desk')}</span>
          <ExternalLink className="w-3 h-3 text-slate-400 dark:text-zinc-400 shrink-0" />
        </a>
      ) : (
        <button
          type="button"
          data-tahoe-popover-child={isDeskPopoverOpen ? 'true' : undefined}
          onClick={() => {
            const trigger = deskChevronRef.current;
            if (!trigger) return;
            setSheetsMenuAnchorEl(null);
            setDeskMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
          }}
          data-testid="rooms-hospitality-desk-open-btn"
          data-tahoe-tooltip={t('msg_hospitality_desk_disabled_hint')}
          className="tahoe-touch-target relative focus:z-10 h-9 px-3 rounded-l-xl inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap min-w-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
        >
          <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
          <span className="truncate">{t('cta_enable_desk_link')}</span>
        </button>
      )}
      <div
        aria-hidden="true"
        className="w-px self-stretch bg-slate-200/85 dark:bg-white/[0.10] shrink-0"
      />
      <button
        ref={stackHeaderRightControls ? deskChevronRef : undefined}
        type="button"
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={isDeskPopoverOpen}
        aria-controls={isDeskPopoverOpen ? 'rooms-hospitality-desk-popover-menu' : undefined}
        aria-label={t('tooltip_hospitality_desk_actions')}
        data-tahoe-tooltip={t('tooltip_hospitality_desk_actions')}
        data-testid="rooms-hospitality-desk-chevron-btn"
        onClick={() => {
          const trigger = deskChevronRef.current;
          if (!trigger) return;
          setSheetsMenuAnchorEl(null);
          setDeskMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
        }}
        className={`tahoe-touch-target relative focus:z-10 h-9 w-9 [@media(pointer:coarse)]:min-w-[44px] rounded-r-xl inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
          isDeskPopoverOpen
            ? 'bg-slate-900/[0.07] dark:bg-white/[0.12] text-slate-950 dark:text-white'
            : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white'
        }`}
      >
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${
            isDeskPopoverOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
    </div>
  );

  const headerWidgetContent = (
    <div
      data-testid="rooms-header-right-controls"
      data-stacked={stackHeaderRightControls ? 'true' : 'false'}
      className={
        stackHeaderRightControls
          ? 'flex flex-col items-start @[780px]/wedhub:items-end gap-2 max-w-full'
          : 'flex flex-row items-stretch justify-end gap-2.5 max-w-full'
      }
    >
      <div className={stackHeaderRightControls ? 'order-2 max-w-full' : 'order-1 flex max-w-full'}>
        {stackHeaderRightControls ? deskHeaderSplitPill : deskHeaderMiniWidget}
      </div>
      <div className={stackHeaderRightControls ? 'order-1 max-w-full' : 'order-2 flex items-center max-w-full'}>
        <WeddingHeaderSummaryWidget
          sectionKey="rooms"
          portalTarget={undefined}
          title="Rooms"
          total={metrics.total}
          subtitle={`${hotels.length} ${pluralize(hotels.length, 'property', 'properties')} · ${metrics.checkedInCount} checked in`}
          isAllActive={statusFilter === 'all' && hamperFilter === 'all'}
          onResetFilter={() => {
            setHamperFilter('all');
            setStatusFilter('all');
            setCurrentPage(1);
          }}
          segments={[
            {
              id: 'allocated',
              label: 'Allocated',
              count: metrics.allocated,
              tone: 'teal',
              isActive: statusFilter === 'allocated' && hamperFilter === 'all',
              onSelect: () => {
                setHamperFilter('all');
                setStatusFilter((s) => (s === 'allocated' ? 'all' : 'allocated'));
                setCurrentPage(1);
              },
            },
            {
              id: 'available',
              label: 'Available',
              count: metrics.available,
              tone: 'amber',
              isActive: statusFilter === 'available' && hamperFilter === 'all',
              onSelect: () => {
                setHamperFilter('all');
                setStatusFilter((s) => (s === 'available' ? 'all' : 'available'));
                setCurrentPage(1);
              },
            },
            ...(metrics.maintenance > 0
              ? [
                  {
                    id: 'maintenance',
                    label: 'Maintenance',
                    count: metrics.maintenance,
                    tone: 'rose' as const,
                    isActive: statusFilter === 'maintenance' && hamperFilter === 'all',
                    onSelect: () => {
                      setHamperFilter('all');
                      setStatusFilter((s) => (s === 'maintenance' ? 'all' : 'maintenance'));
                      setCurrentPage(1);
                    },
                  },
                ]
              : []),
          ]}
        />
      </div>
    </div>
  );

  const headerWidgetPortal =
    headerWidgetSlot === undefined
      ? headerWidgetContent
      : headerWidgetSlot
      ? createPortal(headerWidgetContent, headerWidgetSlot)
      : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadRoomSheet(f);
          e.currentTarget.value = '';
        }}
      />

      {headerWidgetPortal}

      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Filters</span>
              <div className="flex items-center gap-1 shrink-0">
                {(activeFiltersCount > 0 || sortBy !== 'room' || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={resetAllRoomFilters}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                    aria-label="Hide room filters"
                    data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters' : 'Close Filters'}
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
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

            <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonAtlasFilterSection
                layoutId="wedding-rooms-atlas"
                domainLabel="Hotel"
                hasDateValues={false}
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="Room Status"
                isOpen={statusOpen}
                onToggle={() => setStatusOpen((v) => !v)}
                summary={
                  statusFilter === 'all'
                    ? 'All'
                    : statusFilter === 'allocated'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.published
                    : statusFilter === 'available'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.available
                    : statusFilter === 'checked_in'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.checked_in
                    : CANONICAL_ROOM_VISIBILITY_LABELS.maintenance
                }
              >
                {(
                  [
                    { value: 'all', label: 'All Rooms' },
                    { value: 'allocated', label: CANONICAL_ROOM_VISIBILITY_LABELS.published },
                    { value: 'checked_in', label: CANONICAL_ROOM_VISIBILITY_LABELS.checked_in },
                    { value: 'available', label: CANONICAL_ROOM_VISIBILITY_LABELS.available },
                    { value: 'maintenance', label: CANONICAL_ROOM_VISIBILITY_LABELS.maintenance },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      statusFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Hotel / Property"
                isOpen={hotelOpen}
                onToggle={() => setHotelOpen((v) => !v)}
                summary={hotelFilter === 'all' ? 'All' : hotelFilter}
              >
                <SalonSelect
                  value={hotelFilter}
                  onChange={(e) => {
                    setHotelFilter(e.target.value);
                    setWingFilter('all');
                  }}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="all">All Properties ({hotels.length})</option>
                  {hotelCounts.map((h) => (
                    <option key={h.name} value={h.name}>
                      {h.name} ({h.count})
                    </option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Wing / Block"
                isOpen={wingOpen}
                onToggle={() => setWingOpen((v) => !v)}
                summary={wingFilter === 'all' ? 'All' : wingFilter}
              >
                <SalonSelect
                  value={wingFilter}
                  onChange={(e) => setWingFilter(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="all">All Wings ({wings.length})</option>
                  {wingCounts.map((w) => (
                    <option key={w.name} value={w.name}>
                      {w.name} ({w.count})
                    </option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Unit Type"
                isOpen={unitTypeOpen}
                onToggle={() => setUnitTypeOpen((v) => !v)}
                summary={unitTypeFilter === 'all' ? 'All' : formatUnitType(unitTypeFilter)}
              >
                {[
                  { value: 'all', label: 'All Units' },
                  { value: 'room', label: 'Rooms' },
                  { value: 'suite', label: 'Suites' },
                  { value: 'villa', label: 'Villas' },
                  { value: 'cottage', label: 'Cottages' },
                  { value: 'tent', label: 'Tents' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setUnitTypeFilter(opt.value as 'all' | StayUnitType)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      unitTypeFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Room Fit &amp; Prep"
                isOpen={specialOpen}
                onToggle={() => setSpecialOpen((v) => !v)}
                summary={(() => {
                  const active = [
                    elderOnlyFilter ? 'Elder' : '',
                    earlyOnlyFilter ? 'Early Check-In' : '',
                  ].filter(Boolean);
                  return active.length > 0 ? active.join(', ') : 'All';
                })()}
              >
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setElderOnlyFilter((v) => !v)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      elderOnlyFilter
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>Elder / Lift Friendly</span>
                    {elderOnlyFilter && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEarlyOnlyFilter((v) => !v)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      earlyOnlyFilter
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>Early Check-In Hold</span>
                    {earlyOnlyFilter && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Welcome Hampers"
                isOpen={hamperOpen}
                onToggle={() => setHamperOpen((v) => !v)}
                summary={
                  hamperFilter === 'all'
                    ? 'All'
                    : hamperFilter === 'unfulfilled'
                    ? 'Pending / Packed'
                    : getHamperStatusLabel(hamperFilter)
                }
              >
                {[
                  { value: 'all' as const, label: 'All Rooms' },
                  { value: 'unfulfilled' as const, label: `Unfulfilled (${metrics.unfulfilledHampers})` },
                  ...HAMPER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setHamperFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      hamperFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterSortSection
                title="Sort By"
                isOpen={sortOpen}
                onToggle={() => setSortOpen((v) => !v)}
                activeValue={sortBy}
                activeDirection={sortDir}
                defaultValue="room"
                options={[
                  { value: 'room', label: 'Room Number', direction: sortBy === 'room' ? sortDir : 'asc' },
                  { value: 'hotel', label: 'Hotel Name', direction: sortBy === 'hotel' ? sortDir : 'asc' },
                  { value: 'status', label: 'Visibility Status', direction: sortBy === 'status' ? sortDir : 'asc' },
                ]}
                onSelect={(val) => toggleSort(val as 'room' | 'hotel' | 'status')}
              />
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar
            workspaceId="wedding-os-workspace"
            compact={roomsToolbar.isCompact}
            nowrap={roomsToolbar.useSingleRow}
            onWidthChange={roomsToolbar.setToolbarWidth}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={roomsToolbar.isCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search room, hotel, family"
                compact={roomsToolbar.isCompact}
                className="flex-1 min-w-0 max-w-[300px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredRooms.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarIconButton
                icon={
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRefreshing || localRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                }
                label="Refresh rooms"
                title="Refresh rooms"
                onClick={async () => {
                  setLocalRefreshing(true);
                  try {
                    await Promise.resolve(onRefresh());
                  } finally {
                    setLocalRefreshing(false);
                  }
                }}
              />
              <div
                className="inline-flex items-center h-8 p-0.5 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.09] shrink-0"
                role="group"
                aria-label="Room queue and swap tools"
              >
                <button
                  type="button"
                  data-testid="rooms-needs-queue-btn"
                  aria-label={
                    metrics.needsQueueCount > 0
                      ? `Needs Room Queue (${metrics.needsQueueCount} families waiting)`
                      : 'Needs Room Queue (All assigned)'
                  }
                  data-tahoe-tooltip={
                    metrics.needsQueueCount > 0
                      ? `Needs Room Queue · ${metrics.needsQueueCount} waiting`
                      : 'Needs Room Queue · All assigned'
                  }
                  aria-pressed={drawerMode === 'needs_queue'}
                  onClick={() => setDrawerMode((m) => (m === 'needs_queue' ? null : 'needs_queue'))}
                  className={`tahoe-touch-target relative h-7 w-7 rounded-[10px] inline-flex items-center justify-center transition-colors cursor-pointer ${
                    drawerMode === 'needs_queue'
                      ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200 shadow-2xs'
                      : metrics.needsQueueCount > 0
                      ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-500/12'
                      : 'text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <BedDouble className="w-3.5 h-3.5 shrink-0" />
                  {metrics.needsQueueCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-white text-[9.5px] font-bold leading-none inline-flex items-center justify-center tabular-nums shadow-xs">
                      {metrics.needsQueueCount > 99 ? '99+' : metrics.needsQueueCount}
                    </span>
                  )}
                </button>
                {!isReadOnly && rooms.length >= 2 && (
                  <>
                    <span className="w-px h-4 bg-slate-300/65 dark:bg-white/12 mx-0.5 shrink-0" />
                    <button
                      type="button"
                      data-testid="rooms-swap-mode-btn"
                      aria-label={
                        swapMode
                          ? `Exit Swap Mode (${swapSelection.length}/2 selected)`
                          : 'Swap 2 assigned rooms'
                      }
                      data-tahoe-tooltip={
                        swapMode
                          ? `Swapping Rooms (${swapSelection.length}/2) — Click to exit`
                          : 'Swap 2 Assigned Rooms'
                      }
                      aria-pressed={swapMode}
                      onClick={() => {
                        setSwapMode((v) => !v);
                        setSwapSelection([]);
                      }}
                      className={`tahoe-touch-target relative h-7 w-7 rounded-[10px] inline-flex items-center justify-center text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        swapMode
                          ? 'bg-teal-700 text-white dark:bg-teal-600 shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </>
                )}
              </div>
              <WeddingToolbarActionButton
                buttonRef={sheetsMenuBtnRef}
                icon={
                  downloadingRooming || zipDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-300 shrink-0" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                  )
                }
                label={t('cta_sheets_exports')}
                tooltip={t('cta_sheets_exports')}
                ariaHasPopup="menu"
                ariaExpanded={Boolean(sheetsMenuAnchorEl)}
                ariaControls={sheetsMenuAnchorEl ? 'rooms-sheets-exports-menu' : undefined}
                testId="rooms-sheets-exports-btn"
                hasDropdown
                compact
                isActive={Boolean(sheetsMenuAnchorEl)}
                onClick={() => {
                  const trigger = sheetsMenuBtnRef.current;
                  if (!trigger) return;
                  setDeskMenuAnchorEl(null);
                  setSheetsMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
                }}
              />
              <SalonToolbarOverflowMenu
                compact={roomsToolbar.isOverflowCompact}
                label="Rooms layout"
                viewToggle={{
                  value: viewMode,
                  layoutId: 'wedding-rooms-view',
                  ariaLabel: 'Switch rooms layout',
                  onChange: (next) => setViewMode(next as 'table' | 'grid' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                  ]),
                }}
                items={[]}
              />
              {!isReadOnly && drawerMode !== 'add_range' && (
                <SalonToolbarPrimaryButton
                  label="Add Room Range"
                  mobileLabel="Add"
                  compact={roomsToolbar.isCompact}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerMode('add_range')}
                />
              )}
            </div>
          </SalonToolbarBar>

          {!isReadOnly && swapMode && (
            <div
              data-testid="rooms-selection-action-bar"
              className="flex flex-wrap items-center justify-start gap-2 shrink-0"
            >
              <WeddingToolbarActionButton
                icon={<ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />}
                label={`Swap Rooms (${swapSelection.length}/2)`}
                compact={false}
                tone="primary"
                onClick={() => {}}
              />
              <WeddingToolbarActionButton
                icon={<X className="w-3.5 h-3.5 shrink-0" />}
                label="Cancel Swap"
                compact={false}
                tone="tealSoft"
                onClick={() => {
                  setSwapMode(false);
                  setSwapSelection([]);
                }}
              />
            </div>
          )}

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              rooms.length > 0 && viewMode === 'table' && pagedRooms.length > 0
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    rooms.length > 0 && filteredRooms.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {/* Contextual Zero-State Onboarding Card when 0 rooms exist */}
            {rooms.length === 0 ? (
              <div className="flex-1 min-h-0 flex items-center justify-center p-4">
                <div className="salon-tahoe-grid-card rounded-2xl p-6 max-w-xl w-full text-center space-y-4">
                  <div className="w-11 h-11 rounded-2xl bg-teal-500/12 text-teal-700 dark:text-teal-300 inline-flex items-center justify-center mx-auto">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Set Up Hotel Room Inventory
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                      Add rooms by number range (e.g. <span className="font-mono">101–125</span>) or upload your hotel&apos;s Excel/CSV rooming sheet.{' '}
                      {metrics.needsQueueCount > 0 && (
                        <strong className="text-slate-700 dark:text-zinc-200">
                          {metrics.needsQueueCount} confirmed Domestic &amp; NRI {pluralize(metrics.needsQueueCount, 'family', 'families')} waiting in the Needs Room queue.
                        </strong>
                      )}
                    </p>
                  </div>
                  {!isReadOnly && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerMode('add_range')}
                        className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Room Range</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Upload Rooming Sheet (.xlsx/.csv)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSampleSheet}
                        className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Sample Sheet</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : filteredRooms.length === 0 ? (
              <SalonEmptyState
                icon={<BedDouble className="w-5 h-5" />}
                title="No rooms match the active filters"
                hint={`Try clearing filters to view all ${rooms.length} ${pluralize(rooms.length, 'room')}.`}
                secondaryLabel="Reset Filters"
                onSecondaryAction={resetAllRoomFilters}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-rooms-atlas"
                domainLabel="Hotel"
                gridPageSize={pageSize}
                items={atlasRoomItems}
                onSelectItem={(item, targetPage) => {
                  const target = filteredRooms[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerRoomPulse(item.id);
                  if (target) openViewRoom(target);
                }}
                onFocusGroup={(groupKey) => {
                  setHotelFilter(groupKey);
                  setCurrentPage(1);
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden min-w-0 w-full">
                    <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full table-fixed border-collapse text-xs">
                        <thead className="sticky top-0 z-20">
                          <tr>
                            <th className="py-2.5 px-3 text-left text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Unit & Property"
                                active={sortBy === 'room' || sortBy === 'hotel'}
                                direction={sortBy === 'room' || sortBy === 'hotel' ? sortDir : null}
                                onClick={() => toggleSort('room')}
                              />
                            </th>
                            <th className="hidden @[680px]:table-cell w-[23%] py-2.5 px-2.5 text-center text-[11px] font-semibold">
                              Assigned Family
                            </th>
                            <th className="hidden @[860px]:table-cell w-[19%] py-2.5 px-2.5 text-center text-[11px] font-semibold">
                              Capacity / Load
                            </th>
                            <th className="w-[124px] py-2.5 px-2 text-center text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Status"
                                active={sortBy === 'status'}
                                direction={sortBy === 'status' ? sortDir : null}
                                onClick={() => toggleSort('status')}
                              />
                            </th>
                            <th className="w-[96px] py-2.5 px-2 text-center text-[11px] font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedRooms.map((r) => {
                            const rid = String(r._id);
                            const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
                            const roomGuestNote = String(hh?.sectionNotes?.rooms || '').trim();
                            const badge = getRoomStatusDisplay(r);
                            const isSelected = selectedRoomId === rid && drawerMode !== null;
                            const isSwapPicked = swapSelection.includes(rid);
                            const isExpanded = rowExpand.isRowExpanded(rid);
                            const canExpand = rowExpand.canRowExpand(rid);
                            const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                            const baseCap = Number(r.capacity) || 2;
                            const extraBeds = Number(r.extraBedCount) || 0;
                            const unitCap = baseCap + extraBeds;
                            const hhRooms = hh ? roomsByHouseholdId.get(String(hh._id)) || [r] : [];
                            const totalFamilyGuests = hh ? Math.max(1, hh.members?.length || 1) : 0;
                            const combinedFamilyCap = hhRooms.reduce(
                              (sum, rm) => sum + (Number(rm.capacity) || 2) + (Number(rm.extraBedCount) || 0),
                              0
                            );
                            const isOverCap = Boolean(hh && totalFamilyGuests > combinedFamilyCap);
                            const isTightSplit = Boolean(
                              hh && !isOverCap && hhRooms.length === 1 && totalFamilyGuests === unitCap
                            );
                            const capacityText = hh
                              ? hhRooms.length > 1
                                ? `${totalFamilyGuests} guests / ${hhRooms.length} rms (${unitCap} cap)`
                                : `${totalFamilyGuests}/${unitCap} ${pluralize(unitCap, 'bed')}`
                              : `${unitCap} ${pluralize(unitCap, 'bed')}${extraBeds > 0 ? ` (+${extraBeds})` : ''}`;
                            const familySubSegments = hh
                              ? [`${totalFamilyGuests} ${pluralize(totalFamilyGuests, 'guest')}`, formatGuestSide(hh.side)]
                              : [];
                            return (
                              <tr
                                key={rid}
                                data-salon-selected={isSelected || isSwapPicked ? 'true' : undefined}
                                onClick={() => (swapMode ? void handleSwapClick(rid) : openViewRoom(r))}
                                className={`cursor-pointer ${
                                  isSelected || isSwapPicked ? 'salon-row-selected' : ''
                                }`}
                              >
                                <td className={`py-2.5 px-3 ${tdAlign} text-left min-w-0`}>
                                  <WeddingExpandableCell
                                    rowKey={rid}
                                    expanded={isExpanded}
                                    onCanExpandChange={rowExpand.reportCanExpand}
                                  >
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-semibold text-slate-950 dark:text-white tabular-nums">
                                        {formatUnitType(r.unitType)} {r.roomNumber}
                                      </span>
                                      {roomGuestNote && (
                                        <span
                                          data-tahoe-tooltip={roomGuestNote}
                                          aria-label="Guest room and stay note"
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold"
                                        >
                                          <MessageSquareText className="w-2.5 h-2.5 shrink-0" />
                                          <span>Note</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      {getRoomHotelLabel(r)}
                                    </div>
                                    <WeddingFoldedColumnBlock
                                      className="mt-1"
                                      entries={[
                                        {
                                          columnLabel: 'Assigned Family',
                                          visibleWhenClass: '@[680px]:hidden',
                                          content: hh ? (
                                            <WeddingMetaPipeRow
                                              as="span"
                                              className="tabular-nums"
                                              segments={[
                                                <span key="hh" className="font-medium text-slate-800 dark:text-zinc-200">
                                                  {hh.householdName}
                                                </span>,
                                                ...familySubSegments,
                                              ]}
                                            />
                                          ) : (
                                            <span className="text-slate-400 dark:text-zinc-500">Unassigned</span>
                                          ),
                                        },
                                        {
                                          columnLabel: 'Capacity / Load',
                                          visibleWhenClass: '@[860px]:hidden',
                                          className: `tabular-nums ${
                                            isOverCap
                                              ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                              : isTightSplit
                                              ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                              : 'text-slate-500 dark:text-zinc-400'
                                          }`,
                                          content: capacityText,
                                        },
                                        {
                                          columnLabel: 'Stay Note',
                                          visibleWhenClass: 'block',
                                          content: roomGuestNote || null,
                                          className: 'text-slate-500 dark:text-zinc-400',
                                        },
                                      ]}
                                    />
                                  </WeddingExpandableCell>
                                </td>
                                <td className={`hidden @[680px]:table-cell py-2.5 px-3 ${tdAlign} text-center`}>
                                  {hh ? (
                                    <div>
                                      <div className="font-semibold text-slate-900 dark:text-white">{hh.householdName}</div>
                                      <WeddingMetaPipeRow
                                        segments={familySubSegments}
                                        className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums text-center"
                                      />
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 dark:text-zinc-500">Unassigned</span>
                                  )}
                                </td>
                                <td className={`hidden @[860px]:table-cell py-2.5 px-3 ${tdAlign} text-center tabular-nums`}>
                                  <span
                                    className={`text-[11.5px] ${
                                      isOverCap
                                        ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                        : isTightSplit
                                        ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                        : 'text-slate-700 dark:text-zinc-200 font-medium'
                                    }`}
                                  >
                                    {capacityText}
                                  </span>
                                </td>
                                <td className={`py-2.5 px-3 ${tdAlign} text-center`}>
                                  <span className={badge.badgeClass}>
                                    {badge.label}
                                  </span>
                                </td>
                                <td className={`py-2.5 px-2 ${tdAlign} text-center`}>
                                  <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                                    <WeddingRowExpandButton
                                      expanded={isExpanded}
                                      canExpand={canExpand}
                                      onToggle={() => rowExpand.toggleRowExpand(rid)}
                                      rowLabel={`Room ${r.roomNumber}`}
                                    />
                                    <SalonViewActionButton
                                      isSelected={isSelected}
                                      label={`View Room ${r.roomNumber}`}
                                      tooltip="View Room"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openViewRoom(r);
                                      }}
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

                <SalonZoomCanvas modeKey="wedding-rooms-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {pagedRooms.map((r) => {
                      const rid = String(r._id);
                      const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
                      const roomGuestNote = String(hh?.sectionNotes?.rooms || '').trim();
                      const badge = getRoomStatusDisplay(r);
                      const isSelected = selectedRoomId === rid && drawerMode !== null;
                      const isSwapPicked = swapSelection.includes(rid);
                      const baseCap = Number(r.capacity) || 2;
                      const extraBeds = Number(r.extraBedCount) || 0;
                      const unitCap = baseCap + extraBeds;
                      const hhRooms = hh ? roomsByHouseholdId.get(String(hh._id)) || [r] : [];
                      const totalFamilyGuests = hh ? Math.max(1, hh.members?.length || 1) : 0;
                      const combinedFamilyCap = hhRooms.reduce(
                        (sum, rm) => sum + (Number(rm.capacity) || 2) + (Number(rm.extraBedCount) || 0),
                        0
                      );
                      const isOverCap = Boolean(hh && totalFamilyGuests > combinedFamilyCap);
                      const isTightSplit = Boolean(
                        hh && !isOverCap && hhRooms.length === 1 && totalFamilyGuests === unitCap
                      );
                      const capacityText = hh
                        ? hhRooms.length > 1
                          ? `${totalFamilyGuests} / ${hhRooms.length} rms (${unitCap})`
                          : `${totalFamilyGuests}/${unitCap} ${pluralize(unitCap, 'bed')}`
                        : `${unitCap} ${pluralize(unitCap, 'bed')}${extraBeds > 0 ? ` (+${extraBeds})` : ''}`;
                      return (
                        <div
                          key={rid}
                          data-salon-selected={isSelected || isSwapPicked ? 'true' : undefined}
                          onClick={() => (swapMode ? void handleSwapClick(rid) : openViewRoom(r))}
                          className={`h-full flex flex-col justify-between salon-tahoe-grid-card rounded-2xl p-3.5 cursor-pointer space-y-2.5 ${
                            isSelected || isSwapPicked ? 'salon-card-selected' : ''
                          } ${highlightedRoomId === rid ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                                  {formatUnitType(r.unitType)} {r.roomNumber}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                  {getRoomHotelLabel(r)}
                                </div>
                              </div>
                              <span className={`${badge.badgeClass} shrink-0`}>
                                {badge.label}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[11px]">
                              <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5 min-w-0">
                                <span className="text-slate-400 dark:text-zinc-500 block">Assigned Family</span>
                                <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate block">
                                  {hh ? hh.householdName : 'Unassigned'}
                                </span>
                              </div>
                              <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5 min-w-0">
                                <span className="text-slate-400 dark:text-zinc-500 block">Capacity / Load</span>
                                <span
                                  className={`font-semibold tabular-nums truncate block ${
                                    isOverCap
                                      ? 'text-rose-700 dark:text-rose-300'
                                      : isTightSplit
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-slate-800 dark:text-zinc-200'
                                  }`}
                                >
                                  {capacityText}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {roomGuestNote ? (
                                <span
                                  data-tahoe-tooltip={roomGuestNote}
                                  aria-label="Guest room and stay note"
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold shrink-0"
                                >
                                  <MessageSquareText className="w-2.5 h-2.5 shrink-0" />
                                  <span>Guest Note</span>
                                </span>
                              ) : (
                                <span className="truncate">
                                  {hh ? formatGuestSide(hh.side) : 'Click eye for wing, floor & prep'}
                                </span>
                              )}
                            </div>
                            <SalonViewActionButton
                              isSelected={isSelected}
                              label={`View Room ${r.roomNumber}`}
                              tooltip="View Room"
                              onClick={(e) => {
                                e.stopPropagation();
                                openViewRoom(r);
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SalonZoomCanvas>
              </>
            )}
          </div>
        </div>

        {/* Right Split Inspector: View Room / Edit Room / Add Range / Needs Room Queue */}
        <WeddingSplitInspector
          isOpen={drawerMode !== null}
          panelKey={`${drawerMode}-${selectedRoomId || 'none'}`}
          onClose={() => setDrawerMode(null)}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Rooms Inspector"
        >
          {drawerMode === 'view' && selectedRoom && (() => {
            const hh = selectedRoom.assignedHouseholdId
              ? householdById.get(String(selectedRoom.assignedHouseholdId))
              : null;
            const siblingRooms = hh
              ? rooms.filter((x) => String(x.assignedHouseholdId) === String(hh._id))
              : [];
            const badge = getRoomStatusDisplay(selectedRoom);
            const waText = hh
              ? `Namaste ${hh.salutation || 'Dear'} ${hh.householdName}! Your stay at ${selectedRoom.hotelName} is confirmed: ${formatUnitType(selectedRoom.unitType)} ${selectedRoom.roomNumber} (${selectedRoom.wing}, ${selectedRoom.floor}).${wedding?.rsvpConfig?.hotelCheckoutNote ? ` ${wedding.rsvpConfig.hotelCheckoutNote}` : ''}`
              : '';
            return (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                      {formatUnitType(selectedRoom.unitType)} {selectedRoom.roomNumber}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {selectedRoom.hotelName} · {selectedRoom.wing} · {selectedRoom.floor}
                    </p>
                  </div>
                  <div ref={actionsMenuWrapRef} className="flex items-center gap-1 shrink-0">
                    {!isReadOnly && (
                      <SalonDrawerActionsMenu
                        ariaLabel="Room actions"
                        actions={[
                          {
                            id: 'edit-room',
                            label: 'Edit / Assign Room',
                            icon: <Pencil className="w-3.5 h-3.5" />,
                            onSelect: () => openEditRoom(selectedRoom),
                          },
                          ...(hh?.primaryPhoneE164 && normalizeWaPhone(hh.primaryPhoneE164)
                            ? [
                                {
                                  id: 'share-wa',
                                  label: 'Share Room on WhatsApp',
                                  icon: <MessageCircle className="w-3.5 h-3.5" />,
                                  onSelect: () =>
                                    window.open(
                                      `https://wa.me/${normalizeWaPhone(hh.primaryPhoneE164)}?text=${encodeURIComponent(waText)}`,
                                      '_blank',
                                      'noopener,noreferrer'
                                    ),
                                },
                              ]
                            : []),
                          ...(onOpenIssues
                            ? [
                                {
                                  id: 'log-room-issue',
                                  label: 'View / Log Room Issue',
                                  icon: <AlertCircle className="w-3.5 h-3.5" />,
                                  onSelect: () => onOpenIssues(String(selectedRoom._id)),
                                },
                              ]
                            : []),
                          {
                            id: 'delete-room',
                            label: 'Delete Room',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger',
                            onSelect: () => {
                              setDeleteTarget({
                                id: String(selectedRoom._id),
                                label: `${formatUnitType(selectedRoom.unitType)} ${selectedRoom.roomNumber}`,
                                anchorEl: actionsMenuWrapRef.current || document.body,
                              });
                            },
                          },
                        ]}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setDrawerMode(null)}
                      aria-label="Close room view"
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-3 space-y-3 text-xs">
                  <SalonInspectorOverviewCard title="Stay Unit Overview" className="dark:!bg-[#17181b]">
                    <SalonInspectorKvRow
                      label="Status"
                      value={<span className={badge.badgeClass}>{badge.label}</span>}
                    />
                    <SalonInspectorKvRow label="Property" value={getRoomHotelLabel(selectedRoom)} />
                    <SalonInspectorKvRow label="Wing / Floor" value={`${getRoomWingLabel(selectedRoom)} · ${selectedRoom.floor || '1'}`} />
                    <SalonInspectorKvRow
                      label="Unit &amp; Tier"
                      value={[
                        formatUnitType(selectedRoom.unitType),
                        selectedRoom.roomType ? String(selectedRoom.roomType) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    />
                    <SalonInspectorKvRow
                      label="Capacity"
                      value={`${selectedRoom.capacity || 2} ${pluralize(selectedRoom.capacity || 2, 'bed')}${
                        Number(selectedRoom.extraBedCount) > 0 ? ` + ${selectedRoom.extraBedCount} extra` : ''
                      }`}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Preferred Side"
                      value={
                        selectedRoom.preferredSide === 'bride'
                          ? 'Bride Side'
                          : selectedRoom.preferredSide === 'groom'
                          ? 'Groom Side'
                          : 'Any Side'
                      }
                    />
                    {(selectedRoom.elderFriendly ||
                      selectedRoom.isAccessible ||
                      selectedRoom.earlyArrivalReserved ||
                      selectedRoom.lateCheckoutReserved) && (
                      <SalonInspectorKvRow
                        label="Room Flags"
                        value={[
                          selectedRoom.elderFriendly ? 'Elder Friendly' : '',
                          selectedRoom.isAccessible ? 'Lift / Accessible' : '',
                          selectedRoom.earlyArrivalReserved ? 'Early Check-In Hold' : '',
                          selectedRoom.lateCheckoutReserved ? 'Late Check-Out Hold' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      />
                    )}
                    <SalonInspectorKvRow label="Family" value={hh ? `${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}` : 'Unassigned'} />
                    {hh && (
                      <SalonInspectorKvRow
                        label="Headcount"
                        tabular
                        value={`${hh.members?.length || 1} ${pluralize(hh.members?.length || 1, 'guest')} · ${formatGuestSide(hh.side)}`}
                      />
                    )}
                    {hh?.primaryPhoneE164 && (
                      <SalonInspectorKvRow label="Phone" value={hh.primaryPhoneE164} tabular />
                    )}
                    {selectedRoom.keyHandedOverAt && (
                      <SalonInspectorKvRow
                        label="Key Handed Over"
                        value={formatKeyHandoverTime(selectedRoom.keyHandedOverAt, wedding?.venueTimezone || 'Asia/Kolkata')}
                        tabular
                      />
                    )}
                    {siblingRooms.length > 1 && (
                      <SalonInspectorKvRow label="All Family Rooms" value={siblingRooms.map((s) => s.roomNumber).join(', ')} tabular />
                    )}
                    {(hh?.wheelchairNeeded || hh?.cribNeeded || hh?.customQuestionAnswers?.welcome_hamper) && (
                      <SalonInspectorKvRow
                        label="Care &amp; Request"
                        value={[
                          hh?.wheelchairNeeded ? 'Wheelchair / Elder Care' : '',
                          hh?.cribNeeded ? 'Baby Crib' : '',
                          hh?.customQuestionAnswers?.welcome_hamper
                            ? `Hamper: ${String(hh.customQuestionAnswers.welcome_hamper)}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      />
                    )}
                  </SalonInspectorOverviewCard>

                  {!isReadOnly && hh && (
                    <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                        Lobby Check-In &amp; Guest Visibility
                      </span>
                      <WeddingTahoeToggle
                        compact
                        checked={Boolean(selectedRoom.keyHandedOver || selectedRoom.visibility === 'checked_in')}
                        onChange={(checked) =>
                          void handleQuickPatchRoom(
                            selectedRoom,
                            { keyHandedOver: checked },
                            checked ? `Key handed over for Room ${selectedRoom.roomNumber}` : `Cleared Key Handover tick`
                          )
                        }
                        label="Key Handed Over (Checked In)"
                        description="Syncs live with Hotel Desk Crew & Host Lounge"
                      />
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                            Welcome Hamper Stage
                          </span>
                          <span className={getWeddingStatusClass(getHamperStatusTone(getEffectiveHamperStatus(selectedRoom)))}>
                            {getHamperStatusLabel(getEffectiveHamperStatus(selectedRoom))}
                          </span>
                        </div>
                        <SalonSelect
                          aria-label="Welcome Hamper Stage"
                          value={getEffectiveHamperStatus(selectedRoom)}
                          onChange={(e) => {
                            const nextStatus = e.target.value as HamperStatusValue;
                            void handleQuickPatchRoom(
                              selectedRoom,
                              {
                                hamperStatus: nextStatus,
                                hamperPlaced: nextStatus === 'placed_in_room' || nextStatus === 'handed_over',
                              },
                              `Welcome Hamper updated to ${getHamperStatusLabel(nextStatus)}`
                            );
                          }}
                          className="w-full"
                        >
                          {HAMPER_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </SalonSelect>
                        {selectedRoom.hamperTier ? (
                          <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 px-1">
                            Tier: {selectedRoom.hamperTier}
                          </p>
                        ) : null}
                      </div>
                      {(selectedRoom.hamperNotes || selectedRoom.hamperUpdatedBy) && (
                        <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 px-1">
                          {selectedRoom.hamperNotes ? `${selectedRoom.hamperNotes} ` : ''}
                          {selectedRoom.hamperUpdatedBy ? `· Updated by ${selectedRoom.hamperUpdatedBy}` : ''}
                        </p>
                      )}
                    </div>
                  )}

                  {String(hh?.sectionNotes?.rooms || '').trim() && (
                    <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                        <span>Guest Room &amp; Stay Note</span>
                      </span>
                      <p className="text-xs text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                        {String(hh.sectionNotes.rooms).trim()}
                      </p>
                    </div>
                  )}

                  {selectedRoom.hostPreferenceNote && (
                    <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block mb-1">Host / Desk Note</span>
                      <p className="text-slate-700 dark:text-zinc-300">{selectedRoom.hostPreferenceNote}</p>
                    </div>
                  )}
                </div>

                {!isReadOnly && (
                  <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditRoom(selectedRoom)}
                      className="flex-1 h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit / Assign</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {drawerMode === 'edit' && selectedRoom && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Edit {formatUnitType(selectedRoom.unitType)} {selectedRoom.roomNumber}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Assign family or adjust unit metadata</p>
                </div>
                <button type="button" onClick={() => setDrawerMode('view')} className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <WeddingPagedForm
                resetKey={`edit-room-${selectedRoom._id}`}
                blocks={editRoomBlocks}
                onSubmit={handleSaveEditRoom}
                onCancel={() => setDrawerMode('view')}
                submitLabel="Save Room"
                isSubmitting={busy}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}

          {drawerMode === 'add_range' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Add Hotel Rooms / Units</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Create a room range or named villas/suites</p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <WeddingPagedForm
                resetKey={`add-range-${rangeInputType}`}
                blocks={addRangeBlocks}
                onSubmit={handleAddRoomRange}
                onCancel={() => setDrawerMode(null)}
                submitLabel="Create Rooms"
                isSubmitting={busy}
                submitDisabled={rangeInputType === 'list' && !addSpecificList.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}

          {drawerMode === 'hotel_id_zip' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    {t('cta_hotel_checkin_id_zip')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Manifest CSV + watermarked Guest ID PDFs + DPDP notice (zero phone numbers)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-3 space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Hotel / Property Filter</span>
                  <SalonSelect
                    aria-label="Select hotel for check-in pack"
                    value={zipHotelFilter}
                    onChange={(e) => {
                      setZipHotelFilter(e.target.value);
                      setZipTowerFilter('');
                    }}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    <option value="all">All Properties ({hotels.length})</option>
                    {hotels.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </SalonSelect>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Tower / Wing (Optional)</span>
                  <SalonSelect
                    aria-label="Select tower or wing"
                    value={zipTowerFilter}
                    onChange={(e) => setZipTowerFilter(e.target.value)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    <option value="">All Towers / Wings ({availableZipTowers.length})</option>
                    {availableZipTowers.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </SalonSelect>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Rows to Include</span>
                  <SalonSelect
                    aria-label="Select row scope for check-in pack"
                    value={zipRowScope}
                    onChange={(e) => setZipRowScope(e.target.value as HospitalityRowScope)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    {HOSPITALITY_ROW_SCOPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </SalonSelect>
                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                    {zipHotelFilter === 'all' && (zipRowScope === 'assigned' || zipRowScope === 'all')
                      ? 'Includes assigned rooms (grouped cleanly once per family) + unassigned guests with IDs if enabled.'
                      : 'Exports strictly active rooms (excludes maintenance rooms), deduplicated per multi-room family.'}
                  </p>
                </label>

                <div className="rounded-xl bg-slate-100/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => setZipShowColumnsOverride((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div>
                      <p className="text-[11.5px] font-semibold text-slate-900 dark:text-white">
                        Customize Export Columns
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                        {Object.values(zipConfigOverride.columns).filter(Boolean).length} of{' '}
                        {HOSPITALITY_COLUMN_DESCRIPTIONS.length} sections active
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 transition-transform ${
                        zipShowColumnsOverride ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {zipShowColumnsOverride && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
                      {HOSPITALITY_COLUMN_DESCRIPTIONS.map((col) => (
                        <label
                          key={col.key}
                          className="flex items-start justify-between gap-2 py-1 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100 block">
                              {col.label}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                              {col.hint}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={zipConfigOverride.columns[col.key]}
                            onChange={(e) =>
                              setZipConfigOverride((prev) => ({
                                ...prev,
                                columns: { ...prev.columns, [col.key]: e.target.checked },
                              }))
                            }
                            className="mt-0.5 rounded border-slate-300 dark:border-white/20 text-teal-700 focus:ring-teal-600"
                          />
                        </label>
                      ))}
                      {zipHotelFilter === 'all' && (
                        <label className="flex items-start justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10 cursor-pointer">
                          <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-200">
                            Include unassigned guests with uploaded IDs
                          </span>
                          <input
                            type="checkbox"
                            checked={zipConfigOverride.includeUnassignedIdsInAllZip}
                            onChange={(e) =>
                              setZipConfigOverride((prev) => ({
                                ...prev,
                                includeUnassignedIdsInAllZip: e.target.checked,
                              }))
                            }
                            className="mt-0.5 rounded border-slate-300 dark:border-white/20 text-teal-700 focus:ring-teal-600"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-100/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 text-[11px] text-slate-600 dark:text-zinc-300 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Included in ZIP</p>
                  {zipConfigOverride.columns.idProofKyc ? (
                    <p>• Watermarked ID PDFs named <span className="font-mono">Room-101_Family_Guest_IDType.pdf</span> (1 per guest)</p>
                  ) : (
                    <p>• Manifest CSV only (ID Proof PDFs excluded per your column settings)</p>
                  )}
                  <p>• <span className="font-mono">Hotel_CheckIn_Manifest.csv</span> aligned with selected columns</p>
                  <p>• <span className="font-mono">README-DPDP-NOTICE.txt</span> compliance log</p>
                  <p>
                    •{' '}
                    {wedding?.maskSensitiveIds === false
                      ? 'Full ID numbers included per Wedding Settings (ID Masking is Off); zero WhatsApp notes or phone numbers'
                      : 'Sensitive ID digits automatically masked per Wedding Settings; zero WhatsApp notes or phone numbers'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={zipDownloading}
                  onClick={() => void handleDownloadHotelIdZip()}
                  className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{zipDownloading ? 'Building ZIP...' : 'Download Check-In & ID Pack (.zip)'}</span>
                </button>
              </div>
            </div>
          )}

          {drawerMode === 'hotel_desk_links' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Hospitality Desk — Columns, PIN &amp; Links
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    For your hospitality team &amp; hotel desks · Live SSE sync · Zero guest phone numbers
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-3 space-y-3 text-xs">
                <div className="rounded-xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Hotel / Property</span>
                    <SalonSelect
                      aria-label="Choose hotel for desk link"
                      value={deskTargetHotel}
                      onChange={(e) => setDeskTargetHotel(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      {Array.from(new Set([...deskHotelNames, ...hotels])).map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </SalonSelect>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Optional 4-Digit PIN
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={deskPinInput}
                      onChange={(e) => setDeskPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Leave blank for link-only access"
                      className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs tabular-nums`}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy || !deskTargetHotel}
                    onClick={() => void handleSaveHotelDeskLink()}
                    className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Create / Update Desk Link &amp; PIN</span>
                  </button>
                </div>

                {/* Configurable Columns, Row Scope & Desk Permissions */}
                <div className="rounded-xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900 dark:text-white text-xs">
                      Visible Columns &amp; Permissions
                    </p>
                    <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#17181b] p-0.5 border border-slate-200/80 dark:border-white/10 text-[10.5px]">
                      <button
                        type="button"
                        onClick={() => {
                          setDeskConfigMode('default');
                          setDeskDraftConfig(weddingHospitalityConfig);
                        }}
                        className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                          deskConfigMode === 'default'
                            ? 'bg-white dark:bg-[#24262e] text-slate-950 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        Wedding Default
                      </button>
                      <button
                        type="button"
                        disabled={!deskTargetHotel}
                        onClick={() => {
                          setDeskConfigMode('custom');
                        }}
                        className={`px-2 py-1 rounded-md font-semibold cursor-pointer disabled:opacity-40 ${
                          deskConfigMode === 'custom'
                            ? 'bg-white dark:bg-[#24262e] text-slate-950 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        Custom ({deskTargetHotel || 'Property'})
                      </button>
                    </div>
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                    {deskConfigMode === 'default'
                      ? 'Applies cleanly to all Hospitality Desk links & Check-In Pack (.zip) exports unless overridden per hotel.'
                      : `Overrides only ${deskTargetHotel || 'this hotel'} for both its live Hospitality Desk and Check-In Pack (.zip).`}
                  </p>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Default Desk Rows Shown
                    </span>
                    <SalonSelect
                      aria-label="Default row scope"
                      value={deskDraftConfig.defaultRowScope}
                      onChange={(e) =>
                        setDeskDraftConfig((prev) => ({
                          ...prev,
                          defaultRowScope: e.target.value as HospitalityRowScope,
                        }))
                      }
                      className="w-full h-8 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      {HOSPITALITY_ROW_SCOPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </SalonSelect>
                  </label>

                  <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    {HOSPITALITY_COLUMN_DESCRIPTIONS.map((col) => (
                      <label
                        key={col.key}
                        className="flex items-start justify-between gap-2 py-1 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100 block">
                            {col.label}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                            {col.hint}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={deskDraftConfig.columns[col.key]}
                          onChange={(e) =>
                            setDeskDraftConfig((prev) => ({
                              ...prev,
                              columns: { ...prev.columns, [col.key]: e.target.checked },
                            }))
                          }
                          className="mt-0.5 rounded border-slate-300 dark:border-white/20 text-teal-700 focus:ring-teal-600"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1.5 border-t border-slate-200/70 dark:border-white/10">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                      Live Desk Staff Permissions
                    </span>
                    <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                      <span className="text-[11px] text-slate-800 dark:text-zinc-100">
                        Allow updating Welcome Hamper status
                      </span>
                      <input
                        type="checkbox"
                        checked={deskDraftConfig.allowDeskHamperEdit}
                        onChange={(e) =>
                          setDeskDraftConfig((prev) => ({
                            ...prev,
                            allowDeskHamperEdit: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 dark:border-white/20 text-teal-700 focus:ring-teal-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                      <span className="text-[11px] text-slate-800 dark:text-zinc-100">
                        Allow marking Key Handed Over / Checked-In
                      </span>
                      <input
                        type="checkbox"
                        checked={deskDraftConfig.allowDeskKeyHandover}
                        onChange={(e) =>
                          setDeskDraftConfig((prev) => ({
                            ...prev,
                            allowDeskKeyHandover: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 dark:border-white/20 text-teal-700 focus:ring-teal-600"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={deskConfigSaving}
                    onClick={() => void handleSaveHospitalityColumns()}
                    className="w-full min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {deskConfigSaving
                        ? 'Saving...'
                        : deskConfigMode === 'default'
                        ? 'Save Wedding Default Columns'
                        : `Save Custom Config for ${deskTargetHotel}`}
                    </span>
                  </button>
                </div>

                {deskLinks.length === 0 ? (
                  <p className="text-center text-slate-500 dark:text-zinc-400 py-4">
                    No hospitality desk links created yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {deskLinks.map((link) => (
                      <div
                        key={link._id}
                        className="rounded-xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">{link.hotelName}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10.5px]">
                              <span
                                className={`px-1.5 py-0.5 rounded font-semibold ${
                                  link.enabled
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                }`}
                              >
                                {link.enabled ? 'Active' : 'Revoked'}
                              </span>
                              {link.hasPin && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold inline-flex items-center gap-0.5">
                                  <Lock className="w-2.5 h-2.5" /> PIN Protected
                                </span>
                              )}
                              {link.useWeddingDefault === false && (
                                <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold">
                                  Custom Columns
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {link.enabled && link.token && (
                            <button
                              type="button"
                              onClick={() => void handleCopyHotelDeskUrl(link)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {deskCopiedId === link._id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              <span>{deskCopiedId === link._id ? 'Copied' : 'Copy Link'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveHotelDeskLink({ hotelName: link.hotelName, rotate: true })}
                            className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Rotate Link
                          </button>
                          {link.hasPin && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveHotelDeskLink({ hotelName: link.hotelName, clearPin: true })}
                              className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Remove PIN
                            </button>
                          )}
                          {link.enabled && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) =>
                                setRevokeDeskTarget({ id: link._id, label: link.hotelName, anchorEl: e.currentTarget })
                              }
                              className="min-h-[36px] px-2.5 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {drawerMode === 'needs_queue' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Needs Room Queue ({needsRoomQueue.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Confirmed Domestic &amp; NRI families without rooms (Native &amp; Own-Stay auto-excluded)
                  </p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-2 text-xs">
                {needsRoomQueue.length === 0 ? (
                  <div className="rounded-xl bg-white/85 dark:bg-[#17181b] p-4 text-center text-slate-500">
                    Every family needing a hotel room has been allocated!
                  </div>
                ) : (
                  needsRoomQueue.map((hh) => {
                    const hhIdStr = String(hh._id);
                    const needsCare = Boolean(hh.elderlyFlag || hh.wheelchairNeeded);
                    const pax = Math.max(1, hh.members?.length || 1);
                    const recommendedRoom =
                      openAvailableRooms.find(
                        (r) =>
                          (Number(r.capacity) || 2) + (Number(r.extraBedCount) || 0) >= pax &&
                          (!needsCare || Boolean(r.elderFriendly || r.isAccessible))
                      ) ||
                      openAvailableRooms.find((r) => !needsCare || Boolean(r.elderFriendly)) ||
                      openAvailableRooms[0];
                    const pickedRoomId =
                      queueAssignRoomByHhId[hhIdStr] || (recommendedRoom ? String(recommendedRoom._id) : '');
                    const targetRoom = openAvailableRooms.find((r) => String(r._id) === pickedRoomId) || recommendedRoom;
                    return (
                      <div
                        key={hhIdStr}
                        className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-900 dark:text-white">{hh.householdName}</span>
                            {hh.earlyArrivalRequested && (
                              <span className={`${getWeddingStatusClass('amber')} !px-1.5 !text-[10px]`}>
                                Early Check-In
                              </span>
                            )}
                            {needsCare && (
                              <span className={`${getWeddingStatusClass('teal')} !px-1.5 !text-[10px]`}>
                                Elder / Care
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {pax} {pluralize(pax, 'guest')} · {formatGuestSide(hh.side)} · {formatGuestOrigin(hh.guestOrigin)}
                          </div>
                        </div>
                        {!isReadOnly && (
                          openAvailableRooms.length > 0 ? (
                            <div className="flex items-center gap-1.5">
                              <SalonSelect
                                aria-label={`Select room for ${hh.householdName}`}
                                value={pickedRoomId}
                                onChange={(e) =>
                                  setQueueAssignRoomByHhId((prev) => ({ ...prev, [hhIdStr]: e.target.value }))
                                }
                                className="flex-1 min-w-0 h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                              >
                                {openAvailableRooms.map((rm) => (
                                  <option key={String(rm._id)} value={String(rm._id)}>
                                    {getRoomHotelLabel(rm)} · {formatUnitType(rm.unitType)} {rm.roomNumber} ({(Number(rm.capacity) || 2) + (Number(rm.extraBedCount) || 0)} cap
                                    {rm.elderFriendly ? ' · Elder' : ''})
                                  </option>
                                ))}
                              </SalonSelect>
                              <button
                                type="button"
                                disabled={!targetRoom}
                                onClick={() => targetRoom && openEditRoom(targetRoom, hhIdStr)}
                                className="tahoe-touch-target relative h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                              >
                                Assign
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 block">
                              No open rooms available — add inventory or free a unit.
                            </span>
                          )
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </WeddingSplitInspector>
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        anchorEl={deleteTarget?.anchorEl}
        title={`Delete ${deleteTarget?.label || 'Room'}?`}
        description="Removes this stay unit from hotel inventory. Any assigned family will return to the Needs Room queue."
        confirmLabel="Delete Room"
        tone="danger"
        isBusy={busy}
        onConfirm={() => void handleDeleteRoom()}
        onCancel={() => setDeleteTarget(null)}
      />
      <TahoeConfirmPopover
        open={Boolean(revokeDeskTarget)}
        anchorEl={revokeDeskTarget?.anchorEl}
        title={`Disable "${revokeDeskTarget?.label || 'Hotel'}" Hospitality Desk Link?`}
        description="Immediately stops this hospitality desk link from viewing rooms or Guest ID Proofs. You can rotate and re-enable it anytime."
        confirmLabel="Disable Link"
        tone="danger"
        isBusy={busy}
        onConfirm={() => void handleRevokeHotelDeskLink()}
        onCancel={() => setRevokeDeskTarget(null)}
      />

      <WeddingAnchoredPopover
        open={Boolean(sheetsMenuAnchorEl)}
        anchorEl={sheetsMenuAnchorEl}
        onClose={() => setSheetsMenuAnchorEl(null)}
        preferredPlacement="bottom-end"
        mobileMode="popover"
        showArrow
        width={304}
        maxHeight={380}
        zIndex={270}
        role="menu"
        ariaLabel={t('cta_sheets_exports')}
      >
        <div id="rooms-sheets-exports-menu" className="p-2.5 space-y-1.5">
          {!isReadOnly && (
            <>
              <div className="px-2 pt-0.5 pb-1">
                <span className="text-[10.5px] font-semibold tracking-wide uppercase text-slate-500 dark:text-zinc-400">
                  {t('section_import')}
                </span>
              </div>
              <button
                type="button"
                role="menuitem"
                data-wedding-mutating="true"
                data-testid="rooms-menu-upload-sheet-btn"
                onClick={() => {
                  setSheetsMenuAnchorEl(null);
                  fileInputRef.current?.click();
                }}
                className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {t('cta_upload_rooming_sheet')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                    {t('sub_upload_rooming_sheet')}
                  </div>
                </div>
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="rooms-menu-sample-sheet-btn"
                onClick={() => {
                  setSheetsMenuAnchorEl(null);
                  handleDownloadSampleSheet();
                }}
                className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {t('cta_download_rooms_sample')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                    {t('sub_download_rooms_sample')}
                  </div>
                </div>
              </button>
              <div className="h-px bg-slate-200/75 dark:bg-white/10 my-1" />
            </>
          )}
          <div className="px-2 pt-0.5 pb-1">
            <span className="text-[10.5px] font-semibold tracking-wide uppercase text-slate-500 dark:text-zinc-400">
              {t('section_export')}
            </span>
          </div>
          <button
            type="button"
            role="menuitem"
            disabled={downloadingRooming}
            data-testid="rooms-menu-export-rooming-btn"
            onClick={() => void handleDownloadRoomingXlsx()}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
          >
            {downloadingRooming ? (
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            ) : (
              <Download className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {t('cta_export_rooming_xlsx')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                {downloadingRooming ? t('msg_downloading_sheet') : t('sub_export_rooming_xlsx')}
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="rooms-menu-hotel-id-zip-btn"
            onClick={() => {
              setSheetsMenuAnchorEl(null);
              setZipHotelFilter(hotelFilter !== 'all' ? hotelFilter : 'all');
              setDrawerMode('hotel_id_zip');
            }}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {t('cta_hotel_checkin_id_zip')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                {t('sub_hotel_checkin_id_zip')}
              </div>
            </div>
          </button>
        </div>
      </WeddingAnchoredPopover>

      <WeddingAnchoredPopover
        open={Boolean(deskMenuAnchorEl)}
        anchorEl={deskMenuAnchorEl}
        onClose={() => setDeskMenuAnchorEl(null)}
        preferredPlacement="bottom-end"
        mobileMode="popover"
        showArrow
        width={308}
        maxHeight={440}
        zIndex={270}
        role="menu"
        ariaLabel={t('title_hospitality_desk_link')}
      >
        <div id="rooms-hospitality-desk-popover-menu" className="p-2.5 space-y-1.5">
          <div className="px-2 pt-1 pb-2 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/10">
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {t('title_hospitality_desk_link')}
            </span>
            <span
              data-testid="rooms-hospitality-desk-status-badge"
              className={deskStatusBadgeClass}
            >
              {activeDeskUrl ? t('label_link_on') : t('label_link_off')}
            </span>
          </div>

          {availableDeskHotels.length > 1 && (
            <div className="px-1 pt-0.5 pb-1">
              <SalonSelect
                aria-label="Select hotel property"
                value={resolvedDeskHotel}
                onChange={(e) => setDeskSelectedHotel(e.target.value)}
                className="h-8 w-full rounded-xl bg-slate-100/80 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs font-medium"
              >
                {availableDeskHotels.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </SalonSelect>
            </div>
          )}

          {activeDeskUrl ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyActiveDeskLink()}
                data-testid="rooms-hospitality-desk-copy-btn"
                className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  {deskPopoverCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span className={deskPopoverCopied ? 'text-emerald-700 dark:text-emerald-300' : ''}>
                    {deskPopoverCopied ? t('label_link_copied') : t('cta_copy_link')}
                  </span>
                </span>
              </button>
              <a
                href={deskWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                onClick={() => setDeskMenuAnchorEl(null)}
                data-testid="rooms-hospitality-desk-whatsapp-link"
                className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t('cta_share_on_whatsapp')}</span>
                </span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              {!isReadOnly && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDeskMenuAnchorEl(null);
                      if (resolvedDeskHotel) setDeskTargetHotel(resolvedDeskHotel);
                      setDrawerMode('hotel_desk_links');
                      void loadHotelDeskLinks();
                    }}
                    data-testid="rooms-hospitality-desk-manage-pin-btn"
                    className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                      <span>{t('cta_manage_pin_properties')}</span>
                    </span>
                    {activeDeskLink?.hasPin && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                        PIN On
                      </span>
                    )}
                  </button>
                  <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busy}
                      data-wedding-mutating="true"
                      data-testid="rooms-hospitality-desk-rotate-btn"
                      onClick={() => {
                        const anchor =
                          deskMenuAnchorEl || deskChevronRef.current || document.body;
                        setDeskMenuAnchorEl(null);
                        setDeskConfirmTarget({
                          action: 'rotate',
                          hotelName: resolvedDeskHotel,
                          anchorEl: anchor,
                        });
                      }}
                      className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t('cta_rotate_link')}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busy || !activeDeskLink?._id}
                      data-wedding-mutating="true"
                      data-testid="rooms-hospitality-desk-disable-btn"
                      onClick={() => {
                        const anchor =
                          deskMenuAnchorEl || deskChevronRef.current || document.body;
                        setDeskMenuAnchorEl(null);
                        setDeskConfirmTarget({
                          action: 'disable',
                          hotelName: resolvedDeskHotel,
                          linkId: activeDeskLink?._id,
                          anchorEl: anchor,
                        });
                      }}
                      className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{t('cta_disable_link')}</span>
                    </button>
                  </div>
                </>
              )}
              {isReadOnly && (
                <p className="px-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10 text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
                  {t('msg_hospitality_desk_readonly_hint')}
                </p>
              )}
            </>
          ) : (
            <div className="space-y-2 pt-0.5">
              <p className="px-2 text-[11.5px] leading-relaxed text-slate-500 dark:text-zinc-400">
                {isReadOnly
                  ? t('msg_hospitality_desk_readonly_hint')
                  : resolvedDeskHotel
                  ? t('msg_hospitality_desk_disabled_hint')
                  : t('msg_hospitality_desk_no_hotel')}
              </p>
              {!isReadOnly && resolvedDeskHotel && (
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={busy}
                    data-wedding-mutating="true"
                    data-testid="rooms-hospitality-desk-enable-btn"
                    onClick={() => void handleSaveHotelDeskLink({ hotelName: resolvedDeskHotel })}
                    className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{t('cta_enable_link')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDeskMenuAnchorEl(null);
                      setDeskTargetHotel(resolvedDeskHotel);
                      setDrawerMode('hotel_desk_links');
                      void loadHotelDeskLinks();
                    }}
                    className="tahoe-touch-target relative w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{t('cta_manage_pin_properties')}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </WeddingAnchoredPopover>

      <TahoeConfirmPopover
        open={Boolean(deskConfirmTarget)}
        anchorEl={deskConfirmTarget?.anchorEl}
        preferredPlacement="bottom-end"
        title={
          deskConfirmTarget?.action === 'rotate'
            ? t('title_rotate_hospitality_desk_link')
            : t('title_disable_hospitality_desk_link')
        }
        description={
          deskConfirmTarget?.action === 'rotate'
            ? t('desc_rotate_hospitality_desk_link')
            : t('desc_disable_hospitality_desk_link')
        }
        confirmLabel={
          deskConfirmTarget?.action === 'rotate'
            ? t('cta_rotate_link')
            : t('cta_disable_link')
        }
        tone="danger"
        isBusy={busy}
        onConfirm={() => {
          if (!deskConfirmTarget) return;
          if (deskConfirmTarget.action === 'rotate') {
            void handleSaveHotelDeskLink({
              hotelName: deskConfirmTarget.hotelName,
              rotate: true,
              copyAfter: true,
            });
          } else if (deskConfirmTarget.linkId) {
            void handleRevokeHotelDeskLink({
              id: deskConfirmTarget.linkId,
              label: deskConfirmTarget.hotelName,
            });
          }
        }}
        onCancel={() => setDeskConfirmTarget(null)}
      />
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
