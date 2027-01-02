'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Car,
  Check,
  ChevronDown,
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
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  RefreshCw,
  Send,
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
  formatVehicleOptionLabel,
  fromDatetimeLocalInTz,
  getActiveAssignableVehicles,
  toDatetimeLocalInTz,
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
import { formatGuestSide, getWeddingStatusClass } from './WeddingStatusTheme';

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
  | 'waba_dispatch'
  | 'needs_pickup_queue';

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

function getDefaultGateLabel(direction?: string): string {
  return String(direction || 'arrival') === 'departure' ? 'Hotel Main Porch' : 'Arrival Gate';
}

function normalizeSideBucket(raw?: string): 'Bride' | 'Groom' | 'Both' {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'bride' || s === 'bride_side' || s === 'bride side') return 'Bride';
  if (s === 'groom' || s === 'groom_side' || s === 'groom side') return 'Groom';
  return 'Both';
}

function formatSeatLoadDisplay(
  paxCount: number,
  capacity?: number | null
): { label: string; isOver: boolean } {
  const cap = Number(capacity || 0);
  if (!cap) {
    return {
      label: `${paxCount} ${pluralize(paxCount, 'guest')}`,
      isOver: false,
    };
  }
  const diff = cap - paxCount;
  if (diff > 0) return { label: `${paxCount}/${cap} pax (${diff} left)`, isOver: false };
  if (diff === 0) return { label: `${paxCount}/${cap} pax (Full)`, isOver: false };
  return { label: `${paxCount}/${cap} pax (Over by ${Math.abs(diff)})`, isOver: true };
}

