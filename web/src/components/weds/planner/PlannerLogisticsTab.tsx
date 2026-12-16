'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BedDouble,
  Building2,
  Car,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  KeyRound,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  PanelLeftClose,
  Plus,
  ShieldCheck,
  Unlock,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { weddingApiFetch, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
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
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingTahoeToggle,
} from './WeddingFormControls';

interface PlannerLogisticsTabProps {
  mode: 'rooms' | 'pickups';
  wedding: any;
  host: string;
  rooms: any[];
  households: any[];
  batches: any[];
  crewPasses: any[];
  showKpiWidgets?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
}

type StayUnitType = 'room' | 'villa' | 'cottage' | 'suite' | 'tent';
type RoomPreferredSide = 'any' | 'bride' | 'groom' | 'vip';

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

export function PlannerLogisticsTab({
  mode,
  wedding,
  host,
  rooms,
  households,
  batches,
  crewPasses,
  showKpiWidgets = true,
  isReadOnly = false,
  onRefresh,
}: PlannerLogisticsTabProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Rooms state
  const [swapMode, setSwapMode] = useState(false);
  const [swapSelection, setSwapSelection] = useState<string[]>([]);
  const [roomDrawer, setRoomDrawer] = useState<'add_block' | 'edit_room' | null>(null);
  const [editingRoom, setEditingRoom] = useState<any | null>(null);
  const [roomSearch, setRoomSearch] = useState('');
  const [roomStatusFilter, setRoomStatusFilter] = useState<'all' | 'draft' | 'published' | 'open' | 'early'>('all');
  const [roomHotelFilter, setRoomHotelFilter] = useState<string>('all');
  const [roomWingFilter, setRoomWingFilter] = useState<string>('all');
  const [roomUnitFilter, setRoomUnitFilter] = useState<'all' | StayUnitType>('all');
  const [roomViewMode, setRoomViewMode] = useState<'table' | 'grid'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'table'
  );
  const [roomPage, setRoomPage] = useState(1);
  const [roomStatusOpen, setRoomStatusOpen] = useState(true);
  const [roomHotelOpen, setRoomHotelOpen] = useState(true);
  const [roomWingOpen, setRoomWingOpen] = useState(false);
  const [roomUnitOpen, setRoomUnitOpen] = useState(false);
  const roomListRef = useRef<HTMLDivElement | null>(null);

  // Add Room Block / CSV form state
  const [addMode, setAddMode] = useState<'range' | 'mixed' | 'csv'>('range');
  const [hotelName, setHotelName] = useState(() => wedding?.venueName || 'Grand Palace Resort');
  const [roomWing, setRoomWing] = useState('Lakeview Wing');
  const [roomFloor, setRoomFloor] = useState('1st Floor');
  const [roomUnitType, setRoomUnitType] = useState<StayUnitType>('room');
  const [roomType, setRoomType] = useState<'standard' | 'deluxe' | 'suite'>('deluxe');
  const [startRoomNum, setStartRoomNum] = useState(101);
  const [roomCount, setRoomCount] = useState(6);
  const [mixedRoomsText, setMixedRoomsText] = useState('');
  const [csvRoomsText, setCsvRoomsText] = useState('');
  const [roomPreferredSide, setRoomPreferredSide] = useState<RoomPreferredSide>('any');
  const [roomElderFriendly, setRoomElderFriendly] = useState(false);
  const [roomEarlyManual, setRoomEarlyManual] = useState(false);

  // Edit single room form state
  const [editHotelName, setEditHotelName] = useState('');
  const [editWing, setEditWing] = useState('');
  const [editFloor, setEditFloor] = useState('');
  const [editUnitType, setEditUnitType] = useState<StayUnitType>('room');
  const [editRoomType, setEditRoomType] = useState<'standard' | 'deluxe' | 'suite'>('deluxe');
  const [editPreferredSide, setEditPreferredSide] = useState<RoomPreferredSide>('any');
  const [editAssignedHhId, setEditAssignedHhId] = useState('');
  const [editPublished, setEditPublished] = useState(false);
  const [editElderFriendly, setEditElderFriendly] = useState(false);
  const [editEarlyReserved, setEditEarlyReserved] = useState(false);
  const [editLateReserved, setEditLateReserved] = useState(false);
  const [editHostNote, setEditHostNote] = useState('');

  // Pickups & Crew 3-Tab state (`arrivals | departures | crew`)
  const [logisticsTab, setLogisticsTab] = useState<'arrivals' | 'departures' | 'crew'>('arrivals');
  const [pickupSearch, setPickupSearch] = useState('');
  const [isIssueCrewOpen, setIsIssueCrewOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<any | null>(null);
  const [batchDriverName, setBatchDriverName] = useState('');
  const [batchDriverPhone, setBatchDriverPhone] = useState('');
  const [batchVehicleLabel, setBatchVehicleLabel] = useState('');
  const [batchPickupGate, setBatchPickupGate] = useState('');
  const [batchStatus, setBatchStatus] = useState('scheduled');

  // Crew pass generator state (including hotel/batch scoping matching Trimmed Phase 1.5 guard)
  const [crewRole, setCrewRole] = useState<'airport_desk' | 'hotel_desk' | 'bts_uploader' | 'family_helper'>('airport_desk');
  const [crewLabel, setCrewLabel] = useState('Airport Runner Desk');
  const [crewPin, setCrewPin] = useState('1234');
  const [crewPhone, setCrewPhone] = useState('');
  const [crewAssignedHotels, setCrewAssignedHotels] = useState<string[]>([]);
  const [crewAssignedBatchIds, setCrewAssignedBatchIds] = useState<string[]>([]);
  const [lastIssuedPass, setLastIssuedPass] = useState<{ passToken: string; pin: string; label: string } | null>(null);
  const [resetPinResult, setResetPinResult] = useState<{ passId: string; pin: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  useEffect(() => {
    const applySearchSelection = (detail?: { type?: string; id?: string; query?: string }) => {
      if (!detail || detail.type !== 'room') return;
      if (detail.query) setRoomSearch(detail.query);
    };
    const handler = (e: Event) => applySearchSelection((e as CustomEvent<any>).detail);
    try {
      const pendingRaw = window.sessionStorage.getItem('tharo_wedding_search_target');
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed?.type === 'room') {
          applySearchSelection(parsed);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, []);

  const roomFilterController = useSalonFilterController(
    'tharo_wedding_rooms_filters_open',
    true,
    roomDrawer !== null,
    'wedding-os-workspace'
  );

  const hhMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const h of households) m.set(String(h._id), h);
    return m;
  }, [households]);

  const uniqueHotels = useMemo(
    () =>
      Array.from(new Set(rooms.map((r) => String(r.hotelName || 'Main Property').trim()).filter(Boolean))).sort(),
    [rooms]
  );

  const uniqueWings = useMemo(
    () => Array.from(new Set(rooms.map((r) => String(r.wing || 'Main Wing').trim()).filter(Boolean))).sort(),
    [rooms]
  );

  const venueTimezone: string = wedding?.venueTimezone || 'Asia/Kolkata';
  const hotelCheckInHour: number =
    typeof wedding?.rsvpConfig?.hotelCheckInHour === 'number' ? wedding.rsvpConfig.hotelCheckInHour : 14;

  const arrivalMetaByHouseholdId = useMemo(() => {
    const out = new Map<string, { earliestMs: number; arrivalLabel: string; isEarlyArrival: boolean }>();
    const hourFmt = (() => {
      try {
        return new Intl.DateTimeFormat('en-US', { timeZone: venueTimezone, hour: 'numeric', hourCycle: 'h23' });
      } catch {
        return new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23' });
      }
    })();
    const displayFmt = (() => {
      try {
        return new Intl.DateTimeFormat('en-IN', {
          timeZone: venueTimezone,
          day: '2-digit',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
      } catch {
        return new Intl.DateTimeFormat('en-IN', {
          day: '2-digit',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
      }
    })();

    for (const hh of households) {
      let earliest: Date | null = null;
      for (const m of hh.members || []) {
        for (const leg of m.travelLegs || []) {
          if (leg.direction === 'arrival' && leg.arrivalTime) {
            const dt = new Date(leg.arrivalTime);
            if (!Number.isNaN(dt.getTime()) && (!earliest || dt.getTime() < earliest.getTime())) {
              earliest = dt;
            }
          }
        }
      }
      if (earliest) {
        const localHour = Number(hourFmt.format(earliest));
        const localMinute = earliest.getMinutes();
        const checkInTotalMins =
          hotelCheckInHour * 60 + Number(wedding?.rsvpConfig?.hotelCheckInMinute ?? 0);
        const arrivalTotalMins =
          (Number.isFinite(localHour) ? localHour : 14) * 60 + (Number.isFinite(localMinute) ? localMinute : 0);
        out.set(String(hh._id), {
          earliestMs: earliest.getTime(),
          arrivalLabel: displayFmt.format(earliest),
          isEarlyArrival: arrivalTotalMins < checkInTotalMins || Boolean(hh.earlyArrivalRequested),
        });
      } else if (hh.earlyArrivalRequested) {
        out.set(String(hh._id), {
          earliestMs: 0,
          arrivalLabel: 'Early Requested',
          isEarlyArrival: true,
        });
      }
    }
    return out;
  }, [households, venueTimezone, hotelCheckInHour, wedding?.rsvpConfig?.hotelCheckInMinute]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (roomStatusFilter === 'draft' && r.visibility !== 'draft_assigned') return false;
      if (roomStatusFilter === 'published' && r.visibility !== 'published' && r.visibility !== 'checked_in') {
        return false;
      }
      if (roomStatusFilter === 'open' && Boolean(r.assignedHouseholdId)) return false;
      if (roomStatusFilter === 'early' && !r.earlyArrivalReserved) return false;
      if (roomHotelFilter !== 'all' && String(r.hotelName || '') !== roomHotelFilter) return false;
      if (roomWingFilter !== 'all' && String(r.wing || '') !== roomWingFilter) return false;
      if (roomUnitFilter !== 'all' && String(r.unitType || 'room').toLowerCase() !== roomUnitFilter) return false;
      if (!q) return true;
      const hh = r.assignedHouseholdId ? hhMap.get(String(r.assignedHouseholdId)) : null;
      return (
        String(r.roomNumber || '').toLowerCase().includes(q) ||
        String(r.hotelName || '').toLowerCase().includes(q) ||
        String(r.wing || '').toLowerCase().includes(q) ||
        String(r.floor || '').toLowerCase().includes(q) ||
        String(hh?.householdName || '').toLowerCase().includes(q)
      );
    });
  }, [rooms, roomSearch, roomStatusFilter, roomHotelFilter, roomWingFilter, roomUnitFilter, hhMap]);

  useEffect(() => {
    setRoomPage(1);
  }, [roomSearch, roomStatusFilter, roomHotelFilter, roomWingFilter, roomUnitFilter]);

  const roomPageSize = useSalonDynamicPageSize({
    viewMode: roomViewMode,
    isFilterRailDocked: roomFilterController.isInlineDocked,
    isRightInspectorOpen: roomDrawer !== null,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 48,
    gridCardHeight: 155,
    maxGridCols: 4,
    containerRef: roomListRef,
  });

  const { pagedItems: pagedRooms, safePage: safeRoomPage } = useMemo(
    () => paginateSalonItems(filteredRooms, roomPage, roomPageSize),
    [filteredRooms, roomPage, roomPageSize]
  );

  // Group paged rooms by Property -> Wing/Floor for clean Floor-Plan Grid & Table headers
  const groupedGridRooms = useMemo(() => {
    const groups = new Map<string, { hotel: string; wing: string; items: any[] }>();
    for (const r of pagedRooms) {
      const hotel = String(r.hotelName || 'Main Property').trim();
      const wing = String(r.wing || 'Main Wing').trim();
      const key = `${hotel}|||${wing}`;
      if (!groups.has(key)) groups.set(key, { hotel, wing, items: [] });
      groups.get(key)!.items.push(r);
    }
    return Array.from(groups.values());
  }, [pagedRooms]);

  const roomActiveFiltersCount =
    (roomStatusFilter !== 'all' ? 1 : 0) +
    (roomHotelFilter !== 'all' ? 1 : 0) +
    (roomWingFilter !== 'all' ? 1 : 0) +
    (roomUnitFilter !== 'all' ? 1 : 0);

  const openEditRoom = (room: any) => {
    setEditingRoom(room);
    setEditHotelName(room.hotelName || wedding?.venueName || '');
    setEditWing(room.wing || 'Main Wing');
    setEditFloor(String(room.floor ?? '1'));
    setEditUnitType((String(room.unitType || 'room').toLowerCase() as StayUnitType) || 'room');
    setEditRoomType(room.roomType || 'deluxe');
    setEditPreferredSide((room.preferredSide as RoomPreferredSide) || 'any');
    setEditAssignedHhId(room.assignedHouseholdId ? String(room.assignedHouseholdId) : '');
    setEditPublished(room.visibility === 'published' || room.visibility === 'checked_in');
    setEditElderFriendly(Boolean(room.elderFriendly || room.isAccessible));
    setEditEarlyReserved(Boolean(room.earlyArrivalReserved));
    setEditLateReserved(Boolean(room.lateCheckoutReserved));
    setEditHostNote(room.hostPreferenceNote || '');
    setRoomDrawer('edit_room');
  };

  const handleBulkRooms = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (addMode === 'csv') {
        if (!csvRoomsText.trim()) {
          setNotice('Paste CSV room rows first (Room, Hotel, Wing, Floor, Unit Type).');
          return;
        }
        const out = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/import-csv`, {
          method: 'POST',
          body: JSON.stringify({
            csvText: csvRoomsText.trim(),
            defaultHotelName: hotelName.trim() || wedding?.venueName || 'Main Resort',
          }),
        });
        setNotice(`Imported ${out.createdCount ?? 0} stay units from CSV.`);
        setCsvRoomsText('');
      } else {
        const blockSpec: Record<string, any> = {
          hotelName: hotelName.trim() || wedding?.venueName || 'Main Resort',
          wing: roomWing.trim() || 'Main Wing',
          floor: roomFloor.trim() || '1st Floor',
          unitType: roomUnitType,
          roomType,
          capacity: roomType === 'suite' || roomUnitType === 'villa' ? 4 : 3,
          preferredSide: roomPreferredSide,
          elderFriendly: roomElderFriendly,
          isAccessible: roomElderFriendly,
          earlyArrivalReserved: roomEarlyManual,
        };
        if (addMode === 'mixed') {
          blockSpec.roomListText = mixedRoomsText.trim();
        } else {
          blockSpec.startNumber = Number(startRoomNum) || 101;
          blockSpec.count = Math.max(1, Math.min(60, Number(roomCount) || 5));
        }
        const out = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/bulk`, {
          method: 'POST',
          body: JSON.stringify({ blocks: [blockSpec] }),
        });
        setNotice(
          `Added ${out.createdCount ?? roomCount} ${formatUnitType(roomUnitType).toLowerCase()}(s) in ${hotelName.trim()}`
        );
        setMixedRoomsText('');
      }
      setRoomDrawer(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to add room inventory');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom?._id) return;
    setBusy(true);
    setNotice(null);
    try {
      const nextVis = !editAssignedHhId
        ? 'available'
        : editPublished
        ? editingRoom.visibility === 'checked_in'
          ? 'checked_in'
          : 'published'
        : 'draft_assigned';
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/${encodeURIComponent(editingRoom._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            hotelName: editHotelName.trim(),
            wing: editWing.trim(),
            floor: editFloor.trim(),
            unitType: editUnitType,
            roomType: editRoomType,
            preferredSide: editPreferredSide,
            assignedHouseholdId: editAssignedHhId || null,
            visibility: nextVis,
            elderFriendly: editElderFriendly,
            isAccessible: editElderFriendly,
            earlyArrivalReserved: editEarlyReserved,
            lateCheckoutReserved: editLateReserved,
            hostPreferenceNote: editHostNote.trim(),
          }),
        }
      );
      setNotice(`Updated ${formatUnitType(editUnitType)} #${editingRoom.roomNumber}`);
      setRoomDrawer(null);
      setEditingRoom(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update stay unit');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoSuggest = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/auto-suggest`,
        { method: 'POST' }
      );
      setNotice(
        `Auto-assigned ${out.assignedCount ?? 0} families to draft rooms. Early-arrival rooms stayed manual-only.`
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Auto-assign failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishRooms = async (roomIds?: string[]) => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/publish`,
        { method: 'POST', body: JSON.stringify(roomIds ? { roomIds } : {}) }
      );
      setNotice(`Published ${out.publishedCount ?? 0} stay units — Reveal Lock lifted for assigned guests`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Room publish failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSingleRoomLock = async (room: any) => {
    if (!room.assignedHouseholdId) return;
    const isCurrentlyLive = room.visibility === 'published' || room.visibility === 'checked_in';
    setBusy(true);
    setNotice(null);
    try {
      if (isCurrentlyLive) {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/${encodeURIComponent(room._id)}`,
          { method: 'PATCH', body: JSON.stringify({ visibility: 'draft_assigned' }) }
        );
        setNotice(`Re-locked Room #${room.roomNumber} (hidden from guest portal)`);
      } else {
        await handlePublishRooms([String(room._id)]);
        return;
      }
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to toggle reveal lock');
    } finally {
      setBusy(false);
    }
  };

  const handleSwapRooms = async () => {
    if (swapSelection.length !== 2) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/swap`, {
        method: 'POST',
        body: JSON.stringify({ roomIdA: swapSelection[0], roomIdB: swapSelection[1] }),
      });
      setSwapSelection([]);
      setSwapMode(false);
      setNotice('Rooms swapped atomically');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Room swap failed');
    } finally {
      setBusy(false);
    }
  };

  const handleManualRoomAssign = async (roomId: string, assignedHouseholdId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/${encodeURIComponent(roomId)}`,
        { method: 'PATCH', body: JSON.stringify({ assignedHouseholdId: assignedHouseholdId || null }) }
      );
      setNotice(
        assignedHouseholdId
          ? 'Family assigned (Reveal Lock keeps it hidden until published).'
          : 'Unit cleared and marked available.'
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update room assignment');
    } finally {
      setBusy(false);
    }
  };

  const openEditBatch = (batch: any) => {
    setEditingBatch(batch);
    setBatchDriverName(batch.driverName || '');
    setBatchDriverPhone(batch.driverPhoneE164 || '');
    setBatchVehicleLabel(batch.vehicleLabel || batch.vehiclePlate || '');
    setBatchPickupGate(batch.pickupGate || 'Arrival Gate 1');
    setBatchStatus(batch.status || 'scheduled');
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBatch?._id) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/${encodeURIComponent(editingBatch._id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: batchStatus,
            driverName: batchDriverName.trim() || undefined,
            driverPhoneE164: batchDriverPhone.trim() || undefined,
            vehicleLabel: batchVehicleLabel.trim() || undefined,
            pickupGate: batchPickupGate.trim() || undefined,
          }),
        }
      );
      setNotice(`Updated shuttle "${editingBatch.batchLabel}"`);
      setEditingBatch(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update shuttle batch');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateBatchStatus = async (batchId: string, nextStatus: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/${encodeURIComponent(batchId)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) }
      );
      setNotice(`Shuttle status updated to ${nextStatus.replace(/_/g, ' ')}.`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update shuttle status');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoClusterPickups = async (direction: 'arrival' | 'departure') => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/auto-cluster`,
        { method: 'POST', body: JSON.stringify({ windowMinutes: 45, direction }) }
      );
      const count = Number(out.createdBatchesCount ?? out.createdBatches ?? out.batches?.length ?? 0);
      setNotice(
        count > 0
          ? `Auto-clustered ${count} ${direction} shuttle batch${count === 1 ? '' : 'es'}.`
          : `All confirmed ${direction} travel legs are already clustered.`
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Pickup clustering failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResetCrewPin = async (passId: string, label: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/crew-passes/${encodeURIComponent(passId)}/reset-pin`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      if (res?.plainPin) {
        setResetPinResult({ passId, pin: String(res.plainPin) });
        setNotice(`Reset PIN for "${label}": ${res.plainPin}`);
      }
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to reset crew pass PIN');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCrewPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/crew-passes`,
        {
          method: 'POST',
          body: JSON.stringify({
            role: crewRole,
            label: crewLabel.trim() || 'Ground Crew Desk',
            pin: crewPin.trim() || '1234',
            pinRequired: true,
            phone: crewPhone.trim() || undefined,
            ...(crewRole === 'hotel_desk' && crewAssignedHotels.length > 0
              ? { assignedHotelNames: crewAssignedHotels }
              : {}),
            ...(crewRole === 'airport_desk' && crewAssignedBatchIds.length > 0
              ? { assignedBatchIds: crewAssignedBatchIds }
              : {}),
          }),
        }
      );
      const token = out.pass?.passToken || out.passToken;
      if (token) {
        setLastIssuedPass({
          passToken: token,
          pin: out.plainPin || crewPin || '1234',
          label: out.pass?.label || crewLabel,
        });
      }
      setCrewAssignedHotels([]);
      setCrewAssignedBatchIds([]);
      setNotice('72-Hour Offline Crew Pass issued');
      setIsIssueCrewOpen(false);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Could not issue crew pass');
    } finally {
      setBusy(false);
    }
  };

  const copyCrewUrl = async (passToken: string) => {
    const path = buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(passToken)}`);
    const full = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    if (await copyTextSafe(full)) {
      setCopiedUrl(passToken);
      setTimeout(() => setCopiedUrl(null), 1800);
    }
  };

  // SalonPagedForm blocks for Add Room Block
  const addRoomBlocks: SalonPagedFormBlock[] = [
    {
      id: 'room-add-mode',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
              Creation Mode
            </span>
            <SalonSegmentedControl
              layoutId="room-add-mode-seg"
              ariaLabel="Room creation mode"
              value={addMode}
              onChange={(v) => setAddMode(v as 'range' | 'mixed' | 'csv')}
              options={[
                { value: 'range', label: 'Range' },
                { value: 'mixed', label: 'Mixed List' },
                { value: 'csv', label: 'CSV Paste' },
              ]}
            />
          </div>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Hotel / Property Name
            </span>
            <input
              type="text"
              required
              value={hotelName}
              onChange={(e) => setHotelName(e.target.value)}
              placeholder="e.g. Taj Lake Palace or Heritage Cottages"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          {addMode === 'csv' ? (
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Paste CSV (Room, Hotel, Wing, Floor, Unit Type)
              </span>
              <textarea
                rows={5}
                value={csvRoomsText}
                onChange={(e) => setCsvRoomsText(e.target.value)}
                placeholder={'roomNumber,hotelName,wing,floor,unitType\n101,Taj Palace,Lakeview,1st Floor,suite\nV-04,Taj Palace,Poolside,Ground,villa'}
                className={`${WEDDING_SLATE_TEXTAREA_CLASS} font-mono`}
              />
            </label>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Wing / Block (Free-Text)
                  </span>
                  <input
                    type="text"
                    value={roomWing}
                    onChange={(e) => setRoomWing(e.target.value)}
                    placeholder="Lakeview Wing"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Floor / Zone (Free-Text)
                  </span>
                  <input
                    type="text"
                    value={roomFloor}
                    onChange={(e) => setRoomFloor(e.target.value)}
                    placeholder="Poolside / 1st Floor"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              {addMode === 'range' ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Start Number
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={startRoomNum}
                      onChange={(e) => setStartRoomNum(Number(e.target.value) || 101)}
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Unit Count
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={roomCount}
                      onChange={(e) => setRoomCount(Number(e.target.value) || 5)}
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                </div>
              ) : (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Mixed Room / Villa Numbers (comma-separated)
                  </span>
                  <textarea
                    rows={3}
                    value={mixedRoomsText}
                    onChange={(e) => setMixedRoomsText(e.target.value)}
                    placeholder="104, 107, 112, V-01, V-02"
                    className={WEDDING_SLATE_TEXTAREA_CLASS}
                  />
                </label>
              )}
            </>
          )}
        </div>
      ),
    },
    ...(addMode !== 'csv'
      ? [
          {
            id: 'room-add-attrs',
            pageGroup: 1,
            strictPageBreak: true,
            content: (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                      Stay Unit Type
                    </span>
                    <SalonSelect
                      aria-label="Stay Unit Type"
                      value={roomUnitType}
                      onChange={(e) => setRoomUnitType(e.target.value as StayUnitType)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                    >
                      <option value="room">Room</option>
                      <option value="villa">Villa</option>
                      <option value="cottage">Cottage</option>
                      <option value="suite">Suite</option>
                      <option value="tent">Luxury Tent</option>
                    </SalonSelect>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                      Category
                    </span>
                    <SalonSelect
                      aria-label="Room Category"
                      value={roomType}
                      onChange={(e) => setRoomType(e.target.value as any)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                    >
                      <option value="standard">Standard</option>
                      <option value="deluxe">Deluxe</option>
                      <option value="suite">Suite</option>
                    </SalonSelect>
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                    Preferred Side (Optional Hint for Auto-Assign)
                  </span>
                  <SalonSegmentedControl
                    layoutId="room-add-pref-side"
                    ariaLabel="Preferred side"
                    value={roomPreferredSide}
                    onChange={(v) => setRoomPreferredSide(v as RoomPreferredSide)}
                    options={[
                      { value: 'any', label: 'Any' },
                      { value: 'bride', label: 'Bride' },
                      { value: 'groom', label: 'Groom' },
                      { value: 'vip', label: 'VIP' },
                    ]}
                  />
                </div>
                <WeddingTahoeToggle
                  compact
                  checked={roomElderFriendly}
                  onChange={setRoomElderFriendly}
                  label="Elder / Lift-Friendly Access"
                  description="Prioritizes senior guests & wheelchair requests"
                />
                <WeddingTahoeToggle
                  compact
                  checked={roomEarlyManual}
                  onChange={setRoomEarlyManual}
                  label="Reserve for Early Arrival (Manual Only)"
                  description="Excluded from Auto-Assign — strictly assigned manually by Planner or Host"
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  // SalonPagedForm blocks for Edit Room Inspector
  const editRoomBlocks: SalonPagedFormBlock[] = editingRoom
    ? [
        {
          id: 'edit-room-assign',
          pageGroup: 0,
          content: (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                  Assigned Family (Manual Override)
                </span>
                <SalonSelect
                  aria-label="Assigned family"
                  value={editAssignedHhId}
                  onChange={(e) => setEditAssignedHhId(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                >
                  <option value="">Unassigned (Available)</option>
                  {households.map((hOption: any) => (
                    <option key={String(hOption._id)} value={String(hOption._id)}>
                      {hOption.householdName} ({(hOption.members || []).length} pax
                      {hOption.earlyArrivalRequested ? ' · Early' : ''})
                    </option>
                  ))}
                </SalonSelect>
              </div>
              <WeddingTahoeToggle
                checked={editPublished}
                onChange={setEditPublished}
                disabled={!editAssignedHhId}
                label="Lift Reveal Lock (Visible to Guest)"
                description={
                  editPublished
                    ? 'Assigned family sees this unit number inside My Stay'
                    : 'Hidden Draft — protected by Reveal Lock until published'
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <WeddingTahoeToggle
                  compact
                  checked={editEarlyReserved}
                  onChange={setEditEarlyReserved}
                  label="Early Arrival (Manual)"
                />
                <WeddingTahoeToggle
                  compact
                  checked={editLateReserved}
                  onChange={setEditLateReserved}
                  label="Late Check-Out"
                />
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Host / Hospitality Note
                </span>
                <textarea
                  rows={2}
                  value={editHostNote}
                  onChange={(e) => setEditHostNote(e.target.value)}
                  placeholder="e.g. Connecting door requested, baby crib staged"
                  className={WEDDING_SLATE_TEXTAREA_CLASS}
                />
              </label>
            </div>
          ),
        },
        {
          id: 'edit-room-property',
          pageGroup: 1,
          strictPageBreak: true,
          content: (
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Hotel / Property Name
                </span>
                <input
                  type="text"
                  required
                  value={editHotelName}
                  onChange={(e) => setEditHotelName(e.target.value)}
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Wing / Block</span>
                  <input
                    type="text"
                    value={editWing}
                    onChange={(e) => setEditWing(e.target.value)}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Floor / Zone</span>
                  <input
                    type="text"
                    value={editFloor}
                    onChange={(e) => setEditFloor(e.target.value)}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Unit Type</span>
                  <SalonSelect
                    value={editUnitType}
                    onChange={(e) => setEditUnitType(e.target.value as StayUnitType)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="room">Room</option>
                    <option value="villa">Villa</option>
                    <option value="cottage">Cottage</option>
                    <option value="suite">Suite</option>
                    <option value="tent">Luxury Tent</option>
                  </SalonSelect>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Category</span>
                  <SalonSelect
                    value={editRoomType}
                    onChange={(e) => setEditRoomType(e.target.value as any)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="standard">Standard</option>
                    <option value="deluxe">Deluxe</option>
                    <option value="suite">Suite</option>
                  </SalonSelect>
                </div>
              </div>
              <WeddingTahoeToggle
                compact
                checked={editElderFriendly}
                onChange={setEditElderFriendly}
                label="Elder / Lift Friendly"
              />
            </div>
          ),
        },
      ]
    : [];

  // SalonPagedForm blocks for Issue 72h Crew Pass (with Hotel/Batch Scope Guard)
  const issueCrewBlocks: SalonPagedFormBlock[] = [
    {
      id: 'crew-identity',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Desk Role</span>
            <SalonSelect
              aria-label="Crew Desk Role"
              value={crewRole}
              onChange={(e) => setCrewRole(e.target.value as any)}
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              <option value="airport_desk">Airport &amp; Station Runner Desk</option>
              <option value="hotel_desk">Hotel Check-In &amp; Hamper Desk</option>
              <option value="bts_uploader">Official BTS Content Creator</option>
              <option value="family_helper">Family Helper</option>
            </SalonSelect>
          </div>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Person / Desk Label
            </span>
            <input
              type="text"
              required
              value={crewLabel}
              onChange={(e) => setCrewLabel(e.target.value)}
              placeholder="e.g. Udaipur Airport Gate 2 — Ravi"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">4-Digit PIN</span>
              <input
                type="text"
                required
                maxLength={6}
                value={crewPin}
                onChange={(e) => setCrewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="1234"
                className={`${WEDDING_SLATE_INPUT_CLASS} font-mono tabular-nums`}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Phone (Optional)
              </span>
              <input
                type="tel"
                value={crewPhone}
                onChange={(e) => setCrewPhone(e.target.value)}
                placeholder="+91 98201 77777"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>
        </div>
      ),
    },
    ...(crewRole === 'hotel_desk' || crewRole === 'airport_desk'
      ? [
          {
            id: 'crew-scope',
            pageGroup: 1,
            strictPageBreak: true,
            content: (
              <div className="space-y-2.5">
                {crewRole === 'hotel_desk' ? (
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Restrict Hotel Scope (Optional — DPDP Guard)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Select specific hotel(s) this check-in desk manages. Leave none selected for all properties.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      {uniqueHotels.map((h) => {
                        const on = crewAssignedHotels.includes(h);
                        return (
                          <button
                            key={h}
                            type="button"
                            onClick={() =>
                              setCrewAssignedHotels((prev) =>
                                on ? prev.filter((x) => x !== h) : [...prev, h]
                              )
                            }
                            className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                              on
                                ? 'bg-teal-50/85 dark:bg-teal-950/35 border-teal-500/45 text-teal-800 dark:text-teal-200'
                                : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Building2 className="w-3.5 h-3.5 opacity-70" />
                              <span>{h}</span>
                            </span>
                            {on && <Check className="w-3.5 h-3.5 text-teal-600" />}
                          </button>
                        );
                      })}
                      {uniqueHotels.length === 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          No hotels configured yet — pass will apply to all check-in rooms.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Assign Pickup / Departure Batches (Optional)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Pin specific shuttles to this runner, or leave unselected for all batches.
                      </p>
                    </div>
                    <div className="space-y-1.5 max-h-52 overflow-y-auto scrollbar-none">
                      {batches.map((b) => {
                        const bid = String(b._id);
                        const on = crewAssignedBatchIds.includes(bid);
                        return (
                          <button
                            key={bid}
                            type="button"
                            onClick={() =>
                              setCrewAssignedBatchIds((prev) =>
                                on ? prev.filter((x) => x !== bid) : [...prev, bid]
                              )
                            }
                            className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                              on
                                ? 'bg-teal-50/85 dark:bg-teal-950/35 border-teal-500/45 text-teal-800 dark:text-teal-200'
                                : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200'
                            }`}
                          >
                            <span className="truncate">{b.batchLabel}</span>
                            {on && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                          </button>
                        );
                      })}
                      {batches.length === 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          No pickup batches created yet — runner will see batches as soon as clustered.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  if (mode === 'rooms') {
    const draftCount = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const publishedCount = rooms.filter((r) => r.visibility === 'published' || r.visibility === 'checked_in').length;
    const availableCount = rooms.filter((r) => !r.assignedHouseholdId).length;
    const earlyManualCount = rooms.filter((r) => Boolean(r.earlyArrivalReserved)).length;

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <SalonKpiStrip visible={showKpiWidgets} columns={4}>
          <SalonKpiCard
            label="Total Stay Units"
            value={rooms.length}
            subtext={`${uniqueHotels.length || 1} ${uniqueHotels.length === 1 ? 'property' : 'properties'} · ${availableCount} open`}
            tone="teal"
            bottomVisual={
              <MicroProportionalTrack
                segments={[
                  { label: 'Published', pct: publishedCount || 0, tone: 'teal' },
                  { label: 'Draft Lock', pct: draftCount || 0, tone: 'amber' },
                  { label: 'Open', pct: availableCount || 1, tone: 'blue' },
                ]}
              />
            }
          />
          <SalonKpiCard
            label="Reveal-Locked Drafts"
            value={draftCount}
            subtext="Hidden from guests until published"
            tone={draftCount > 0 ? 'amber' : 'neutral'}
          />
          <SalonKpiCard
            label="Revealed to Guests"
            value={publishedCount}
            subtext="Live inside Guest My Stay"
            tone="blue"
            microVisual={
              <MicroGradientRing
                pct={rooms.length > 0 ? Math.round((publishedCount / rooms.length) * 100) : 0}
                tone="teal"
                sizePx={36}
              />
            }
          />
          <SalonKpiCard
            label="Early-Arrival Manual"
            value={earlyManualCount}
            subtext="Excluded from Auto-Assign"
            tone="purple"
          />
        </SalonKpiStrip>

        <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
          <SalonAdaptiveFilterDrawer
            mode={roomFilterController.mode}
            isDockedOpen={roomFilterController.isDockedOpen}
            isOverlayOpen={roomFilterController.isOverlayOpen}
            onCloseOverlay={roomFilterController.closeOverlay}
            width={252}
          >
            <div className="p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Filters</span>
                <div className="flex items-center gap-1.5">
                  {roomActiveFiltersCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRoomStatusFilter('all');
                        setRoomHotelFilter('all');
                        setRoomWingFilter('all');
                        setRoomUnitFilter('all');
                        setRoomSearch('');
                      }}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  {roomFilterController.mode === 'docked' && (
                    <button
                      type="button"
                      onClick={roomFilterController.toggleFilters}
                      aria-label="Hide filters"
                      data-tahoe-tooltip="Hide Filters"
                      className="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {roomFilterController.mode === 'mobile' && (
                    <button
                      type="button"
                      onClick={roomFilterController.closeOverlay}
                      aria-label="Close filters"
                      data-tahoe-tooltip="Close Filters"
                      className="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <SalonFilterDisclosureSection
                title="Reveal Lock Status"
                isOpen={roomStatusOpen}
                onToggle={() => setRoomStatusOpen((v) => !v)}
                summary={roomStatusFilter === 'all' ? 'All Units' : roomStatusFilter}
              >
                {[
                  { value: 'all', label: 'All Units', count: rooms.length },
                  { value: 'draft', label: 'Hidden Drafts', count: draftCount },
                  { value: 'published', label: 'Published Live', count: publishedCount },
                  { value: 'open', label: 'Available', count: availableCount },
                  { value: 'early', label: 'Early Arrival (Manual)', count: earlyManualCount },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRoomStatusFilter(opt.value as any)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      roomStatusFilter === opt.value
                        ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Hotel / Property"
                isOpen={roomHotelOpen}
                onToggle={() => setRoomHotelOpen((v) => !v)}
                summary={roomHotelFilter === 'all' ? 'All Properties' : roomHotelFilter}
              >
                <button
                  type="button"
                  onClick={() => setRoomHotelFilter('all')}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    roomHotelFilter === 'all'
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>All Properties</span>
                  <span className="text-[11px] tabular-nums opacity-75">{rooms.length}</span>
                </button>
                {uniqueHotels.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setRoomHotelFilter(h)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      roomHotelFilter === h
                        ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="truncate">{h}</span>
                    <span className="text-[11px] tabular-nums opacity-75">
                      {rooms.filter((r) => String(r.hotelName || '') === h).length}
                    </span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Wing / Block"
                isOpen={roomWingOpen}
                onToggle={() => setRoomWingOpen((v) => !v)}
                summary={roomWingFilter === 'all' ? 'All Wings' : roomWingFilter}
              >
                <button
                  type="button"
                  onClick={() => setRoomWingFilter('all')}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    roomWingFilter === 'all'
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  All Wings
                </button>
                {uniqueWings.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setRoomWingFilter(w)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      roomWingFilter === w
                        ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Stay Unit Type"
                isOpen={roomUnitOpen}
                onToggle={() => setRoomUnitOpen((v) => !v)}
                summary={roomUnitFilter === 'all' ? 'All Types' : formatUnitType(roomUnitFilter)}
              >
                {(['all', 'room', 'villa', 'cottage', 'suite', 'tent'] as const).map((ut) => (
                  <button
                    key={ut}
                    type="button"
                    onClick={() => setRoomUnitFilter(ut)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      roomUnitFilter === ut
                        ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {ut === 'all' ? 'All Stay Types' : formatUnitType(ut)}
                  </button>
                ))}
              </SalonFilterDisclosureSection>
            </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 overflow-hidden">
            <SalonToolbarBar workspaceId="wedding-os-workspace">
              <div className="flex items-center gap-2 min-w-0">
                {!roomFilterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={roomFilterController.mode !== 'docked' && roomFilterController.isOverlayOpen}
                    onClick={roomFilterController.toggleFilters}
                    activeCount={roomActiveFiltersCount}
                  />
                )}
                <SalonSegmentedControl
                  layoutId="wedding-rooms-status"
                  ariaLabel="Filter rooms by reveal lock"
                  compact={roomFilterController.isToolbarCompact}
                  equalWidth={false}
                  value={roomStatusFilter}
                  onChange={(v) => setRoomStatusFilter(v as any)}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'draft', label: 'Locked' },
                    { value: 'published', label: 'Live' },
                    { value: 'open', label: 'Open' },
                  ]}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAutoSuggest}
                  className="hidden @[860px]:inline-flex h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Auto-Assign</span>
                </button>
                <button
                  type="button"
                  disabled={busy || draftCount === 0}
                  onClick={() => handlePublishRooms()}
                  className="hidden @[1020px]:inline-flex h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                >
                  <Unlock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Publish ({draftCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSwapMode((v) => !v);
                    setSwapSelection([]);
                  }}
                  className={`hidden @[960px]:inline-flex h-8 px-2.5 rounded-xl text-xs font-semibold items-center gap-1.5 cursor-pointer shrink-0 transition ${
                    swapMode
                      ? 'bg-teal-700 text-white'
                      : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>{swapMode ? 'Swap On' : 'Swap'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                <SalonToolbarSearch
                  value={roomSearch}
                  onChange={setRoomSearch}
                  placeholder="Search unit, hotel, wing, family"
                  compact={roomFilterController.isSearchCompact}
                />
                <SalonListPagination
                  totalItems={filteredRooms.length}
                  currentPage={safeRoomPage}
                  pageSize={roomPageSize}
                  onPageChange={setRoomPage}
                  compact={roomFilterController.isToolbarCompact}
                />
                <SalonToolbarOverflowMenu
                  viewToggle={{
                    layoutId: 'wedding-rooms-view',
                    ariaLabel: 'Rooms layout',
                    value: roomViewMode,
                    onChange: (next) => setRoomViewMode(next as 'table' | 'grid'),
                    options: [
                      { value: 'table', label: 'Compact List', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Floor-Plan Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                  items={[
                    {
                      id: 'auto-suggest-rooms',
                      label: 'Auto-Assign Families',
                      title: 'Auto-assign unassigned families (skips manual Early Arrival units)',
                      icon: <Wand2 className="w-3.5 h-3.5 shrink-0" />,
                      disabled: busy,
                      onClick: handleAutoSuggest,
                    },
                    {
                      id: 'publish-draft-rooms',
                      label: `Publish All Drafts (${draftCount})`,
                      title: 'Lift Reveal Lock on all draft assignments',
                      icon: <Unlock className="w-3.5 h-3.5 shrink-0" />,
                      disabled: busy || draftCount === 0,
                      onClick: () => handlePublishRooms(),
                    },
                    {
                      id: 'toggle-swap-mode',
                      label: swapMode ? 'Exit Swap Mode' : 'Swap 2 Rooms',
                      title: 'Select any 2 rooms to swap atomically',
                      icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />,
                      isActive: swapMode,
                      onClick: () => {
                        setSwapMode((v) => !v);
                        setSwapSelection([]);
                      },
                    },
                    {
                      id: 'export-hotel-rooming-xlsx',
                      label: 'Export Rooming XLSX',
                      title: 'Download PII-free rooming sheet',
                      icon: <Download className="w-3.5 h-3.5 shrink-0" />,
                      onClick: () =>
                        window.open(
                          `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(wedding._id)}/exports/hotel?format=xlsx`,
                          '_blank'
                        ),
                    },
                    {
                      id: 'export-hotel-pack-zip',
                      label: 'Download Check-In ZIP',
                      title: 'Audited ZIP with Rooming XLSX + masked check-in IDs',
                      icon: <FolderArchive className="w-3.5 h-3.5 shrink-0" />,
                      onClick: () =>
                        window.open(
                          `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(wedding._id)}/exports/hotel-pack`,
                          '_blank'
                        ),
                    },
                  ]}
                />
                {!isReadOnly && roomDrawer !== 'add_block' && (
                  <SalonToolbarPrimaryButton
                    label="Add Room Block"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setRoomDrawer('add_block')}
                  />
                )}
              </div>
            </SalonToolbarBar>

            {swapMode && (
              <div className="shrink-0 rounded-xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-500/30 px-3.5 py-2 text-xs font-medium text-teal-950 dark:text-teal-100 flex items-center justify-between gap-2">
                <span>
                  Swap Mode active —{' '}
                  {swapSelection.length === 0
                    ? 'select any 2 stay units to swap atomically'
                    : swapSelection.length === 1
                    ? '1 unit selected — pick 1 more unit'
                    : '2 units selected — click Swap Now'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {swapSelection.length === 2 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSwapRooms}
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>Swap Now</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSwapMode(false);
                      setSwapSelection([]);
                    }}
                    className="text-[11px] font-semibold text-teal-800 dark:text-teal-200 hover:underline cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {notice && (
              <div className="shrink-0 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>{notice}</span>
                <button
                  type="button"
                  aria-label="Dismiss notice"
                  data-tahoe-tooltip="Dismiss"
                  onClick={() => setNotice(null)}
                  className="cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {roomViewMode === 'table' ? (
              <div ref={roomListRef} className="flex-1 min-h-0 salon-tahoe-table-shell overflow-auto scrollbar-none">
                <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Stay Unit &amp; Zone
                      </th>
                      <th className="py-2 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Assigned Family
                      </th>
                      <th className="hidden @[780px]:table-cell py-2 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Arrival
                      </th>
                      <th className="py-2 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Reveal Lock
                      </th>
                      <th className="py-2 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRooms.map((room, rIdx) => {
                      const prevHotel = rIdx > 0 ? String(pagedRooms[rIdx - 1].hotelName || '') : null;
                      const showHotelDivider = String(room.hotelName || '') !== prevHotel;
                      const hh = room.assignedHouseholdId ? hhMap.get(String(room.assignedHouseholdId)) : null;
                      const arrivalMeta = hh ? arrivalMetaByHouseholdId.get(String(hh._id)) : undefined;
                      const isSelectedSwap = swapSelection.includes(String(room._id));
                      const isDraft = room.visibility === 'draft_assigned';
                      const isPublished = room.visibility === 'published' || room.visibility === 'checked_in';
                      return (
                        <React.Fragment key={String(room._id)}>
                          {showHotelDivider && (
                            <tr className="bg-slate-100/75 dark:bg-white/[0.04]">
                              <td
                                colSpan={5}
                                className="py-1.5 px-3 text-left text-[11px] font-semibold text-slate-700 dark:text-zinc-200"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                  <span>{room.hotelName || 'Main Property'}</span>
                                </span>
                              </td>
                            </tr>
                          )}
                          <tr
                            onClick={() => {
                              if (swapMode) {
                                setSwapSelection((prev) =>
                                  prev.includes(String(room._id))
                                    ? prev.filter((id) => id !== String(room._id))
                                    : [...prev.slice(-1), String(room._id)]
                                );
                              } else {
                                openEditRoom(room);
                              }
                            }}
                            className={`cursor-pointer transition ${
                              isSelectedSwap
                                ? 'bg-teal-50/75 dark:bg-teal-500/15'
                                : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-2 px-3 align-middle text-left">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                  #{room.roomNumber}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {formatUnitType(room.unitType)} · {room.floor || 'G'} · {room.wing || 'Main'}
                                </span>
                                {room.earlyArrivalReserved && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                    Early Manual
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              onClick={(e) => e.stopPropagation()}
                              className="py-2 px-3 align-middle text-center"
                            >
                              <div className="inline-block w-full max-w-[175px]">
                                <SalonSelect
                                  aria-label={`Assign family to unit ${room.roomNumber}`}
                                  value={room.assignedHouseholdId ? String(room.assignedHouseholdId) : ''}
                                  onChange={(e) => handleManualRoomAssign(String(room._id), e.target.value)}
                                  className="h-7 w-full rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                                >
                                  <option value="">Available</option>
                                  {households.map((hOption: any) => (
                                    <option key={String(hOption._id)} value={String(hOption._id)}>
                                      {hOption.householdName}
                                    </option>
                                  ))}
                                </SalonSelect>
                              </div>
                            </td>
                            <td className="hidden @[780px]:table-cell py-2 px-3 align-middle text-center tabular-nums text-[11px] text-slate-600 dark:text-zinc-300">
                              {arrivalMeta ? (
                                <span className="inline-flex items-center gap-1">
                                  {arrivalMeta.isEarlyArrival && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                      Early
                                    </span>
                                  )}
                                  <span>{arrivalMeta.arrivalLabel}</span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2 px-3 align-middle text-center">
                              {room.assignedHouseholdId ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleToggleSingleRoomLock(room);
                                  }}
                                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                                    isPublished
                                      ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                                  }`}
                                >
                                  {isPublished ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                  <span>{isPublished ? 'Live' : isDraft ? 'Locked' : 'Draft'}</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400 dark:text-zinc-500">Open</span>
                              )}
                            </td>
                            <td className="py-2 px-3 align-middle text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditRoom(room);
                                }}
                                aria-label={`Inspect unit ${room.roomNumber}`}
                                data-tahoe-tooltip="Inspect & Edit Unit"
                                className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                    {pagedRooms.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                          No stay units match the current filters
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Hotel Floor-Plan Tile Board grouped by Property -> Wing */
              <div ref={roomListRef} className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-4 space-y-4">
                {groupedGridRooms.map((grp) => (
                  <section key={`${grp.hotel}-${grp.wing}`} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h4 className="text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>{grp.hotel}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-zinc-300">{grp.wing}</span>
                      </h4>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {grp.items.length} units
                      </span>
                    </div>
                    <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-3 @[1080px]:grid-cols-4 gap-2.5">
                      {grp.items.map((room) => {
                        const hh = room.assignedHouseholdId ? hhMap.get(String(room.assignedHouseholdId)) : null;
                        const isSelected = swapSelection.includes(String(room._id));
                        const isDraft = room.visibility === 'draft_assigned';
                        const isPublished = room.visibility === 'published' || room.visibility === 'checked_in';
                        return (
                          <div
                            key={String(room._id)}
                            onClick={() => {
                              if (swapMode) {
                                setSwapSelection((prev) =>
                                  prev.includes(String(room._id))
                                    ? prev.filter((id) => id !== String(room._id))
                                    : [...prev.slice(-1), String(room._id)]
                                );
                              } else {
                                openEditRoom(room);
                              }
                            }}
                            className={`h-full salon-tahoe-grid-card rounded-2xl p-3 flex flex-col justify-between gap-2 cursor-pointer transition ${
                              isSelected ? 'ring-2 ring-teal-600 dark:ring-teal-400' : ''
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums inline-flex items-center gap-1">
                                  <BedDouble className="w-3.5 h-3.5 text-slate-500" />#{room.roomNumber}
                                </span>
                                <span
                                  className={`text-[10.5px] font-semibold inline-flex items-center gap-1 ${
                                    isPublished
                                      ? 'text-teal-700 dark:text-teal-300'
                                      : isDraft
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-slate-400 dark:text-zinc-500'
                                  }`}
                                >
                                  {isDraft ? <Lock className="w-3 h-3" /> : isPublished ? <Unlock className="w-3 h-3" /> : null}
                                  {isPublished ? 'Live' : isDraft ? 'Locked' : 'Open'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {formatUnitType(room.unitType)} · {room.floor || 'G'}
                                {room.earlyArrivalReserved ? ' · Early Manual' : ''}
                              </p>
                            </div>
                            <div className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                {hh ? hh.householdName : 'Available'}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditRoom(room);
                                }}
                                aria-label={`Inspect unit ${room.roomNumber}`}
                                data-tahoe-tooltip="Inspect & Edit"
                                className="w-6 h-6 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 shrink-0 cursor-pointer"
                              >
                                <ListChecks className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
                {groupedGridRooms.length === 0 && (
                  <div className="py-12 text-center text-xs text-slate-500 dark:text-zinc-400 salon-tahoe-grid-card rounded-2xl">
                    No stay units match the current filters
                  </div>
                )}
              </div>
            )}
          </div>

          <SalonSplitInspector
            isOpen={roomDrawer !== null}
            panelKey={roomDrawer === 'edit_room' ? `edit-room-${editingRoom?._id}` : 'add-room-block'}
            onClose={() => {
              setRoomDrawer(null);
              setEditingRoom(null);
            }}
            surface="slate"
            size="standard"
            workspaceId="wedding-os-workspace"
            ariaLabel={roomDrawer === 'edit_room' ? 'Edit stay unit' : 'Add stay inventory'}
          >
            {roomDrawer === 'edit_room' && editingRoom ? (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {formatUnitType(editingRoom.unitType)} #{editingRoom.roomNumber}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {editingRoom.hotelName} · {editingRoom.wing}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close room inspector"
                    data-tahoe-tooltip="Close"
                    onClick={() => {
                      setRoomDrawer(null);
                      setEditingRoom(null);
                    }}
                    className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>
                <SalonPagedForm
                  resetKey={`room-edit-${editingRoom._id}`}
                  blocks={editRoomBlocks}
                  onSubmit={handleSaveEditRoom}
                  onCancel={() => {
                    setRoomDrawer(null);
                    setEditingRoom(null);
                  }}
                  cancelLabel="Cancel"
                  submitLabel="Save Unit"
                  submittingLabel="Saving..."
                  isSubmitting={busy}
                  bodyClassName="px-4 py-2"
                  footerClassName="!bg-transparent !border-t-0 px-4 py-3"
                />
              </div>
            ) : (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Add Stay Inventory
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Multi-hotel rooms, villas, cottages, suites or tents
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close add room drawer"
                    data-tahoe-tooltip="Close"
                    onClick={() => setRoomDrawer(null)}
                    className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>
                <SalonPagedForm
                  resetKey={`room-add-${addMode}`}
                  blocks={addRoomBlocks}
                  onSubmit={handleBulkRooms}
                  onCancel={() => setRoomDrawer(null)}
                  cancelLabel="Cancel"
                  submitLabel={addMode === 'csv' ? 'Import CSV Units' : 'Generate Units'}
                  submittingLabel="Creating..."
                  isSubmitting={busy}
                  bodyClassName="px-4 py-2"
                  footerClassName="!bg-transparent !border-t-0 px-4 py-3"
                />
              </div>
            )}
          </SalonSplitInspector>
        </div>
      </div>
    );
  }

  // ── 3-TAB PICKUPS & GROUND CREW ROSTER (`Arrivals | Departures | Crew`) ──
  const arrivalBatches = batches.filter((b) => (b.direction || 'arrival') === 'arrival');
  const departureBatches = batches.filter((b) => b.direction === 'departure');
  const visibleBatches = (logisticsTab === 'departures' ? departureBatches : arrivalBatches).filter((b) => {
    const q = pickupSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(b.batchLabel || '').toLowerCase().includes(q) ||
      String(b.driverName || '').toLowerCase().includes(q) ||
      String(b.vehicleLabel || '').toLowerCase().includes(q) ||
      String(b.pickupGate || '').toLowerCase().includes(q) ||
      (b.memberStops || []).some(
        (s: any) =>
          String(s.memberName || '').toLowerCase().includes(q) ||
          String(s.householdName || '').toLowerCase().includes(q)
      )
    );
  });

  const visibleCrew = crewPasses.filter((p) => {
    const q = pickupSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.label || '').toLowerCase().includes(q) ||
      String(p.role || '').toLowerCase().includes(q) ||
      String(p.phone || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Arrival Batches"
          value={arrivalBatches.length}
          subtext="45-min airport & station clusters"
          tone="teal"
        />
        <SalonKpiCard
          label="Departure Shuttles"
          value={departureBatches.length}
          subtext="Return flight & train drops"
          tone="blue"
        />
        <SalonKpiCard
          label="Ground Crew Roster"
          value={crewPasses.length}
          subtext="72h scoped offline PWA passes"
          tone="purple"
        />
        <SalonKpiCard
          label="Scheduled Stops"
          value={batches.reduce((acc, b) => acc + (b.memberStops?.length || 0), 0)}
          subtext="Total guest transfers tracked"
          tone="amber"
        />
      </SalonKpiStrip>

      <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <SalonSegmentedControl
                layoutId="wedding-logistics-3tabs"
                ariaLabel="Pickups and crew workspace tab"
                equalWidth={false}
                value={logisticsTab}
                onChange={(v) => setLogisticsTab(v as 'arrivals' | 'departures' | 'crew')}
                options={[
                  { value: 'arrivals', label: `Arrivals (${arrivalBatches.length})` },
                  { value: 'departures', label: `Departures (${departureBatches.length})` },
                  { value: 'crew', label: `Crew (${crewPasses.length})` },
                ]}
              />
              {logisticsTab !== 'crew' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAutoClusterPickups(logisticsTab === 'departures' ? 'departure' : 'arrival')}
                  className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Car className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>
                    {logisticsTab === 'departures' ? 'Auto-Cluster Departures' : 'Auto-Cluster Arrivals'}
                  </span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <SalonToolbarSearch
                value={pickupSearch}
                onChange={setPickupSearch}
                placeholder={
                  logisticsTab === 'crew'
                    ? 'Search crew name, role, phone'
                    : 'Search shuttle, driver, guest'
                }
              />
              {!isReadOnly && !isIssueCrewOpen && (
                <SalonToolbarPrimaryButton
                  label="Issue Crew Pass"
                  icon={<KeyRound className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setEditingBatch(null);
                    setIsIssueCrewOpen(true);
                  }}
                />
              )}
            </div>
          </SalonToolbarBar>

          {notice && (
            <div className="shrink-0 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button
                type="button"
                aria-label="Dismiss notice"
                data-tahoe-tooltip="Dismiss"
                onClick={() => setNotice(null)}
                className="cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {lastIssuedPass && (
            <div className="shrink-0 rounded-2xl bg-white/95 dark:bg-[#14151a] border border-teal-500/30 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900 dark:text-white">
                Issued Pass: {lastIssuedPass.label} (PIN:{' '}
                <span className="font-mono text-teal-700 dark:text-teal-300 tabular-nums">
                  {lastIssuedPass.pin}
                </span>
                )
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(lastIssuedPass.passToken)}`)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-teal-700 dark:text-teal-300 underline font-semibold inline-flex items-center gap-1"
                >
                  <span>Open Crew PWA</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => copyCrewUrl(lastIssuedPass.passToken)}
                  className="h-7 px-2.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/15 font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedUrl === lastIssuedPass.passToken ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>Copy Link</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-4">
            {logisticsTab === 'crew' ? (
              <div className="grid grid-cols-1 @[680px]:grid-cols-2 @[1060px]:grid-cols-3 gap-3">
                {visibleCrew.map((p) => {
                  const hotelScope = Array.isArray(p.assignedHotelNames) ? p.assignedHotelNames : [];
                  const batchScope = Array.isArray(p.assignedBatchIds) ? p.assignedBatchIds : [];
                  return (
                    <article
                      key={String(p._id)}
                      className="h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                              {p.label}
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">
                              {String(p.role || 'crew').replace(/_/g, ' ')}
                              {p.phone ? ` · ${p.phone}` : ''}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold shrink-0 tabular-nums">
                            Exp{' '}
                            {new Date(p.expiresAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span>
                            {hotelScope.length > 0
                              ? `Scoped Hotels: ${hotelScope.join(', ')}`
                              : batchScope.length > 0
                              ? `Scoped to ${batchScope.length} shuttle batch${batchScope.length === 1 ? '' : 'es'}`
                              : 'Full wedding desk scope'}
                          </span>
                        </p>
                        {resetPinResult?.passId === String(p._id) && (
                          <div className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100 text-[11px] font-mono font-bold tabular-nums inline-block">
                            New PIN: {resetPinResult.pin}
                          </div>
                        )}
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleResetCrewPin(String(p._id), p.label)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Reset PIN</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyCrewUrl(p.passToken)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedUrl === p.passToken ? <Check className="w-3 h-3 text-teal-600" /> : <Copy className="w-3 h-3" />}
                          <span>Copy Link</span>
                        </button>
                        <a
                          href={buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(p.passToken)}`)}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-auto h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </article>
                  );
                })}
                {visibleCrew.length === 0 && (
                  <div className="col-span-full py-12 text-center text-xs text-slate-500 dark:text-zinc-400 salon-tahoe-grid-card rounded-2xl">
                    No active ground crew passes yet — click Issue Crew Pass to generate a 72h runner link.
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 @[740px]:grid-cols-2 gap-3">
                {visibleBatches.map((b) => {
                  const batchEarly = (b.memberStops || []).some(
                    (s: any) =>
                      s.householdId && arrivalMetaByHouseholdId.get(String(s.householdId))?.isEarlyArrival
                  );
                  const windowDt = b.windowStart ? new Date(b.windowStart) : null;
                  const windowLabel =
                    windowDt && !Number.isNaN(windowDt.getTime())
                      ? (() => {
                          try {
                            return new Intl.DateTimeFormat('en-IN', {
                              timeZone: venueTimezone,
                              day: '2-digit',
                              month: 'short',
                              hour: 'numeric',
                              minute: '2-digit',
                              hour12: true,
                            }).format(windowDt);
                          } catch {
                            return windowDt.toLocaleString('en-IN');
                          }
                        })()
                      : null;
                  return (
                    <article
                      key={String(b._id)}
                      className="salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {b.batchLabel}
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {windowLabel || 'Scheduled window'} · Gate: {b.pickupGate || 'Main Arrival'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {batchEarly && logisticsTab === 'arrivals' && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10.5px] font-semibold inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                Early
                              </span>
                            )}
                            <SalonSelect
                              aria-label={`Status for ${b.batchLabel}`}
                              value={String(b.status || 'scheduled')}
                              onChange={(e) => handleUpdateBatchStatus(String(b._id), e.target.value)}
                              className="h-7 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/15 px-2 text-[11px] font-semibold text-teal-700 dark:text-teal-300"
                            >
                              <option value="scheduled">Scheduled</option>
                              <option value="en_route">En Route</option>
                              <option value="picked_up">Picked Up</option>
                              <option value="dropped">Dropped Off</option>
                            </SalonSelect>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 dark:text-zinc-200">
                          Driver: <span className="font-semibold">{b.driverName || 'TBA'}</span>
                          {b.driverPhoneE164 ? ` (${b.driverPhoneE164})` : ''} ·{' '}
                          {b.vehiclePlate || b.vehicleLabel || 'Innova Crysta'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 inline-flex items-start gap-1.5">
                          <Users className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-75" />
                          <span>
                            {(b.memberStops || [])
                              .map((s: any) => s.memberName || s.householdName)
                              .join(', ') || 'No guest stops assigned'}
                          </span>
                        </p>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {(b.memberStops || []).length} guest stop{(b.memberStops || []).length === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsIssueCrewOpen(false);
                            openEditBatch(b);
                          }}
                          className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ListChecks className="w-3 h-3" />
                          <span>Assign Driver</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
                {visibleBatches.length === 0 && (
                  <div className="col-span-full py-12 text-center text-xs text-slate-500 dark:text-zinc-400 salon-tahoe-grid-card rounded-2xl">
                    No {logisticsTab} batches yet — click Auto-Cluster{' '}
                    {logisticsTab === 'departures' ? 'Departures' : 'Arrivals'} once guests share flight or train details.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <SalonSplitInspector
          isOpen={isIssueCrewOpen || Boolean(editingBatch)}
          panelKey={editingBatch ? `edit-batch-${editingBatch._id}` : 'issue-crew-pass'}
          onClose={() => {
            setIsIssueCrewOpen(false);
            setEditingBatch(null);
          }}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel={editingBatch ? 'Assign driver and shuttle details' : 'Issue 72-hour crew pass'}
        >
          {editingBatch ? (
            <form onSubmit={handleSaveBatch} className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Assign Driver · {editingBatch.batchLabel}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Syncs live to Guest My Stay and Airport Crew PWA
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close driver drawer"
                  data-tahoe-tooltip="Close"
                  onClick={() => setEditingBatch(null)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2.5 scrollbar-none">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Driver Name</span>
                  <input
                    type="text"
                    value={batchDriverName}
                    onChange={(e) => setBatchDriverName(e.target.value)}
                    placeholder="e.g. Mahendra Singh"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Driver Phone</span>
                  <input
                    type="tel"
                    value={batchDriverPhone}
                    onChange={(e) => setBatchDriverPhone(e.target.value)}
                    placeholder="+91 98201 88899"
                    className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Vehicle &amp; Plate
                  </span>
                  <input
                    type="text"
                    value={batchVehicleLabel}
                    onChange={(e) => setBatchVehicleLabel(e.target.value)}
                    placeholder="Innova Crysta · RJ 27 TA 4401"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Pickup Gate</span>
                  <input
                    type="text"
                    value={batchPickupGate}
                    onChange={(e) => setBatchPickupGate(e.target.value)}
                    placeholder="Arrival Gate 2"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Status</span>
                  <SalonSelect
                    value={batchStatus}
                    onChange={(e) => setBatchStatus(e.target.value)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="en_route">En Route</option>
                    <option value="picked_up">Picked Up</option>
                    <option value="dropped">Dropped Off</option>
                  </SalonSelect>
                </div>
              </div>
              <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingBatch(null)}
                  className="h-9 px-3.5 rounded-xl bg-white/80 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Dispatch'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Issue 72h Offline Crew Pass
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    PIN-locked runner link with role &amp; hotel/batch scoping
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close issue crew drawer"
                  data-tahoe-tooltip="Close"
                  onClick={() => setIsIssueCrewOpen(false)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <SalonPagedForm
                resetKey={`issue-crew-${crewRole}`}
                blocks={issueCrewBlocks}
                onSubmit={handleCreateCrewPass}
                onCancel={() => setIsIssueCrewOpen(false)}
                cancelLabel="Cancel"
                submitLabel="Issue 72h Pass"
                submittingLabel="Issuing..."
                isSubmitting={busy}
                submitDisabled={!crewLabel.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}
        </SalonSplitInspector>
      </div>
    </div>
  );
}
