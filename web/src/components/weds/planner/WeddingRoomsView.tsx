'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BedDouble,
  Building2,
  Check,
  Download,
  KeyRound,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  MessageCircle,
  PanelLeftClose,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { weddingApiFetch, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import {
  paginateSalonItems,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewModeToggle,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

export interface WeddingRoomsViewProps {
  wedding: any;
  rooms: any[];
  households: any[];
  showKpiWidgets?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
}

type StayUnitType = 'room' | 'villa' | 'cottage' | 'suite' | 'tent';
type RoomPreferredSide = 'any' | 'bride' | 'groom' | 'vip';
type RoomStatusFilter = 'all' | 'published' | 'draft' | 'available' | 'checked_in' | 'early' | 'maintenance';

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
  if (!hh || hh.rsvpStatus === 'declined') return false;
  if (hh.needsRoom === 'yes') return true;
  if (hh.needsRoom === 'own_stay' || hh.needsRoom === 'not_needed') return false;
  return hh.guestOrigin !== 'local';
}

function getRoomStatusDisplay(room: any): { label: string; badgeClass: string } {
  if (room.visibility === 'checked_in' || room.keyHandedOver) {
    return {
      label: 'Key Handed Over',
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (room.visibility === 'published') {
    return {
      label: 'Visible to Guests',
      badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    };
  }
  if (room.visibility === 'draft_assigned') {
    return {
      label: 'Hidden from Guests',
      badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    };
  }
  if (room.visibility === 'maintenance') {
    return {
      label: 'Maintenance',
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    };
  }
  return {
    label: 'Available',
    badgeClass: 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-zinc-300',
  };
}

export function WeddingRoomsView({
  wedding,
  rooms,
  households,
  showKpiWidgets = true,
  isReadOnly = false,
  onRefresh,
}: WeddingRoomsViewProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>('all');
  const [hotelFilter, setHotelFilter] = useState('all');
  const [wingFilter, setWingFilter] = useState('all');
  const [unitTypeFilter, setUnitTypeFilter] = useState<'all' | StayUnitType>('all');
  const [elderOnlyFilter, setElderOnlyFilter] = useState(false);
  const [earlyOnlyFilter, setEarlyOnlyFilter] = useState(false);
  const [maintenanceOnlyFilter, setMaintenanceOnlyFilter] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'table'
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [hotelOpen, setHotelOpen] = useState(true);
  const [wingOpen, setWingOpen] = useState(false);
  const [unitTypeOpen, setUnitTypeOpen] = useState(true);
  const [specialOpen, setSpecialOpen] = useState(false);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Swap mode & Drawer state (strict View vs Edit separation)
  const [swapMode, setSwapMode] = useState(false);
  const [swapSelection, setSwapSelection] = useState<string[]>([]);
  const [drawerMode, setDrawerMode] = useState<'view' | 'edit' | 'add_range' | 'needs_queue' | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string; anchorEl: HTMLElement } | null>(null);

  // Add Room Range / Specific Numbers state
  const [rangeInputType, setRangeInputType] = useState<'range' | 'list'>('range');
  const [addHotelName, setAddHotelName] = useState(() => wedding?.venueName || 'Main Resort');
  const [addWing, setAddWing] = useState('Main Wing');
  const [addFloor, setAddFloor] = useState('1st Floor');
  const [addUnitType, setAddUnitType] = useState<StayUnitType>('room');
  const [addCategory, setAddCategory] = useState<'standard' | 'deluxe' | 'suite'>('deluxe');
  const [addStartRoom, setAddStartRoom] = useState(101);
  const [addEndRoom, setAddEndRoom] = useState(115);
  const [addSpecificList, setAddSpecificList] = useState('');
  const [addCapacity, setAddCapacity] = useState(2);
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
  const [editEarlyReserved, setEditEarlyReserved] = useState(false);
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
    const available = rooms.filter((r) => !r.assignedHouseholdId && r.visibility !== 'maintenance').length;
    const draftCount = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const checkedInCount = rooms.filter((r) => r.visibility === 'checked_in' || r.keyHandedOver).length;
    return {
      total: rooms.length,
      allocated,
      available,
      draftCount,
      checkedInCount,
      needsQueueCount: needsRoomQueue.length,
    };
  }, [rooms, needsRoomQueue]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (hotelFilter !== 'all' && String(r.hotelName || '') !== hotelFilter) return false;
      if (wingFilter !== 'all' && String(r.wing || '') !== wingFilter) return false;
      if (unitTypeFilter !== 'all' && String(r.unitType || 'room') !== unitTypeFilter) return false;
      if (elderOnlyFilter && !r.elderFriendly) return false;
      if (earlyOnlyFilter && !r.earlyArrivalReserved) return false;
      if (maintenanceOnlyFilter && r.visibility !== 'maintenance') return false;
      if (statusFilter === 'published' && r.visibility !== 'published') return false;
      if (statusFilter === 'draft' && r.visibility !== 'draft_assigned') return false;
      if (statusFilter === 'available' && (Boolean(r.assignedHouseholdId) || r.visibility === 'maintenance')) return false;
      if (statusFilter === 'checked_in' && !(r.visibility === 'checked_in' || r.keyHandedOver)) return false;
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
  }, [rooms, search, hotelFilter, wingFilter, unitTypeFilter, elderOnlyFilter, earlyOnlyFilter, maintenanceOnlyFilter, statusFilter, householdById]);

  const filterController = useSalonFilterController(
    'tharo_wedding_rooms_filters_open',
    true,
    drawerMode !== null,
    'wedding-os-workspace'
  );

  const pageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: drawerMode !== null,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 190,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedRooms, safePage } = useMemo(
    () => paginateSalonItems(filteredRooms, currentPage, pageSize),
    [filteredRooms, currentPage, pageSize]
  );

  const openViewRoom = (room: any) => {
    setSelectedRoomId(String(room._id));
    setDrawerMode('view');
  };

  const openEditRoom = (room: any) => {
    setSelectedRoomId(String(room._id));
    setEditHotelName(String(room.hotelName || ''));
    setEditWing(String(room.wing || ''));
    setEditFloor(String(room.floor || ''));
    setEditUnitType((room.unitType as StayUnitType) || 'room');
    setEditCategory(room.roomType || 'deluxe');
    setEditAssignedHhId(room.assignedHouseholdId ? String(room.assignedHouseholdId) : '');
    setEditVisibility(room.visibility || (room.assignedHouseholdId ? 'draft_assigned' : 'available'));
    setEditElderFriendly(Boolean(room.elderFriendly));
    setEditEarlyReserved(Boolean(room.earlyArrivalReserved));
    setEditHostNote(String(room.hostPreferenceNote || ''));
    setDrawerMode('edit');
  };

  const handleDownloadSampleSheet = () => {
    const csv = [
      'hotelName,wing,floor,unitType,roomNumber,roomType,capacity,preferredSide,elderFriendly,earlyArrivalReserved',
      `${wedding?.venueName || 'Grand Heritage Palace'},Lakeview Wing,1st Floor,room,101,deluxe,2,bride,true,false`,
      `${wedding?.venueName || 'Grand Heritage Palace'},Lakeview Wing,1st Floor,room,102,deluxe,2,bride,false,false`,
      `${wedding?.venueName || 'Grand Heritage Palace'},Royal Villas,Poolside,villa,V-01,suite,4,vip,true,true`,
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
      setNotice(`Published ${res.publishedCount || 0} room(s) — now Visible to Guests.`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to publish rooms.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPatchRoom = async (room: any, patch: Record<string, any>, successMsg: string) => {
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
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update room.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    await handleQuickPatchRoom(
      selectedRoom,
      {
        hotelName: editHotelName.trim(),
        wing: editWing.trim(),
        floor: editFloor.trim(),
        unitType: editUnitType,
        roomType: editUnitType === 'suite' || editUnitType === 'villa' ? 'suite' : editCategory,
        assignedHouseholdId: editAssignedHhId || null,
        visibility: editAssignedHhId ? (editVisibility === 'available' ? 'draft_assigned' : editVisibility) : editVisibility === 'maintenance' ? 'maintenance' : 'available',
        elderFriendly: editElderFriendly,
        earlyArrivalReserved: editEarlyReserved,
        hostPreferenceNote: editHostNote,
      },
      `Saved Room ${selectedRoom.roomNumber}.`
    );
    setDrawerMode('view');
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
    (elderOnlyFilter ? 1 : 0) +
    (earlyOnlyFilter ? 1 : 0) +
    (maintenanceOnlyFilter ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  const resetAllRoomFilters = () => {
    setHotelFilter('all');
    setWingFilter('all');
    setUnitTypeFilter('all');
    setElderOnlyFilter(false);
    setEarlyOnlyFilter(false);
    setMaintenanceOnlyFilter(false);
    setStatusFilter('all');
    setSearch('');
  };

  const addRangeBlocks: SalonPagedFormBlock[] = [
    {
      id: 'room-range-basics',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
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
          {rangeInputType === 'range' ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Start Room #</span>
                <input
                  type="number"
                  min={1}
                  value={addStartRoom}
                  onChange={(e) => setAddStartRoom(Number(e.target.value) || 101)}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">End Room #</span>
                <input
                  type="number"
                  min={addStartRoom}
                  value={addEndRoom}
                  onChange={(e) => setAddEndRoom(Number(e.target.value) || addStartRoom)}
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
          )}
        </div>
      ),
    },
    {
      id: 'room-range-flags',
      pageGroup: 1,
      strictPageBreak: true,
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Unit Type</span>
              <SalonSelect
                value={addUnitType}
                onChange={(e) => setAddUnitType(e.target.value as StayUnitType)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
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
                value={addCapacity}
                onChange={(e) => setAddCapacity(Math.max(1, Number(e.target.value) || 2))}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>
          {addUnitType === 'room' && (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Room Tier</span>
              <SalonSelect
                value={addCategory}
                onChange={(e) => setAddCategory(e.target.value as 'standard' | 'deluxe' | 'suite')}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="standard">Standard</option>
                <option value="deluxe">Deluxe</option>
              </SalonSelect>
            </label>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Preferred Family Side</span>
            <SalonSelect
              value={addPreferredSide}
              onChange={(e) => setAddPreferredSide(e.target.value as RoomPreferredSide)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              <option value="any">Any Family Side</option>
              <option value="bride">Bride Side</option>
              <option value="groom">Groom Side</option>
              <option value="vip">VIP / Elders</option>
            </SalonSelect>
          </label>
          <WeddingTahoeToggle
            compact
            checked={addElderFriendly}
            onChange={setAddElderFriendly}
            label="Elder / Lift-Adjacent Friendly"
            description="Prioritized for households with senior or mobility flags"
          />
          <WeddingTahoeToggle
            compact
            checked={addEarlyManual}
            onChange={setAddEarlyManual}
            label="Early Check-In Hold (Manual Only)"
            description="Strictly excluded from Auto-Suggest — assigned manually by Planner"
          />
        </div>
      ),
    },
  ];

  const editRoomBlocks: SalonPagedFormBlock[] = [
    {
      id: 'edit-room-assign',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Assigned Household</span>
            <SalonSelect
              value={editAssignedHhId}
              onChange={(e) => setEditAssignedHhId(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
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
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Room &amp; Guest Visibility</span>
            <SalonSelect
              value={editVisibility}
              onChange={(e) => setEditVisibility(e.target.value as any)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              <option value="available">Available</option>
              <option value="draft_assigned">Hidden from Guests (Draft)</option>
              <option value="published">Visible to Guests</option>
              <option value="checked_in">Checked In (Key Handed Over)</option>
              <option value="maintenance">Maintenance Hold</option>
            </SalonSelect>
          </label>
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
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="room">Room</option>
                <option value="suite">Suite</option>
                <option value="villa">Villa</option>
                <option value="cottage">Cottage</option>
                <option value="tent">Tent</option>
              </SalonSelect>
            </label>
          </div>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <WeddingTahoeToggle compact checked={editElderFriendly} onChange={setEditElderFriendly} label="Elder Friendly" />
            <WeddingTahoeToggle compact checked={editEarlyReserved} onChange={setEditEarlyReserved} label="Early Check-In" />
          </div>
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
          subtext={hotels.length === 1 ? '1 property' : `${hotels.length} properties`}
          tone="teal"
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { label: 'Allocated', pct: metrics.total > 0 ? Math.round((metrics.allocated / metrics.total) * 100) : 0, tone: 'teal' },
                { label: 'Available', pct: metrics.total > 0 ? Math.round((metrics.available / metrics.total) * 100) : 0, tone: 'amber' },
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Allocated"
          value={metrics.allocated}
          subtext={`${metrics.checkedInCount} keys handed over · ${metrics.draftCount} hidden`}
          tone="blue"
          microVisual={
            <MicroGradientRing
              pct={metrics.total > 0 ? Math.round((metrics.allocated / metrics.total) * 100) : 0}
              tone="blue"
              sizePx={36}
            />
          }
        />
        <SalonKpiCard
          label="Available"
          value={metrics.available}
          subtext="Open units ready to assign"
          tone="amber"
        />
        <SalonKpiCard
          label="Needs Room Queue"
          value={metrics.needsQueueCount}
          subtext="Outstation/NRI confirmed (excludes Local & Own Stay)"
          tone="purple"
          onClick={() => setDrawerMode('needs_queue')}
        />
      </SalonKpiStrip>

      {notice && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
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
            className="h-7 px-2.5 rounded-lg bg-white/85 dark:bg-white/10 text-[11px] font-semibold cursor-pointer"
          >
            Cancel Swap
          </button>
        </div>
      )}

      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Filters</span>
              <div className="flex items-center gap-1.5">
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllRoomFilters}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode === 'docked' && (
                  <button
                    type="button"
                    onClick={filterController.toggleFilters}
                    aria-label="Hide room filters"
                    data-tahoe-tooltip="Hide Filters"
                    className="w-7 h-7 rounded-lg text-slate-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                )}
                {filterController.mode === 'mobile' && (
                  <button
                    type="button"
                    onClick={filterController.closeOverlay}
                    aria-label="Close room filters"
                    className="w-7 h-7 rounded-lg text-slate-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <SalonFilterDisclosureSection title="Hotel / Property" isOpen={hotelOpen} onToggle={() => setHotelOpen((v) => !v)}>
              <SalonSelect
                value={hotelFilter}
                onChange={(e) => setHotelFilter(e.target.value)}
                className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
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
                className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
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
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    unitTypeFilter === opt.value
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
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
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    elderOnlyFilter
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Elder / Lift Friendly</span>
                  {elderOnlyFilter && <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setEarlyOnlyFilter((v) => !v)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    earlyOnlyFilter
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Early Check-In Hold</span>
                  {earlyOnlyFilter && <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMaintenanceOnlyFilter((v) => !v)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    maintenanceOnlyFilter
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Maintenance</span>
                  {maintenanceOnlyFilter && <Check className="w-3.5 h-3.5" />}
                </button>
              </div>
            </SalonFilterDisclosureSection>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="@container flex-1 min-w-0 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={920}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-rooms-status-pills"
                ariaLabel="Filter rooms"
                equalWidth={false}
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as RoomStatusFilter)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'published', label: 'Visible' },
                  { value: 'draft', label: 'Hidden' },
                  { value: 'checked_in', label: 'Keys Out' },
                  { value: 'available', label: 'Open' },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search room, hotel, family"
                compact={filterController.isSearchCompact}
              />
              <SalonListPagination
                totalItems={filteredRooms.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                compact={filterController.isToolbarCompact}
              />
              {!filterController.isToolbarCompact && (
                <SalonViewModeToggle
                  layoutId="wedding-rooms-view"
                  value={viewMode}
                  includeAtlas={false}
                  onChange={(next) => setViewMode(next === 'table' ? 'table' : 'grid')}
                />
              )}
              <SalonToolbarOverflowMenu
                compact
                label="Room actions"
                viewToggle={
                  filterController.isToolbarCompact
                    ? {
                        value: viewMode,
                        layoutId: 'wedding-rooms-view-compact',
                        ariaLabel: 'Switch rooms layout',
                        onChange: (next) => setViewMode(next === 'table' ? 'table' : 'grid'),
                        options: [
                          { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5" /> },
                          { value: 'grid', label: 'Tile View', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                        ],
                      }
                    : undefined
                }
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
                  {
                    id: 'upload-sheet',
                    label: 'Upload Rooming Sheet (.xlsx/.csv)',
                    icon: <Upload className="w-3.5 h-3.5" />,
                    onClick: () => fileInputRef.current?.click(),
                  },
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
                    id: 'sample-sheet',
                    label: 'Download Sample Sheet',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: handleDownloadSampleSheet,
                  },
                ]}
              />
              {!isReadOnly && drawerMode !== 'add_range' && (
                <SalonToolbarPrimaryButton
                  label="Add Rooms"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerMode('add_range')}
                />
              )}
            </div>
          </SalonToolbarBar>

          {/* Contextual Zero-State Onboarding Card when 0 rooms exist */}
          {rooms.length === 0 ? (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none flex items-center justify-center p-4">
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
                        {metrics.needsQueueCount} confirmed Outstation/NRI families are already waiting in the Needs Room queue.
                      </strong>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawerMode('add_range')}
                    className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
              </div>
            </div>
          ) : viewMode === 'table' ? (
            <div ref={listContainerRef} className="@container flex-1 min-h-0 overflow-x-auto lg:overflow-auto salon-tahoe-table-shell scrollbar-none">
              <table data-tahoe-grid-table="true" className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 text-left text-[11px] font-semibold">Room &amp; Property</th>
                    <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center text-[11px] font-semibold">Assigned Family</th>
                    <th className="py-2.5 px-3 text-center text-[11px] font-semibold">Status &amp; Key</th>
                    <th className="w-24 py-2.5 px-3 text-center text-[11px] font-semibold">Action</th>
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
                        onClick={() => (swapMode ? void handleSwapClick(rid) : openViewRoom(r))}
                        className={`cursor-pointer transition ${
                          isSwapPicked
                            ? 'bg-teal-100/70 dark:bg-teal-500/20'
                            : isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-500/10'
                            : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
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
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                                Elder Friendly
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {r.hotelName} · {r.wing} · {r.floor}
                          </div>
                          <div className="@[720px]:hidden text-[11px] text-slate-600 dark:text-zinc-300 mt-0.5">
                            {hh ? `Family: ${hh.householdName}` : 'Unassigned'}
                          </div>
                        </td>
                        <td className="hidden @[720px]:table-cell py-2.5 px-3 align-middle text-center">
                          {hh ? (
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{hh.householdName}</div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums capitalize">
                                {hh.members?.length || 1} guests · {hh.side} side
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
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openViewRoom(r);
                              }}
                              aria-label={`View Room ${r.roomNumber}`}
                              data-tahoe-tooltip="View Room"
                              className="w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1e28] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                            </button>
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
                                className="w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1e28] hover:bg-rose-50 dark:hover:bg-rose-500/15 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedRooms.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-12 px-4 text-center">
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                            No rooms match the current filters
                          </p>
                          <button
                            type="button"
                            onClick={resetAllRoomFilters}
                            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div ref={listContainerRef} className="@container flex-1 min-h-0 lg:overflow-y-auto scrollbar-none pb-24 lg:pb-2">
              {pagedRooms.length === 0 ? (
                <div className="salon-tahoe-grid-card rounded-2xl p-8 max-w-md mx-auto my-8 text-center space-y-3">
                  <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-zinc-300 inline-flex items-center justify-center mx-auto">
                    <BedDouble className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      No rooms match the active filters
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Try switching status tabs or clearing filters to view all {rooms.length} room{rooms.length === 1 ? '' : 's'}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetAllRoomFilters}
                    className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3">
                {pagedRooms.map((r) => {
                  const rid = String(r._id);
                  const hh = r.assignedHouseholdId ? householdById.get(String(r.assignedHouseholdId)) : null;
                  const badge = getRoomStatusDisplay(r);
                  return (
                    <div
                      key={rid}
                      onClick={() => (swapMode ? void handleSwapClick(rid) : openViewRoom(r))}
                      className={`h-full flex flex-col justify-between salon-tahoe-grid-card rounded-2xl p-3.5 cursor-pointer space-y-2 ${
                        swapSelection.includes(rid) ? 'ring-2 ring-teal-600' : ''
                      }`}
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
                          {hh ? `${hh.householdName} (${hh.members?.length || 1} guests)` : 'Available Unit'}
                        </div>
                      </div>
                      <div className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                        <span>{r.earlyArrivalReserved ? 'Early Check-In (Manual)' : `Cap ${r.capacity || 2}`}</span>
                        <span className="font-semibold text-teal-700 dark:text-teal-300">View →</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}
        </div>

        {/* Right Split Inspector: View Room / Edit Room / Add Range / Needs Room Queue */}
        <SalonSplitInspector
          isOpen={drawerMode !== null}
          panelKey={`${drawerMode}-${selectedRoomId || 'none'}`}
          onClose={() => setDrawerMode(null)}
          surface="slate"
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
                <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                      {formatUnitType(selectedRoom.unitType)} {selectedRoom.roomNumber}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {selectedRoom.hotelName} · {selectedRoom.wing} · {selectedRoom.floor}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerMode(null)}
                    aria-label="Close room view"
                    className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-3 text-xs">
                  <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase text-slate-400">Assigned Family</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${badge.badgeClass}`}>
                        {badge.label}
                      </span>
                    </div>
                    {hh ? (
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {hh.salutation} {hh.householdName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {hh.primaryPhoneE164} · {hh.members?.length || 1} guests · {hh.side} side
                        </div>
                        {siblingRooms.length > 1 && (
                          <div className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                            All rooms for this family: {siblingRooms.map((s) => s.roomNumber).join(', ')}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-slate-500 dark:text-zinc-400">Unassigned room — tap Edit to assign a family.</p>
                    )}
                  </div>

                  {!isReadOnly && hh && (
                    <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <span className="text-[10.5px] font-semibold uppercase text-slate-400 block">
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
                      <WeddingTahoeToggle
                        compact
                        checked={Boolean(selectedRoom.hamperPlaced)}
                        onChange={(checked) =>
                          void handleQuickPatchRoom(
                            selectedRoom,
                            { hamperPlaced: checked },
                            checked ? 'Welcome Hamper marked placed' : 'Cleared Welcome Hamper tick'
                          )
                        }
                        label="Welcome Hamper Placed"
                      />
                      {selectedRoom.visibility === 'draft_assigned' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePublishRooms([String(selectedRoom._id)])}
                          className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Make Visible to Guest</span>
                        </button>
                      )}
                      {hh.primaryPhoneE164 && (
                        <a
                          href={`https://wa.me/${String(hh.primaryPhoneE164).replace(/\D/g, '')}?text=${encodeURIComponent(waText)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full h-8 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Share Room Card on WhatsApp</span>
                        </a>
                      )}
                    </div>
                  )}

                  {selectedRoom.hostPreferenceNote && (
                    <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3">
                      <span className="text-[10.5px] font-semibold uppercase text-slate-400 block mb-1">Host / Desk Note</span>
                      <p className="text-slate-700 dark:text-zinc-300">{selectedRoom.hostPreferenceNote}</p>
                    </div>
                  )}
                </div>

                {!isReadOnly && (
                  <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) =>
                        setDeleteTarget({
                          id: String(selectedRoom._id),
                          label: `${formatUnitType(selectedRoom.unitType)} ${selectedRoom.roomNumber}`,
                          anchorEl: e.currentTarget,
                        })
                      }
                      className="h-8 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditRoom(selectedRoom)}
                      className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                <button type="button" onClick={() => setDrawerMode('view')} className="w-7 h-7 rounded-lg hover:bg-slate-900/5 inline-flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <SalonPagedForm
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
                <button type="button" onClick={() => setDrawerMode(null)} className="w-7 h-7 rounded-lg hover:bg-slate-900/5 inline-flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <SalonPagedForm
                resetKey={`add-range-${rangeInputType}`}
                blocks={addRangeBlocks}
                onSubmit={handleAddRoomRange}
                onCancel={() => setDrawerMode(null)}
                submitLabel="Create Rooms"
                isSubmitting={busy}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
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
                <button type="button" onClick={() => setDrawerMode(null)} className="w-7 h-7 rounded-lg hover:bg-slate-900/5 inline-flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-2 text-xs">
                {needsRoomQueue.length === 0 ? (
                  <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] p-4 text-center text-slate-500">
                    Every family needing a hotel room has been allocated!
                  </div>
                ) : (
                  needsRoomQueue.map((hh) => (
                    <div
                      key={String(hh._id)}
                      className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">{hh.householdName}</span>
                        {hh.earlyArrivalRequested && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            Early Check-In (Manual)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums capitalize">
                        {hh.members?.length || 1} guests · {hh.side} side · {hh.guestOrigin || 'outstation'}
                      </div>
                    </div>
                  ))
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
    </div>
  );
}
