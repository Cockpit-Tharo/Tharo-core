'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Car,
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Loader2,
  MessageCircle,
  MessageSquareText,
  PanelLeftClose,
  Pencil,
  Phone,
  Plane,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { weddingApiDownload, weddingApiFetch } from '@/weds/lib/apiClient';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { WeddingHeaderSummaryWidget } from './WeddingHeaderSummaryWidget';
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
  getSalonTableIconBtnClass,
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import { WeddingOcrReviewPanel } from './WeddingOcrReviewPanel';
import { WeddingWabaDispatchDrawer } from './WeddingWabaDispatchDrawer';
import {
  WeddingGuestTravelInspector,
  WeddingGuestTravelPanel,
  formatGuestTravelOriginLabel,
  type GuestTravelBucketFilter,
  type GuestTravelCounts,
  type GuestTravelManifestRow,
  type GuestTravelSortKey,
} from './WeddingGuestTravelPanel';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  pluralize,
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
} from './WeddingFormControls';
import { getWeddingStatusClass } from './WeddingStatusTheme';

export interface WeddingPickupsViewProps {
  wedding: any;
  host: string;
  rooms: any[];
  households: any[];
  batches: any[];
  showKpiWidgets?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  onRefresh: () => Promise<void> | void;
  onOpenIssues?: (pickupBatchId?: string) => void;
  openIssuesCount?: number;
}

type VehicleType = 'sedan' | 'suv' | 'tempo_traveller' | 'bus' | 'coach' | 'other';
type BatchStatus = 'scheduled' | 'en_route' | 'picked_up' | 'dropped';
type PickupInspectorMode =
  | null
  | 'view_batch'
  | 'create_batch'
  | 'edit_batch'
  | 'ocr_review'
  | 'view_travel'
  | 'bulk_assign_travel'
  | 'waba_dispatch';

interface PickupQueueItem {
  householdId: string;
  householdName: string;
  primaryPhoneE164?: string;
  guestOrigin?: string;
  needsPickup?: string;
  memberCount?: number;
  travelLegId?: string;
  carrierCode?: string;
  mode?: string;
  terminalOrStation?: string;
  scheduledTime?: string | null;
  earlyArrivalRequested?: boolean;
  assignedBatchIds?: string[];
}

const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  sedan: 'Sedan',
  suv: 'SUV',
  tempo_traveller: 'Tempo Traveller',
  bus: 'Bus',
  coach: 'Coach',
  other: 'Vehicle',
};

const VEHICLE_DEFAULT_CAPACITY: Record<VehicleType, number> = {
  sedan: 4,
  suv: 6,
  tempo_traveller: 12,
  bus: 32,
  coach: 40,
  other: 6,
};

const STATUS_META: Record<BatchStatus, { label: string; badgeClass: string }> = {
  scheduled: {
    label: 'Scheduled',
    badgeClass: getWeddingStatusClass('neutral'),
  },
  en_route: {
    label: 'En Route',
    badgeClass: getWeddingStatusClass('teal'),
  },
  picked_up: {
    label: 'Picked Up',
    badgeClass: getWeddingStatusClass('amber'),
  },
  dropped: {
    label: 'Dropped Off',
    badgeClass: getWeddingStatusClass('emerald'),
  },
};

function formatVehicleType(raw?: string): string {
  const key = String(raw || 'suv').toLowerCase() as VehicleType;
  return VEHICLE_TYPE_LABELS[key] || 'Vehicle';
}

function formatDateTime(raw?: string | Date | null, tz = 'Asia/Kolkata'): string {
  if (!raw) return 'Time TBA';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return 'Time TBA';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: tz,
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return dt.toLocaleString('en-IN');
  }
}

