'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BedDouble,
  Building2,
  Check,
  Copy,
  Download,
  Gift,
  LayoutGrid,
  Link2,
  List,
  Lock,
  MessageCircle,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { weddingApiFetch, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import {
  WeddingClickableSegmentBar,
  WeddingHamperStepStrip,
  WeddingKeysMicroPill,
  WeddingOccupancyRing,
  clampPct,
} from './WeddingKpiVisuals';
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
  getSalonTableIconBtnClass,
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle, pluralize } from './WeddingFormControls';
import {
  HAMPER_STATUS_OPTIONS,
  getHamperStatusLabel,
  getHamperStatusTone,
  getRoomVisibilityTone,
  getWeddingStatusClass,
  type HamperStatusValue,
} from './WeddingStatusTheme';
import {
  CANONICAL_ROOM_VISIBILITY_LABELS,
  doesHouseholdNeedRoom,
} from '../shared/weddingStatusCanonical';

export interface WeddingRoomsViewProps {
  wedding: any;
  rooms: any[];
  households: any[];
  showKpiWidgets?: boolean;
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
type RoomStatusFilter = 'all' | 'published' | 'draft' | 'allocated' | 'available' | 'checked_in' | 'early' | 'maintenance';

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

function getRoomStatusDisplay(room: any): { label: string; badgeClass: string } {
  if (room.visibility === 'maintenance') {
    return {
      label: CANONICAL_ROOM_VISIBILITY_LABELS.maintenance,
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    };
  }
  if (room.visibility === 'checked_in' || room.keyHandedOver) {
    return {
      label: CANONICAL_ROOM_VISIBILITY_LABELS.checked_in,
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (room.visibility === 'published') {
    return {
      label: CANONICAL_ROOM_VISIBILITY_LABELS.published,
      badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    };
  }
  if (room.visibility === 'draft_assigned') {
    return {
      label: CANONICAL_ROOM_VISIBILITY_LABELS.draft_assigned,
      badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    };
  }
  return {
    label: CANONICAL_ROOM_VISIBILITY_LABELS.available,
    badgeClass: 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-zinc-300',
  };
}

export function WeddingRoomsView({
  wedding,
  rooms,
  households,
  showKpiWidgets = true,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onOpenIssues,
  openIssuesCount = 0,
}: WeddingRoomsViewProps) {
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
  const [maintenanceOnlyFilter, setMaintenanceOnlyFilter] = useState(false);
  const [sortBy, setSortBy] = useState<'room' | 'hotel' | 'status'>('room');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [statusOpen, setStatusOpen] = useState(false);
  const [hotelOpen, setHotelOpen] = useState(false);
  const [wingOpen, setWingOpen] = useState(false);
  const [unitTypeOpen, setUnitTypeOpen] = useState(false);
  const [hamperOpen, setHamperOpen] = useState(false);
  const [specialOpen, setSpecialOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [highlightedRoomId, triggerRoomPulse] = useSalonAtlasReturnPulse();
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);

  // Swap mode & Drawer state (strict View vs Edit separation)
  const [swapMode, setSwapMode] = useState(false);
  const [swapSelection, setSwapSelection] = useState<string[]>([]);
  const [drawerMode, setDrawerMode] = useState<'view' | 'edit' | 'add_range' | 'needs_queue' | 'hotel_id_zip' | 'hotel_desk_links' | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string; anchorEl: HTMLElement } | null>(null);

  // Phase 8B: Hotel-Ready ID ZIP & Read-Only Hotel Front-Desk Links state
  const [zipHotelFilter, setZipHotelFilter] = useState<string>('all');
  const [zipTowerFilter, setZipTowerFilter] = useState<string>('');
  const [zipDownloading, setZipDownloading] = useState(false);
  const [deskLinks, setDeskLinks] = useState<
    Array<{ _id: string; hotelName: string; token?: string; hasPin: boolean; enabled: boolean }>
  >([]);
  const [deskHotelNames, setDeskHotelNames] = useState<string[]>([]);
  const [deskTargetHotel, setDeskTargetHotel] = useState<string>('');
  const [deskPinInput, setDeskPinInput] = useState<string>('');
  const [deskCopiedId, setDeskCopiedId] = useState<string | null>(null);
  const [revokeDeskTarget, setRevokeDeskTarget] = useState<{ id: string; label: string; anchorEl: HTMLElement } | null>(null);

  // Add Room Range / Specific Numbers state
  const [rangeInputType, setRangeInputType] = useState<'range' | 'list'>('range');
  const [addHotelName, setAddHotelName] = useState(() => wedding?.venueName || 'Main Resort');

  useEffect(() => {
    setAddHotelName(wedding?.venueName || 'Main Resort');
    setDrawerMode(null);
    setSelectedRoomId(null);
    setDeleteTarget(null);
  }, [wedding?._id]);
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
  const [editVisibility, setEditVisibility] = useState<'available' | 'draft_assigned' | 'published' | 'checked_in' | 'maintenance'>('draft_assigned');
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

  // Auto-Wired "Needs Room" Queue: confirmed/partial households needing a room with 0 rooms assigned
  const needsRoomQueue = useMemo(
    () =>
      households.filter((h) => {
        const hasRoom = Array.isArray(h.roomIds) && h.roomIds.length > 0;
        if (hasRoom) return false;
        if (!['confirmed', 'partial'].includes(String(h.rsvpStatus || ''))) return false;
        return doesHouseholdNeedRoomClient(h);
      }),
    [households]
  );

  const hotels = useMemo(
    () => Array.from(new Set(rooms.map((r) => String(r.hotelName || 'Main Resort')))).sort(),
    [rooms]
  );
  const wings = useMemo(
    () => Array.from(new Set(rooms.map((r) => String(r.wing || 'Main Wing')))).sort(),
    [rooms]
  );

  const metrics = useMemo(() => {
    const allocated = rooms.filter((r) => Boolean(r.assignedHouseholdId)).length;
    const maintenance = rooms.filter((r) => r.visibility === 'maintenance').length;
    const available = rooms.filter((r) => !r.assignedHouseholdId && r.visibility !== 'maintenance').length;
    const draftCount = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const checkedInCount = rooms.filter((r) => r.visibility === 'checked_in' || r.keyHandedOver).length;
    const unfulfilledHampers = rooms.filter(
      (r) => r.hamperStatus === 'pending' || r.hamperStatus === 'packed'
    ).length;
    const hamperPending = rooms.filter((r) => r.hamperStatus === 'pending').length;
    const hamperPacked = rooms.filter((r) => r.hamperStatus === 'packed').length;
    const hamperInRoom = rooms.filter((r) => r.hamperStatus === 'placed_in_room').length;
    const hamperDelivered = rooms.filter((r) => r.hamperStatus === 'handed_over').length;
    const hamperTotal = hamperPending + hamperPacked + hamperInRoom + hamperDelivered;
    return {
      total: rooms.length,
      allocated,
      available,
      maintenance,
      draftCount,
      checkedInCount,
      unfulfilledHampers,
      hamperPending,
      hamperPacked,
      hamperInRoom,
      hamperDelivered,
      hamperTotal,
      needsQueueCount: needsRoomQueue.length,
    };
  }, [rooms, needsRoomQueue]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, hotelFilter, wingFilter, unitTypeFilter, hamperFilter, elderOnlyFilter, earlyOnlyFilter, maintenanceOnlyFilter, statusFilter, sortBy, sortDir]);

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
      if (hotelFilter !== 'all' && String(r.hotelName || '') !== hotelFilter) return false;
      if (wingFilter !== 'all' && String(r.wing || '') !== wingFilter) return false;
      if (unitTypeFilter !== 'all' && String(r.unitType || 'room') !== unitTypeFilter) return false;
      if (hamperFilter === 'unfulfilled' && r.hamperStatus !== 'pending' && r.hamperStatus !== 'packed') return false;
      if (hamperFilter !== 'all' && hamperFilter !== 'unfulfilled' && (r.hamperStatus || 'not_needed') !== hamperFilter) return false;
      if (elderOnlyFilter && !r.elderFriendly) return false;
      if (earlyOnlyFilter && !r.earlyArrivalReserved) return false;
      if (maintenanceOnlyFilter && r.visibility !== 'maintenance') return false;
      if (statusFilter === 'published' && r.visibility !== 'published') return false;
      if (statusFilter === 'draft' && r.visibility !== 'draft_assigned') return false;
      if (statusFilter === 'allocated' && !r.assignedHouseholdId) return false;
      if (statusFilter === 'available' && (Boolean(r.assignedHouseholdId) || r.visibility === 'maintenance')) return false;
      if (statusFilter === 'checked_in' && !(r.visibility === 'checked_in' || r.keyHandedOver)) return false;
      if (statusFilter === 'maintenance' && r.visibility !== 'maintenance') return false;
      if (!q) return true;
      const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
      return (
        String(r.roomNumber || '').toLowerCase().includes(q) ||
        String(r.hotelName || '').toLowerCase().includes(q) ||
        String(r.wing || '').toLowerCase().includes(q) ||
        String(r.floor || '').toLowerCase().includes(q) ||
        String(hh?.householdName || '').toLowerCase().includes(q)
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'hotel') {
        const cmp = String(a.hotelName || '').localeCompare(String(b.hotelName || ''));
        if (cmp !== 0) return cmp * mult;
      } else if (sortBy === 'status') {
        const cmp = String(a.visibility || '').localeCompare(String(b.visibility || ''));
        if (cmp !== 0) return cmp * mult;
      }
      return String(a.roomNumber || '').localeCompare(String(b.roomNumber || ''), undefined, { numeric: true }) * mult;
    });
  }, [rooms, debouncedSearch, hotelFilter, wingFilter, unitTypeFilter, hamperFilter, elderOnlyFilter, earlyOnlyFilter, maintenanceOnlyFilter, statusFilter, sortBy, sortDir, householdById]);

  const filterController = useSalonFilterController(
    'tharo_wedding_rooms_filters_open',
    false,
    drawerMode !== null,
    'wedding-os-workspace'
  );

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
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 196,
    mobileCardHeight: 150,
    maxGridCols: 3,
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
        const vis = String(r.visibility || 'available');
        return {
          id: String(r._id),
          index,
          title: `${formatUnitType(r.unitType)} ${r.roomNumber}`,
          subtitle: hh ? `${hh.householdName} · ${r.hotelName}` : `${r.hotelName} · Open Unit`,
          metric: r.wing || undefined,
          statusLabel: vis === 'draft_assigned' ? 'Hidden' : vis === 'published' ? 'Visible' : vis.replace(/_/g, ' '),
          statusBadgeClass: getWeddingStatusClass(getRoomVisibilityTone(vis)),
          secondaryBadge: r.elderFriendly ? 'Elder Friendly' : undefined,
          domainGroup: String(r.hotelName || 'Main Property'),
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
    setEditAssignedHhId(
      prefillHouseholdId !== undefined
        ? prefillHouseholdId
        : room.assignedHouseholdId
        ? String(room.assignedHouseholdId)
        : ''
    );
    setEditVisibility(
      prefillHouseholdId
        ? 'draft_assigned'
        : room.visibility || (room.assignedHouseholdId ? 'draft_assigned' : 'available')
    );
    setEditElderFriendly(Boolean(room.elderFriendly));
    setEditAccessible(Boolean(room.isAccessible));
    setEditEarlyReserved(Boolean(room.earlyArrivalReserved));
    setEditLateCheckoutReserved(Boolean(room.lateCheckoutReserved));
    setEditCapacityInput(String(room.capacity || 2));
    setEditExtraBedsInput(String(room.extraBedCount || 0));
    setEditPreferredSide((room.preferredSide as RoomPreferredSide) || 'any');
    setEditHamperStatus((room.hamperStatus as HamperStatusValue) || (room.hamperPlaced ? 'placed_in_room' : 'not_needed'));
    setEditHamperTier(String(room.hamperTier || ''));
    setEditHamperNotes(String(room.hamperNotes || ''));
    setEditHostNote(String(room.hostPreferenceNote || ''));
    setDrawerMode('edit');
  };

  const loadHotelDeskLinks = async () => {
    try {
      const res = await weddingApiFetch<{ hotelNames: string[]; links: any[] }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links`
      );
      setDeskHotelNames(res.hotelNames || []);
      setDeskLinks(res.links || []);
      if (!deskTargetHotel && (res.hotelNames?.[0] || hotels[0])) {
        setDeskTargetHotel(res.hotelNames?.[0] || hotels[0] || '');
      }
    } catch (err: any) {
      setNotice(err?.message || 'Could not load hotel front-desk links.');
    }
  };

  const handleDownloadHotelIdZip = async () => {
    setZipDownloading(true);
    try {
      const bodyPayload: Record<string, string> = {};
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
        throw new Error(j?.error || 'Could not generate Hotel-Ready ID ZIP.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = zipHotelFilter !== 'all' ? `-${zipHotelFilter.replace(/[^a-zA-Z0-9]+/g, '_')}` : '';
      a.download = `${wedding?.subdomainSlug || 'wedding'}-hotel-id-pack${suffix}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Downloaded Hotel-Ready ID Pack ZIP with check-in manifest.');
    } catch (err: any) {
      setNotice(err?.message || 'Could not download Hotel-Ready ID ZIP.');
    } finally {
      setZipDownloading(false);
    }
  };

  const handleSaveHotelDeskLink = async (opts?: { hotelName?: string; rotate?: boolean; clearPin?: boolean }) => {
    const target = (opts?.hotelName || deskTargetHotel || hotels[0] || '').trim();
    if (!target) return;
    setBusy(true);
    try {
      const payload: Record<string, any> = { hotelName: target, enabled: true };
      if (opts?.rotate) payload.rotate = true;
      if (opts?.clearPin) payload.clearPin = true;
      else if (deskPinInput.trim()) payload.pin = deskPinInput.trim();
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      setDeskPinInput('');
      setNotice(`Hotel front-desk link updated for ${target}.`);
      await loadHotelDeskLinks();
    } catch (err: any) {
      setNotice(err?.message || 'Could not update hotel front-desk link.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeHotelDeskLink = async () => {
    if (!revokeDeskTarget) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hotel-desk-links/${encodeURIComponent(revokeDeskTarget.id)}`,
        { method: 'DELETE' }
      );
      setNotice(`Revoked front-desk link for ${revokeDeskTarget.label}.`);
      setRevokeDeskTarget(null);
      await loadHotelDeskLinks();
    } catch (err: any) {
      setNotice(err?.message || 'Could not revoke hotel link.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyHotelDeskUrl = async (link: { _id: string; token?: string }) => {
    if (!link.token) return;
    const hostVal = typeof window !== 'undefined' ? window.location.host : 'weds.localhost';
    const path = buildWeddingHref(hostVal, wedding?.subdomainSlug || '', `hotel?t=${encodeURIComponent(link.token)}`);
    const full = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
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

  const handleAutoSuggestRooms = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/auto-suggest`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      const skippedEarly = Number(res.skippedEarlyArrivalCount || 0);
      const skippedLocal = Number(res.skippedNotNeedingRoomCount || 0);
      setNotice(
        `Auto-suggested ${res.assignedCount || 0} rooms (saved Hidden from Guests).` +
          (skippedEarly > 0 ? ` ${skippedEarly} Early Check-In families kept manual.` : '') +
          (skippedLocal > 0 ? ` ${skippedLocal} Local/Own-Stay families excluded.` : '')
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to run Auto-Suggest Rooms.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishRooms = async (roomIds?: string[]) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/publish`,
        { method: 'POST', body: JSON.stringify(roomIds ? { roomIds } : {}) }
      );
      setNotice(`Published ${res.publishedCount || 0} ${pluralize(res.publishedCount || 0, 'room')} — now Visible to Guests.`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to publish rooms.');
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
        assignedHouseholdId: editAssignedHhId || null,
        visibility: editAssignedHhId ? (editVisibility === 'available' ? 'draft_assigned' : editVisibility) : editVisibility === 'maintenance' ? 'maintenance' : 'available',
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
    (maintenanceOnlyFilter ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  const resetAllRoomFilters = () => {
    setHotelFilter('all');
    setWingFilter('all');
    setUnitTypeFilter('all');
    setHamperFilter('all');
    setElderOnlyFilter(false);
    setEarlyOnlyFilter(false);
    setMaintenanceOnlyFilter(false);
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
          label="Early Check-In Hold (Manual Only)"
          description="Strictly excluded from Auto-Suggest — assigned manually by Planner"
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
            onChange={(e) => setEditAssignedHhId(e.target.value)}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="">Unassigned (Available)</option>
            {households
              .filter((h) => h.rsvpStatus !== 'declined')
              .map((h) => (
                <option key={String(h._id)} value={String(h._id)}>
                  {h.householdName} ({h.members?.length || 1} guests · {h.side}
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
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Room &amp; Guest Visibility</span>
          <SalonSelect
            value={editVisibility}
            onChange={(e) => setEditVisibility(e.target.value as any)}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="available">Available</option>
            <option value="draft_assigned">Hidden from Guests (Draft)</option>
            <option value="published">Visible to Guests</option>
            <option value="checked_in">Checked In (Key Handed Over)</option>
            <option value="maintenance">Maintenance Hold</option>
          </SalonSelect>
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

      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Total Rooms"
          value={metrics.total}
          subtext={`${hotels.length} ${pluralize(hotels.length, 'property', 'properties')}`}
          tone="teal"
          isActive={statusFilter === 'all' && hamperFilter === 'all'}
          bottomVisual={
            <WeddingClickableSegmentBar
              ariaLabel="Filter rooms by occupancy status"
              total={metrics.total}
              segments={[
                {
                  id: 'allocated',
                  label: 'Alloc',
                  count: metrics.allocated,
                  tone: 'teal',
                  isActive: statusFilter === 'allocated' && hamperFilter === 'all',
                  onSelect: () => {
                    setHamperFilter('all');
                    setMaintenanceOnlyFilter(false);
                    setStatusFilter((s) => (s === 'allocated' ? 'all' : 'allocated'));
                  },
                },
                {
                  id: 'available',
                  label: 'Open',
                  count: metrics.available,
                  tone: 'amber',
                  isActive: statusFilter === 'available' && hamperFilter === 'all',
                  onSelect: () => {
                    setHamperFilter('all');
                    setMaintenanceOnlyFilter(false);
                    setStatusFilter((s) => (s === 'available' ? 'all' : 'available'));
                  },
                },
                ...(metrics.maintenance > 0
                  ? [
                      {
                        id: 'maintenance',
                        label: 'Maint',
                        count: metrics.maintenance,
                        tone: 'rose' as const,
                        isActive: statusFilter === 'maintenance' && hamperFilter === 'all',
                        onSelect: () => {
                          setHamperFilter('all');
                          setMaintenanceOnlyFilter(false);
                          setStatusFilter((s) => (s === 'maintenance' ? 'all' : 'maintenance'));
                        },
                      },
                    ]
                  : []),
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Allocated & Keys"
          value={metrics.allocated}
          subtext={`${metrics.draftCount} hidden · ${metrics.available} open`}
          tone="teal"
          isActive={statusFilter === 'allocated' || statusFilter === 'checked_in'}
          microVisual={
            <WeddingOccupancyRing
              pct={clampPct(metrics.allocated, metrics.total)}
              tone="teal"
              sizePx={40}
              label={`${clampPct(metrics.allocated, metrics.total)}% occupied`}
            />
          }
          bottomVisual={
            <WeddingKeysMicroPill
              handedOver={metrics.checkedInCount}
              allocated={metrics.allocated}
              isActive={statusFilter === 'checked_in'}
              onClick={() => {
                setHamperFilter('all');
                setMaintenanceOnlyFilter(false);
                setStatusFilter((s) => (s === 'checked_in' ? 'all' : 'checked_in'));
              }}
            />
          }
        />
        <SalonKpiCard
          label="Welcome Hampers"
          value={`${metrics.hamperDelivered} / ${metrics.hamperTotal}`}
          subtext={
            metrics.unfulfilledHampers > 0
              ? `${metrics.unfulfilledHampers} pending or packed`
              : metrics.hamperTotal > 0
              ? 'All hampers placed or delivered'
              : 'No hampers assigned'
          }
          tone="amber"
          isActive={hamperFilter !== 'all'}
          bottomVisual={
            <WeddingHamperStepStrip
              activeKey={hamperFilter}
              onSelectStep={(stepKey) => {
                setStatusFilter('all');
                setMaintenanceOnlyFilter(false);
                setHamperFilter((prev) => (prev === stepKey ? 'all' : stepKey));
              }}
              steps={[
                { key: 'pending', label: 'Pend', count: metrics.hamperPending, tone: 'amber' },
                { key: 'packed', label: 'Pack', count: metrics.hamperPacked, tone: 'sky' },
                { key: 'placed_in_room', label: 'Room', count: metrics.hamperInRoom, tone: 'teal' },
                { key: 'handed_over', label: 'Done', count: metrics.hamperDelivered, tone: 'emerald' },
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Needs Room Queue"
          value={metrics.needsQueueCount}
          subtext="Confirmed guests requesting a hotel room"
          tone="mint"
          onClick={() => setDrawerMode('needs_queue')}
        />
      </SalonKpiStrip>

      {notice && (
        <div className="rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {swapMode && (
        <div className="rounded-xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-500/30 px-3.5 py-2 text-xs text-teal-950 dark:text-teal-200 flex items-center justify-between gap-2 shrink-0">
          <span>
            <strong>Swap Mode:</strong> Click any 2 rooms to swap their assigned families atomically ({swapSelection.length}/2 selected).
          </span>
          <button
            type="button"
            onClick={() => {
              setSwapMode(false);
              setSwapSelection([]);
            }}
            className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/85 dark:bg-white/10 text-[11px] font-semibold cursor-pointer"
          >
            Cancel Swap
          </button>
        </div>
      )}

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
                    : statusFilter === 'published'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.published
                    : statusFilter === 'draft'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.draft_assigned
                    : statusFilter === 'allocated'
                    ? 'Allocated'
                    : statusFilter === 'available'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.available
                    : statusFilter === 'checked_in'
                    ? CANONICAL_ROOM_VISIBILITY_LABELS.checked_in
                    : statusFilter === 'early'
                    ? 'Early Check-In'
                    : CANONICAL_ROOM_VISIBILITY_LABELS.maintenance
                }
              >
                {(
                  [
                    { value: 'all', label: 'All Rooms' },
                    { value: 'allocated', label: 'Allocated' },
                    { value: 'published', label: CANONICAL_ROOM_VISIBILITY_LABELS.published },
                    { value: 'draft', label: CANONICAL_ROOM_VISIBILITY_LABELS.draft_assigned },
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

              <SalonFilterDisclosureSection title="Hotel / Property" isOpen={hotelOpen} onToggle={() => setHotelOpen((v) => !v)}>
                <SalonSelect
                  value={hotelFilter}
                  onChange={(e) => setHotelFilter(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="all">All Properties ({hotels.length})</option>
                  {hotels.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection title="Wing / Block" isOpen={wingOpen} onToggle={() => setWingOpen((v) => !v)}>
                <SalonSelect
                  value={wingFilter}
                  onChange={(e) => setWingFilter(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="all">All Wings</option>
                  {wings.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection title="Unit Type" isOpen={unitTypeOpen} onToggle={() => setUnitTypeOpen((v) => !v)}>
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

              <SalonFilterDisclosureSection title="Special Flags" isOpen={specialOpen} onToggle={() => setSpecialOpen((v) => !v)}>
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
                  <button
                    type="button"
                    onClick={() => setMaintenanceOnlyFilter((v) => !v)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      maintenanceOnlyFilter
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>Maintenance</span>
                    {maintenanceOnlyFilter && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Welcome Hampers"
                isOpen={hamperOpen}
                onToggle={() => setHamperOpen((v) => !v)}
                summary={
                  hamperFilter === 'all'
                    ? 'All Rooms'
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
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={920}>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={filterController.isToolbarCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount + (sortBy !== 'room' ? 1 : 0)}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search room, hotel, family"
                compact={filterController.isSearchCompact}
                className="flex-1 min-w-0 max-w-[300px]"
              />
              {statusFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-teal-500/12 text-teal-800 dark:text-teal-200 text-xs font-semibold capitalize shrink-0">
                  <span>{statusFilter === 'draft' ? 'Hidden' : statusFilter === 'published' ? 'Visible' : statusFilter === 'allocated' ? 'Allocated' : statusFilter.replace(/_/g, ' ')}</span>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    aria-label="Clear status filter"
                    className="w-4 h-4 rounded-full hover:bg-teal-500/20 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>

            <div className="flex items-center justify-end gap-1.5 min-w-0 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredRooms.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                compact={filterController.isToolbarCompact || filterController.isRightDocked ? true : undefined}
                label="Room actions"
                items={[
                  ...(!isReadOnly && rooms.length > 0
                    ? [
                        {
                          id: 'auto-suggest',
                          label: 'Auto-Suggest Rooms',
                          icon: <Wand2 className="w-3.5 h-3.5" />,
                          onClick: () => void handleAutoSuggestRooms(),
                        },
                        {
                          id: 'publish-all',
                          label: `Publish Hidden (${metrics.draftCount})`,
                          icon: <Unlock className="w-3.5 h-3.5" />,
                          onClick: () => void handlePublishRooms(),
                        },
                        {
                          id: 'swap-mode',
                          label: swapMode ? 'Exit Swap Mode' : 'Swap 2 Rooms',
                          icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
                          onClick: () => {
                            setSwapMode((v) => !v);
                            setSwapSelection([]);
                          },
                        },
                      ]
                    : []),
                  ...(!isReadOnly
                    ? [
                        {
                          id: 'upload-sheet',
                          label: 'Upload Rooming Sheet (.xlsx/.csv)',
                          icon: <Upload className="w-3.5 h-3.5" />,
                          onClick: () => fileInputRef.current?.click(),
                        },
                      ]
                    : []),
                  {
                    id: 'export-rooming',
                    label: 'Export Rooming Sheet (.xlsx)',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: () =>
                      window.open(
                        `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(wedding._id)}/exports/hotel?format=xlsx`,
                        '_blank',
                        'noopener,noreferrer'
                      ),
                  },
                  {
                    id: 'export-hotel-pack',
                    label: 'Export Hotel Check-In Pack (ZIP)',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: () =>
                      window.open(
                        `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(wedding._id)}/exports/hotel-pack`,
                        '_blank',
                        'noopener,noreferrer'
                      ),
                  },
                  {
                    id: 'hotel-id-zip',
                    label: 'Download Hotel-Ready ID ZIP',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: () => {
                      setZipHotelFilter(hotelFilter !== 'all' ? hotelFilter : 'all');
                      setDrawerMode('hotel_id_zip');
                    },
                  },
                  ...(!isReadOnly
                    ? [
                        {
                          id: 'hotel-desk-links',
                          label: 'Hotel Front-Desk Links',
                          icon: <Link2 className="w-3.5 h-3.5" />,
                          onClick: () => {
                            setDrawerMode('hotel_desk_links');
                            void loadHotelDeskLinks();
                          },
                        },
                      ]
                    : []),
                  {
                    id: 'sample-sheet',
                    label: 'Download Sample Sheet',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: handleDownloadSampleSheet,
                  },
                ]}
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
              <SalonToolbarOverflowMenu
                compact={false}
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
                  compact={filterController.isToolbarCompact || filterController.isRightDocked}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerMode('add_range')}
                />
              )}
            </div>
          </SalonToolbarBar>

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
                          {metrics.needsQueueCount} confirmed Outstation/NRI {pluralize(metrics.needsQueueCount, 'family', 'families')} waiting in the Needs Room queue.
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
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full border-collapse text-xs">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-center text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Room & Property"
                                active={sortBy === 'room' || sortBy === 'hotel'}
                                direction={sortBy === 'room' || sortBy === 'hotel' ? sortDir : null}
                                onClick={() => toggleSort('room')}
                              />
                            </th>
                            <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center text-[11px] font-semibold">Assigned Family</th>
                            <th className="py-2.5 px-3 text-center text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Status & Key"
                                active={sortBy === 'status'}
                                direction={sortBy === 'status' ? sortDir : null}
                                onClick={() => toggleSort('status')}
                              />
                            </th>
                            <th className="w-24 py-2.5 px-3 text-center text-[11px] font-semibold">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedRooms.map((r) => {
                            const rid = String(r._id);
                            const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
                            const badge = getRoomStatusDisplay(r);
                            const isSelected = selectedRoomId === rid && drawerMode !== null;
                            const isSwapPicked = swapSelection.includes(rid);
                            return (
                              <tr
                                key={rid}
                                data-salon-selected={isSelected || isSwapPicked ? 'true' : undefined}
                                onClick={() => (swapMode ? void handleSwapClick(rid) : openViewRoom(r))}
                                className={`cursor-pointer ${
                                  isSelected || isSwapPicked ? 'salon-row-selected' : ''
                                }`}
                              >
                                <td className="py-2.5 px-3 align-middle text-left">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-950 dark:text-white tabular-nums">
                                      {formatUnitType(r.unitType)} {r.roomNumber}
                                    </span>
                                    {r.earlyArrivalReserved && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                        Early Check-In
                                      </span>
                                    )}
                                    {r.elderFriendly && (
                                      <span className="px-1.5 py-0.5 rounded bg-teal-500/12 text-teal-800 dark:text-teal-300 text-[10px] font-semibold">
                                        Elder Friendly
                                      </span>
                                    )}
                                    {r.hamperStatus && r.hamperStatus !== 'not_needed' && (
                                      <span className={getWeddingStatusClass(getHamperStatusTone(r.hamperStatus))}>
                                        Hamper: {getHamperStatusLabel(r.hamperStatus)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    {r.hotelName} · {r.wing} · {r.floor}
                                  </div>
                                </td>
                                <td className="hidden @[720px]:table-cell py-2.5 px-3 align-middle text-center">
                                  {hh ? (
                                    <div>
                                      <div className="font-semibold text-slate-900 dark:text-white">{hh.householdName}</div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums capitalize">
                                        {hh.members?.length || 1} {pluralize(hh.members?.length || 1, 'guest')} · {hh.side} side
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 dark:text-zinc-500">Unassigned</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${badge.badgeClass}`}>
                                    {badge.label}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="inline-flex items-center justify-center gap-1.5">
                                    <SalonViewActionButton
                                      isSelected={isSelected}
                                      label={`View Room ${r.roomNumber}`}
                                      tooltip="View Room"
                                      onClick={() => openViewRoom(r)}
                                    />
                                    {!isReadOnly && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteTarget({
                                            id: rid,
                                            label: `${formatUnitType(r.unitType)} ${r.roomNumber}`,
                                            anchorEl: e.currentTarget,
                                          });
                                        }}
                                        aria-label={`Delete Room ${r.roomNumber}`}
                                        data-tahoe-tooltip="Delete Room"
                                        className={getSalonTableIconBtnClass('rose')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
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
                      const badge = getRoomStatusDisplay(r);
                      const isSelected = selectedRoomId === rid && drawerMode !== null;
                      const isSwapPicked = swapSelection.includes(rid);
                      return (
                        <div
                          key={rid}
                          data-salon-selected={isSelected || isSwapPicked ? 'true' : undefined}
                          onClick={() => (swapMode ? void handleSwapClick(rid) : openViewRoom(r))}
                          className={`h-full flex flex-col justify-between salon-tahoe-grid-card rounded-2xl p-3.5 cursor-pointer space-y-2 ${
                            isSelected || isSwapPicked ? 'salon-card-selected' : ''
                          } ${highlightedRoomId === rid ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                                  {formatUnitType(r.unitType)} {r.roomNumber}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {r.hotelName} · {r.wing} · {r.floor}
                                </div>
                              </div>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${badge.badgeClass}`}>
                                {badge.label}
                              </span>
                            </div>
                            <div className="text-xs text-slate-700 dark:text-zinc-200 font-medium">
                              {hh ? `${hh.householdName} (${hh.members?.length || 1} ${pluralize(hh.members?.length || 1, 'guest')})` : 'Available Unit'}
                            </div>
                          </div>
                          <div className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                            <span className="tabular-nums">{r.earlyArrivalReserved ? 'Early Check-In (Manual)' : `Cap ${r.capacity || 2}`}</span>
                            <SalonViewActionButton
                              isSelected={isSelected}
                              label={`View Room ${r.roomNumber}`}
                              tooltip="View Room"
                              onClick={() => openViewRoom(r)}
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
        <SalonSplitInspector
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
                    <SalonInspectorKvRow label="Status" value={badge.label} emphasis />
                    <SalonInspectorKvRow label="Property" value={selectedRoom.hotelName} />
                    <SalonInspectorKvRow label="Wing / Floor" value={`${selectedRoom.wing || 'Main'} · ${selectedRoom.floor || '1'}`} />
                    <SalonInspectorKvRow label="Capacity" value={`${selectedRoom.capacity || 2} ${pluralize(selectedRoom.capacity || 2, 'guest')}`} tabular />
                    <SalonInspectorKvRow label="Family" value={hh ? `${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}` : 'Unassigned'} />
                    {hh && (
                      <SalonInspectorKvRow
                        label="Headcount"
                        tabular
                        value={`${hh.members?.length || 1} ${pluralize(hh.members?.length || 1, 'guest')} · ${hh.side || 'common'} side`}
                      />
                    )}
                    {hh?.primaryPhoneE164 && (
                      <SalonInspectorKvRow label="Phone" value={hh.primaryPhoneE164} tabular />
                    )}
                    {siblingRooms.length > 1 && (
                      <SalonInspectorKvRow label="All Family Rooms" value={siblingRooms.map((s) => s.roomNumber).join(', ')} tabular />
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
                          <span className={getWeddingStatusClass(getHamperStatusTone(selectedRoom.hamperStatus))}>
                            {getHamperStatusLabel(selectedRoom.hamperStatus)}
                          </span>
                        </div>
                        <SalonSelect
                          aria-label="Welcome Hamper Stage"
                          value={
                            (selectedRoom.hamperStatus as HamperStatusValue) ||
                            (selectedRoom.hamperPlaced ? 'placed_in_room' : 'not_needed')
                          }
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
                      {selectedRoom.visibility === 'draft_assigned' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePublishRooms([String(selectedRoom._id)])}
                          className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Make Visible to Guest</span>
                        </button>
                      )}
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
                    Hotel-Ready ID Pack (ZIP)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Auto-renamed masked Guest ID Proofs + check-in manifest CSV (zero phone numbers)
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
                    aria-label="Select hotel for ID pack"
                    value={zipHotelFilter}
                    onChange={(e) => setZipHotelFilter(e.target.value)}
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
                  <input
                    type="text"
                    value={zipTowerFilter}
                    onChange={(e) => setZipTowerFilter(e.target.value)}
                    placeholder="e.g. Royal Wing"
                    className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                  />
                </label>
                <div className="rounded-xl bg-slate-100/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 text-[11px] text-slate-600 dark:text-zinc-300 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Included in ZIP</p>
                  <p>• Watermarked files named <span className="font-mono">Room-101_Family_Guest_IDType.pdf</span></p>
                  <p>• <span className="font-mono">Hotel_CheckIn_Manifest.csv</span> with flights, check-in/out &amp; ID status</p>
                  <p>• Strictly zero WhatsApp notes or unmasked ID digits</p>
                </div>
                <button
                  type="button"
                  disabled={zipDownloading}
                  onClick={() => void handleDownloadHotelIdZip()}
                  className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{zipDownloading ? 'Building ZIP...' : 'Download Hotel-Ready ID ZIP'}</span>
                </button>
              </div>
            </div>
          )}

          {drawerMode === 'hotel_desk_links' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Hotel Front-Desk Links
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Read-only, per-hotel check-in sheets with optional 4-digit PIN &amp; zero phone numbers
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
                    <span>Create / Update Desk Link</span>
                  </button>
                </div>

                {deskLinks.length === 0 ? (
                  <p className="text-center text-slate-500 dark:text-zinc-400 py-4">
                    No hotel front-desk links created yet.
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
                    Confirmed Outstation/NRI families without rooms (Local &amp; Own-Stay auto-excluded)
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
                    const firstOpenRoom = rooms.find(
                      (r) => !r.assignedHouseholdId && r.visibility !== 'maintenance'
                    );
                    return (
                      <div
                        key={String(hh._id)}
                        className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-900 dark:text-white">{hh.householdName}</span>
                            {hh.earlyArrivalRequested && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                Early Check-In
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums capitalize">
                            {hh.members?.length || 1} {pluralize(hh.members?.length || 1, 'guest')} · {hh.side} side · {hh.guestOrigin || 'outstation'}
                          </div>
                        </div>
                        {!isReadOnly && firstOpenRoom && (
                          <button
                            type="button"
                            onClick={() => openEditRoom(firstOpenRoom, String(hh._id))}
                            className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            Assign
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </SalonSplitInspector>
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
        title={`Revoke "${revokeDeskTarget?.label || 'Hotel'}" Desk Link?`}
        description="Immediately stops this hotel front-desk link from viewing rooms or Guest ID Proofs. You can rotate and re-enable it anytime."
        confirmLabel="Revoke Link"
        tone="danger"
        isBusy={busy}
        onConfirm={() => void handleRevokeHotelDeskLink()}
        onCancel={() => setRevokeDeskTarget(null)}
      />
    </div>
  );
}
