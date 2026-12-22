'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  List,
  MessageCircle,
  PanelLeftClose,
  Pencil,
  Phone,
  Plane,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { weddingApiFetch, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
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
  getSalonTableIconBtnClass,
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { WeddingOcrReviewPanel } from './WeddingOcrReviewPanel';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  pluralize,
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
} from './WeddingFormControls';

export interface WeddingPickupsViewProps {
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

type VehicleType = 'sedan' | 'suv' | 'tempo_traveller' | 'bus' | 'coach' | 'other';
type BatchStatus = 'scheduled' | 'en_route' | 'picked_up' | 'dropped';
type PickupInspectorMode = null | 'view_batch' | 'create_batch' | 'edit_batch' | 'issue_crew' | 'edit_crew' | 'ocr_review';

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
    badgeClass:
      'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10',
  },
  en_route: {
    label: 'En Route',
    badgeClass:
      'bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/25',
  },
  picked_up: {
    label: 'Picked Up',
    badgeClass:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25',
  },
  dropped: {
    label: 'Dropped Off',
    badgeClass:
      'bg-teal-500/12 text-teal-800 dark:text-teal-300 border border-teal-500/25',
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

function normalizeWaPhone(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

function formatCoupleTitle(wedding: any): string {
  const cn = wedding?.coupleNames;
  if (typeof cn === 'string' && cn.trim()) return cn.trim();
  if (cn && typeof cn === 'object') {
    const joined = [cn.partner1, cn.partner2].filter((s) => typeof s === 'string' && s.trim()).join(' & ');
    if (joined) return joined;
  }
  return wedding?.title || 'the wedding';
}

export function WeddingPickupsView({
  wedding,
  host,
  rooms,
  households,
  batches,
  crewPasses,
  showKpiWidgets = true,
  isReadOnly = false,
  onRefresh,
}: WeddingPickupsViewProps) {
  const venueTimezone = wedding?.venueTimezone || wedding?.timezone || 'Asia/Kolkata';

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'arrivals' | 'departures' | 'crew'>('arrivals');
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('grid');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | BatchStatus>('all');
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'all' | VehicleType>('all');
  const [driverFilter, setDriverFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [crewRoleFilter, setCrewRoleFilter] = useState<string>('all');
  const [crewAvailabilityFilter, setCrewAvailabilityFilter] = useState<'all' | 'free' | 'busy' | 'break'>('all');
  const [sortBy, setSortBy] = useState<'time' | 'label' | 'stops'>('time');
  const [statusSectionOpen, setStatusSectionOpen] = useState(true);
  const [vehicleSectionOpen, setVehicleSectionOpen] = useState(true);
  const [driverSectionOpen, setDriverSectionOpen] = useState(false);
  const [sortSectionOpen, setSortSectionOpen] = useState(false);
  const [crewRoleSectionOpen, setCrewRoleSectionOpen] = useState(true);
  const [crewAvailSectionOpen, setCrewAvailSectionOpen] = useState(true);
  const [showQueuePanel, setShowQueuePanel] = useState(true);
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
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const [editingCrewPass, setEditingCrewPass] = useState<any | null>(null);
  const [revokeCrewTarget, setRevokeCrewTarget] = useState<{
    passId: string;
    label: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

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

  // Ground Crew Pass form state
  const [crewRole, setCrewRole] = useState<'airport_desk' | 'hotel_desk' | 'bts_uploader' | 'family_helper'>(
    'airport_desk'
  );
  const [crewLabel, setCrewLabel] = useState('');
  const [crewPin, setCrewPin] = useState('1234');
  const [crewPhone, setCrewPhone] = useState('');
  const [crewAssignedHotels, setCrewAssignedHotels] = useState<string[]>([]);
  const [crewAssignedBatchIds, setCrewAssignedBatchIds] = useState<string[]>([]);
  const [lastIssuedPass, setLastIssuedPass] = useState<{
    passId?: string;
    passToken: string;
    pin: string;
    label: string;
  } | null>(null);
  const [resetPinResult, setResetPinResult] = useState<{ passId: string; pin: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const isInspectorOpen = inspectorMode !== null;
  const filterController = useSalonFilterController(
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

  useEffect(() => {
    void fetchQueues();
  }, [fetchQueues, batches.length, households.length]);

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

  const filteredCrew = useMemo(() => {
    const q = search.trim().toLowerCase();
    return crewPasses.filter((p) => {
      if (crewRoleFilter !== 'all' && String(p.role || '') !== crewRoleFilter) return false;
      if (crewAvailabilityFilter !== 'all' && String(p.availabilityStatus || 'free') !== crewAvailabilityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.label || '').toLowerCase().includes(q) ||
        String(p.role || '').toLowerCase().includes(q) ||
        String(p.phone || '').toLowerCase().includes(q)
      );
    });
  }, [crewPasses, crewRoleFilter, crewAvailabilityFilter, search]);

  const sortedBatches = useMemo(() => {
    return [...filteredBatches].sort((a, b) => {
      if (sortBy === 'label') {
        return String(a.vehicleLabel || a.batchLabel || '').localeCompare(
          String(b.vehicleLabel || b.batchLabel || '')
        );
      }
      if (sortBy === 'stops') {
        return (b.memberStops?.length || 0) - (a.memberStops?.length || 0);
      }
      return new Date(a.windowStart || 0).getTime() - new Date(b.windowStart || 0).getTime();
    });
  }, [filteredBatches, sortBy]);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const pageSize = useSalonDynamicPageSize({
    layoutKey: `wedding-pickups-${activeTab}`,
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 224,
    mobileCardHeight: 170,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, search, statusFilter, vehicleTypeFilter, driverFilter, sortBy, crewRoleFilter, crewAvailabilityFilter]);

  const hhMemberCountById = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of households) {
      map.set(String(h._id), Array.isArray(h.members) && h.members.length > 0 ? h.members.length : 1);
    }
    return map;
  }, [households]);

  const activeItems = activeTab === 'crew' ? filteredCrew : sortedBatches;
  const paginated = useMemo(
    () => paginateSalonItems(activeItems, currentPage, pageSize),
    [activeItems, currentPage, pageSize]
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
    if (activeTab === 'crew') {
      return filteredCrew.map((p: any, index) => {
        const av = String(p.availabilityStatus || 'free');
        const statusSurface =
          av === 'free'
            ? SALON_BENTO_STATUS_SURFACES.teal
            : av === 'busy'
            ? SALON_BENTO_STATUS_SURFACES.pastelYellow
            : SALON_BENTO_STATUS_SURFACES.lavender;
        return {
          id: String(p._id),
          index,
          title: p.label,
          subtitle: `${String(p.role || 'crew').replace(/_/g, ' ')}${p.phone ? ` · ${p.phone}` : ''}`,
          metric: new Date(p.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
          statusLabel: av === 'free' ? 'Available' : av === 'busy' ? 'Busy' : 'On Break',
          statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
          domainGroup: String(p.role || 'crew').replace(/_/g, ' ').replace(/\b\w/g, (ch: string) => ch.toUpperCase()),
          dateValue: p.expiresAt,
          isSelected: false,
        };
      });
    }
    return sortedBatches.map((b: any, index) => {
      const sk = (b.status || 'scheduled') as BatchStatus;
      const meta = STATUS_META[sk] || STATUS_META.scheduled;
      const statusSurface =
        sk === 'picked_up' || sk === 'dropped'
          ? SALON_BENTO_STATUS_SURFACES.teal
          : sk === 'en_route'
          ? SALON_BENTO_STATUS_SURFACES.cerulean
          : SALON_BENTO_STATUS_SURFACES.pastelYellow;
      const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
      return {
        id: String(b._id),
        index,
        title: b.vehicleLabel || b.batchLabel,
        subtitle: `${formatVehicleType(b.vehicleType)} · ${b.pickupGate || 'Main Arrival Gate'} · ${pluralize(stops.length, 'stop')}`,
        metric: formatDateTime(b.windowStart, venueTimezone),
        statusLabel: meta.label,
        statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
        secondaryBadge: b.driverName || 'Needs Driver',
        domainGroup: meta.label,
        dateValue: b.windowStart,
        isSelected: String(selectedBatchId) === String(b._id) && isInspectorOpen,
      };
    });
  }, [activeTab, filteredCrew, sortedBatches, selectedBatchId, isInspectorOpen, venueTimezone]);

  const resetAllPickupFilters = () => {
    setStatusFilter('all');
    setVehicleTypeFilter('all');
    setDriverFilter('all');
    setSortBy('time');
    setCrewRoleFilter('all');
    setCrewAvailabilityFilter('all');
    setSearch('');
    setCurrentPage(1);
  };

  // KPI metrics
  const completedCount = useMemo(
    () => batches.filter((b) => b.status === 'picked_up' || b.status === 'dropped').length,
    [batches]
  );
  const activeFilterCount = useMemo(() => {
    if (activeTab === 'crew') {
      return (crewRoleFilter !== 'all' ? 1 : 0) + (crewAvailabilityFilter !== 'all' ? 1 : 0);
    }
    let c = 0;
    if (statusFilter !== 'all') c++;
    if (vehicleTypeFilter !== 'all') c++;
    if (driverFilter !== 'all') c++;
    if (sortBy !== 'time') c++;
    return c;
  }, [activeTab, crewRoleFilter, crewAvailabilityFilter, statusFilter, vehicleTypeFilter, driverFilter, sortBy]);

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

  const handleAutoCluster = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/auto-cluster`,
        { method: 'POST', body: JSON.stringify({ windowMinutes: 45, direction: activeDirection }) }
      );
      const count = Number(out.createdBatchesCount ?? out.createdBatches ?? out.batches?.length ?? 0);
      setNotice(
        count > 0
          ? `Auto-clustered ${count} ${activeDirection} vehicle batch${count === 1 ? '' : 'es'}.`
          : `All confirmed ${activeDirection} flights and trains are already grouped into vehicles.`
      );
      await onRefresh();
      await fetchQueues();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to auto-cluster pickups');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const parsedCap = Math.max(1, Math.min(80, Number(vehCapacity) || VEHICLE_DEFAULT_CAPACITY[vehType] || 6));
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
    } catch (err: any) {
      setNotice(err?.message || 'Could not delete vehicle');
    } finally {
      setBusy(false);
    }
  };

  const buildGuestPortalUrl = () => {
    const path = buildWeddingHref(host, wedding.subdomainSlug, '');
    return typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
  };

  const openWhatsAppFlightReminder = (item: PickupQueueItem) => {
    const waPhone = normalizeWaPhone(item.primaryPhoneE164);
    const coupleTitle = formatCoupleTitle(wedding);
    const portalUrl = buildGuestPortalUrl();
    const text = [
      `Namaste ${item.householdName},`,
      `We are arranging your ${activeDirection === 'departure' ? 'airport/station drop' : 'chauffeur pickup'} for ${coupleTitle}.`,
      `Could you please add your flight/train number and timing on your wedding invite portal so we can confirm your car & driver?`,
      portalUrl,
    ].join('\n');
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openWhatsAppDriverCard = (batch: any, stop: any) => {
    const hh = stop?.householdId ? hhMap.get(String(stop.householdId)) : null;
    const waPhone = normalizeWaPhone(stop?.phoneE164 || hh?.primaryPhoneE164);
    const coupleTitle = formatCoupleTitle(wedding);
    const driverLabel =
      batch.driverName && String(batch.driverName).toLowerCase() !== 'unassigned driver'
        ? batch.driverName
        : 'Chauffeur (to be confirmed)';
    const vehicleDesc = [formatVehicleType(batch.vehicleType), batch.vehicleLabel, batch.vehiclePlate]
      .filter(Boolean)
      .join(' · ');
    const text = [
      `Namaste ${stop.householdName || stop.memberName || 'Guest'},`,
      `Here are your ${batch.direction === 'departure' ? 'drop-off' : 'pickup'} vehicle details for ${coupleTitle}:`,
      `Vehicle: ${vehicleDesc}`,
      `Driver: ${driverLabel}${batch.driverPhoneE164 ? ` (${batch.driverPhoneE164})` : ''}`,
      `Pickup Point: ${batch.pickupGate || 'Main Arrival Gate'}`,
      batch.windowStart ? `Scheduled Time: ${formatDateTime(batch.windowStart, venueTimezone)}` : null,
      `Have a comfortable journey!`,
    ]
      .filter(Boolean)
      .join('\n');
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadExport = (exportType: 'pickup' | 'caterer') => {
    const url = `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(wedding._id)}/exports/${exportType}?format=xlsx`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Crew pass handlers (preserved 100%)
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

  const handleSendCrewPassBriefing = async (passId: string, label: string, plainPin?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch<{
        sent?: boolean;
        waMeUrl?: string;
      }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/crew-passes/${encodeURIComponent(passId)}/send-briefing`,
        {
          method: 'POST',
          body: JSON.stringify(plainPin ? { pin: plainPin } : {}),
        }
      );
      if (res?.sent) {
        setNotice(`Crew Pass briefing sent on WhatsApp to "${label}".`);
      } else if (res?.waMeUrl && typeof window !== 'undefined') {
        window.open(res.waMeUrl, '_blank', 'noopener,noreferrer');
        setNotice(`No saved phone on "${label}" — opened WhatsApp share draft.`);
      }
    } catch (err: any) {
      setNotice(err?.message || 'Unable to send crew pass briefing on WhatsApp');
    } finally {
      setBusy(false);
    }
  };

  const openEditCrewPass = (pass: any) => {
    setEditingCrewPass(pass);
    setCrewRole((pass.role || 'airport_desk') as any);
    setCrewLabel(String(pass.label || ''));
    setCrewPhone(String(pass.phone || pass.phoneE164 || ''));
    setCrewAssignedHotels(Array.isArray(pass.assignedHotelNames) ? pass.assignedHotelNames : []);
    setCrewAssignedBatchIds(
      Array.isArray(pass.assignedBatchIds) ? pass.assignedBatchIds.map((id: any) => String(id)) : []
    );
    setInspectorMode('edit_crew');
  };

  const handleSaveEditCrewPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCrewPass?._id) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/crew-passes/${encodeURIComponent(editingCrewPass._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            role: crewRole,
            label: crewLabel.trim(),
            phone: crewPhone.trim(),
            assignedHotelNames: crewRole === 'hotel_desk' ? crewAssignedHotels : [],
            assignedBatchIds: crewRole === 'airport_desk' ? crewAssignedBatchIds : [],
          }),
        }
      );
      setNotice(`Updated crew pass "${crewLabel.trim()}".`);
      setEditingCrewPass(null);
      setInspectorMode(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update crew pass');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeCrewPass = async () => {
    if (!revokeCrewTarget) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/crew-passes/${encodeURIComponent(
          revokeCrewTarget.passId
        )}/revoke`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setNotice(`Revoked crew pass "${revokeCrewTarget.label}".`);
      setRevokeCrewTarget(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to revoke crew pass');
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
          passId: out.pass?._id ? String(out.pass._id) : undefined,
          passToken: token,
          pin: out.plainPin || crewPin || '1234',
          label: out.pass?.label || crewLabel,
        });
      }
      setCrewLabel('');
      setCrewPhone('');
      setCrewAssignedHotels([]);
      setCrewAssignedBatchIds([]);
      setNotice('72-Hour Offline Crew Pass issued');
      setInspectorMode(null);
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

  // ── SalonPagedForm Blocks: Add / Edit Vehicle & Driver ──────────────────────
  const vehicleFormBlocks: SalonPagedFormBlock[] = [
    {
      id: 'veh-basics',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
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
              </SalonSelect>
            </div>
          </div>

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
                max={80}
                value={vehCapacity}
                onChange={(e) => setVehCapacity(e.target.value)}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>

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
                Scheduled Time
              </span>
              <SalonTimePicker
                aria-label="Scheduled Pickup Time"
                value={vehWindowStart && vehWindowStart.length >= 16 ? vehWindowStart.slice(11, 16) : ''}
                onChange={(e) => {
                  const nextTime = e.target.value;
                  const fallbackDate =
                    (vehWindowStart && vehWindowStart.slice(0, 10)) ||
                    (wedding?.startDate ? toDatetimeLocalValue(wedding.startDate).slice(0, 10) : '') ||
                    new Date().toISOString().slice(0, 10);
                  setVehWindowStart(nextTime ? `${fallbackDate}T${nextTime}` : '');
                }}
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
        </div>
      ),
    },
    {
      id: 'veh-driver-guests',
      pageGroup: 1,
      strictPageBreak: true,
      content: (
        <div className="space-y-2.5">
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Assign Guest Families ({vehSelectedHouseholdIds.length} selected)
              </span>
            </div>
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
                      {hh.needsPickup === 'yes' ? 'Needs Pickup' : hh.guestOrigin || ''}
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

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Driver / Desk Notes</span>
            <textarea
              rows={2}
              value={vehNotes}
              onChange={(e) => setVehNotes(e.target.value)}
              placeholder="Placard text, luggage rack, VIP instructions"
              className={WEDDING_SLATE_TEXTAREA_CLASS}
            />
          </label>
        </div>
      ),
    },
  ];

  // ── SalonPagedForm Blocks: Issue 72h Offline Crew Pass ──────────────────────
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
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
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
            {inspectorMode !== 'edit_crew' && (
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
            )}
            <label className={`block space-y-1 ${inspectorMode === 'edit_crew' ? 'col-span-2' : ''}`}>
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
                        Restrict Hotel Scope (Optional)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Select specific hotel(s) this check-in desk manages. Leave none selected for all properties.
                      </p>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-none">
                      {uniqueHotels.map((h) => {
                        const on = crewAssignedHotels.includes(h);
                        return (
                          <button
                            key={h}
                            type="button"
                            onClick={() =>
                              setCrewAssignedHotels((prev) =>
                                prev.includes(h) ? prev.filter((item) => item !== h) : [...prev, h]
                              )
                            }
                            className={`w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between border transition cursor-pointer ${
                              on
                                ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600'
                                : 'bg-white/85 dark:bg-[#17181b] text-slate-800 dark:text-zinc-200 border-slate-200/80 dark:border-white/10'
                            }`}
                          >
                            <span>{h}</span>
                            {on && <Check className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                      {uniqueHotels.length === 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          No hotels configured yet — pass will apply to all check-ins.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Restrict Vehicle Scope (Optional)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Select specific vehicles this airport runner handles. Leave none selected for all pickups.
                      </p>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-none">
                      {batches.map((b) => {
                        const id = String(b._id);
                        const on = crewAssignedBatchIds.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              setCrewAssignedBatchIds((prev) =>
                                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                              )
                            }
                            className={`w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between border transition cursor-pointer ${
                              on
                                ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600'
                                : 'bg-white/85 dark:bg-[#17181b] text-slate-800 dark:text-zinc-200 border-slate-200/80 dark:border-white/10'
                            }`}
                          >
                            <span className="truncate">{b.vehicleLabel || b.batchLabel}</span>
                            {on && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                      {batches.length === 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          No vehicles scheduled yet — pass will cover all arrivals and departures.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ),
          } as SalonPagedFormBlock,
        ]
      : []),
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
          layoutId={`wedding-pickups-atlas-${activeTab}`}
          domainLabel={activeTab === 'crew' ? 'Role' : 'Status'}
          hasDateValues
          isVisible={viewMode === 'atlas'}
        />

        {activeTab === 'crew' ? (
          <>
            <SalonFilterDisclosureSection
              title="Crew Role"
              isOpen={crewRoleSectionOpen}
              onToggle={() => setCrewRoleSectionOpen((v) => !v)}
            >
              <div className="space-y-1">
                {[
                  { value: 'all', label: 'All Roles' },
                  { value: 'airport_desk', label: 'Airport Runner' },
                  { value: 'hotel_desk', label: 'Hotel Desk' },
                  { value: 'bts_uploader', label: 'BTS Uploader' },
                  { value: 'family_helper', label: 'Family Helper' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCrewRoleFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      crewRoleFilter === opt.value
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
              title="Availability"
              isOpen={crewAvailSectionOpen}
              onToggle={() => setCrewAvailSectionOpen((v) => !v)}
            >
              <div className="space-y-1">
                {[
                  { value: 'all' as const, label: 'All Crew' },
                  { value: 'free' as const, label: 'Available' },
                  { value: 'busy' as const, label: 'Busy' },
                  { value: 'break' as const, label: 'On Break' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCrewAvailabilityFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      crewAvailabilityFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>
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

            <SalonFilterDisclosureSection
              title="Sort By"
              isOpen={sortSectionOpen}
              onToggle={() => setSortSectionOpen((v) => !v)}
            >
              <div className="space-y-1">
                {[
                  { value: 'time' as const, label: 'Pickup Window Time' },
                  { value: 'label' as const, label: 'Vehicle Name (A–Z)' },
                  { value: 'stops' as const, label: 'Most Families Assigned' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSortBy(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      sortBy === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </SalonFilterDisclosureSection>
          </>
        )}
      </div>
    </div>
  );

  const totalQueueCount = queues.readyToCluster.length + queues.flightDetailsPending.length;
  const completedPct = batches.length > 0 ? Math.round((completedCount / batches.length) * 100) : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Active Vehicles"
          value={batches.length}
          subtext={`${arrivalBatches.length} arrivals · ${departureBatches.length} departures`}
          tone="teal"
          isActive={activeTab !== 'crew' && statusFilter === 'all'}
          onClick={() => {
            if (activeTab === 'crew') setActiveTab('arrivals');
            setStatusFilter('all');
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="Ready to Cluster"
          value={queues.readyToCluster.length}
          subtext="Confirmed flights needing a car"
          tone="blue"
          isActive={activeTab !== 'crew' && showQueuePanel && queueBucketTab === 'ready'}
          onClick={() => {
            if (activeTab === 'crew') setActiveTab('arrivals');
            setQueueBucketTab('ready');
            setShowQueuePanel(true);
          }}
        />
        <SalonKpiCard
          label="Flight Details Pending"
          value={queues.flightDetailsPending.length}
          subtext="Needs pickup · send WhatsApp nudge"
          tone="amber"
          isActive={activeTab !== 'crew' && showQueuePanel && queueBucketTab === 'pending'}
          onClick={() => {
            if (activeTab === 'crew') setActiveTab('arrivals');
            setQueueBucketTab('pending');
            setShowQueuePanel(true);
          }}
        />
        <SalonKpiCard
          label="Picked Up / Dropped"
          value={`${completedCount} / ${batches.length}`}
          subtext={batches.length > 0 ? `${completedPct}% live dispatch progress` : 'No vehicles dispatched yet'}
          tone="blue"
          isActive={statusFilter === 'completed'}
          onClick={() => {
            if (activeTab === 'crew') setActiveTab('arrivals');
            setStatusFilter((prev) => (prev === 'completed' ? 'all' : 'completed'));
            setCurrentPage(1);
          }}
          bottomVisual={
            <MicroProportionalTrack
              segments={
                batches.length > 0
                  ? [
                      { label: 'Completed', pct: completedPct, tone: 'teal' },
                      { label: 'Remaining', pct: Math.max(0, 100 - completedPct), tone: 'amber' },
                    ]
                  : [{ label: 'Empty', pct: 0, tone: 'teal' }]
              }
            />
          }
        />
      </SalonKpiStrip>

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
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={920}>
            <div className="flex flex-wrap items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  activeCount={activeFilterCount}
                  compact={filterController.isToolbarCompact}
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-pickups-3tabs-v24"
                ariaLabel="Pickups and vehicles tab"
                equalWidth={false}
                value={activeTab}
                onChange={(v) => setActiveTab(v as 'arrivals' | 'departures' | 'crew')}
                options={[
                  { value: 'arrivals', label: `Arrivals (${arrivalBatches.length})` },
                  { value: 'departures', label: `Departures (${departureBatches.length})` },
                  { value: 'crew', label: `Ground Crew (${crewPasses.length})` },
                ]}
              />
              {activeTab !== 'crew' && !isReadOnly && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAutoCluster}
                  className="hidden @[940px]:inline-flex h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Wand2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>Auto-Cluster</span>
                </button>
              )}
              {activeTab !== 'crew' && totalQueueCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowQueuePanel((v) => !v)}
                  className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0 tabular-nums whitespace-nowrap"
                >
                  <Plane className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Queue ({totalQueueCount})</span>
                  {showQueuePanel ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                </button>
              )}
              {ocrNeedsReviewCount > 0 && inspectorMode !== 'ocr_review' && (
                <button
                  type="button"
                  onClick={() => setInspectorMode('ocr_review')}
                  className="h-8 px-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 tabular-nums whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Needs Review ({ocrNeedsReviewCount})</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                compact={filterController.isSearchCompact}
                placeholder={
                  activeTab === 'crew'
                    ? 'Search crew name, role, phone'
                    : 'Search vehicle, plate, driver, family'
                }
              />
              <SalonListPagination
                totalItems={activeItems.length}
                currentPage={paginated.safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                compact={filterController.isToolbarCompact || filterController.isRightDocked ? true : undefined}
                label="Pickup actions"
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
                items={[
                  ...(!isReadOnly && activeTab !== 'crew'
                    ? [
                        {
                          id: 'auto-cluster',
                          label: `Auto-Cluster ${activeTab === 'departures' ? 'Departures' : 'Arrivals'}`,
                          icon: <Wand2 className="w-3.5 h-3.5" />,
                          onClick: () => void handleAutoCluster(),
                        },
                      ]
                    : []),
                  {
                    id: 'export-pickup',
                    label: 'Download Pickup Sheet (.xlsx)',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: () => handleDownloadExport('pickup'),
                  },
                  {
                    id: 'export-caterer',
                    label: 'Download Caterer Sheet (.xlsx)',
                    icon: <Download className="w-3.5 h-3.5" />,
                    onClick: () => handleDownloadExport('caterer'),
                  },
                ]}
              />
              {!isReadOnly && activeTab !== 'crew' && inspectorMode !== 'create_batch' && (
                <SalonToolbarPrimaryButton
                  label="Add Vehicle"
                  mobileLabel="Add"
                  compact={filterController.isToolbarCompact || filterController.isRightDocked}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => openCreateVehicle()}
                />
              )}
              {!isReadOnly && activeTab === 'crew' && inspectorMode !== 'issue_crew' && (
                <SalonToolbarPrimaryButton
                  label="Issue Crew Pass"
                  mobileLabel="Add"
                  compact={filterController.isToolbarCompact || filterController.isRightDocked}
                  icon={<KeyRound className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setSelectedBatchId(null);
                    setInspectorMode('issue_crew');
                  }}
                />
              )}
            </div>
          </SalonToolbarBar>

          {notice && (
            <div className="shrink-0 rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button
                type="button"
                aria-label="Dismiss notice"
                data-tahoe-tooltip="Dismiss"
                onClick={() => setNotice(null)}
                className="tahoe-touch-target relative cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {lastIssuedPass && activeTab === 'crew' && (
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
                  className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/15 font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedUrl === lastIssuedPass.passToken ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>Copy Link</span>
                </button>
                {lastIssuedPass.passId && !isReadOnly && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleSendCrewPassBriefing(
                        lastIssuedPass.passId!,
                        lastIssuedPass.label,
                        lastIssuedPass.pin
                      )
                    }
                    className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-[#008069] hover:bg-[#006b57] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>Send Pass on WhatsApp</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Two-Bucket Guest Queue Strip (`Ready to Cluster` vs `Flight Details Pending`) with Horizontal Scroll */}
          {activeTab !== 'crew' && showQueuePanel && totalQueueCount > 0 && (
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
                      { value: 'ready', label: `Ready to Cluster (${queues.readyToCluster.length})` },
                      { value: 'pending', label: `Flight Details Pending (${queues.flightDetailsPending.length})` },
                    ]}
                  />
                  {queuesLoading && (
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">Syncing</span>
                  )}
                </div>
                {queueBucketTab === 'ready' && queues.readyToCluster.length > 0 && !isReadOnly && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAutoCluster}
                    className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Auto-Cluster All ({queues.readyToCluster.length})</span>
                  </button>
                )}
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
                                {pluralize(guestCount, 'guest')}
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
                              {pluralize(guestCount, 'guest')}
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
                            onClick={() => openWhatsAppFlightReminder(item)}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-[#008069] hover:bg-[#006b57] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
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

          {/* Main Area: Single Visible Scroll Canvas (Table, Grid & Atlas) */}
          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              activeItems.length > 0 && viewMode === 'table'
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    activeItems.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {activeTab !== 'crew' && directionBatches.length === 0 ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-8 max-w-xl mx-auto my-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-500/20 mx-auto flex items-center justify-center text-teal-700 dark:text-teal-300">
                  <Car className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    No {activeTab === 'departures' ? 'departure' : 'arrival'} vehicles dispatched yet
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-300 max-w-md mx-auto">
                    Add your hired cars, tempo travellers, and drivers manually, or auto-cluster families who already submitted flight and train timings.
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
                      disabled={busy}
                      onClick={handleAutoCluster}
                      className="h-9 px-4 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Auto-Cluster Flights</span>
                    </button>
                  </div>
                )}
              </div>
            ) : activeItems.length === 0 ? (
              <SalonEmptyState
                icon={activeTab === 'crew' ? <ShieldCheck className="w-5 h-5" /> : <Car className="w-5 h-5" />}
                title={activeTab === 'crew' ? 'No ground crew passes match' : 'No vehicles match the active filters'}
                hint={
                  activeTab === 'crew'
                    ? 'Issue a 72h runner link or clear your crew role and availability filters.'
                    : 'Try adjusting your status, vehicle type, or driver filters.'
                }
                secondaryLabel="Reset Filters"
                onSecondaryAction={resetAllPickupFilters}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId={`wedding-pickups-atlas-${activeTab}`}
                domainLabel={activeTab === 'crew' ? 'Role' : 'Status'}
                gridPageSize={pageSize}
                items={atlasPickupItems}
                onSelectItem={(item, targetPage) => {
                  const target = activeItems[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerPickupPulse(item.id);
                  if (activeTab !== 'crew' && target) openViewVehicle(target);
                }}
                onFocusGroup={(groupKey) => {
                  if (activeTab === 'crew') {
                    const matched = ['airport_desk', 'hotel_desk', 'bts_uploader', 'family_helper'].find(
                      (r) => r.replace(/_/g, ' ').toLowerCase() === groupKey.toLowerCase()
                    );
                    if (matched) setCrewRoleFilter(matched);
                  } else {
                    const matchedStatus = (Object.entries(STATUS_META) as Array<[BatchStatus, any]>).find(
                      ([, meta]) => meta.label === groupKey
                    );
                    if (matchedStatus) setStatusFilter(matchedStatus[0]);
                  }
                  setCurrentPage(1);
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : activeTab === 'crew' ? (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              Crew Pass &amp; Phone
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Role &amp; Status
                            </th>
                            <th className="hidden @[740px]:table-cell py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              Assigned Scope
                            </th>
                            <th className="hidden @[640px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Expires
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginated.pagedItems.map((p: any) => {
                            const hotelScope = Array.isArray(p.assignedHotelNames) ? p.assignedHotelNames : [];
                            const batchScope = Array.isArray(p.assignedBatchIds) ? p.assignedBatchIds : [];
                            const av = String(p.availabilityStatus || 'free');
                            const avBadgeClass =
                              av === 'free'
                                ? 'bg-teal-500/12 text-teal-800 dark:text-teal-300'
                                : av === 'busy'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'bg-slate-500/12 text-slate-700 dark:text-zinc-300';
                            return (
                              <tr
                                key={String(p._id)}
                                className={highlightedPickupId === String(p._id) ? 'salon-atlas-target-ring' : ''}
                              >
                                <td className="py-2.5 px-3 align-middle text-left">
                                  <p className="font-semibold text-slate-900 dark:text-white">{p.label}</p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {p.phone || 'No phone saved'}
                                  </p>
                                  {resetPinResult?.passId === String(p._id) && (
                                    <span className="mt-1 inline-block px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100 text-[10.5px] font-mono font-bold tabular-nums">
                                      New PIN: {resetPinResult.pin}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="inline-flex flex-col items-center gap-0.5">
                                    <span className="capitalize text-slate-700 dark:text-zinc-200 font-medium">
                                      {String(p.role || 'crew').replace(/_/g, ' ')}
                                    </span>
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${avBadgeClass}`}>
                                      {av === 'free' ? 'Available' : av === 'busy' ? 'Busy' : 'On Break'}
                                    </span>
                                  </div>
                                </td>
                                <td className="hidden @[740px]:table-cell py-2.5 px-3 align-middle text-left text-[11px] text-slate-600 dark:text-zinc-300">
                                  {hotelScope.length > 0
                                    ? `Hotels: ${hotelScope.join(', ')}`
                                    : batchScope.length > 0
                                    ? `Scoped to ${pluralize(batchScope.length, 'vehicle')}`
                                    : 'Full wedding desk scope'}
                                </td>
                                <td className="hidden @[640px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                                  {new Date(p.expiresAt).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                                    {!isReadOnly && !p.revokedAt && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => openEditCrewPass(p)}
                                          aria-label={`Edit pass for ${p.label}`}
                                          data-tahoe-tooltip="Edit Crew Pass"
                                          className={getSalonTableIconBtnClass('default')}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleResetCrewPin(String(p._id), p.label)}
                                          aria-label={`Reset PIN for ${p.label}`}
                                          data-tahoe-tooltip="Reset PIN"
                                          className={getSalonTableIconBtnClass('amber')}
                                        >
                                          <KeyRound className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={(e) =>
                                            setRevokeCrewTarget({
                                              passId: String(p._id),
                                              label: String(p.label || 'Crew Pass'),
                                              anchorEl: e.currentTarget,
                                            })
                                          }
                                          aria-label={`Revoke pass for ${p.label}`}
                                          data-tahoe-tooltip="Revoke Pass"
                                          className={getSalonTableIconBtnClass('rose')}
                                        >
                                          <Ban className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => copyCrewUrl(p.passToken)}
                                      aria-label={`Copy link for ${p.label}`}
                                      data-tahoe-tooltip={copiedUrl === p.passToken ? 'Copied' : 'Copy Link'}
                                      className={getSalonTableIconBtnClass('default')}
                                    >
                                      {copiedUrl === p.passToken ? (
                                        <Check className="w-3.5 h-3.5 text-teal-600" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    {!isReadOnly && !p.revokedAt && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void handleSendCrewPassBriefing(
                                            String(p._id),
                                            String(p.label || 'Crew Pass'),
                                            resetPinResult?.passId === String(p._id)
                                              ? resetPinResult.pin
                                              : undefined
                                          )
                                        }
                                        aria-label={`Send pass on WhatsApp for ${p.label}`}
                                        data-tahoe-tooltip="Send Pass on WhatsApp"
                                        className={getSalonTableIconBtnClass('teal')}
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <a
                                      href={buildWeddingHref(
                                        host,
                                        wedding.subdomainSlug,
                                        `crew/${encodeURIComponent(p.passToken)}`
                                      )}
                                      target="_blank"
                                      rel="noreferrer"
                                      aria-label={`Open ${p.label}`}
                                      data-tahoe-tooltip="Open Crew PWA"
                                      className={getSalonTableIconBtnClass('teal')}
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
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

                <SalonZoomCanvas modeKey="wedding-pickups-crew-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {paginated.pagedItems.map((p: any) => {
                      const hotelScope = Array.isArray(p.assignedHotelNames) ? p.assignedHotelNames : [];
                      const batchScope = Array.isArray(p.assignedBatchIds) ? p.assignedBatchIds : [];
                      const av = String(p.availabilityStatus || 'free');
                      const avBadgeClass =
                        av === 'free'
                          ? 'bg-teal-500/12 text-teal-800 dark:text-teal-300'
                          : av === 'busy'
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : 'bg-slate-500/12 text-slate-700 dark:text-zinc-300';
                      return (
                        <article
                          key={String(p._id)}
                          className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                            highlightedPickupId === String(p._id) ? 'salon-atlas-target-ring' : ''
                          }`}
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
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${avBadgeClass}`}>
                                  {av === 'free' ? 'Available' : av === 'busy' ? 'Busy' : 'On Break'}
                                </span>
                                <span className="px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
                                  Exp{' '}
                                  {new Date(p.expiresAt).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                                </span>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>
                                {hotelScope.length > 0
                                  ? `Scoped Hotels: ${hotelScope.join(', ')}`
                                  : batchScope.length > 0
                                  ? `Scoped to ${pluralize(batchScope.length, 'vehicle')}`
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
                            {!isReadOnly && !p.revokedAt && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openEditCrewPass(p)}
                                  className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer tahoe-touch-target relative"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleResetCrewPin(String(p._id), p.label)}
                                  className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer tahoe-touch-target relative"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>Reset PIN</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={(e) =>
                                    setRevokeCrewTarget({
                                      passId: String(p._id),
                                      label: String(p.label || 'Crew Pass'),
                                      anchorEl: e.currentTarget,
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/35 text-[11px] font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 cursor-pointer tahoe-touch-target relative"
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>Revoke</span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => copyCrewUrl(p.passToken)}
                              className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer tahoe-touch-target relative"
                            >
                              {copiedUrl === p.passToken ? <Check className="w-3 h-3 text-teal-600" /> : <Copy className="w-3 h-3" />}
                              <span>Copy Link</span>
                            </button>
                            {!isReadOnly && !p.revokedAt && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleSendCrewPassBriefing(
                                    String(p._id),
                                    String(p.label || 'Crew Pass'),
                                    resetPinResult?.passId === String(p._id)
                                      ? resetPinResult.pin
                                      : undefined
                                  )
                                }
                                className="h-7 px-2.5 rounded-lg bg-[#008069] hover:bg-[#006b57] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 tahoe-touch-target relative"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </button>
                            )}
                            <a
                              href={buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(p.passToken)}`)}
                              target="_blank"
                              rel="noreferrer"
                              className="tahoe-touch-target relative ml-auto h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </SalonZoomCanvas>
              </>
            ) : (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              Vehicle &amp; Pickup Point
                            </th>
                            <th className="hidden @[740px]:table-cell py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              Driver &amp; Time
                            </th>
                            <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Seats &amp; Families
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
                                  <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {b.vehicleLabel || b.batchLabel}
                                  </p>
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
                                    {b.capacity ? `${paxCount}/${b.capacity} seats` : pluralize(paxCount, 'guest')}
                                    {b.capacity && paxCount > Number(b.capacity) ? ' (Over cap)' : ''}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    {pluralize(stops.length, 'stop')}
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
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {pluralize(stops.length, 'stop')} · {pluralize(paxCount, 'guest')}
                            </span>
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
        <SalonSplitInspector
          isOpen={isInspectorOpen}
          panelKey={
            inspectorMode === 'view_batch'
              ? `view-batch-${selectedBatch?._id}`
              : inspectorMode === 'edit_batch'
              ? `edit-batch-${selectedBatch?._id}`
              : inspectorMode === 'create_batch'
              ? 'create-batch'
              : inspectorMode === 'edit_crew'
              ? `edit-crew-${editingCrewPass?._id || 'none'}`
              : inspectorMode === 'ocr_review'
              ? 'ocr-review'
              : 'issue-crew'
          }
          onClose={() => {
            setInspectorMode(null);
            setEditingCrewPass(null);
            setConfirmDeleteOpen(false);
          }}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel={
            inspectorMode === 'view_batch'
              ? 'Vehicle and dispatch details'
              : inspectorMode === 'edit_batch'
              ? 'Edit vehicle and driver'
              : inspectorMode === 'create_batch'
              ? 'Add vehicle and driver'
              : inspectorMode === 'edit_crew'
              ? 'Edit ground crew pass'
              : inspectorMode === 'ocr_review'
              ? 'Document scan review queue'
              : 'Issue 72-hour crew pass'
          }
        >
          {inspectorMode === 'ocr_review' ? (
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

                {/* Assigned Guest Stops + 1-Tap WhatsApp Driver Share */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Assigned Families ({(selectedBatch.memberStops || []).length})
                    </span>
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
                              {stop.scheduledArrival ? formatDateTime(stop.scheduledArrival, venueTimezone) : 'Assigned stop'}
                            </p>
                          </div>
                          <div ref={actionsMenuWrapRef} className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openWhatsAppDriverCard(selectedBatch, stop)}
                              aria-label={`Send driver details to ${stop.householdName || stop.memberName}`}
                              data-tahoe-tooltip="Send Driver & Cab Details on WhatsApp"
                              className="tahoe-touch-target relative h-7 px-2 rounded-lg bg-[#008069] hover:bg-[#006b57] text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
          ) : inspectorMode === 'create_batch' || inspectorMode === 'edit_batch' ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {inspectorMode === 'create_batch' ? 'Add Vehicle & Driver' : 'Edit Vehicle & Driver'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Syncs live to Guest My Stay and Airport Runner PWA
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
              <SalonPagedForm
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
          ) : inspectorMode === 'edit_crew' && editingCrewPass ? (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Edit Ground Crew Pass
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Update role, phone, or desk scope without invalidating the existing link
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close edit crew pass drawer"
                  data-tahoe-tooltip="Close"
                  onClick={() => {
                    setEditingCrewPass(null);
                    setInspectorMode(null);
                  }}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <SalonPagedForm
                resetKey={`edit-crew-${editingCrewPass._id}-${crewRole}`}
                blocks={issueCrewBlocks}
                onSubmit={handleSaveEditCrewPass}
                onCancel={() => {
                  setEditingCrewPass(null);
                  setInspectorMode(null);
                }}
                cancelLabel="Cancel"
                submitLabel="Save Pass"
                submittingLabel="Saving"
                isSubmitting={busy}
                submitDisabled={!crewLabel.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Issue 72h Offline Crew Pass
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    PIN-locked runner link with role &amp; hotel/vehicle scoping
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close crew pass drawer"
                  data-tahoe-tooltip="Close"
                  onClick={() => setInspectorMode(null)}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <SalonPagedForm
                resetKey={`issue-crew-${crewRole}`}
                blocks={issueCrewBlocks}
                onSubmit={handleCreateCrewPass}
                onCancel={() => setInspectorMode(null)}
                cancelLabel="Cancel"
                submitLabel="Issue 72h Pass"
                submittingLabel="Issuing"
                isSubmitting={busy}
                submitDisabled={!crewLabel.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}
        </SalonSplitInspector>
        <TahoeConfirmPopover
          open={Boolean(revokeCrewTarget)}
          anchorEl={revokeCrewTarget?.anchorEl}
          title={`Revoke "${revokeCrewTarget?.label || 'Crew Pass'}"?`}
          description="Immediately blocks access to the offline Crew PWA on that link. You can issue a new pass anytime."
          confirmLabel="Revoke Pass"
          tone="danger"
          isBusy={busy}
          onConfirm={() => void handleRevokeCrewPass()}
          onCancel={() => setRevokeCrewTarget(null)}
        />
      </div>
    </div>
  );
}