function toDatetimeLocalValue(raw?: string | Date | null): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(
    dt.getMinutes()
  )}`;
}

export function WeddingPickupsView({
  wedding,
  host,
  rooms,
  households,
  batches,
  headerWidgetSlot,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onOpenIssues,
  openIssuesCount = 0,
}: WeddingPickupsViewProps) {
  const { t } = useWeddingLocale();
  const venueTimezone = wedding?.venueTimezone || wedding?.timezone || 'Asia/Kolkata';

  const [busy, setBusy] = useState(false);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'arrivals' | 'departures'>('arrivals');
  const [studioMode, setStudioMode] = useState<'vehicles' | 'travel'>('vehicles');
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('grid');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | BatchStatus>('all');
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'all' | VehicleType>('all');
  const [driverFilter, setDriverFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [sortBy, setSortBy] = useState<'time' | 'label' | 'stops'>('time');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [statusSectionOpen, setStatusSectionOpen] = useState(true);
  const [vehicleSectionOpen, setVehicleSectionOpen] = useState(true);
  const [driverSectionOpen, setDriverSectionOpen] = useState(true);
  const [sortSectionOpen, setSortSectionOpen] = useState(true);

  // Mode 2 (Guest Travel) state
  const [manifestRows, setManifestRows] = useState<GuestTravelManifestRow[]>([]);
  const [manifestCounts, setManifestCounts] = useState<GuestTravelCounts>({
    total: 0,
    confirmed: 0,
    pending: 0,
    declined: 0,
    readyToAssign: 0,
    assigned: 0,
    detailsMissing: 0,
  });
  const [manifestLoading, setManifestLoading] = useState(false);
  const [travelBucketFilter, setTravelBucketFilter] = useState<GuestTravelBucketFilter>('all');
  const [travelReasonFilter, setTravelReasonFilter] = useState<string>('all');
  const [travelSideFilter, setTravelSideFilter] = useState<'all' | 'Bride' | 'Groom' | 'Both'>('all');
  const [travelOriginFilter, setTravelOriginFilter] = useState<'all' | 'local' | 'outstation' | 'nri'>('all');
  const [travelSortBy, setTravelSortBy] = useState<GuestTravelSortKey>('time_asc');
  const [travelBucketSectionOpen, setTravelBucketSectionOpen] = useState(true);
  const [travelSideSectionOpen, setTravelSideSectionOpen] = useState(true);
  const [travelOriginSectionOpen, setTravelOriginSectionOpen] = useState(true);
  const [travelSortSectionOpen, setTravelSortSectionOpen] = useState(true);
  const [selectedTravelRowKeys, setSelectedTravelRowKeys] = useState<string[]>([]);
  const [selectedTravelRowKey, setSelectedTravelRowKey] = useState<string | null>(null);
  const [bulkTargetBatchId, setBulkTargetBatchId] = useState<string>('');
  const [wabaConfig, setWabaConfig] = useState<{
    mode: 'travel_reminder' | 'driver_card';
    batch?: any;
    householdIds: string[];
  } | null>(null);
  const [importingVehicles, setImportingVehicles] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const vehicleFileInputRef = useRef<HTMLInputElement | null>(null);
  const [showQueuePanel, setShowQueuePanel] = useState(false);
  const [queueBucketTab, setQueueBucketTab] = useState<'ready' | 'pending'>('ready');
  const [currentPage, setCurrentPage] = useState(1);
  const [highlightedPickupId, triggerPickupPulse] = useSalonAtlasReturnPulse();

  // Live queues from backend (`GET /pickups/queues`)
  const [serverQueues, setServerQueues] = useState<{
    readyToCluster: PickupQueueItem[];
    flightDetailsPending: PickupQueueItem[];
  } | null>(null);
  const [queuesLoading, setQueuesLoading] = useState(false);

  // Inspector state
  const [inspectorMode, setInspectorMode] = useState<PickupInspectorMode>(null);
  const [ocrNeedsReviewCount, setOcrNeedsReviewCount] = useState(0);

  const loadOcrCount = useCallback(async () => {
    if (!wedding?._id) return;
    try {
      const res = await weddingApiFetch<{ needsReviewCount: number }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/ocr-review-queue`
      );
      setOcrNeedsReviewCount(Number(res?.needsReviewCount || 0));
    } catch {
      // ignore non-fatal badge poll error
    }
  }, [wedding?._id]);

  useEffect(() => {
    void loadOcrCount();
  }, [loadOcrCount, households.length]);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [exportMenuAnchorEl, setExportMenuAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [downloadingExportKey, setDownloadingExportKey] = useState<'pickup_xlsx' | 'driver_csv' | null>(null);
  const exportDownloadLockRef = useRef(false);
  const exportMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setExportMenuAnchorEl(null);
    setSelectedBatchId(null);
    setSelectedTravelRowKey(null);
    setSelectedTravelRowKeys([]);
    setWabaConfig(null);
    setBulkTargetBatchId('');
    setInspectorMode(null);
    setConfirmDeleteOpen(false);
  }, [wedding?._id]);

  useEffect(() => {
    setSelectedTravelRowKeys([]);
    setSelectedTravelRowKey(null);
  }, [activeTab]);

  // Create / Edit Vehicle form state
  const [vehDirection, setVehDirection] = useState<'arrival' | 'departure'>('arrival');
  const [vehType, setVehType] = useState<VehicleType>('suv');
  const [vehLabel, setVehLabel] = useState('');
  const [vehPlate, setVehPlate] = useState('');
  const [vehCapacity, setVehCapacity] = useState('6');
  const [vehBatchLabel, setVehBatchLabel] = useState('');
  const [vehPickupGate, setVehPickupGate] = useState('Arrival Gate 1');
  const [vehWindowStart, setVehWindowStart] = useState('');
  const [vehDriverName, setVehDriverName] = useState('');
  const [vehDriverPhone, setVehDriverPhone] = useState('');
  const [vehStatus, setVehStatus] = useState<BatchStatus>('scheduled');
  const [vehNotes, setVehNotes] = useState('');
  const [vehSelectedHouseholdIds, setVehSelectedHouseholdIds] = useState<string[]>([]);
  const [quickAssignHhId, setQuickAssignHhId] = useState('');

  const isInspectorOpen = inspectorMode !== null;
  const filterController = useWeddingFilterController(
    'wedding-pickups-filters-v24',
    false,
    isInspectorOpen,
    'wedding-os-workspace'
  );

  const activeDirection: 'arrival' | 'departure' = activeTab === 'departures' ? 'departure' : 'arrival';

  const fetchQueues = useCallback(async () => {
    if (!wedding?._id) return;
    setQueuesLoading(true);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/queues?direction=${activeDirection}`
      );
      if (res && Array.isArray(res.readyToCluster) && Array.isArray(res.flightDetailsPending)) {
        setServerQueues({
          readyToCluster: res.readyToCluster,
          flightDetailsPending: res.flightDetailsPending,
        });
      }
    } catch {
      // Fallback to client-computed queue seamlessly
    } finally {
      setQueuesLoading(false);
    }
  }, [wedding?._id, activeDirection]);

  const travelSyncSignature = useMemo(() => {
    const batchSig = batches
      .map((b: any) => {
        const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
        return `${b._id}:${b.version ?? ''}:${b.status || ''}:${b.updatedAt || ''}:${stops.length}`;
      })
      .join('|');
    const hhSig = households
      .map((h: any) => {
        const legs = (h.members || [])
          .flatMap((m: any) => m.travelLegs || [])
          .map(
            (l: any) =>
              `${l.direction || ''}:${l.batchId || ''}:${l.arrivalTime || ''}:${l.departureTime || ''}`
          )
          .join(',');
        return `${h._id}:${h.__v ?? ''}:${h.rsvpStatus || ''}:${h.needsPickup || ''}:${h.updatedAt || ''}:${legs}`;
      })
      .join('|');
    return `${batchSig}::${hhSig}`;
  }, [batches, households]);

  useEffect(() => {
    void fetchQueues();
  }, [fetchQueues, travelSyncSignature]);

  const fetchTravelManifest = useCallback(async () => {
    if (!wedding?._id) return;
    setManifestLoading(true);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/travel-manifest?direction=${activeDirection}`
      );
      if (res && Array.isArray(res.rows)) {
        setManifestRows(res.rows);
        if (res.counts) {
          setManifestCounts(res.counts);
        }
      }
    } catch {
      // Non-fatal; retains prior manifest rows if transient failure
    } finally {
      setManifestLoading(false);
    }
  }, [wedding?._id, activeDirection]);

  useEffect(() => {
    void fetchTravelManifest();
  }, [fetchTravelManifest, travelSyncSignature]);

  // Client fallback queue computation while loading or offline
  const computedFallbackQueues = useMemo(() => {
    const dirBatches = batches.filter((b) => (b.direction || 'arrival') === activeDirection);
    const assignedHhSet = new Set<string>();
    for (const b of dirBatches) {
      for (const stop of b.memberStops || []) {
        if (stop?.householdId) assignedHhSet.add(String(stop.householdId));
      }
    }

    const readyToCluster: PickupQueueItem[] = [];
    const flightDetailsPending: PickupQueueItem[] = [];

    for (const hh of households) {
      const hhId = String(hh._id);
      if (assignedHhSet.has(hhId)) continue;
      const np = String(hh.needsPickup || 'unknown');
      const origin = String(hh.guestOrigin || 'outstation');
      if (np === 'not_needed' || np === 'self_arranged') continue;
      if (np !== 'yes' && origin === 'local') continue;

      const members = Array.isArray(hh.members) ? hh.members : [];
      const matchingLeg = members
        .flatMap((m: any) => (Array.isArray(m.travelLegs) ? m.travelLegs : []))
        .find((leg: any) => {
          const legDir = leg?.direction || 'arrival';
          if (legDir !== activeDirection) return false;
          const ts = activeDirection === 'departure' ? leg.departureTime || leg.arrivalTime : leg.arrivalTime;
          return Boolean(ts);
        });

      const baseItem: PickupQueueItem = {
        householdId: hhId,
        householdName: hh.householdName || 'Unnamed Family',
        primaryPhoneE164: hh.primaryPhoneE164,
        guestOrigin: origin,
        needsPickup: np,
        memberCount: members.length || 1,
        earlyArrivalRequested: Boolean(hh.earlyArrivalRequested),
      };

      if (matchingLeg) {
        const ts =
          activeDirection === 'departure'
            ? matchingLeg.departureTime || matchingLeg.arrivalTime
            : matchingLeg.arrivalTime;
        readyToCluster.push({
          ...baseItem,
          carrierCode: matchingLeg.carrierCode,
          mode: matchingLeg.mode,
          terminalOrStation: matchingLeg.terminalOrStation,
          scheduledTime: ts ? new Date(ts).toISOString() : null,
        });
      } else if (np === 'yes') {
        flightDetailsPending.push(baseItem);
      }
    }

    readyToCluster.sort((a, b) => {
      const ta = a.scheduledTime ? new Date(a.scheduledTime).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.scheduledTime ? new Date(b.scheduledTime).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });

    return { readyToCluster, flightDetailsPending };
  }, [households, batches, activeDirection]);

  const queues = serverQueues || computedFallbackQueues;

  const hhMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const h of households) m.set(String(h._id), h);
    return m;
  }, [households]);

  const getBatchTravelNotes = useCallback(
    (batch: any): Array<{ householdId: string; householdName: string; note: string }> => {
      const stops = Array.isArray(batch?.memberStops) ? batch.memberStops : [];
      const seen = new Set<string>();
      const list: Array<{ householdId: string; householdName: string; note: string }> = [];
      for (const s of stops) {
        const hid = String(s?.householdId || '');
        if (!hid || seen.has(hid)) continue;
        seen.add(hid);
        const hh = hhMap.get(hid);
        const note = String(hh?.sectionNotes?.travel || '').trim();
        if (note) {
          list.push({
            householdId: hid,
            householdName: String(hh?.householdName || s?.householdName || s?.memberName || 'Family'),
            note,
          });
        }
      }
      return list;
    },
    [hhMap]
  );

  const uniqueHotels = useMemo(
    () => Array.from(new Set(rooms.map((r) => String(r.hotelName || 'Main Hotel')))).sort(),
    [rooms]
  );

  const arrivalBatches = useMemo(
    () => batches.filter((b) => (b.direction || 'arrival') === 'arrival'),
    [batches]
  );
  const departureBatches = useMemo(
    () => batches.filter((b) => b.direction === 'departure'),
    [batches]
  );
  const directionBatches = activeTab === 'departures' ? departureBatches : arrivalBatches;

  const selectedBatch = useMemo(
    () => batches.find((b) => String(b._id) === String(selectedBatchId)) || null,
    [batches, selectedBatchId]
  );

  // Filtered vehicles
  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directionBatches.filter((b) => {
      if (
        statusFilter === 'completed' &&
        !['picked_up', 'dropped'].includes(String(b.status || 'scheduled'))
      ) {
        return false;
      }
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'completed' &&
        String(b.status || 'scheduled') !== statusFilter
      ) {
        return false;
      }
      if (vehicleTypeFilter !== 'all' && String(b.vehicleType || 'suv') !== vehicleTypeFilter) return false;
      const hasDriver =
        Boolean(b.driverName) &&
        String(b.driverName).toLowerCase() !== 'unassigned driver' &&
        String(b.driverName).toLowerCase() !== 'unassigned';
      if (driverFilter === 'assigned' && !hasDriver) return false;
      if (driverFilter === 'unassigned' && hasDriver) return false;

      if (!q) return true;
      return (
        String(b.batchLabel || '').toLowerCase().includes(q) ||
        String(b.driverName || '').toLowerCase().includes(q) ||
        String(b.driverPhoneE164 || '').toLowerCase().includes(q) ||
        String(b.vehicleLabel || '').toLowerCase().includes(q) ||
        String(b.vehiclePlate || '').toLowerCase().includes(q) ||
        String(b.pickupGate || '').toLowerCase().includes(q) ||
        (b.memberStops || []).some(
          (s: any) =>
            String(s.memberName || '').toLowerCase().includes(q) ||
            String(s.householdName || '').toLowerCase().includes(q)
        )
      );
    });
  }, [directionBatches, search, statusFilter, vehicleTypeFilter, driverFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(t);
  }, [search]);

  const toggleSort = (col: 'time' | 'label' | 'stops') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'stops' ? 'desc' : 'asc');
    }
  };

  const sortedBatches = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const base = !q
      ? filteredBatches
      : directionBatches.filter((b: any) => {
          if (statusFilter === 'completed' && b.status !== 'picked_up' && b.status !== 'dropped') return false;
          if (statusFilter !== 'all' && statusFilter !== 'completed' && (b.status || 'scheduled') !== statusFilter) return false;
          if (vehicleTypeFilter !== 'all' && (b.vehicleType || 'suv') !== vehicleTypeFilter) return false;
          const hasDriver = Boolean(b.driverName) && !/^unassigned/i.test(String(b.driverName));
          if (driverFilter === 'assigned' && !hasDriver) return false;
          if (driverFilter === 'unassigned' && hasDriver) return false;
          return (
            String(b.vehicleLabel || b.batchLabel || '').toLowerCase().includes(q) ||
            String(b.vehiclePlate || '').toLowerCase().includes(q) ||
            String(b.driverName || '').toLowerCase().includes(q) ||
            String(b.pickupGate || '').toLowerCase().includes(q) ||
            (b.memberStops || []).some(
              (s: any) =>
                String(s.memberName || '').toLowerCase().includes(q) ||
                String(s.householdName || '').toLowerCase().includes(q)
            )
          );
        });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      if (sortBy === 'label') {
        return (
          String(a.vehicleLabel || a.batchLabel || '').localeCompare(
            String(b.vehicleLabel || b.batchLabel || '')
          ) * mult
        );
      }
      if (sortBy === 'stops') {
        return ((a.memberStops?.length || 0) - (b.memberStops?.length || 0)) * mult;
      }
      return (new Date(a.windowStart || 0).getTime() - new Date(b.windowStart || 0).getTime()) * mult;
    });
  }, [filteredBatches, directionBatches, debouncedSearch, statusFilter, vehicleTypeFilter, driverFilter, sortBy, sortDir]);

  const pickupsToolbar = useWeddingToolbarLayout(filterController, 980);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const pageSize = useSalonDynamicPageSize({
    layoutKey: `wedding-pickups-${studioMode}-${activeTab}`,
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'standard',
    deterministicTransition: true,
    extraTopOffset: 0,
    hasKpiRow: false,
    tableRowHeight: 62,
    gridCardHeight: 224,
    mobileCardHeight: 170,
    maxGridCols: 4,
    containerRef: listContainerRef,
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [
    studioMode,
    activeTab,
    debouncedSearch,
    statusFilter,
    vehicleTypeFilter,
    driverFilter,
    sortBy,
    sortDir,
    travelBucketFilter,
    travelReasonFilter,
    travelSideFilter,
    travelOriginFilter,
    travelSortBy,
  ]);

  const hhMemberCountById = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of households) {
      map.set(String(h._id), Array.isArray(h.members) && h.members.length > 0 ? h.members.length : 1);
    }
    return map;
  }, [households]);

  // Mode 2 filtered & chronologically sorted Guest Travel rows
  const filteredTravelRows = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return manifestRows.filter((row) => {
      if (travelBucketFilter !== 'all' && row.pickupBucket !== travelBucketFilter) return false;
      if (travelReasonFilter !== 'all' && row.bucketReason !== travelReasonFilter) return false;
      if (travelSideFilter !== 'all' && row.side !== travelSideFilter) return false;
      if (
        travelOriginFilter !== 'all' &&
        String(row.guestOrigin || 'outstation').toLowerCase() !== travelOriginFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(row.householdName || '').toLowerCase().includes(q) ||
        String(row.memberName || '').toLowerCase().includes(q) ||
        String(row.primaryPhoneE164 || '').toLowerCase().includes(q) ||
        String(row.carrierCode || '').toLowerCase().includes(q) ||
        String(row.originCity || '').toLowerCase().includes(q) ||
        String(row.destinationCity || '').toLowerCase().includes(q) ||
        String(row.terminalOrStation || '').toLowerCase().includes(q) ||
        String(row.assignedVehicleLabel || '').toLowerCase().includes(q) ||
        String(row.assignedDriverName || '').toLowerCase().includes(q)
      );
    });
  }, [
    manifestRows,
    travelBucketFilter,
    travelReasonFilter,
    travelSideFilter,
    travelOriginFilter,
    debouncedSearch,
  ]);

  const sortedTravelRows = useMemo(() => {
    const bucketRank: Record<string, number> = { confirmed: 0, pending: 1, declined: 2 };
    return [...filteredTravelRows].sort((a, b) => {
      if (travelSortBy === 'name_asc') {
        return String(a.householdName || '').localeCompare(String(b.householdName || ''));
      }
      if (travelSortBy === 'status') {
        const diff = (bucketRank[a.pickupBucket] ?? 9) - (bucketRank[b.pickupBucket] ?? 9);
        if (diff !== 0) return diff;
      }
      const hasA = Boolean(a.scheduledTime);
      const hasB = Boolean(b.scheduledTime);
      if (hasA !== hasB) return hasA ? -1 : 1;
      if (hasA && hasB) {
        const ta = new Date(a.scheduledTime!).getTime();
        const tb = new Date(b.scheduledTime!).getTime();
        if (ta !== tb) return travelSortBy === 'time_desc' ? tb - ta : ta - tb;
      }
      return String(a.householdName || '').localeCompare(String(b.householdName || ''));
    });
  }, [filteredTravelRows, travelSortBy]);

  const selectedTravelRow = useMemo(
    () => manifestRows.find((r) => r.rowKey === selectedTravelRowKey) || null,
    [manifestRows, selectedTravelRowKey]
  );

  const selectedTravelHouseholdIds = useMemo(() => {
    const keySet = new Set(selectedTravelRowKeys);
    const ids = new Set<string>();
    for (const r of manifestRows) {
      if (keySet.has(r.rowKey)) ids.add(r.householdId);
    }
    return Array.from(ids);
  }, [manifestRows, selectedTravelRowKeys]);

  const pendingTravelRowKeys = useMemo(
    () => sortedTravelRows.filter((r) => r.pickupBucket === 'pending').map((r) => r.rowKey),
    [sortedTravelRows]
  );

  const missingTimingHouseholdIds = useMemo(
    () =>
      Array.from(
        new Set(
          manifestRows
            .filter(
              (r) =>
                (r.bucketReason === 'flight_details_pending' ||
                  r.bucketReason === 'pickup_intent_pending') &&
                !r.whatsappOptOut
            )
            .map((r) => r.householdId)
        )
      ),
    [manifestRows]
  );

  const activeItems = sortedBatches;
  const paginated = useMemo(
    () => paginateSalonItems(activeItems, currentPage, pageSize),
    [activeItems, currentPage, pageSize]
  );
  const travelPaginated = useMemo(
    () => paginateSalonItems(sortedTravelRows, currentPage, pageSize),
    [sortedTravelRows, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: activeItems,
    getItemId: (item: any) => String(item._id),
    activeId: selectedBatchId,
    pageSize,
    currentPage: paginated.safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    selectedBatchId,
    isInspectorOpen && viewMode !== 'atlas'
  );

  const atlasPickupItems = useMemo(() => {
    return sortedBatches.map((b: any, index) => {
      const sk = (b.status || 'scheduled') as BatchStatus;
      const meta = STATUS_META[sk] || STATUS_META.scheduled;
      const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
      return {
        id: String(b._id),
        index,
        title: b.vehicleLabel || b.batchLabel,
        subtitle: `${formatVehicleType(b.vehicleType)} · ${b.pickupGate || 'Main Arrival Gate'} · ${stops.length} ${pluralize(stops.length, 'stop')}`,
        metric: formatDateTime(b.windowStart, venueTimezone),
        statusLabel: meta.label,
        statusBadgeClass: meta.badgeClass,
        secondaryBadge: b.driverName || 'Needs Driver',
        domainGroup: meta.label,
        dateValue: b.windowStart,
        isSelected: String(selectedBatchId) === String(b._id) && isInspectorOpen,
      };
    });
  }, [sortedBatches, selectedBatchId, isInspectorOpen, venueTimezone]);

  const resetAllPickupFilters = () => {
    if (studioMode === 'travel') {
      setTravelBucketFilter('all');
      setTravelReasonFilter('all');
      setTravelSideFilter('all');
      setTravelOriginFilter('all');
      setTravelSortBy('time_asc');
    } else {
      setStatusFilter('all');
      setVehicleTypeFilter('all');
      setDriverFilter('all');
      setSortBy('time');
      setSortDir('asc');
    }
    setSearch('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  // KPI metrics
  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (studioMode === 'travel') {
      if (travelBucketFilter !== 'all') c++;
      if (travelReasonFilter !== 'all') c++;
      if (travelSideFilter !== 'all') c++;
      if (travelOriginFilter !== 'all') c++;
      if (travelSortBy !== 'time_asc') c++;
    } else {
      if (statusFilter !== 'all') c++;
      if (vehicleTypeFilter !== 'all') c++;
      if (driverFilter !== 'all') c++;
      if (sortBy !== 'time' || sortDir !== 'asc') c++;
    }
    return c;
  }, [
    studioMode,
    statusFilter,
    vehicleTypeFilter,
    driverFilter,
    sortBy,
    sortDir,
    travelBucketFilter,
    travelReasonFilter,
    travelSideFilter,
    travelOriginFilter,
    travelSortBy,
  ]);

  // Households eligible for vehicle assignment (prioritize needsPickup !== 'not_needed')
  const assignableHouseholds = useMemo(() => {
    return [...households].sort((a, b) => {
      const score = (h: any) => (h.needsPickup === 'yes' ? 0 : h.guestOrigin !== 'local' ? 1 : 2);
      const diff = score(a) - score(b);
      if (diff !== 0) return diff;
      return String(a.householdName || '').localeCompare(String(b.householdName || ''));
    });
  }, [households]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  const openCreateVehicle = (preselectHouseholdIds: string[] = []) => {
    setSelectedBatchId(null);
    setVehDirection(activeDirection);
    setVehType('suv');
    setVehLabel('');
    setVehPlate('');
    setVehCapacity('6');
    setVehBatchLabel('');
    setVehPickupGate(activeDirection === 'departure' ? 'Main Hotel Porch' : 'Arrival Gate 1');
    setVehWindowStart('');
    setVehDriverName('');
    setVehDriverPhone('');
    setVehStatus('scheduled');
    setVehNotes('');
    setVehSelectedHouseholdIds(preselectHouseholdIds);
    setInspectorMode('create_batch');
  };

  const openViewVehicle = (batch: any) => {
    setSelectedBatchId(String(batch._id));
    setQuickAssignHhId('');
    setConfirmDeleteOpen(false);
    setInspectorMode('view_batch');
  };

  const openEditVehicle = (batch: any) => {
    setSelectedBatchId(String(batch._id));
    setVehDirection((batch.direction || 'arrival') as 'arrival' | 'departure');
    setVehType((batch.vehicleType || 'suv') as VehicleType);
    setVehLabel(batch.vehicleLabel || '');
    setVehPlate(batch.vehiclePlate || '');
    setVehCapacity(String(batch.capacity || VEHICLE_DEFAULT_CAPACITY[(batch.vehicleType as VehicleType) || 'suv'] || 6));
    setVehBatchLabel(batch.batchLabel || '');
    setVehPickupGate(batch.pickupGate || 'Arrival Gate 1');
    setVehWindowStart(toDatetimeLocalValue(batch.windowStart));
    const dn = String(batch.driverName || '');
    setVehDriverName(dn.toLowerCase() === 'unassigned driver' ? '' : dn);
    setVehDriverPhone(batch.driverPhoneE164 || '');
    setVehStatus((batch.status || 'scheduled') as BatchStatus);
    setVehNotes(batch.notes || '');
    const assignedIds: string[] = Array.from(
      new Set((batch.memberStops || []).map((s: any) => String(s.householdId)).filter(Boolean))
    );
    setVehSelectedHouseholdIds(assignedIds);
    setInspectorMode('edit_batch');
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const parsedCap = Math.max(1, Math.min(100, Number(vehCapacity) || VEHICLE_DEFAULT_CAPACITY[vehType] || 6));
      const payload: Record<string, any> = {
        direction: vehDirection,
        vehicleType: vehType,
        vehicleLabel: vehLabel.trim() || `${formatVehicleType(vehType)} Transfer`,
        vehiclePlate: vehPlate.trim() || undefined,
        capacity: parsedCap,
        batchLabel: vehBatchLabel.trim() || undefined,
        pickupGate: vehPickupGate.trim() || (vehDirection === 'departure' ? 'Main Hotel Porch' : 'Arrival Gate 1'),
        windowStart: vehWindowStart ? new Date(vehWindowStart).toISOString() : undefined,
        driverName: vehDriverName.trim() || 'Unassigned Driver',
        driverPhoneE164: vehDriverPhone.trim(),
        status: vehStatus,
        notes: vehNotes.trim() || undefined,
      };

      if (inspectorMode === 'create_batch') {
        payload.householdIds = vehSelectedHouseholdIds;
        const created = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/pickup-batches`,
          { method: 'POST', body: JSON.stringify(payload) }
        );
        const newBatch = created?.batch;
        setNotice(`Added vehicle "${newBatch?.vehicleLabel || payload.vehicleLabel}".`);
        if (newBatch?._id) {
          setSelectedBatchId(String(newBatch._id));
          setInspectorMode('view_batch');
        } else {
          setInspectorMode(null);
        }
      } else if (inspectorMode === 'edit_batch' && selectedBatch) {
        const existingIds = new Set<string>(
          (selectedBatch.memberStops || []).map((s: any) => String(s.householdId)).filter(Boolean)
        );
        const nextIds = new Set<string>(vehSelectedHouseholdIds);
        const addHouseholdIds = Array.from(nextIds).filter((id) => !existingIds.has(id));
        const removeHouseholdIds = Array.from(existingIds).filter((id) => !nextIds.has(id));
        if (addHouseholdIds.length > 0) payload.addHouseholdIds = addHouseholdIds;
        if (removeHouseholdIds.length > 0) payload.removeHouseholdIds = removeHouseholdIds;

        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/pickup-batches/${encodeURIComponent(selectedBatch._id)}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        setNotice(`Saved vehicle "${payload.vehicleLabel}".`);
        setInspectorMode('view_batch');
      }

      await onRefresh();
      await fetchQueues();
      await fetchTravelManifest();
    } catch (err: any) {
      setNotice(err?.message || 'Could not save vehicle details');
    } finally {
      setBusy(false);
    }
  };

  const handlePatchBatchQuick = async (batchId: string, body: Record<string, any>, successMsg: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickup-batches/${encodeURIComponent(batchId)}`,
        { method: 'PATCH', body: JSON.stringify(body) }
      );
      setNotice(successMsg);
      await onRefresh();
      await fetchQueues();
      await fetchTravelManifest();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update vehicle dispatch');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVehicle = async () => {
    if (!selectedBatch?._id) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickup-batches/${encodeURIComponent(selectedBatch._id)}`,
        { method: 'DELETE' }
      );
      setNotice(`Removed vehicle "${selectedBatch.vehicleLabel || selectedBatch.batchLabel}".`);
      setConfirmDeleteOpen(false);
      setSelectedBatchId(null);
      setInspectorMode(null);
      await onRefresh();
      await fetchQueues();
      await fetchTravelManifest();
    } catch (err: any) {
      setNotice(err?.message || 'Could not delete vehicle');
    } finally {
      setBusy(false);
    }
  };

  const openWabaReminder = (householdIds: string[]) => {
    setWabaConfig({ mode: 'travel_reminder', householdIds });
    setInspectorMode('waba_dispatch');
  };

  const openWabaDriverCard = (batch: any, stop?: any) => {
    const ids = stop?.householdId
      ? [String(stop.householdId)]
      : Array.from(
          new Set<string>(
            (Array.isArray(batch?.memberStops) ? batch.memberStops : [])
              .map((s: any) => String(s?.householdId || ''))
              .filter(Boolean)
          )
        );
    setWabaConfig({ mode: 'driver_card', batch, householdIds: ids });
    setInspectorMode('waba_dispatch');
  };

  const handleQuickAssignVehicle = (householdId: string, batchId: string, memberId?: string) => {
    const targetBatch = batches.find((b) => String(b._id) === String(batchId));
    const hh = hhMap.get(String(householdId));
    void handlePatchBatchQuick(
      batchId,
      { addHouseholdIds: [householdId], ...(memberId ? { memberId } : {}) },
      `Assigned ${hh?.householdName || 'family'} to ${targetBatch?.vehicleLabel || 'vehicle'}.`
    );
  };

  const handleBulkAssignToVehicle = async () => {
    if (!bulkTargetBatchId || selectedTravelHouseholdIds.length === 0 || isReadOnly || busy) return;
    const targetBatch = batches.find((b) => String(b._id) === String(bulkTargetBatchId));
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickup-batches/${encodeURIComponent(bulkTargetBatchId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ addHouseholdIds: selectedTravelHouseholdIds }),
        }
      );
      setNotice(
        `Assigned ${selectedTravelHouseholdIds.length} ${pluralize(
          selectedTravelHouseholdIds.length,
          'family',
          'families'
        )} to ${targetBatch?.vehicleLabel || 'vehicle'}.`
      );
      setSelectedTravelRowKeys([]);
      setBulkTargetBatchId('');
      if (targetBatch?._id) {
        setSelectedBatchId(String(targetBatch._id));
        setInspectorMode('view_batch');
      } else {
        setInspectorMode(null);
      }
      await onRefresh();
      await fetchQueues();
      await fetchTravelManifest();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to assign selected families');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadVehicleSample = async () => {
    if (!wedding?._id || downloadingSample) return;
    setDownloadingSample(true);
    setNotice(null);
    try {
      const slugSafe =
        String(wedding?.subdomainSlug || wedding?.title || 'wedding')
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || 'wedding';
      await weddingApiDownload(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/import-sample`,
        `${slugSafe}-vehicles-sample.csv`
      );
      setExportMenuAnchorEl(null);
      setNotice('Downloaded Vehicles & Drivers Sample Sheet (.csv).');
    } catch (err: any) {
      setNotice(err?.message || 'Could not download sample vehicle sheet');
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleUploadVehicleFile = async (file: File) => {
    if (!wedding?._id || isReadOnly || importingVehicles) return;
    setImportingVehicles(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('defaultDirection', activeDirection);
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/import-file`,
        { method: 'POST', body: fd }
      );
      const created = Number(res?.createdCount || 0);
      const skipped = Number(res?.skippedCount || 0);
      const errPreview =
        Array.isArray(res?.errors) && res.errors[0]?.reason ? ` (${res.errors[0].reason})` : '';
      setExportMenuAnchorEl(null);
      setNotice(
        created > 0
          ? `Imported ${created} ${pluralize(created, 'vehicle')}${skipped > 0 ? ` · ${skipped} skipped${errPreview}` : ''}.`
          : `No new vehicles imported (${skipped} skipped${errPreview}).`
      );
      await onRefresh();
      await fetchQueues();
      await fetchTravelManifest();
    } catch (err: any) {
      setNotice(err?.message || 'Could not import vehicle sheet');
    } finally {
      setImportingVehicles(false);
    }
  };

  const handleDownloadPickupXlsx = async () => {
    if (!wedding?._id || exportDownloadLockRef.current) return;
    exportDownloadLockRef.current = true;
    setDownloadingExportKey('pickup_xlsx');
    setNotice(null);
    try {
      const slugSafe =
        String(wedding?.subdomainSlug || wedding?.title || 'wedding')
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || 'wedding';
      await weddingApiDownload(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/exports/pickup?format=xlsx`,
        `${slugSafe}-pickup-travel-schedule.xlsx`
      );
      setExportMenuAnchorEl(null);
      setNotice(t('msg_pickup_schedule_downloaded'));
    } catch (err: any) {
      setNotice(err?.message || t('msg_sheet_download_failed'));
    } finally {
      exportDownloadLockRef.current = false;
      setDownloadingExportKey(null);
    }
  };

  const handleExportDriverSheetCsv = useCallback(() => {
    if (exportDownloadLockRef.current) return;
    exportDownloadLockRef.current = true;
    setDownloadingExportKey('driver_csv');
    try {
      const csvEscape = (val: unknown) => {
        const s = String(val ?? '');
        const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const header = [
        'Direction',
        'Vehicle Label',
        'Vehicle Type',
        'Number Plate',
        'Capacity',
        'Assigned Pax',
        'Driver Name',
        'Driver Phone',
        'Pickup Gate',
        `Scheduled Time (${venueTimezone})`,
        'Status',
        'Families',
        'Notes',
      ];
      const rows = sortedBatches.map((b: any) => {
        const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
        const pax = stops.reduce(
          (sum: number, st: any) => sum + (Number(st.paxCount) || hhMemberCountById.get(String(st.householdId)) || 1),
          0
        );
        const families = stops.map((s: any) => s.householdName || s.memberName || '').filter(Boolean).join('; ');
        const dirLabel = (b.direction || activeDirection) === 'departure' ? 'Departure' : 'Arrival';
        return [
          dirLabel,
          b.vehicleLabel || b.batchLabel || '',
          formatVehicleType(b.vehicleType),
          b.vehiclePlate || '',
          b.capacity || '',
          pax,
          b.driverName || '',
          b.driverPhoneE164 || '',
          b.pickupGate || '',
          b.windowStart ? formatDateTime(b.windowStart, venueTimezone) : '',
          (STATUS_META[(b.status || 'scheduled') as BatchStatus] || STATUS_META.scheduled).label,
          families,
          b.notes || '',
        ]
          .map(csvEscape)
          .join(',');
      });
      const csvContent = `\uFEFF${[header.map(csvEscape).join(','), ...rows].join('\r\n')}`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slugSafe =
        String(wedding?.subdomainSlug || wedding?.title || 'wedding')
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || 'wedding';
      a.download = `${slugSafe}-${activeTab}-driver-sheet.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMenuAnchorEl(null);
      setNotice(
        sortedBatches.length === 0
          ? `Exported empty Driver Dispatch Sheet (.csv) template for ${activeTab}.`
          : `Exported ${sortedBatches.length} ${pluralize(sortedBatches.length, 'vehicle')} to Driver Dispatch Sheet (.csv).`
      );
    } finally {
      exportDownloadLockRef.current = false;
      setDownloadingExportKey(null);
    }
  }, [sortedBatches, hhMemberCountById, activeDirection, activeTab, venueTimezone, wedding?.subdomainSlug, wedding?.title]);

  // ── WeddingPagedForm Blocks: Add / Edit Vehicle & Driver (Height-Budgeted) ──
  const vehicleFormBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'veh-type-row',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Trip Type</span>
            <SalonSelect
              aria-label="Trip direction"
              value={vehDirection}
              onChange={(e) => setVehDirection(e.target.value as 'arrival' | 'departure')}
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="arrival">Arrival Pickup</option>
              <option value="departure">Departure Drop</option>
            </SalonSelect>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Vehicle Type</span>
            <SalonSelect
              aria-label="Vehicle type"
              value={vehType}
              onChange={(e) => {
                const next = e.target.value as VehicleType;
                setVehType(next);
                setVehCapacity(String(VEHICLE_DEFAULT_CAPACITY[next] || 6));
              }}
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="sedan">Sedan (4 pax)</option>
              <option value="suv">SUV / Innova (6 pax)</option>
              <option value="tempo_traveller">Tempo Traveller (12 pax)</option>
              <option value="bus">Bus (32 pax)</option>
              <option value="coach">Luxury Coach (40 pax)</option>
              <option value="other">Other Vehicle</option>
            </SalonSelect>
          </div>
        </div>
      ),
    },
    {
      id: 'veh-label',
      content: (
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Vehicle Name / Label
          </span>
          <input
            type="text"
            required
            value={vehLabel}
            onChange={(e) => setVehLabel(e.target.value)}
            placeholder="e.g. Innova Crysta #1 or Tempo Traveller A"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'veh-plate-cap',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Number Plate
            </span>
            <input
              type="text"
              value={vehPlate}
              onChange={(e) => setVehPlate(e.target.value.toUpperCase())}
              placeholder="RJ-27-TA-4401"
              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono tabular-nums`}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Seat Capacity
            </span>
            <input
              type="number"
              min={1}
              max={100}
              value={vehCapacity}
              onChange={(e) => setVehCapacity(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'veh-gate',
      content: (
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Pickup / Drop Point
          </span>
          <input
            type="text"
            value={vehPickupGate}
            onChange={(e) => setVehPickupGate(e.target.value)}
            placeholder="Airport Gate 2"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'veh-schedule',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Scheduled Date
            </span>
            <SalonDatePicker
              aria-label="Scheduled Pickup Date"
              value={vehWindowStart ? vehWindowStart.slice(0, 10) : ''}
              onChange={(e) => {
                const nextDate = e.target.value;
                if (!nextDate) {
                  setVehWindowStart('');
                  return;
                }
                const currentTime = vehWindowStart && vehWindowStart.length >= 16 ? vehWindowStart.slice(11, 16) : '12:00';
                setVehWindowStart(`${nextDate}T${currentTime}`);
              }}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Time ({venueTimezone})
            </span>
            <SalonTimePicker
              aria-label="Scheduled Pickup Time"
              disabled={!vehWindowStart || !vehWindowStart.slice(0, 10)}
              value={vehWindowStart && vehWindowStart.length >= 16 ? vehWindowStart.slice(11, 16) : ''}
              onChange={(e) => {
                const nextTime = e.target.value;
                const datePart = vehWindowStart ? vehWindowStart.slice(0, 10) : '';
                if (!datePart) return;
                setVehWindowStart(nextTime ? `${datePart}T${nextTime}` : '');
              }}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'veh-driver',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Driver Name</span>
            <input
              type="text"
              value={vehDriverName}
              onChange={(e) => setVehDriverName(e.target.value)}
              placeholder="e.g. Mahendra Singh"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Driver Phone</span>
            <input
              type="tel"
              value={vehDriverPhone}
              onChange={(e) => setVehDriverPhone(e.target.value)}
              placeholder="+91 98290 11223"
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'veh-status-title',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">Dispatch Status</span>
            <SalonSelect
              aria-label="Dispatch status"
              value={vehStatus}
              onChange={(e) => setVehStatus(e.target.value as BatchStatus)}
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="scheduled">Scheduled</option>
              <option value="en_route">En Route</option>
              <option value="picked_up">Picked Up</option>
              <option value="dropped">Dropped Off</option>
            </SalonSelect>
          </div>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Batch Title (Optional)
            </span>
            <input
              type="text"
              value={vehBatchLabel}
              onChange={(e) => setVehBatchLabel(e.target.value)}
              placeholder="Auto-generated if empty"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'veh-assign-guests',
      content: (
        <div className="space-y-1.5">
          {(() => {
            const selectedPax = vehSelectedHouseholdIds.reduce(
              (sum, hhId) => sum + (hhMemberCountById.get(hhId) || 1),
              0
            );
            const cap = Number(vehCapacity) || 0;
            const isOver = cap > 0 && selectedPax > cap;
            return (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Assign Guest Families ({vehSelectedHouseholdIds.length} · {selectedPax} pax)
                </span>
                {isOver && (
                  <span className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                    Exceeds {cap} seats by {selectedPax - cap}
                  </span>
                )}
              </div>
            );
          })()}
          <div className="max-h-36 overflow-y-auto scrollbar-none space-y-1 rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-1.5">
            {assignableHouseholds.map((hh) => {
              const hhId = String(hh._id);
              const selected = vehSelectedHouseholdIds.includes(hhId);
              return (
                <button
                  key={hhId}
                  type="button"
                  onClick={() =>
                    setVehSelectedHouseholdIds((prev) =>
                      prev.includes(hhId) ? prev.filter((id) => id !== hhId) : [...prev, hhId]
                    )
                  }
                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11.5px] font-medium flex items-center justify-between gap-2 transition cursor-pointer ${
                    selected
                      ? 'bg-teal-700 dark:bg-teal-600 text-white'
                      : 'hover:bg-slate-100/90 dark:hover:bg-[#17181b] text-slate-800 dark:text-zinc-200'
                  }`}
                >
                  <span className="truncate">
                    {hh.householdName} ({(hh.members || []).length || 1} pax)
                  </span>
                  <span className="shrink-0 inline-flex items-center gap-1 text-[10px] opacity-85">
                    {hh.needsPickup === 'yes'
                      ? 'Needs Pickup'
                      : hh.guestOrigin
                      ? formatGuestTravelOriginLabel(hh.guestOrigin)
                      : ''}
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
            {assignableHouseholds.length === 0 && (
              <p className="py-3 text-center text-[11px] text-slate-500 dark:text-zinc-400">
                No guest families added yet
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'veh-notes',
      content: (
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Driver / Desk Notes</span>
          <textarea
            rows={2}
            value={vehNotes}
            onChange={(e) => setVehNotes(e.target.value)}
            placeholder="Placard text, luggage rack, special instructions"
            className={WEDDING_SLATE_TEXTAREA_CLASS}
          />
        </label>
      ),
    },
  ];

  // Filter Drawer Content
  const filterDrawerContent = (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Filters</span>
        <div className="flex items-center gap-1 shrink-0">
          {(activeFilterCount > 0 || search.trim() !== '') && (
            <button
              type="button"
              onClick={resetAllPickupFilters}
              className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
            >
              Reset
            </button>
          )}
          {filterController.mode !== 'overlay' && (
            <button
              type="button"
              aria-label="Hide filters"
              data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters' : 'Close Filters'}
              onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
              className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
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
          layoutId={`wedding-pickups-atlas-${studioMode}-${activeTab}`}
          domainLabel={studioMode === 'travel' ? 'Readiness' : 'Status'}
          hasDateValues
          isVisible={viewMode === 'atlas'}
        />

        {studioMode === 'travel' ? (
          <>
            <SalonFilterDisclosureSection
              title="Travel & RSVP Status"
              isOpen={travelBucketSectionOpen}
              onToggle={() => setTravelBucketSectionOpen((v) => !v)}
              summary={
                travelReasonFilter !== 'all'
                  ? travelReasonFilter.replace(/_/g, ' ')
                  : travelBucketFilter === 'all'
                  ? 'All'
                  : travelBucketFilter === 'confirmed'
                  ? 'Confirmed'
                  : travelBucketFilter === 'pending'
                  ? 'Pending'
                  : 'Declined'
              }
            >
              <div className="space-y-1">
                {(
                  [
                    { value: 'all', label: `All Families (${manifestCounts.total})` },
                    { value: 'confirmed', label: `Confirmed Pickup (${manifestCounts.confirmed})` },
                    { value: 'pending', label: `Pending (${manifestCounts.pending})` },
                    { value: 'declined', label: `Declined / No Pickup (${manifestCounts.declined})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setTravelBucketFilter(opt.value);
                      setTravelReasonFilter('all');
                    }}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      travelBucketFilter === opt.value && travelReasonFilter === 'all'
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1">
                  {(
                    [
                      { value: 'ready_to_assign', label: 'Ready for Vehicle' },
                      { value: 'flight_details_pending', label: 'Timing Missing' },
                      { value: 'self_arranged', label: 'Own Transport' },
                      { value: 'rsvp_declined', label: 'RSVP Declined' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.value}
                      type="button"
                      onClick={() => {
                        setTravelReasonFilter((prev) => (prev === sub.value ? 'all' : sub.value));
                        setTravelBucketFilter('all');
                      }}
                      className={`tahoe-touch-target relative w-full min-h-[36px] lg:min-h-[28px] px-2.5 py-1 rounded-xl flex items-center justify-between text-left text-[11.5px] transition cursor-pointer ${
                        travelReasonFilter === sub.value
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold'
                          : 'text-slate-600 dark:text-zinc-400 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Guest Side"
              isOpen={travelSideSectionOpen}
              onToggle={() => setTravelSideSectionOpen((v) => !v)}
              summary={travelSideFilter === 'all' ? 'All' : travelSideFilter}
            >
              <div className="space-y-1">
                {(['all', 'Bride', 'Groom', 'Both'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setTravelSideFilter(side)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      travelSideFilter === side
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {side === 'all' ? 'All Sides' : side === 'Both' ? 'Both / Common' : `${side} Side`}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Guest Geography"
              isOpen={travelOriginSectionOpen}
              onToggle={() => setTravelOriginSectionOpen((v) => !v)}
              summary={
                travelOriginFilter === 'all' ? 'All' : formatGuestTravelOriginLabel(travelOriginFilter)
              }
            >
              <div className="space-y-1">
                {(
                  [
                    { value: 'all', label: 'All Geographies' },
                    { value: 'outstation', label: 'Domestic' },
                    { value: 'nri', label: 'NRI / International' },
                    { value: 'local', label: 'Native' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTravelOriginFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      travelOriginFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterSortSection
              title="Sort By"
              isOpen={travelSortSectionOpen}
              onToggle={() => setTravelSortSectionOpen((v) => !v)}
              activeValue={travelSortBy}
              activeDirection={travelSortBy === 'time_desc' ? 'desc' : 'asc'}
              defaultValue="time_asc"
              options={[
                { value: 'time_asc', label: 'Earliest Timing First', direction: 'asc' },
                { value: 'time_desc', label: 'Latest Timing First', direction: 'desc' },
                { value: 'name_asc', label: 'Family Name (A–Z)', direction: 'asc' },
                { value: 'status', label: 'Readiness Priority', direction: 'asc' },
              ]}
              onSelect={(val) => setTravelSortBy(val as GuestTravelSortKey)}
            />
          </>
        ) : (
          <>
          <SalonFilterDisclosureSection
              title="Dispatch Status"
              isOpen={statusSectionOpen}
              onToggle={() => setStatusSectionOpen((v) => !v)}
              summary={
                statusFilter === 'all'
                  ? 'All'
                  : statusFilter === 'scheduled'
                  ? 'Scheduled'
                  : statusFilter === 'en_route'
                  ? 'En Route'
                  : statusFilter === 'picked_up'
                  ? 'Picked Up'
                  : statusFilter === 'dropped'
                  ? 'Dropped Off'
                  : 'Picked Up / Dropped'
              }
            >
              <div className="space-y-1">
                {(
                  [
                    { value: 'all', label: 'All Statuses' },
                    { value: 'scheduled', label: 'Scheduled' },
                    { value: 'en_route', label: 'En Route' },
                    { value: 'picked_up', label: 'Picked Up' },
                    { value: 'dropped', label: 'Dropped Off' },
                    { value: 'completed', label: 'Picked Up / Dropped' },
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
                    {opt.label}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Vehicle Type"
              isOpen={vehicleSectionOpen}
              onToggle={() => setVehicleSectionOpen((v) => !v)}
            >
              <div className="space-y-1">
                {(
                  [
                    { value: 'all', label: 'All Vehicles' },
                    { value: 'sedan', label: 'Sedan' },
                    { value: 'suv', label: 'SUV / Innova' },
                    { value: 'tempo_traveller', label: 'Tempo Traveller' },
                    { value: 'bus', label: 'Bus' },
                    { value: 'coach', label: 'Coach' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVehicleTypeFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      vehicleTypeFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Driver Assignment"
              isOpen={driverSectionOpen}
              onToggle={() => setDriverSectionOpen((v) => !v)}
            >
              <div className="space-y-1">
                {(
                  [
                    { value: 'all', label: 'Any' },
                    { value: 'assigned', label: 'Driver Assigned' },
                    { value: 'unassigned', label: 'Needs Driver' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDriverFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      driverFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterSortSection
              title="Sort By"
              isOpen={sortSectionOpen}
              onToggle={() => setSortSectionOpen((v) => !v)}
              activeValue={sortBy}
              activeDirection={sortDir}
              defaultValue="time"
              options={[
                { value: 'time', label: 'Pickup Window Time', direction: sortBy === 'time' ? sortDir : 'asc' },
                { value: 'label', label: 'Vehicle Name (A–Z)', direction: sortBy === 'label' ? sortDir : 'asc' },
                { value: 'stops', label: 'Most Families Assigned', direction: sortBy === 'stops' ? sortDir : 'desc' },
              ]}
              onSelect={(val) => toggleSort(val as 'time' | 'label' | 'stops')}
            />
          </>
        )}
      </div>
    </div>
  );

  const totalQueueCount = queues.readyToCluster.length + queues.flightDetailsPending.length;
  const dirScheduledCount = directionBatches.filter((b) => (b.status || 'scheduled') === 'scheduled').length;
  const dirEnRouteCount = directionBatches.filter((b) => b.status === 'en_route').length;
  const dirPickedUpCount = directionBatches.filter((b) => b.status === 'picked_up').length;
  const dirDroppedCount = directionBatches.filter((b) => b.status === 'dropped').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      <input
        ref={vehicleFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadVehicleFile(f);
        }}
      />

      {studioMode === 'travel' ? (
        <WeddingHeaderSummaryWidget
          sectionKey="pickups"
          portalTarget={headerWidgetSlot}
          title={activeTab === 'departures' ? 'Departure Travel List' : 'Arrival Travel List'}
          total={manifestCounts.total}
          subtitle={`${manifestCounts.readyToAssign} ready · ${manifestCounts.detailsMissing} timing pending`}
          isAllActive={travelBucketFilter === 'all' && travelReasonFilter === 'all'}
          onResetFilter={() => {
            setTravelBucketFilter('all');
            setTravelReasonFilter('all');
            setCurrentPage(1);
          }}
          secondaryAction={
            !isReadOnly && missingTimingHouseholdIds.length > 0
              ? {
                  label: 'Remind Missing',
                  count: missingTimingHouseholdIds.length,
                  tone: 'amber',
                  isActive: inspectorMode === 'waba_dispatch' && wabaConfig?.mode === 'travel_reminder',
                  onClick: () => openWabaReminder(missingTimingHouseholdIds),
                }
              : undefined
          }
          segments={[
            {
              id: 'confirmed',
              label: 'Confirmed',
              count: manifestCounts.confirmed,
              tone: 'emerald',
              isActive: travelBucketFilter === 'confirmed',
              onSelect: () => {
                setTravelReasonFilter('all');
                setTravelBucketFilter((prev) => (prev === 'confirmed' ? 'all' : 'confirmed'));
                setCurrentPage(1);
              },
            },
            {
              id: 'pending',
              label: 'Pending',
              count: manifestCounts.pending,
              tone: 'amber',
              isActive: travelBucketFilter === 'pending',
              onSelect: () => {
                setTravelReasonFilter('all');
                setTravelBucketFilter((prev) => (prev === 'pending' ? 'all' : 'pending'));
                setCurrentPage(1);
              },
            },
            {
              id: 'declined',
              label: 'Declined',
              count: manifestCounts.declined,
              tone: 'rose',
              isActive: travelBucketFilter === 'declined',
              onSelect: () => {
                setTravelReasonFilter('all');
                setTravelBucketFilter((prev) => (prev === 'declined' ? 'all' : 'declined'));
                setCurrentPage(1);
              },
            },
          ]}
        />
      ) : (
        <WeddingHeaderSummaryWidget
          sectionKey="pickups"
          portalTarget={headerWidgetSlot}
          title={activeTab === 'departures' ? 'Departure Vehicles' : 'Arrival Vehicles'}
          total={directionBatches.length}
          subtitle={`${batches.length} total fleet`}
          isAllActive={statusFilter === 'all'}
          onResetFilter={() => {
            setStatusFilter('all');
            setCurrentPage(1);
          }}
          secondaryAction={
            queues.flightDetailsPending.length > 0
              ? {
                  label: 'Pending Flights',
                  count: queues.flightDetailsPending.length,
                  tone: 'amber',
                  isActive: false,
                  onClick: () => {
                    setStudioMode('travel');
                    setTravelBucketFilter('pending');
                    setTravelReasonFilter('flight_details_pending');
                    setCurrentPage(1);
                  },
                }
              : queues.readyToCluster.length > 0
                ? {
                    label: 'Ready to Assign',
                    count: queues.readyToCluster.length,
                    tone: 'teal',
                    isActive: false,
                    onClick: () => {
                      setStudioMode('travel');
                      setTravelBucketFilter('confirmed');
                      setTravelReasonFilter('ready_to_assign');
                      setCurrentPage(1);
                    },
                  }
                : undefined
          }
          segments={[
            {
              id: 'scheduled',
              label: 'Scheduled',
              count: dirScheduledCount,
              tone: 'slate',
              isActive: statusFilter === 'scheduled',
              onSelect: () => {
                setStatusFilter((prev) => (prev === 'scheduled' ? 'all' : 'scheduled'));
                setCurrentPage(1);
              },
            },
            {
              id: 'en_route',
              label: 'En Route',
              count: dirEnRouteCount,
              tone: 'teal',
              isActive: statusFilter === 'en_route',
              onSelect: () => {
                setStatusFilter((prev) => (prev === 'en_route' ? 'all' : 'en_route'));
                setCurrentPage(1);
              },
            },
            {
              id: 'picked_up',
              label: 'Picked Up',
              count: dirPickedUpCount,
              tone: 'amber',
              isActive: statusFilter === 'picked_up',
              onSelect: () => {
                setStatusFilter((prev) => (prev === 'picked_up' ? 'all' : 'picked_up'));
                setCurrentPage(1);
              },
            },
            {
              id: 'dropped',
              label: 'Dropped Off',
              count: dirDroppedCount,
              tone: 'emerald',
              isActive: statusFilter === 'dropped',
              onSelect: () => {
                setStatusFilter((prev) => (prev === 'dropped' ? 'all' : 'dropped'));
                setCurrentPage(1);
              },
            },
          ]}
        />
      )}

      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          {filterDrawerContent}
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          {(() => {
            const hasNeedsReview = ocrNeedsReviewCount > 0 && inspectorMode !== 'ocr_review';

            return (
              <SalonToolbarBar
                workspaceId="wedding-os-workspace"
                compact={pickupsToolbar.isCompact}
                nowrap={pickupsToolbar.useSingleRow}
                onWidthChange={pickupsToolbar.setToolbarWidth}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      activeCount={activeFilterCount}
                      compact={pickupsToolbar.isCompact}
                      isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                      onClick={filterController.toggleFilters}
                    />
                  )}
                  <SalonSegmentedControl
                    layoutId="wedding-pickups-studio-mode"
                    ariaLabel="Pickups and guest travel mode"
                    equalWidth={false}
                    className="shrink-0 [@media(pointer:coarse)]:!h-[40px]"
                    buttonClassName="px-2.5 sm:px-3"
                    value={studioMode}
                    onChange={(v) => {
                      setStudioMode(v as 'vehicles' | 'travel');
                      setCurrentPage(1);
                    }}
                    options={[
                      {
                        value: 'vehicles',
                        label: `Vehicles (${directionBatches.length})`,
                      },
                      {
                        value: 'travel',
                        label: `Guest Travel (${manifestCounts.total || households.length})`,
                      },
                    ]}
                  />
                  <SalonSegmentedControl
                    layoutId="wedding-pickups-2tabs-v25"
                    ariaLabel="Arrivals or departures direction"
                    equalWidth={false}
                    className="shrink-0 [@media(pointer:coarse)]:!h-[40px]"
                    buttonClassName="px-2.5 sm:px-3"
                    value={activeTab}
                    onChange={(v) => setActiveTab(v as 'arrivals' | 'departures')}
                    options={[
                      {
                        value: 'arrivals',
                        label: 'Arrivals',
                        onDoubleClick: () => setActiveTab('departures'),
                      },
                      {
                        value: 'departures',
                        label: 'Departures',
                        onDoubleClick: () => setActiveTab('arrivals'),
                      },
                    ]}
                  />
                  <SalonToolbarSearch
                    value={search}
                    onChange={setSearch}
                    compact={pickupsToolbar.isCompact}
                    placeholder={
                      studioMode === 'travel'
                        ? 'Search family, flight, train, phone'
                        : 'Search vehicle, plate, driver, family'
                    }
                    className="flex-1 min-w-0 max-w-[260px]"
                  />
                  {studioMode === 'travel' && !isReadOnly && (
                    <>
                      <WeddingToolbarActionButton
                        icon={
                          selectedTravelRowKeys.length > 0 ? (
                            <X className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          )
                        }
                        label={selectedTravelRowKeys.length > 0 ? 'Clear' : 'Select Pending'}
                        badgeCount={
                          selectedTravelRowKeys.length > 0
                            ? selectedTravelRowKeys.length
                            : pendingTravelRowKeys.length
                        }
                        compact={pickupsToolbar.isCompact}
                        tone={selectedTravelRowKeys.length > 0 ? 'tealSoft' : 'default'}
                        onClick={() =>
                          setSelectedTravelRowKeys(
                            selectedTravelRowKeys.length > 0 ? [] : pendingTravelRowKeys
                          )
                        }
                      />
                      {selectedTravelRowKeys.length > 0 && (
                        <>
                          <WeddingToolbarActionButton
                            icon={<Car className="w-3.5 h-3.5 shrink-0" />}
                            label="Assign Vehicle"
                            badgeCount={selectedTravelHouseholdIds.length}
                            compact={pickupsToolbar.isCompact}
                            tone="primary"
                            onClick={() => {
                              setBulkTargetBatchId(
                                directionBatches[0]?._id ? String(directionBatches[0]._id) : ''
                              );
                              setInspectorMode('bulk_assign_travel');
                            }}
                          />
                          <WeddingToolbarActionButton
                            icon={<Send className="w-3.5 h-3.5 shrink-0" />}
                            label="Remind"
                            badgeCount={selectedTravelHouseholdIds.length}
                            compact={pickupsToolbar.isCompact}
                            tone="tealSoft"
                            onClick={() => openWabaReminder(selectedTravelHouseholdIds)}
                          />
                        </>
                      )}
                    </>
                  )}
                  {hasNeedsReview && (
                    <WeddingToolbarActionButton
                      icon={<Sparkles className="w-3.5 h-3.5 shrink-0" />}
                      label="Needs Review"
                      badgeCount={ocrNeedsReviewCount}
                      compact={pickupsToolbar.isCompact}
                      tone="amber"
                      onClick={() => setInspectorMode('ocr_review')}
                    />
                  )}
                </div>

                {/* Trailing Group: Pagination -> Refresh -> Sheets & Exports -> List | Grid -> + Add Vehicle */}
                <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
                  <SalonListPagination
                    totalItems={studioMode === 'travel' ? sortedTravelRows.length : activeItems.length}
                    currentPage={
                      studioMode === 'travel' ? travelPaginated.safePage : paginated.safePage
                    }
                    pageSize={pageSize}
                    onPageChange={setCurrentPage}
                    onOpenAtlas={() => setViewMode('atlas')}
                  />
                  <SalonToolbarIconButton
                    icon={
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          isRefreshing || localRefreshing || queuesLoading || manifestLoading
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                    }
                    label="Refresh pickups"
                    title="Refresh pickups"
                    onClick={async () => {
                      setLocalRefreshing(true);
                      try {
                        await Promise.all([
                          Promise.resolve(onRefresh()),
                          fetchQueues(),
                          fetchTravelManifest(),
                        ]);
                      } finally {
                        setLocalRefreshing(false);
                      }
                    }}
                  />
                  <WeddingToolbarActionButton
                    buttonRef={exportMenuBtnRef}
                    icon={
                      downloadingExportKey !== null || downloadingSample || importingVehicles ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-300 shrink-0" />
                      ) : (
                        <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                      )
                    }
                    label={t('cta_sheets_exports')}
                    tooltip={t('cta_export_pickups_tooltip')}
                    ariaLabel={t('cta_sheets_exports')}
                    ariaHasPopup="menu"
                    ariaExpanded={Boolean(exportMenuAnchorEl)}
                    ariaControls={exportMenuAnchorEl ? 'pickups-export-menu' : undefined}
                    testId="pickups-export-btn"
                    hasDropdown
                    compact={pickupsToolbar.isCompact}
                    isActive={Boolean(exportMenuAnchorEl)}
                    onClick={() => {
                      const trigger = exportMenuBtnRef.current;
                      if (!trigger) return;
                      setExportMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
                    }}
                  />
                  <SalonToolbarOverflowMenu
                    compact={pickupsToolbar.isOverflowCompact}
                    label="Pickups layout"
                    viewToggle={{
                      layoutId: 'wedding-pickups-view',
                      ariaLabel: 'Pickups layout',
                      value: viewMode,
                      onChange: (next) => setViewMode(next as 'table' | 'grid' | 'atlas'),
                      options: appendAtlasViewOption([
                        { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                        { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                      ]),
                    }}
                    items={[]}
                  />
                  {!isReadOnly && inspectorMode !== 'create_batch' && (
                    <SalonToolbarPrimaryButton
                      label="Add Vehicle"
                      mobileLabel="Add"
                      compact={pickupsToolbar.isCompact}
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => openCreateVehicle()}
                    />
                  )}
                </div>
              </SalonToolbarBar>
            );
          })()}

          {/* Two-Bucket Guest Queue Strip (`Ready to Assign` vs `Flight Details Pending`) with Horizontal Scroll */}
          {showQueuePanel && totalQueueCount > 0 && (
            <section className="@container shrink-0 salon-tahoe-grid-card rounded-2xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <SalonSegmentedControl
                    layoutId="wedding-pickup-queue-buckets"
                    ariaLabel="Pickup guest queue bucket"
                    equalWidth={false}
                    value={queueBucketTab}
                    onChange={(v) => setQueueBucketTab(v as 'ready' | 'pending')}
                    options={[
                      { value: 'ready', label: `Ready to Assign (${queues.readyToCluster.length})` },
                      { value: 'pending', label: `Flight Details Pending (${queues.flightDetailsPending.length})` },
                    ]}
                  />
                  {queuesLoading && (
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">Syncing</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowQueuePanel(false)}
                  aria-label="Close queue panel"
                  data-tahoe-tooltip="Close"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-none">
                {queueBucketTab === 'ready' ? (
                  queues.readyToCluster.length > 0 ? (
                    queues.readyToCluster.map((item, idx) => {
                      const guestCount =
                        Number(item.memberCount) || hhMemberCountById.get(item.householdId) || 1;
                      return (
                        <div
                          key={`${item.householdId}-${item.travelLegId || idx}`}
                          className="w-[260px] shrink-0 rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 flex flex-col justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {item.householdName}
                              </p>
                              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums shrink-0 whitespace-nowrap">
                                {guestCount} {pluralize(guestCount, 'guest')}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums truncate">
                              {item.carrierCode ? `${item.carrierCode} · ` : ''}
                              {formatDateTime(item.scheduledTime, venueTimezone)}
                            </p>
                            {item.terminalOrStation && (
                              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                {item.terminalOrStation}
                              </p>
                            )}
                          </div>
                          {!isReadOnly && (
                            <div className="w-full min-w-0">
                              {directionBatches.length > 0 ? (
                                <SalonSelect
                                  aria-label={`Assign ${item.householdName} to vehicle`}
                                  value=""
                                  onChange={(e) => {
                                    const bid = e.target.value;
                                    if (!bid) return;
                                    void handlePatchBatchQuick(
                                      bid,
                                      { addHouseholdIds: [item.householdId] },
                                      `Assigned ${item.householdName} to vehicle.`
                                    );
                                  }}
                                  className="w-full h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-[11.5px] font-medium whitespace-nowrap"
                                >
                                  <option value="">Assign vehicle</option>
                                  {directionBatches.map((b) => (
                                    <option key={String(b._id)} value={String(b._id)}>
                                      {b.vehicleLabel || b.batchLabel}
                                    </option>
                                  ))}
                                </SalonSelect>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openCreateVehicle([item.householdId])}
                                  className="w-full h-8 px-2.5 rounded-lg bg-teal-600/10 text-teal-700 dark:text-teal-300 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Create Vehicle</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 py-2">
                      No unclustered families with confirmed flight times right now
                    </p>
                  )
                ) : queues.flightDetailsPending.length > 0 ? (
                  queues.flightDetailsPending.map((item, idx) => {
                    const guestCount =
                      Number(item.memberCount) || hhMemberCountById.get(item.householdId) || 1;
                    return (
                      <div
                        key={`${item.householdId}-pending-${idx}`}
                        className="w-[260px] shrink-0 rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {item.householdName}
                            </p>
                            <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums shrink-0 whitespace-nowrap">
                              {guestCount} {pluralize(guestCount, 'guest')}
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-900/85 dark:text-amber-200/85 inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>Needs pickup · flight/train time missing</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openWabaReminder([item.householdId])}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3 shrink-0" />
                            <span>WhatsApp Reminder</span>
                          </button>
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() => openCreateVehicle([item.householdId])}
                              aria-label={`Assign ${item.householdName} manually`}
                              data-tahoe-tooltip="Assign to new vehicle"
                              className="h-8 w-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/15 inline-flex items-center justify-center text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 py-2">
                    Every family requesting pickup has shared their arrival or departure time
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Main Area: Single Visible Scroll Canvas (Vehicles Fleet OR Guest Travel Manifest) */}
          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              (studioMode === 'travel' ? sortedTravelRows.length > 0 : activeItems.length > 0) &&
              viewMode === 'table'
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    (studioMode === 'travel' ? sortedTravelRows.length > 0 : activeItems.length > 0) &&
                    (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {studioMode === 'travel' ? (
              <WeddingGuestTravelPanel
                rows={sortedTravelRows}
                pagedRows={travelPaginated.pagedItems}
                direction={activeDirection}
                viewMode={viewMode}
                pageSize={pageSize}
                venueTimezone={venueTimezone}
                availableVehicles={directionBatches}
                selectedRowKeys={selectedTravelRowKeys}
                selectedInspectKey={selectedTravelRowKey}
                isInspectorOpen={isInspectorOpen && inspectorMode === 'view_travel'}
                isReadOnly={isReadOnly}
                busy={busy}
                onToggleRowKey={(rowKey) =>
                  setSelectedTravelRowKeys((prev) =>
                    prev.includes(rowKey) ? prev.filter((k) => k !== rowKey) : [...prev, rowKey]
                  )
                }
                onToggleSelectPage={(keys) => {
                  const allSelected =
                    keys.length > 0 && keys.every((k) => selectedTravelRowKeys.includes(k));
                  if (allSelected) {
                    setSelectedTravelRowKeys((prev) => prev.filter((k) => !keys.includes(k)));
                  } else {
                    setSelectedTravelRowKeys((prev) => Array.from(new Set([...prev, ...keys])));
                  }
                }}
                onInspectRow={(row) => {
                  setSelectedTravelRowKey(row.rowKey);
                  setInspectorMode('view_travel');
                }}
                onViewVehicle={(batchId) => {
                  const found = batches.find((b) => String(b._id) === String(batchId));
                  if (found) {
                    setSelectedBatchId(String(found._id));
                    setInspectorMode('view_batch');
                  }
                }}
                onQuickAssignVehicle={handleQuickAssignVehicle}
                onOpenWabaReminder={openWabaReminder}
                sortBy={travelSortBy}
                onSortBy={(nextSort) => setTravelSortBy(nextSort)}
                onAtlasSelectItem={(item, targetPage) => {
                  const target = sortedTravelRows[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  if (target) {
                    setSelectedTravelRowKey(target.rowKey);
                    setInspectorMode('view_travel');
                  }
                }}
                onAtlasFocusGroup={() => setViewMode('grid')}
                onExitAtlas={() => setViewMode('grid')}
                onResetFilters={resetAllPickupFilters}
                totalUnfilteredCount={manifestRows.length}
              />
            ) : directionBatches.length === 0 ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-8 max-w-xl mx-auto my-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-500/20 mx-auto flex items-center justify-center text-teal-700 dark:text-teal-300">
                  <Car className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    No {activeTab === 'departures' ? 'departure' : 'arrival'} vehicles dispatched yet
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-300 max-w-md mx-auto">
                    Add your hired cars, tempo travellers, buses, and drivers manually or upload your fleet sheet to assign guests.
                  </p>
                </div>
                {!isReadOnly && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openCreateVehicle()}
                      className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Vehicle &amp; Driver</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => vehicleFileInputRef.current?.click()}
                      className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Upload Vehicle Sheet (.xlsx/.csv)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadVehicleSample()}
                      className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Sample Sheet</span>
                    </button>
                  </div>
                )}
              </div>
            ) : activeItems.length === 0 ? (
              <SalonEmptyState
                icon={<Car className="w-5 h-5" />}
                title="No vehicles match the active filters"
                hint="Try adjusting your status, vehicle type, or driver filters."
                secondaryLabel="Reset Filters"
                onSecondaryAction={resetAllPickupFilters}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId={`wedding-pickups-atlas-${activeTab}`}
                domainLabel="Status"
                gridPageSize={pageSize}
                items={atlasPickupItems}
                onSelectItem={(item, targetPage) => {
                  const target = activeItems[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerPickupPulse(item.id);
                  if (target) openViewVehicle(target);
                }}
                onFocusGroup={(groupKey) => {
                  const matchedStatus = (Object.entries(STATUS_META) as Array<[BatchStatus, any]>).find(
                    ([, meta]) => meta.label === groupKey
                  );
                  if (matchedStatus) setStatusFilter(matchedStatus[0]);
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
                      <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Vehicle & Pickup Point"
                                active={sortBy === 'label'}
                                direction={sortBy === 'label' ? sortDir : null}
                                onClick={() => toggleSort('label')}
                              />
                            </th>
                            <th className="hidden @[740px]:table-cell py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Driver & Time"
                                active={sortBy === 'time'}
                                direction={sortBy === 'time' ? sortDir : null}
                                onClick={() => toggleSort('time')}
                              />
                            </th>
                            <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Seats & Families"
                                active={sortBy === 'stops'}
                                direction={sortBy === 'stops' ? sortDir : null}
                                onClick={() => toggleSort('stops')}
                              />
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Status
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginated.pagedItems.map((b: any) => {
                            const statusKey = (b.status || 'scheduled') as BatchStatus;
                            const meta = STATUS_META[statusKey] || STATUS_META.scheduled;
                            const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
                            const paxCount = stops.reduce(
                              (sum: number, st: any) =>
                                sum + (Number(st.paxCount) || hhMemberCountById.get(String(st.householdId)) || 1),
                              0
                            );
                            const hasDriver =
                              Boolean(b.driverName) &&
                              String(b.driverName).toLowerCase() !== 'unassigned driver' &&
                              String(b.driverName).toLowerCase() !== 'unassigned';
                            const isSelected = String(selectedBatchId) === String(b._id) && isInspectorOpen;
                            const batchTravelNotes = getBatchTravelNotes(b);

                            return (
                              <tr
                                key={String(b._id)}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => openViewVehicle(b)}
                                className={`cursor-pointer ${
                                  isSelected ? 'salon-row-selected' : ''
                                } ${highlightedPickupId === String(b._id) ? 'salon-atlas-target-ring' : ''}`}
                              >
                                <td className="py-2.5 px-3 align-middle text-left">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                      {b.vehicleLabel || b.batchLabel}
                                    </p>
                                    {batchTravelNotes.length > 0 && (
                                      <span
                                        data-tahoe-tooltip={batchTravelNotes
                                          .map((n) => `${n.householdName}: ${n.note}`)
                                          .join(' · ')}
                                        aria-label={`${batchTravelNotes.length} guest travel ${pluralize(batchTravelNotes.length, 'note')}`}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold tabular-nums"
                                      >
                                        <MessageSquareText className="w-2.5 h-2.5 shrink-0" />
                                        <span>{batchTravelNotes.length > 1 ? `${batchTravelNotes.length} Notes` : 'Note'}</span>
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {formatVehicleType(b.vehicleType)}
                                    {b.vehiclePlate ? ` · ${b.vehiclePlate}` : ''} · {b.pickupGate || 'Main Arrival Gate'}
                                  </p>
                                </td>
                                <td className="hidden @[740px]:table-cell py-2.5 px-3 align-middle text-left">
                                  <p
                                    className={`font-medium ${
                                      hasDriver
                                        ? 'text-slate-800 dark:text-zinc-100'
                                        : 'text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {hasDriver ? b.driverName : 'Not assigned yet'}
                                    {b.driverPhoneE164 ? ` · ${b.driverPhoneE164}` : ''}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {formatDateTime(b.windowStart, venueTimezone)}
                                  </p>
                                </td>
                                <td className="hidden @[620px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums">
                                  <p
                                    className={`font-semibold ${
                                      b.capacity && paxCount > Number(b.capacity)
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-800 dark:text-zinc-200'
                                    }`}
                                  >
                                    {b.capacity
                                      ? `${paxCount}/${b.capacity} seats`
                                      : `${paxCount} ${pluralize(paxCount, 'guest')}`}
                                    {b.capacity && paxCount > Number(b.capacity) ? ' (Over cap)' : ''}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    {stops.length} {pluralize(stops.length, 'stop')}
                                  </p>
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <span className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap ${meta.badgeClass}`}>
                                    {meta.label}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                                    {b.driverPhoneE164 && (
                                      <a
                                        href={`tel:${b.driverPhoneE164}`}
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label={`Call driver ${b.driverName || ''}`}
                                        data-tahoe-tooltip="Call Driver"
                                        className={getSalonTableIconBtnClass('teal')}
                                      >
                                        <Phone className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                    <SalonViewActionButton
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openViewVehicle(b);
                                      }}
                                      isSelected={isSelected}
                                      tooltip="View vehicle details"
                                      label={`View ${b.vehicleLabel || b.batchLabel}`}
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

                <SalonZoomCanvas modeKey="wedding-pickups-vehicles-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {paginated.pagedItems.map((b: any) => {
                      const statusKey = (b.status || 'scheduled') as BatchStatus;
                      const meta = STATUS_META[statusKey] || STATUS_META.scheduled;
                      const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
                      const paxCount = stops.reduce(
                        (sum: number, st: any) =>
                          sum + (Number(st.paxCount) || hhMemberCountById.get(String(st.householdId)) || 1),
                        0
                      );
                      const hasDriver =
                        Boolean(b.driverName) &&
                        String(b.driverName).toLowerCase() !== 'unassigned driver' &&
                        String(b.driverName).toLowerCase() !== 'unassigned';
                      const isSelected = String(selectedBatchId) === String(b._id) && isInspectorOpen;
                      const batchTravelNotes = getBatchTravelNotes(b);

                      return (
                        <article
                          key={String(b._id)}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => openViewVehicle(b)}
                          className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 cursor-pointer ${
                            isSelected ? 'salon-card-selected' : ''
                          } ${highlightedPickupId === String(b._id) ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                  {b.vehicleLabel || b.batchLabel}
                                </h4>
                                <p
                                  className={`text-[11px] tabular-nums ${
                                    b.capacity && paxCount > Number(b.capacity)
                                      ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                      : 'text-slate-500 dark:text-zinc-400'
                                  }`}
                                >
                                  {formatVehicleType(b.vehicleType)}
                                  {b.vehiclePlate ? ` · ${b.vehiclePlate}` : ''}
                                  {b.capacity ? ` · ${paxCount}/${b.capacity} seats` : ''}
                                  {b.capacity && paxCount > Number(b.capacity) ? ' · Over capacity' : ''}
                                </p>
                              </div>
                              <span className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold shrink-0 ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                            </div>

                            <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1.5 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                {formatDateTime(b.windowStart, venueTimezone)} · {b.pickupGate || 'Main Arrival Gate'}
                              </span>
                            </p>

                            <div className="text-xs text-slate-700 dark:text-zinc-200">
                              Driver:{' '}
                              <span className={hasDriver ? 'font-semibold' : 'text-amber-700 dark:text-amber-300 font-medium'}>
                                {hasDriver ? b.driverName : 'Not assigned yet'}
                              </span>
                              {b.driverPhoneE164 ? (
                                <span className="text-slate-500 dark:text-zinc-400 tabular-nums"> · {b.driverPhoneE164}</span>
                              ) : null}
                            </div>

                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 inline-flex items-start gap-1.5">
                              <Users className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-75" />
                              <span className="whitespace-normal break-words max-h-14 overflow-y-auto scrollbar-none">
                                {stops.length > 0
                                  ? stops.map((s: any) => s.householdName || s.memberName).join(', ')
                                  : 'No guest families assigned yet'}
                              </span>
                            </p>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                                {stops.length} {pluralize(stops.length, 'stop')} · {paxCount}{' '}
                                {pluralize(paxCount, 'guest')}
                              </span>
                              {batchTravelNotes.length > 0 && (
                                <span
                                  data-tahoe-tooltip={batchTravelNotes
                                    .map((n) => `${n.householdName}: ${n.note}`)
                                    .join(' · ')}
                                  aria-label={`${batchTravelNotes.length} guest travel ${pluralize(batchTravelNotes.length, 'note')}`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold tabular-nums shrink-0"
                                >
                                  <MessageSquareText className="w-2.5 h-2.5 shrink-0" />
                                  <span>{batchTravelNotes.length > 1 ? `${batchTravelNotes.length} Notes` : 'Note'}</span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {b.driverPhoneE164 && (
                                <a
                                  href={`tel:${b.driverPhoneE164}`}
                                  onClick={(e) => e.stopPropagation()}
                                  aria-label={`Call driver ${b.driverName || ''}`}
                                  data-tahoe-tooltip="Call Driver"
                                  className={getSalonTableIconBtnClass('teal')}
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <SalonViewActionButton
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openViewVehicle(b);
                                }}
                                isSelected={isSelected}
                                tooltip="View vehicle details"
                                label={`View ${b.vehicleLabel || b.batchLabel}`}
                              />
                            </div>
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

        {/* Right Split Inspector */}
        <WeddingSplitInspector
          isOpen={isInspectorOpen}
          panelKey={
            inspectorMode === 'view_batch'
              ? `view-batch-${selectedBatch?._id}`
              : inspectorMode === 'edit_batch'
              ? `edit-batch-${selectedBatch?._id}`
              : inspectorMode === 'view_travel'
              ? `view-travel-${selectedTravelRow?.rowKey}`
              : inspectorMode === 'bulk_assign_travel'
              ? `bulk-assign-${selectedTravelHouseholdIds.join(',')}`
              : inspectorMode === 'waba_dispatch'
              ? `waba-${wabaConfig?.mode}-${wabaConfig?.batch?._id || 'rem'}-${wabaConfig?.householdIds.join(',')}`
              : inspectorMode === 'ocr_review'
              ? 'ocr-review'
              : 'create-batch'
          }
          onClose={() => {
            setInspectorMode(null);
            setConfirmDeleteOpen(false);
          }}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel={
            inspectorMode === 'view_batch'
              ? 'Vehicle and dispatch details'
              : inspectorMode === 'edit_batch'
              ? 'Edit vehicle and driver'
              : inspectorMode === 'view_travel'
              ? 'Guest travel and manual pickup editor'
              : inspectorMode === 'bulk_assign_travel'
              ? 'Bulk assign families to vehicle'
              : inspectorMode === 'waba_dispatch'
              ? 'Official Wedding WhatsApp dispatch'
              : inspectorMode === 'ocr_review'
              ? 'Document scan review queue'
              : 'Add vehicle and driver'
          }
        >
          {inspectorMode === 'waba_dispatch' && wabaConfig ? (
            <WeddingWabaDispatchDrawer
              weddingId={wedding._id}
              mode={wabaConfig.mode}
              direction={activeDirection}
              batch={wabaConfig.batch}
              householdIds={wabaConfig.householdIds}
              isReadOnly={isReadOnly}
              onClose={() => setInspectorMode(null)}
              onDispatched={async (msg) => {
                setNotice(msg);
                setInspectorMode(null);
                setSelectedTravelRowKeys([]);
                await Promise.all([onRefresh(), fetchQueues(), fetchTravelManifest()]);
              }}
            />
          ) : inspectorMode === 'view_travel' && selectedTravelRow ? (
            <WeddingGuestTravelInspector
              weddingId={wedding._id}
              row={selectedTravelRow}
              venueTimezone={venueTimezone}
              availableVehicles={directionBatches}
              isReadOnly={isReadOnly}
              onClose={() => setInspectorMode(null)}
              onSaved={async (msg) => {
                setNotice(msg);
                await Promise.all([onRefresh(), fetchQueues(), fetchTravelManifest()]);
              }}
              onViewVehicle={(batchId) => {
                const found = batches.find((b) => String(b._id) === String(batchId));
                if (found) {
                  setSelectedBatchId(String(found._id));
                  setInspectorMode('view_batch');
                }
              }}
              onOpenWabaReminder={(ids) => openWabaReminder(ids)}
              onQuickAssignVehicle={handleQuickAssignVehicle}
            />
          ) : inspectorMode === 'bulk_assign_travel' ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Assign Selected Families ({selectedTravelHouseholdIds.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {activeDirection === 'departure' ? 'Departure Drop-Off' : 'Arrival Pickup'} · Pick a vehicle or create a new one
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close bulk assign"
                  onClick={() => setInspectorMode(null)}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 scrollbar-none">
                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                    Selected Families ({selectedTravelHouseholdIds.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTravelHouseholdIds.map((hid) => {
                      const hh = hhMap.get(hid);
                      return (
                        <span
                          key={hid}
                          className={getWeddingStatusClass('teal')}
                        >
                          {hh?.householdName || 'Family'} ({hhMemberCountById.get(hid) || 1})
                        </span>
                      );
                    })}
                  </div>
                </div>

                {directionBatches.length > 0 ? (
                  <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Choose Existing Vehicle
                      </span>
                      <SalonSelect
                        aria-label="Choose existing vehicle"
                        value={bulkTargetBatchId}
                        onChange={(e) => setBulkTargetBatchId(e.target.value)}
                        className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      >
                        <option value="">Select a vehicle...</option>
                        {directionBatches.map((b) => (
                          <option key={String(b._id)} value={String(b._id)}>
                            {b.vehicleLabel || b.batchLabel} ({b.capacity || 4} seats ·{' '}
                            {(b.memberStops || []).length} stops)
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                    <button
                      type="button"
                      disabled={!bulkTargetBatchId || busy}
                      onClick={() => void handleBulkAssignToVehicle()}
                      className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Assign to Chosen Vehicle</span>
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => openCreateVehicle(selectedTravelHouseholdIds)}
                  className="w-full h-9 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Create New Vehicle for These {selectedTravelHouseholdIds.length} Families</span>
                </button>
              </div>
            </div>
          ) : inspectorMode === 'ocr_review' ? (
            <WeddingOcrReviewPanel
              weddingId={wedding._id}
              venueTimezone={wedding?.venueTimezone || 'Asia/Kolkata'}
              isReadOnly={isReadOnly}
              onClose={() => setInspectorMode(null)}
              onChanged={async () => {
                await loadOcrCount();
                await onRefresh();
              }}
            />
          ) : inspectorMode === 'view_batch' && selectedBatch ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                    {selectedBatch.vehicleLabel || selectedBatch.batchLabel}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {formatVehicleType(selectedBatch.vehicleType)}
                    {selectedBatch.vehiclePlate ? ` · ${selectedBatch.vehiclePlate}` : ''}
                    {selectedBatch.capacity ? ` · ${selectedBatch.capacity} seats` : ''}
                  </p>
                </div>
                <div ref={actionsMenuWrapRef} className="flex items-center gap-1 shrink-0">
                  {!isReadOnly && (
                    <SalonDrawerActionsMenu
                      ariaLabel="Vehicle actions"
                      actions={[
                        {
                          id: 'edit-vehicle',
                          label: 'Edit Vehicle & Driver',
                          icon: <Pencil className="w-3.5 h-3.5" />,
                          onSelect: () => openEditVehicle(selectedBatch),
                        },
                        {
                          id: 'delete-vehicle',
                          label: 'Delete Vehicle',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          onSelect: () => setConfirmDeleteOpen(true),
                        },
                      ]}
                    />
                  )}
                  <button
                    type="button"
                    aria-label="Close vehicle inspector"
                    data-tahoe-tooltip="Close"
                    onClick={() => setInspectorMode(null)}
                    className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 scrollbar-none">
                {/* Live Dispatch Status Switcher */}
                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Live Dispatch Status
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">
                      {selectedBatch.direction || 'arrival'}
                    </span>
                  </div>
                  <SalonSelect
                    aria-label="Live dispatch status"
                    disabled={isReadOnly || busy}
                    value={String(selectedBatch.status || 'scheduled')}
                    onChange={(e) =>
                      void handlePatchBatchQuick(
                        String(selectedBatch._id),
                        { status: e.target.value },
                        `Vehicle status updated to ${e.target.value.replace(/_/g, ' ')}.`
                      )
                    }
                    className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/15 px-2.5 text-base md:text-xs font-semibold"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="en_route">En Route</option>
                    <option value="picked_up">Picked Up</option>
                    <option value="dropped">Dropped Off</option>
                  </SalonSelect>
                </div>

                {/* Structured Driver & Schedule Overview */}
                <SalonInspectorOverviewCard
                  title="Driver & Schedule Overview"
                  className="dark:!bg-[#17181b]"
                >
                  <SalonInspectorKvRow
                    label="Driver"
                    emphasis
                    value={
                      selectedBatch.driverName &&
                      String(selectedBatch.driverName).toLowerCase() !== 'unassigned driver'
                        ? selectedBatch.driverName
                        : 'Not assigned yet'
                    }
                  />
                  {selectedBatch.driverPhoneE164 && (
                    <SalonInspectorKvRow
                      label="Driver Phone"
                      tabular
                      value={
                        <a
                          href={`tel:${selectedBatch.driverPhoneE164}`}
                          className="text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{selectedBatch.driverPhoneE164}</span>
                        </a>
                      }
                    />
                  )}
                  <SalonInspectorKvRow
                    label="Scheduled Time"
                    tabular
                    value={formatDateTime(selectedBatch.windowStart, venueTimezone)}
                  />
                  <SalonInspectorKvRow
                    label="Pickup Point"
                    value={selectedBatch.pickupGate || 'Main Arrival Gate'}
                  />
                  {(() => {
                    const load = (selectedBatch.memberStops || []).reduce(
                      (s: number, st: any) => s + (Number(st.paxCount) || hhMemberCountById.get(String(st.householdId)) || 1),
                      0
                    );
                    const cap = Number(selectedBatch.capacity || 0);
                    const over = cap > 0 && load > cap;
                    return (
                      <SalonInspectorKvRow
                        label="Passenger Load"
                        tabular
                        value={
                          <span className={over ? 'text-rose-600 dark:text-rose-400 font-semibold' : undefined}>
                            {load}
                            {cap ? ` / ${cap}` : ''} guests{over ? ` (Exceeds by ${load - cap})` : ''}
                          </span>
                        }
                      />
                    );
                  })()}
                  {selectedBatch.notes && <SalonInspectorKvRow label="Notes" value={selectedBatch.notes} />}
                </SalonInspectorOverviewCard>

                {(() => {
                  const batchTravelNotes = getBatchTravelNotes(selectedBatch);
                  if (batchTravelNotes.length === 0) return null;
                  return (
                    <div className="rounded-2xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                        <span>Guest Travel &amp; Pickup Notes</span>
                      </span>
                      <div className="space-y-1.5">
                        {batchTravelNotes.map((item) => (
                          <div key={item.householdId} className="text-xs leading-relaxed">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {item.householdName}:
                            </span>{' '}
                            <span className="text-slate-700 dark:text-zinc-300 whitespace-pre-wrap break-words">
                              {item.note}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Assigned Guest Stops + Official Wedding WABA Driver Card Dispatch */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Assigned Families ({(selectedBatch.memberStops || []).length})
                    </span>
                    {!isReadOnly && (selectedBatch.memberStops || []).length > 0 && (
                      <button
                        type="button"
                        onClick={() => openWabaDriverCard(selectedBatch)}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Send Driver Card to All</span>
                      </button>
                    )}
                  </div>
                  {(selectedBatch.memberStops || []).length > 0 ? (
                    <div className="space-y-1.5">
                      {(selectedBatch.memberStops || []).map((stop: any, idx: number) => (
                        <div
                          key={`${stop.householdId || idx}-${idx}`}
                          className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {stop.householdName || stop.memberName}
                            </p>
                            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {stop.carrierCode ? `${stop.carrierCode} · ` : ''}
                              {stop.arrivalTime || stop.scheduledArrival
                                ? formatDateTime(stop.arrivalTime || stop.scheduledArrival, venueTimezone)
                                : 'Assigned stop'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openWabaDriverCard(selectedBatch, stop)}
                              aria-label={`Send driver details to ${stop.householdName || stop.memberName}`}
                              data-tahoe-tooltip="Send Driver Card via Wedding WhatsApp"
                              className="tahoe-touch-target relative h-7 px-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Share</span>
                            </button>
                            {!isReadOnly && stop.householdId && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handlePatchBatchQuick(
                                    String(selectedBatch._id),
                                    { removeHouseholdIds: [String(stop.householdId)] },
                                    `Removed ${stop.householdName || 'family'} from vehicle.`
                                  )
                                }
                                aria-label={`Remove ${stop.householdName || 'family'}`}
                                data-tahoe-tooltip="Remove from vehicle"
                                className="tahoe-touch-target relative h-7 w-7 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl bg-white/80 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-3 text-center">
                      No guest families assigned to this vehicle yet.
                    </p>
                  )}

                  {!isReadOnly && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <SalonSelect
                        aria-label="Add family to vehicle"
                        value={quickAssignHhId}
                        onChange={(e) => setQuickAssignHhId(e.target.value)}
                        className="flex-1 h-8 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      >
                        <option value="">Add a family to this vehicle</option>
                        {assignableHouseholds
                          .filter(
                            (h) =>
                              !(selectedBatch.memberStops || []).some(
                                (s: any) => String(s.householdId) === String(h._id)
                              )
                          )
                          .map((h) => (
                            <option key={String(h._id)} value={String(h._id)}>
                              {h.householdName} ({(h.members || []).length || 1} pax)
                            </option>
                          ))}
                      </SalonSelect>
                      <button
                        type="button"
                        disabled={!quickAssignHhId || busy}
                        onClick={() => {
                          if (!quickAssignHhId) return;
                          const hhId = quickAssignHhId;
                          setQuickAssignHhId('');
                          void handlePatchBatchQuick(
                            String(selectedBatch._id),
                            { addHouseholdIds: [hhId] },
                            'Added family to vehicle.'
                          );
                        }}
                        className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {!isReadOnly && (
                <div className="px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditVehicle(selectedBatch)}
                    className="w-full h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Vehicle</span>
                  </button>
                  <TahoeConfirmPopover
                    open={confirmDeleteOpen}
                    anchorEl={actionsMenuWrapRef.current}
                    title="Delete vehicle dispatch?"
                    description={`Remove "${selectedBatch.vehicleLabel || selectedBatch.batchLabel}"? Assigned guest families will return to the pickup queue.`}
                    confirmLabel="Delete Vehicle"
                    tone="danger"
                    isBusy={busy}
                    onCancel={() => setConfirmDeleteOpen(false)}
                    onConfirm={() => void handleDeleteVehicle()}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {inspectorMode === 'create_batch' ? 'Add Vehicle & Driver' : 'Edit Vehicle & Driver'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Syncs live to Guest My Stay &amp; Host Logistics
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close vehicle form"
                  data-tahoe-tooltip="Close"
                  onClick={() =>
                    setInspectorMode(inspectorMode === 'edit_batch' && selectedBatch ? 'view_batch' : null)
                  }
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <WeddingPagedForm
                resetKey={`veh-form-${inspectorMode}-${selectedBatch?._id || 'new'}`}
                blocks={vehicleFormBlocks}
                onSubmit={handleSaveVehicle}
                onCancel={() =>
                  setInspectorMode(inspectorMode === 'edit_batch' && selectedBatch ? 'view_batch' : null)
                }
                cancelLabel="Cancel"
                submitLabel={inspectorMode === 'create_batch' ? 'Add Vehicle' : 'Save Changes'}
                submittingLabel="Saving"
                isSubmitting={busy}
                submitDisabled={!vehLabel.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}
        </WeddingSplitInspector>
      </div>

      <WeddingAnchoredPopover
        open={Boolean(exportMenuAnchorEl)}
        anchorEl={exportMenuAnchorEl}
        onClose={() => setExportMenuAnchorEl(null)}
        preferredPlacement="bottom-end"
        mobileMode="popover"
        showArrow
        width={304}
        maxHeight={380}
        zIndex={270}
        role="menu"
        ariaLabel={t('cta_export_pickups_tooltip')}
      >
        <div id="pickups-export-menu" className="p-2.5 space-y-1">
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
                disabled={importingVehicles}
                data-testid="pickups-menu-upload-vehicles-btn"
                onClick={() => {
                  setExportMenuAnchorEl(null);
                  vehicleFileInputRef.current?.click();
                }}
                className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
              >
                {importingVehicles ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
                ) : (
                  <Upload className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {t('cta_upload_vehicle_sheet')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                    {t('sub_upload_vehicle_sheet')}
                  </div>
                </div>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={downloadingSample}
                data-testid="pickups-menu-download-sample-btn"
                onClick={() => void handleDownloadVehicleSample()}
                className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
              >
                {downloadingSample ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {t('cta_download_vehicles_sample')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                    {t('sub_download_vehicles_sample')}
                  </div>
                </div>
              </button>
              <div className="my-1.5 border-t border-slate-200/75 dark:border-white/[0.08]" />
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
            disabled={downloadingExportKey !== null}
            data-testid="pickups-menu-pickup-xlsx-btn"
            onClick={() => void handleDownloadPickupXlsx()}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
          >
            {downloadingExportKey === 'pickup_xlsx' ? (
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            ) : (
              <Download className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {t('cta_pickup_travel_schedule_xlsx')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                {downloadingExportKey === 'pickup_xlsx'
                  ? t('msg_downloading_sheet')
                  : t('sub_pickup_travel_schedule_xlsx')}
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={downloadingExportKey !== null}
            data-testid="pickups-menu-driver-csv-btn"
            onClick={handleExportDriverSheetCsv}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
          >
            {downloadingExportKey === 'driver_csv' ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {t('cta_driver_dispatch_sheet_csv')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                {t('sub_driver_dispatch_sheet_csv')}
              </div>
            </div>
          </button>
        </div>
      </WeddingAnchoredPopover>
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