function formatFamiliesSummary(stops: any[]): string {
  const names = (stops || [])
    .map((s: any) => String(s?.householdName || s?.memberName || '').trim())
    .filter(Boolean);
  if (names.length === 0) return 'No families assigned';
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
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
  const rowExpand = useWeddingRowExpandState();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | BatchStatus>('all');
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'all' | VehicleType>('all');
  const [driverFilter, setDriverFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [sortBy, setSortBy] = useState<'time' | 'label' | 'stops'>('time');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [statusSectionOpen, setStatusSectionOpen] = useState(true);
  const [vehicleSectionOpen, setVehicleSectionOpen] = useState(false);
  const [driverSectionOpen, setDriverSectionOpen] = useState(false);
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
  const [travelSideOriginSectionOpen, setTravelSideOriginSectionOpen] = useState(false);
  const [travelSortSectionOpen, setTravelSortSectionOpen] = useState(true);
  const [selectedTravelRowKeys, setSelectedTravelRowKeys] = useState<string[]>([]);
  const [selectedTravelRowKey, setSelectedTravelRowKey] = useState<string | null>(null);
  const [needsQueueTab, setNeedsQueueTab] = useState<'ready' | 'timing'>('ready');
  const [needsQueueVehicleByRowKey, setNeedsQueueVehicleByRowKey] = useState<Record<string, string>>({});
  const [bulkTargetBatchId, setBulkTargetBatchId] = useState<string>('');
  const [wabaConfig, setWabaConfig] = useState<{
    mode: 'travel_reminder' | 'driver_card';
    batch?: any;
    householdIds: string[];
  } | null>(null);
  const [importingVehicles, setImportingVehicles] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const vehicleFileInputRef = useRef<HTMLInputElement | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [highlightedPickupId, triggerPickupPulse] = useSalonAtlasReturnPulse();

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
        const ocrSig = Array.isArray(h.ocrReviewQueue)
          ? h.ocrReviewQueue.map((q: any) => `${q?._id || ''}:${q?.status || ''}`).join(',')
          : '';
        return `${h._id}:${h.__v ?? ''}:${h.rsvpStatus || ''}:${h.needsPickup || ''}:${h.updatedAt || ''}:${legs}:${ocrSig}`;
      })
      .join('|');
    return `${batchSig}::${hhSig}`;
  }, [batches, households]);

  useEffect(() => {
    void loadOcrCount();
  }, [loadOcrCount, travelSyncSignature]);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [exportMenuAnchorEl, setExportMenuAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [downloadingExportKey, setDownloadingExportKey] = useState<'pickup_xlsx' | 'driver_csv' | null>(null);
  const exportDownloadLockRef = useRef(false);
  const exportMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const pickupsWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const dirMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const dirMenuRef = useRef<HTMLDivElement | null>(null);
  const [dirMenuOpen, setDirMenuOpen] = useState(false);
  const [dirMenuPos, setDirMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
    isDark: boolean;
  } | null>(null);
  const [directionTravelCounts, setDirectionTravelCounts] = useState<{
    arrival: number | null;
    departure: number | null;
  }>({ arrival: null, departure: null });

  useEffect(() => {
    setExportMenuAnchorEl(null);
    setDirMenuOpen(false);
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
    true,
    isInspectorOpen,
    'wedding-os-workspace'
  );

  const activeDirection: 'arrival' | 'departure' = activeTab === 'departures' ? 'departure' : 'arrival';

  const fetchTravelManifest = useCallback(async () => {
    if (!wedding?._id) return;
    setManifestLoading(true);
    const otherDirection: 'arrival' | 'departure' =
      activeDirection === 'arrival' ? 'departure' : 'arrival';
    try {
      const [activeRes, otherRes] = await Promise.allSettled([
        weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/travel-manifest?direction=${activeDirection}`
        ),
        weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/travel-manifest?direction=${otherDirection}`
        ),
      ]);
      if (activeRes.status === 'fulfilled' && activeRes.value && Array.isArray(activeRes.value.rows)) {
        setManifestRows(activeRes.value.rows);
        if (activeRes.value.counts) {
          setManifestCounts(activeRes.value.counts);
          setDirectionTravelCounts((prev) => ({
            ...prev,
            [activeDirection]: Number(activeRes.value.counts.total ?? 0),
          }));
        }
      }
      if (otherRes.status === 'fulfilled' && otherRes.value?.counts) {
        setDirectionTravelCounts((prev) => ({
          ...prev,
          [otherDirection]: Number(otherRes.value.counts.total ?? 0),
        }));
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

  const fallbackManifestRows = useMemo<GuestTravelManifestRow[]>(() => {
    if (manifestRows.length > 0 || households.length === 0) return [];
    const dirBatches = batches.filter((b) => (b.direction || 'arrival') === activeDirection);
    const batchById = new Map<string, any>(dirBatches.map((b) => [String(b._id), b]));
    const batchByHhId = new Map<string, any>();
    for (const b of dirBatches) {
      for (const s of b.memberStops || []) {
        if (s?.householdId) batchByHhId.set(String(s.householdId), b);
      }
    }
    const oppositeDir: 'arrival' | 'departure' = activeDirection === 'departure' ? 'arrival' : 'departure';
    const out: GuestTravelManifestRow[] = [];

    for (const hh of households) {
      const rawRsvp = String(hh?.rsvpStatus || 'pending').toLowerCase();
      const rsvpStatus: 'confirmed' | 'pending' | 'declined' =
        rawRsvp === 'confirmed' || rawRsvp === 'attending' || rawRsvp === 'partial'
          ? 'confirmed'
          : rawRsvp === 'declined' || rawRsvp === 'cancelled' || rawRsvp === 'canceled'
          ? 'declined'
          : 'pending';
      const rawNeed = String(hh?.needsPickup || 'unknown').toLowerCase();
      const needsPickup: 'unknown' | 'yes' | 'self_arranged' | 'not_needed' =
        rawNeed === 'yes' || rawNeed === 'self_arranged' || rawNeed === 'not_needed'
          ? (rawNeed as any)
          : 'unknown';
      const members = Array.isArray(hh?.members) ? hh.members : [];
      const partyCount = Math.max(1, members.length);
      let firstDirLeg: any = null;
      let oppSummary: { hasTiming: boolean; carrierCode?: string; scheduledTime?: string } | undefined;
      for (const m of members) {
        for (const leg of m?.travelLegs || []) {
          const lDir = leg?.direction === 'departure' ? 'departure' : 'arrival';
          const targetTime = lDir === 'departure' ? leg?.departureTime || leg?.arrivalTime : leg?.arrivalTime || leg?.departureTime;
          if (lDir === activeDirection && !firstDirLeg && (targetTime || leg?.batchId || leg?.carrierCode)) {
            firstDirLeg = { leg, targetTime };
          } else if (lDir === oppositeDir && !oppSummary && (targetTime || leg?.carrierCode)) {
            oppSummary = {
              hasTiming: Boolean(targetTime),
              carrierCode: leg?.carrierCode || undefined,
              scheduledTime: targetTime ? String(targetTime) : undefined,
            };
          }
        }
      }
      const assignedBatch =
        (firstDirLeg?.leg?.batchId ? batchById.get(String(firstDirLeg.leg.batchId)) : null) ||
        batchByHhId.get(String(hh._id)) ||
        null;
      const hasTiming = Boolean(firstDirLeg?.targetTime);
      let pickupBucket: GuestTravelManifestRow['pickupBucket'];
      let bucketReason: GuestTravelManifestRow['bucketReason'];
      if (rsvpStatus === 'declined') {
        pickupBucket = 'declined';
        bucketReason = 'rsvp_declined';
      } else if (needsPickup === 'self_arranged') {
        pickupBucket = 'declined';
        bucketReason = 'self_arranged';
      } else if (needsPickup === 'not_needed') {
        pickupBucket = 'declined';
        bucketReason = 'not_needed';
      } else if (assignedBatch) {
        pickupBucket = 'confirmed';
        bucketReason = 'assigned';
      } else if (rsvpStatus === 'confirmed' && hasTiming) {
        pickupBucket = 'confirmed';
        bucketReason = 'ready_to_assign';
      } else if (needsPickup === 'yes') {
        pickupBucket = 'pending';
        bucketReason = 'flight_details_pending';
      } else if (rsvpStatus === 'pending') {
        pickupBucket = 'pending';
        bucketReason = 'rsvp_pending';
      } else {
        pickupBucket = 'pending';
        bucketReason = 'pickup_intent_pending';
      }

      out.push({
        rowKey: String(hh._id),
        householdId: String(hh._id),
        householdName: hh.householdName || 'Family',
        salutation: hh.salutation || '',
        primaryPhoneE164: hh.primaryPhoneE164 || '',
        side: hh.side || 'both',
        guestOrigin: hh.guestOrigin || 'outstation',
        rsvpStatus,
        needsPickup,
        pickupBucket,
        bucketReason,
        direction: activeDirection,
        partyCount,
        isSplitMemberLeg: false,
        hasTravelTiming: hasTiming,
        mode: firstDirLeg?.leg?.mode || 'flight',
        carrierCode: firstDirLeg?.leg?.carrierCode || undefined,
        scheduledTime: firstDirLeg?.targetTime ? String(firstDirLeg.targetTime) : undefined,
        originCity: firstDirLeg?.leg?.originCity || undefined,
        destinationCity: firstDirLeg?.leg?.destinationCity || undefined,
        terminalOrStation: firstDirLeg?.leg?.terminalOrStation || undefined,
        pnrOrBookingRef: firstDirLeg?.leg?.pnrOrBookingRef || undefined,
        pickupStatus: firstDirLeg?.leg?.pickupStatus || 'pending',
        assignedBatchId: assignedBatch ? String(assignedBatch._id) : null,
        assignedVehicleLabel: assignedBatch ? assignedBatch.vehicleLabel || assignedBatch.batchLabel : null,
        assignedDriverName: assignedBatch ? assignedBatch.driverName : null,
        assignedDriverPhoneE164: assignedBatch ? assignedBatch.driverPhoneE164 : null,
        assignedBatchStatus: assignedBatch ? assignedBatch.status : null,
        ticketAttachmentsCount: Array.isArray(hh.ticketAttachments) ? hh.ticketAttachments.length : 0,
        ocrPendingCount: 0,
        whatsappOptOut: Boolean(hh.whatsappOptOut),
        oppositeDirectionSummary: oppSummary,
        members: members.map((m: any) => ({ _id: String(m._id), fullName: m.fullName })),
        allLegs: [],
      });
    }
    return out;
  }, [manifestRows.length, households, batches, activeDirection]);

  const effectiveManifestRows = manifestRows.length > 0 ? manifestRows : fallbackManifestRows;

  const effectiveManifestCounts = useMemo<GuestTravelCounts>(() => {
    if (manifestRows.length > 0) return manifestCounts;
    return {
      total: effectiveManifestRows.length,
      confirmed: effectiveManifestRows.filter((r) => r.pickupBucket === 'confirmed').length,
      pending: effectiveManifestRows.filter((r) => r.pickupBucket === 'pending').length,
      declined: effectiveManifestRows.filter((r) => r.pickupBucket === 'declined').length,
      readyToAssign: effectiveManifestRows.filter((r) => r.bucketReason === 'ready_to_assign').length,
      assigned: effectiveManifestRows.filter((r) => r.bucketReason === 'assigned').length,
      detailsMissing: effectiveManifestRows.filter((r) => r.pickupBucket === 'pending' && r.rsvpStatus !== 'declined').length,
    };
  }, [manifestRows.length, manifestCounts, effectiveManifestRows]);

  const readyPickupQueue = useMemo(
    () => effectiveManifestRows.filter((r) => r.bucketReason === 'ready_to_assign'),
    [effectiveManifestRows]
  );

  const timingPendingQueue = useMemo(
    () =>
      effectiveManifestRows.filter(
        (r) =>
          r.bucketReason === 'flight_details_pending' ||
          (r.bucketReason === 'pickup_intent_pending' &&
            String(r.guestOrigin || 'outstation').toLowerCase() !== 'local')
      ),
    [effectiveManifestRows]
  );

  const needsPickupTotal = readyPickupQueue.length + timingPendingQueue.length;

  const timingPendingRemindableIds = useMemo(
    () =>
      Array.from(
        new Set(
          timingPendingQueue
            .filter((r) => !r.whatsappOptOut && r.rsvpStatus !== 'declined')
            .map((r) => r.householdId)
        )
      ),
    [timingPendingQueue]
  );

  const travelFilterCounts = useMemo(() => {
    const reasons = {
      ready_to_assign: 0,
      flight_details_pending: 0,
      self_arranged: 0,
      rsvp_declined: 0,
    };
    const sides = { Bride: 0, Groom: 0, Both: 0 };
    const origins = { local: 0, outstation: 0, nri: 0 };
    for (const r of effectiveManifestRows) {
      if (r.bucketReason in reasons) {
        reasons[r.bucketReason as keyof typeof reasons] += 1;
      }
      sides[normalizeSideBucket(r.side)] += 1;
      const og = String(r.guestOrigin || 'outstation').toLowerCase();
      if (og === 'local') origins.local += 1;
      else if (og === 'nri') origins.nri += 1;
      else origins.outstation += 1;
    }
    return { reasons, sides, origins };
  }, [effectiveManifestRows]);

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

  const pickupsToolbar = useWeddingToolbarLayout(filterController, 960);
  const pickupsContainerWidth = pickupsToolbar.toolbarWidth;
  const isContainerSemiCompact =
    pickupsContainerWidth > 0 ? pickupsContainerWidth < 960 : pickupsToolbar.isCompact;
  const isContainerCompact =
    pickupsContainerWidth > 0 ? pickupsContainerWidth < 720 : pickupsToolbar.isOverflowCompact;

  useLayoutEffect(() => {
    if (!dirMenuOpen || typeof window === 'undefined') {
      setDirMenuPos(null);
      return;
    }

    const computePos = () => {
      const triggerEl = dirMenuBtnRef.current;
      if (!triggerEl || !triggerEl.isConnected) {
        setDirMenuOpen(false);
        return;
      }
      const triggerRect = triggerEl.getBoundingClientRect();
      const wsRect = pickupsWorkspaceRef.current?.getBoundingClientRect();
      const menuWidth = 180;
      const estHeight = 96;
      const wsRight = wsRect ? wsRect.right : window.innerWidth;
      const wsLeft = wsRect ? wsRect.left : 0;

      let left = triggerRect.left;
      if (triggerRect.left + menuWidth > wsRight - 12) {
        left = triggerRect.right - menuWidth;
      }
      const minLeft = Math.max(12, wsLeft + 12);
      const maxLeft = Math.max(minLeft, Math.min(window.innerWidth, wsRight) - menuWidth - 12);
      left = Math.max(minLeft, Math.min(left, maxLeft));

      const openUp =
        triggerRect.bottom + 8 + estHeight > window.innerHeight - 12 &&
        triggerRect.top - 8 - estHeight >= 12;
      const top = openUp ? triggerRect.top - 8 : triggerRect.bottom + 8;

      const isDark = Boolean(
        triggerEl.closest('.dark') || document.documentElement.classList.contains('dark')
      );
      setDirMenuPos({ top, left, width: menuWidth, openUp, isDark });
    };

    computePos();

    const wsEl = pickupsWorkspaceRef.current;
    let initialWsWidth = wsEl ? Math.round(wsEl.getBoundingClientRect().width) : 0;
    let ro: ResizeObserver | null = null;
    if (wsEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver((entries) => {
        const nextW = Math.round(entries[0]?.contentRect.width ?? wsEl.getBoundingClientRect().width);
        if (Math.abs(nextW - initialWsWidth) > 2) {
          setDirMenuOpen(false);
        } else {
          initialWsWidth = nextW;
        }
      });
      ro.observe(wsEl);
    }

    const handleWindowResize = () => setDirMenuOpen(false);
    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && dirMenuRef.current?.contains(target)) return;
      setDirMenuOpen(false);
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (dirMenuRef.current?.contains(target) || dirMenuBtnRef.current?.contains(target))
      ) {
        return;
      }
      setDirMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setDirMenuOpen(false);
        dirMenuBtnRef.current?.focus();
      }
    };

    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('scroll', handleScroll, true);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dirMenuOpen]);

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
    workspaceId: 'wedding-os-workspace',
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
    return effectiveManifestRows.filter((row) => {
      if (travelBucketFilter !== 'all' && row.pickupBucket !== travelBucketFilter) return false;
      if (travelReasonFilter !== 'all' && row.bucketReason !== travelReasonFilter) return false;
      if (travelSideFilter !== 'all' && normalizeSideBucket(row.side) !== travelSideFilter) return false;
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
    effectiveManifestRows,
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
    () => effectiveManifestRows.find((r) => r.rowKey === selectedTravelRowKey) || null,
    [effectiveManifestRows, selectedTravelRowKey]
  );

  const selectedTravelHouseholdIds = useMemo(() => {
    const keySet = new Set(selectedTravelRowKeys);
    const ids = new Set<string>();
    for (const r of effectiveManifestRows) {
      if (keySet.has(r.rowKey)) ids.add(r.householdId);
    }
    return Array.from(ids);
  }, [effectiveManifestRows, selectedTravelRowKeys]);

  const pendingTravelRowKeys = useMemo(
    () => sortedTravelRows.filter((r) => r.pickupBucket === 'pending').map((r) => r.rowKey),
    [sortedTravelRows]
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
    isActive: viewMode !== 'atlas' && studioMode === 'vehicles',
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
        subtitle: `${formatVehicleType(b.vehicleType)} · ${b.pickupGate || getDefaultGateLabel(b.direction)} · ${stops.length} ${pluralize(stops.length, 'stop')}`,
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

  // KPI metrics (`Sort By` NEVER increments the Filters badge count)
  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (studioMode === 'travel') {
      if (travelBucketFilter !== 'all') c++;
      if (travelReasonFilter !== 'all') c++;
      if (travelSideFilter !== 'all') c++;
      if (travelOriginFilter !== 'all') c++;
    } else {
      if (statusFilter !== 'all') c++;
      if (vehicleTypeFilter !== 'all') c++;
      if (driverFilter !== 'all') c++;
    }
    return c;
  }, [
    studioMode,
    statusFilter,
    vehicleTypeFilter,
    driverFilter,
    travelBucketFilter,
    travelReasonFilter,
    travelSideFilter,
    travelOriginFilter,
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
    setVehPickupGate(getDefaultGateLabel(activeDirection));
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
    setVehPickupGate(batch.pickupGate || getDefaultGateLabel(batch.direction));
    setVehWindowStart(toDatetimeLocalInTz(batch.windowStart, venueTimezone));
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
      const resolvedWindowIso = vehWindowStart
        ? fromDatetimeLocalInTz(vehWindowStart, venueTimezone) || undefined
        : undefined;
      const payload: Record<string, any> = {
        direction: vehDirection,
        vehicleType: vehType,
        vehicleLabel: vehLabel.trim() || `${formatVehicleType(vehType)} Transfer`,
        vehiclePlate: vehPlate.trim() || undefined,
        capacity: parsedCap,
        batchLabel: vehBatchLabel.trim() || undefined,
        pickupGate: vehPickupGate.trim() || getDefaultGateLabel(vehDirection),
        windowStart: resolvedWindowIso,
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
              title="Pickup Readiness"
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
                    { value: 'all', label: 'All Families', count: effectiveManifestCounts.total },
                    { value: 'confirmed', label: 'Confirmed Pickup', count: effectiveManifestCounts.confirmed },
                    { value: 'pending', label: 'Pending', count: effectiveManifestCounts.pending },
                    { value: 'declined', label: 'Declined / No Pickup', count: effectiveManifestCounts.declined },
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
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
                <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1">
                  {(
                    [
                      { value: 'ready_to_assign', label: 'Ready for Vehicle', count: travelFilterCounts.reasons.ready_to_assign },
                      { value: 'flight_details_pending', label: 'Timing Missing', count: travelFilterCounts.reasons.flight_details_pending },
                      { value: 'self_arranged', label: 'Own Transport', count: travelFilterCounts.reasons.self_arranged },
                      { value: 'rsvp_declined', label: 'RSVP Declined', count: travelFilterCounts.reasons.rsvp_declined },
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
                      <span>{sub.label}</span>
                      <span className="text-[11px] tabular-nums opacity-75">{sub.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Side & Geography"
              isOpen={travelSideOriginSectionOpen}
              onToggle={() => setTravelSideOriginSectionOpen((v) => !v)}
              summary={
                travelSideFilter === 'all' && travelOriginFilter === 'all'
                  ? 'All'
                  : [
                      travelSideFilter === 'all'
                        ? ''
                        : travelSideFilter === 'Both'
                        ? 'Both Sides'
                        : `${travelSideFilter} Side`,
                      travelOriginFilter === 'all' ? '' : formatGuestTravelOriginLabel(travelOriginFilter),
                    ]
                      .filter(Boolean)
                      .join(' · ')
              }
            >
              <div className="space-y-1">
                {(
                  [
                    { value: 'all', label: 'All Sides', count: effectiveManifestRows.length },
                    { value: 'Bride', label: 'Bride Side', count: travelFilterCounts.sides.Bride },
                    { value: 'Groom', label: 'Groom Side', count: travelFilterCounts.sides.Groom },
                    { value: 'Both', label: 'Both Sides', count: travelFilterCounts.sides.Both },
                  ] as const
                ).map((sideOpt) => (
                  <button
                    key={sideOpt.value}
                    type="button"
                    onClick={() => setTravelSideFilter(sideOpt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      travelSideFilter === sideOpt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{sideOpt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{sideOpt.count}</span>
                  </button>
                ))}

                <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1">
                  {(
                    [
                      { value: 'all', label: 'All Geographies', count: effectiveManifestRows.length },
                      { value: 'local', label: 'Native', count: travelFilterCounts.origins.local },
                      { value: 'outstation', label: 'Domestic', count: travelFilterCounts.origins.outstation },
                      { value: 'nri', label: 'NRI', count: travelFilterCounts.origins.nri },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTravelOriginFilter(opt.value)}
                      className={`tahoe-touch-target relative w-full min-h-[36px] lg:min-h-[28px] px-2.5 py-1 rounded-xl flex items-center justify-between text-left text-[12px] transition cursor-pointer ${
                        travelOriginFilter === opt.value
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                    </button>
                  ))}
                </div>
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
              title="Driver Assignment"
              isOpen={driverSectionOpen}
              onToggle={() => setDriverSectionOpen((v) => !v)}
              summary={
                driverFilter === 'all'
                  ? 'All'
                  : driverFilter === 'assigned'
                  ? 'Driver Assigned'
                  : 'Needs Driver'
              }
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
              title="Vehicle Type"
              isOpen={vehicleSectionOpen}
              onToggle={() => setVehicleSectionOpen((v) => !v)}
              summary={
                vehicleTypeFilter === 'all'
                  ? 'All'
                  : vehicleTypeFilter === 'other'
                  ? 'Other Vehicle'
                  : formatVehicleType(vehicleTypeFilter)
              }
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
                    { value: 'other', label: 'Other Vehicle' },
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
          total={effectiveManifestCounts.total}
          subtitle={`${readyPickupQueue.length} ready · ${timingPendingQueue.length} timing pending`}
          isAllActive={travelBucketFilter === 'all' && travelReasonFilter === 'all'}
          onResetFilter={() => {
            setTravelBucketFilter('all');
            setTravelReasonFilter('all');
            setCurrentPage(1);
          }}
          segments={[
            {
              id: 'confirmed',
              label: 'Confirmed',
              count: effectiveManifestCounts.confirmed,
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
              count: effectiveManifestCounts.pending,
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
              count: effectiveManifestCounts.declined,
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

        <div
          ref={pickupsWorkspaceRef}
          className="@container/pickups-ws flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3"
        >
          {(() => {
            const hasNeedsReview = ocrNeedsReviewCount > 0 && inspectorMode !== 'ocr_review';
            const dirTooltip =
              activeTab === 'departures' ? t('cta_departures_switch') : t('cta_arrivals_switch');

            return (
              <SalonToolbarBar
                workspaceId="wedding-os-workspace"
                compact={isContainerSemiCompact}
                nowrap={pickupsToolbar.useSingleRow}
                onWidthChange={pickupsToolbar.setToolbarWidth}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      activeCount={activeFilterCount}
                      compact={isContainerSemiCompact}
                      isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                      onClick={filterController.toggleFilters}
                    />
                  )}
                  <SalonSegmentedControl
                    layoutId="wedding-pickups-studio-mode"
                    ariaLabel="Pickups and guest travel mode"
                    compact={false}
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
                        label: isContainerSemiCompact
                          ? 'Vehicles'
                          : `Vehicles (${directionBatches.length})`,
                      },
                      {
                        value: 'travel',
                        label: isContainerSemiCompact
                          ? 'Travel'
                          : `Guest Travel (${effectiveManifestCounts.total || households.length})`,
                      },
                    ]}
                  />
                  <SalonToolbarSearch
                    value={search}
                    onChange={setSearch}
                    compact={isContainerCompact}
                    placeholder={
                      studioMode === 'travel'
                        ? 'Search family, flight, train, phone'
                        : 'Search vehicle, plate, driver, family'
                    }
                    className="flex-1 min-w-0 max-w-[148px] @[820px]/pickups-ws:max-w-[192px] @[960px]/pickups-ws:max-w-[260px]"
                  />
                  {studioMode === 'travel' && !isReadOnly && selectedTravelRowKeys.length === 0 && pendingTravelRowKeys.length > 0 && (
                    <WeddingToolbarActionButton
                      icon={<Check className="w-3.5 h-3.5 shrink-0" />}
                      label="Select Pending"
                      badgeCount={pendingTravelRowKeys.length}
                      compact
                      tone="default"
                      onClick={() => setSelectedTravelRowKeys(pendingTravelRowKeys)}
                    />
                  )}
                  {hasNeedsReview && (
                    <WeddingToolbarActionButton
                      icon={<AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                      label="Needs Review"
                      badgeCount={ocrNeedsReviewCount}
                      compact
                      tone="amber"
                      onClick={() => setInspectorMode('ocr_review')}
                    />
                  )}
                </div>

                {/* Trailing Group: Pagination -> Refresh -> Needs Queue -> [ Direction ▾ | Sheets ▾ ] -> List | Grid -> + Add Vehicle */}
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
                          isRefreshing || localRefreshing || manifestLoading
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
                          fetchTravelManifest(),
                        ]);
                      } finally {
                        setLocalRefreshing(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    data-testid="pickups-needs-queue-btn"
                    aria-label={
                      needsPickupTotal > 0
                        ? `Needs Pickup Queue (${readyPickupQueue.length} ready, ${timingPendingQueue.length} timing pending)`
                        : 'Needs Pickup Queue (All assigned)'
                    }
                    data-tahoe-tooltip={
                      needsPickupTotal > 0
                        ? `Needs Pickup Queue · ${readyPickupQueue.length} ready · ${timingPendingQueue.length} timing pending`
                        : 'Needs Pickup Queue · All assigned'
                    }
                    aria-pressed={inspectorMode === 'needs_pickup_queue'}
                    onClick={() => {
                      if (inspectorMode === 'needs_pickup_queue') {
                        setInspectorMode(null);
                      } else {
                        setNeedsQueueTab(
                          readyPickupQueue.length === 0 && timingPendingQueue.length > 0 ? 'timing' : 'ready'
                        );
                        setInspectorMode('needs_pickup_queue');
                      }
                    }}
                    className={`tahoe-touch-target relative h-8 w-8 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      inspectorMode === 'needs_pickup_queue'
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-900 dark:text-amber-200 shadow-2xs'
                        : needsPickupTotal > 0
                        ? 'bg-slate-900/[0.04] dark:bg-white/[0.06] border-slate-200/80 dark:border-white/[0.09] text-amber-700 dark:text-amber-300 hover:bg-amber-500/12'
                        : 'bg-slate-900/[0.04] dark:bg-white/[0.06] border-slate-200/80 dark:border-white/[0.09] text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5 shrink-0" />
                    {needsPickupTotal > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-white text-[9.5px] font-bold leading-none inline-flex items-center justify-center tabular-nums shadow-xs">
                        {needsPickupTotal > 99 ? '99+' : needsPickupTotal}
                      </span>
                    )}
                  </button>
                  <div
                    role="group"
                    aria-label="Direction and Sheets & Exports"
                    className="inline-flex items-stretch h-8 rounded-xl salon-tahoe-control-pill overflow-hidden shrink-0"
                  >
                    <button
                      ref={dirMenuBtnRef}
                      type="button"
                      data-testid="pickups-direction-pill"
                      aria-haspopup="menu"
                      aria-expanded={dirMenuOpen}
                      aria-controls={dirMenuOpen ? 'pickups-direction-menu' : undefined}
                      aria-label={dirTooltip}
                      data-tahoe-tooltip={dirTooltip}
                      onClick={() => {
                        setExportMenuAnchorEl(null);
                        setDirMenuOpen((prev) => !prev);
                      }}
                      className={`tahoe-touch-target relative h-full px-2 rounded-l-xl inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        dirMenuOpen
                          ? 'bg-slate-900/[0.08] dark:bg-white/[0.14] text-slate-950 dark:text-white'
                          : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {activeTab === 'departures' ? (
                        <PlaneTakeoff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <PlaneLanding className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <ChevronDown
                        className={`w-3 h-3 opacity-70 shrink-0 transition-transform duration-150 ${
                          dirMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      aria-hidden="true"
                      className="w-px self-stretch bg-slate-200/85 dark:bg-white/[0.12] shrink-0"
                    />
                    <button
                      ref={exportMenuBtnRef}
                      type="button"
                      data-testid="pickups-export-btn"
                      aria-haspopup="menu"
                      aria-expanded={Boolean(exportMenuAnchorEl)}
                      aria-controls={exportMenuAnchorEl ? 'pickups-export-menu' : undefined}
                      aria-label={t('cta_sheets_exports')}
                      data-tahoe-tooltip={t('cta_export_pickups_tooltip')}
                      onClick={() => {
                        const trigger = exportMenuBtnRef.current;
                        if (!trigger) return;
                        setDirMenuOpen(false);
                        setExportMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
                      }}
                      className={`tahoe-touch-target relative h-full px-2 rounded-r-xl inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        exportMenuAnchorEl
                          ? 'bg-slate-900/[0.08] dark:bg-white/[0.14] text-slate-950 dark:text-white'
                          : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {downloadingExportKey !== null || downloadingSample || importingVehicles ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-300 shrink-0" />
                      ) : (
                        <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                      )}
                      <ChevronDown
                        className={`w-3 h-3 opacity-70 shrink-0 transition-transform duration-150 ${
                          exportMenuAnchorEl ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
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
                      compact={isContainerSemiCompact}
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => openCreateVehicle()}
                    />
                  )}
                </div>
              </SalonToolbarBar>
            );
          })()}

          {studioMode === 'travel' && !isReadOnly && selectedTravelRowKeys.length > 0 && (
            <div
              data-testid="pickups-selection-action-bar"
              className="flex flex-wrap items-center justify-start gap-2 shrink-0"
            >
              <WeddingToolbarActionButton
                icon={<X className="w-3.5 h-3.5 shrink-0" />}
                label="Clear"
                badgeCount={selectedTravelRowKeys.length}
                compact={false}
                tone="tealSoft"
                onClick={() => setSelectedTravelRowKeys([])}
              />
              <WeddingToolbarActionButton
                icon={<Car className="w-3.5 h-3.5 shrink-0" />}
                label="Assign Vehicle"
                badgeCount={selectedTravelHouseholdIds.length}
                compact={false}
                tone="primary"
                onClick={() => {
                  const firstActive = getActiveAssignableVehicles(directionBatches)[0];
                  setBulkTargetBatchId(firstActive?._id ? String(firstActive._id) : '');
                  setInspectorMode('bulk_assign_travel');
                }}
              />
              <WeddingToolbarActionButton
                icon={<Send className="w-3.5 h-3.5 shrink-0" />}
                label="Remind"
                badgeCount={selectedTravelHouseholdIds.length}
                compact={false}
                tone="tealSoft"
                onClick={() => openWabaReminder(selectedTravelHouseholdIds)}
              />
            </div>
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
                hhMemberCountById={hhMemberCountById}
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
                totalUnfilteredCount={effectiveManifestRows.length}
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
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden min-w-0 w-full">
                    <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full table-fixed text-xs border-collapse">
                        <thead className="sticky top-0 z-20">
                          <tr>
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Vehicle & Window"
                                active={sortBy === 'time' || sortBy === 'label'}
                                direction={sortBy === 'time' || sortBy === 'label' ? sortDir : null}
                                onClick={() => toggleSort('time')}
                              />
                            </th>
                            <th className="hidden @[720px]:table-cell w-[20%] py-2.5 px-2.5 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              Driver
                            </th>
                            <th className="hidden @[860px]:table-cell w-[23%] py-2.5 px-2.5 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Seat Load & Families"
                                active={sortBy === 'stops'}
                                direction={sortBy === 'stops' ? sortDir : null}
                                onClick={() => toggleSort('stops')}
                              />
                            </th>
                            <th className="w-[120px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Status
                            </th>
                            <th className="w-[116px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginated.pagedItems.map((b: any) => {
                            const bid = String(b._id);
                            const statusKey = (b.status || 'scheduled') as BatchStatus;
                            const meta = STATUS_META[statusKey] || STATUS_META.scheduled;
                            const stops = Array.isArray(b.memberStops) ? b.memberStops : [];
                            const paxCount = stops.reduce(
                              (sum: number, st: any) =>
                                sum + (Number(st.paxCount) || hhMemberCountById.get(String(st.householdId)) || 1),
                              0
                            );
                            const seatLoad = formatSeatLoadDisplay(paxCount, b.capacity);
                            const familiesSummary = formatFamiliesSummary(stops);
                            const hasDriver =
                              Boolean(b.driverName) &&
                              String(b.driverName).toLowerCase() !== 'unassigned driver' &&
                              String(b.driverName).toLowerCase() !== 'unassigned';
                            const isSelected = String(selectedBatchId) === bid && isInspectorOpen;
                            const isExpanded = rowExpand.isRowExpanded(bid);
                            const canExpand = rowExpand.canRowExpand(bid);
                            const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                            const batchTravelNotes = getBatchTravelNotes(b);

                            return (
                              <tr
                                key={bid}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => openViewVehicle(b)}
                                className={`cursor-pointer ${
                                  isSelected ? 'salon-row-selected' : ''
                                } ${highlightedPickupId === bid ? 'salon-atlas-target-ring' : ''}`}
                              >
                                <td className={`py-2.5 px-3 ${tdAlign} text-left min-w-0`}>
                                  <WeddingExpandableCell
                                    rowKey={bid}
                                    expanded={isExpanded}
                                    onCanExpandChange={rowExpand.reportCanExpand}
                                  >
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                        {b.vehicleLabel || b.batchLabel}
                                      </p>
                                      {batchTravelNotes.length > 0 && (
                                        <span
                                          data-tahoe-tooltip={batchTravelNotes
                                            .map((n) => `${n.householdName}: ${n.note}`)
                                            .join(' | ')}
                                          aria-label={`${batchTravelNotes.length} guest travel ${pluralize(batchTravelNotes.length, 'note')}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold tabular-nums"
                                        >
                                          <MessageSquareText className="w-2.5 h-2.5 shrink-0" />
                                          <span>{batchTravelNotes.length > 1 ? `${batchTravelNotes.length} Notes` : 'Note'}</span>
                                        </span>
                                      )}
                                    </div>
                                    <WeddingMetaPipeRow
                                      as="p"
                                      className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5"
                                      segments={[
                                        formatVehicleType(b.vehicleType),
                                        formatDateTime(b.windowStart, venueTimezone),
                                        b.pickupGate || getDefaultGateLabel(b.direction),
                                      ]}
                                    />
                                    <WeddingFoldedColumnBlock
                                      className="mt-1"
                                      entries={[
                                        {
                                          columnLabel: 'Driver',
                                          visibleWhenClass: '@[720px]:hidden',
                                          className: hasDriver
                                            ? 'text-slate-600 dark:text-zinc-300'
                                            : 'text-amber-700 dark:text-amber-300 font-medium',
                                          content: (
                                            <WeddingMetaPipeRow
                                              as="span"
                                              segments={[
                                                hasDriver ? b.driverName : 'Needs Driver',
                                                b.driverPhoneE164 || null,
                                              ]}
                                            />
                                          ),
                                        },
                                        {
                                          columnLabel: 'Seat Load & Families',
                                          visibleWhenClass: '@[860px]:hidden',
                                          className: `tabular-nums ${
                                            seatLoad.isOver
                                              ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                              : 'text-slate-500 dark:text-zinc-400'
                                          }`,
                                          content: (
                                            <WeddingMetaPipeRow
                                              as="span"
                                              segments={[seatLoad.label, familiesSummary || null]}
                                            />
                                          ),
                                        },
                                      ]}
                                    />
                                  </WeddingExpandableCell>
                                </td>
                                <td className={`hidden @[720px]:table-cell py-2.5 px-3 ${tdAlign} text-left`}>
                                  <p
                                    className={`font-medium ${
                                      hasDriver
                                        ? 'text-slate-800 dark:text-zinc-100'
                                        : 'text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {hasDriver ? b.driverName : 'Needs Driver'}
                                  </p>
                                  {b.driverPhoneE164 && (
                                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                      {b.driverPhoneE164}
                                    </p>
                                  )}
                                </td>
                                <td className={`hidden @[860px]:table-cell py-2.5 px-3 ${tdAlign} text-center tabular-nums`}>
                                  <p
                                    className={`font-semibold ${
                                      seatLoad.isOver
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-800 dark:text-zinc-200'
                                    }`}
                                  >
                                    {seatLoad.label}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                    {familiesSummary}
                                  </p>
                                </td>
                                <td className={`py-2.5 px-2 ${tdAlign} text-center overflow-hidden`}>
                                  <span className={meta.badgeClass}>
                                    {meta.label}
                                  </span>
                                </td>
                                <td className={`py-2.5 px-2 ${tdAlign} text-center`}>
                                  <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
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
                                    <WeddingRowExpandButton
                                      expanded={isExpanded}
                                      canExpand={canExpand}
                                      onToggle={() => rowExpand.toggleRowExpand(bid)}
                                      rowLabel={b.vehicleLabel || b.batchLabel}
                                    />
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
                      const seatLoad = formatSeatLoadDisplay(paxCount, b.capacity);
                      const familiesSummary = formatFamiliesSummary(stops);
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
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {b.vehicleLabel || b.batchLabel}
                                  </h4>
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
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                  {formatVehicleType(b.vehicleType)} · {formatDateTime(b.windowStart, venueTimezone)} ·{' '}
                                  {b.pickupGate || getDefaultGateLabel(b.direction)}
                                </p>
                              </div>
                              <span className={`${meta.badgeClass} shrink-0`}>
                                {meta.label}
                              </span>
                            </div>

                            <div className="text-xs text-slate-700 dark:text-zinc-200">
                              Driver:{' '}
                              <span className={hasDriver ? 'font-semibold' : 'text-amber-700 dark:text-amber-300 font-medium'}>
                                {hasDriver ? b.driverName : 'Needs Driver'}
                              </span>
                              {b.driverPhoneE164 ? (
                                <span className="text-slate-500 dark:text-zinc-400 tabular-nums"> · {b.driverPhoneE164}</span>
                              ) : null}
                            </div>

                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 inline-flex items-start gap-1.5">
                              <Users className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-75" />
                              <span className="whitespace-normal break-words">
                                {familiesSummary}
                              </span>
                            </p>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-semibold tabular-nums truncate ${
                                seatLoad.isOver
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-700 dark:text-zinc-200'
                              }`}
                            >
                              {seatLoad.label}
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
              : inspectorMode === 'needs_pickup_queue'
              ? `needs-pickup-${activeDirection}`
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
              : inspectorMode === 'needs_pickup_queue'
              ? 'Needs pickup queue'
              : inspectorMode === 'ocr_review'
              ? 'Document scan review queue'
              : 'Add vehicle and driver'
          }
        >
          {inspectorMode === 'needs_pickup_queue' ? (() => {
            const assignableBatches = getActiveAssignableVehicles(directionBatches);
            const dirTitle = activeDirection === 'departure' ? 'Departure Drop-Off' : 'Arrival Pickup';
            return (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-4 pt-4 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                      Needs Pickup Queue ({needsPickupTotal})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {dirTitle} · Ready for vehicle &amp; missing travel timings
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close needs pickup queue"
                    onClick={() => setInspectorMode(null)}
                    className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>

                <div className="px-4 py-2.5 border-b border-slate-200/75 dark:border-white/[0.08] shrink-0">
                  <SalonSegmentedControl
                    layoutId="pickups-needs-queue-tab"
                    ariaLabel="Pickup queue view"
                    value={needsQueueTab}
                    onChange={(v) => setNeedsQueueTab(v as 'ready' | 'timing')}
                    options={[
                      { value: 'ready', label: `Ready (${readyPickupQueue.length})` },
                      { value: 'timing', label: `Timing Pending (${timingPendingQueue.length})` },
                    ]}
                  />
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-3 space-y-3 text-xs">
                  {needsQueueTab === 'ready' ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                            Ready for Vehicle ({readyPickupQueue.length})
                          </span>
                          <span className="text-[10.5px] text-teal-700 dark:text-teal-300 font-medium">
                            Timing Confirmed
                          </span>
                        </div>
                        {readyPickupQueue.length === 0 ? (
                          <div className="rounded-xl bg-white/80 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-3 text-[11px] text-slate-500 dark:text-zinc-400 text-center">
                            No unassigned families with confirmed {activeDirection} timing right now.
                          </div>
                        ) : (
                          readyPickupQueue.map((row) => {
                            const defaultBatchId = assignableBatches[0]?._id
                              ? String(assignableBatches[0]._id)
                              : '';
                            const pickedBatchId = needsQueueVehicleByRowKey[row.rowKey] ?? defaultBatchId;
                            return (
                              <div
                                key={row.rowKey}
                                className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                                      {row.salutation ? `${row.salutation} ` : ''}
                                      {row.householdName}
                                    </span>
                                    <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums shrink-0">
                                      {row.partyCount} {pluralize(row.partyCount, 'guest')}
                                    </span>
                                  </div>
                                  {row.isSplitMemberLeg && row.memberName && (
                                    <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                                      Traveller: {row.memberName}
                                    </p>
                                  )}
                                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                    {formatDateTime(row.scheduledTime, venueTimezone)}
                                    {row.carrierCode ? ` · ${row.carrierCode}` : ''}
                                    {row.terminalOrStation ? ` · ${row.terminalOrStation}` : ''}
                                  </p>
                                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                    {formatGuestSide(row.side)} · {formatGuestTravelOriginLabel(row.guestOrigin)}
                                  </p>
                                </div>
                                {!isReadOnly && (
                                  assignableBatches.length > 0 ? (
                                    <div className="flex items-center gap-1.5">
                                      <SalonSelect
                                        aria-label={`Select vehicle for ${row.householdName}`}
                                        value={pickedBatchId}
                                        onChange={(e) =>
                                          setNeedsQueueVehicleByRowKey((prev) => ({
                                            ...prev,
                                            [row.rowKey]: e.target.value,
                                          }))
                                        }
                                        className="flex-1 min-w-0 h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                                      >
                                        {assignableBatches.map((v) => (
                                          <option key={String(v._id)} value={String(v._id)}>
                                            {formatVehicleOptionLabel(v, hhMemberCountById)}
                                          </option>
                                        ))}
                                      </SalonSelect>
                                      <button
                                        type="button"
                                        disabled={!pickedBatchId || busy}
                                        onClick={() =>
                                          pickedBatchId &&
                                          handleQuickAssignVehicle(row.householdId, pickedBatchId, row.memberId)
                                        }
                                        className="tahoe-touch-target relative h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                                      >
                                        Assign
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openCreateVehicle([row.householdId])}
                                      className="w-full h-8 px-2.5 rounded-lg bg-teal-600/12 text-teal-800 dark:text-teal-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Create Vehicle</span>
                                    </button>
                                  )
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                  ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                            Timing Pending ({timingPendingQueue.length})
                          </span>
                          {!isReadOnly && timingPendingRemindableIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openWabaReminder(timingPendingRemindableIds)}
                              className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Remind All ({timingPendingRemindableIds.length})</span>
                            </button>
                          )}
                        </div>
                        {timingPendingQueue.length === 0 ? (
                          <div className="rounded-xl bg-white/80 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-3 text-[11px] text-slate-500 dark:text-zinc-400 text-center">
                            All requesting families have shared their {activeDirection} timings.
                          </div>
                        ) : (
                          timingPendingQueue.map((row) => (
                            <div
                              key={row.rowKey}
                              className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                                    {row.salutation ? `${row.salutation} ` : ''}
                                    {row.householdName}
                                  </span>
                                  <span
                                    className={getWeddingStatusClass(
                                      row.bucketReason === 'flight_details_pending' ? 'amber' : 'neutral'
                                    )}
                                  >
                                    {row.bucketReason === 'flight_details_pending'
                                      ? 'Timing Missing'
                                      : 'Pickup Reply Pending'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {row.partyCount} {pluralize(row.partyCount, 'guest')} · {formatGuestSide(row.side)} ·{' '}
                                  {formatGuestTravelOriginLabel(row.guestOrigin)}
                                </p>
                                {row.oppositeDirectionSummary?.hasTiming && (
                                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {activeDirection === 'arrival' ? 'Departure' : 'Arrival'} shared:{' '}
                                    {row.oppositeDirectionSummary.carrierCode
                                      ? `${row.oppositeDirectionSummary.carrierCode} · `
                                      : ''}
                                    {formatDateTime(row.oppositeDirectionSummary.scheduledTime, venueTimezone)}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {!isReadOnly && !row.whatsappOptOut && row.rsvpStatus !== 'declined' && (
                                  <button
                                    type="button"
                                    onClick={() => openWabaReminder([row.householdId])}
                                    className="flex-1 h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>WhatsApp Reminder</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedTravelRowKey(row.rowKey);
                                    setInspectorMode('view_travel');
                                  }}
                                  className="h-8 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit Timing</span>
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                  )}
                </div>
              </div>
            );
          })() : inspectorMode === 'waba_dispatch' && wabaConfig ? (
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
                await Promise.all([onRefresh(), fetchTravelManifest()]);
              }}
            />
          ) : inspectorMode === 'view_travel' && selectedTravelRow ? (
            <WeddingGuestTravelInspector
              weddingId={wedding._id}
              row={selectedTravelRow}
              venueTimezone={venueTimezone}
              availableVehicles={directionBatches}
              hhMemberCountById={hhMemberCountById}
              isReadOnly={isReadOnly}
              onClose={() => setInspectorMode(null)}
              onSaved={async (msg) => {
                setNotice(msg);
                await Promise.all([onRefresh(), fetchTravelManifest()]);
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

                {(() => {
                  const assignableBatches = getActiveAssignableVehicles(directionBatches);
                  if (assignableBatches.length === 0) return null;
                  return (
                    <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Choose Active Vehicle
                        </span>
                        <SalonSelect
                          aria-label="Choose existing vehicle"
                          value={bulkTargetBatchId}
                          onChange={(e) => setBulkTargetBatchId(e.target.value)}
                          className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                        >
                          <option value="">Select a vehicle...</option>
                          {assignableBatches.map((b) => (
                            <option key={String(b._id)} value={String(b._id)}>
                              {formatVehicleOptionLabel(b, hhMemberCountById)}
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
                  );
                })()}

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
                    value={selectedBatch.pickupGate || getDefaultGateLabel(selectedBatch.direction)}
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

      {dirMenuOpen &&
        dirMenuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dirMenuRef}
            id="pickups-direction-menu"
            role="menu"
            aria-label="Switch pickup direction"
            style={{
              position: 'fixed',
              top: dirMenuPos.top,
              left: dirMenuPos.left,
              width: dirMenuPos.width,
              transform: dirMenuPos.openUp ? 'translateY(-100%)' : undefined,
              zIndex: 270,
            }}
            className={`rounded-2xl p-1.5 shadow-[0_14px_38px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.06)] border ${
              dirMenuPos.isDark
                ? 'dark bg-[#17181b] border-white/[0.12] text-zinc-100'
                : 'bg-white border-slate-200/90 text-slate-900'
            }`}
          >
            {(
              [
                {
                  key: 'arrivals' as const,
                  label: 'Arrivals',
                  count:
                    studioMode === 'travel'
                      ? activeDirection === 'arrival'
                        ? manifestCounts.total || directionTravelCounts.arrival || 0
                        : directionTravelCounts.arrival ?? 0
                      : arrivalBatches.length,
                  Icon: PlaneLanding,
                  iconClass: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  key: 'departures' as const,
                  label: 'Departures',
                  count:
                    studioMode === 'travel'
                      ? activeDirection === 'departure'
                        ? manifestCounts.total || directionTravelCounts.departure || 0
                        : directionTravelCounts.departure ?? 0
                      : departureBatches.length,
                  Icon: PlaneTakeoff,
                  iconClass: 'text-amber-600 dark:text-amber-400',
                },
              ] as const
            ).map((opt) => {
              const isSelected = activeTab === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  data-testid={`pickups-dir-option-${opt.key}`}
                  onClick={() => {
                    setActiveTab(opt.key);
                    setCurrentPage(1);
                    setDirMenuOpen(false);
                  }}
                  className={`tahoe-touch-target relative w-full min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-semibold cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-slate-900/[0.06] dark:bg-white/[0.10] text-slate-950 dark:text-white'
                      : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <opt.Icon className={`w-3.5 h-3.5 shrink-0 ${opt.iconClass}`} />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      {opt.count}
                    </span>
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                    ) : (
                      <span className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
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
