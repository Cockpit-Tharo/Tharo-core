'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Copy,
  RefreshCw,
  X,
  UserPlus,
  ExternalLink,
  Check,
  Users,
  List,
  LayoutGrid,
  Link2Off,
  Lock,
  Unlock,
  ShieldCheck,
  PanelLeftClose,
  Pencil,
  BellOff,
  FileText,
  FileSpreadsheet,
  Flag,
  Layers,
  MessageSquareText,
  Tag,
  Trash2,
  Plus,
  ScanText,
  RotateCcw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { WEDDING_API_BASE, weddingApiDownload, weddingApiFetch } from '@/weds/lib/apiClient';
import {
  openFunctionGroupsManager,
  readHouseholdFunctionGroupIdClient,
  readWeddingFunctionGroupsClient,
} from '@/weds/lib/functionGroups';
import {
  formatGuestOrigin,
  getHouseholdRsvpSummary,
  normalizeRsvpStatus,
} from '../shared/weddingStatusCanonical';
import { ensureFlatIdImageFile } from '@/weds/lib/pdfIdRasterizer';
import { buildWeddingAbsoluteUrl, buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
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
  WeddingToolbarSplitPrimaryButton,
} from './WeddingToolbarPrimitives';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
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
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import { WeddingOcrReviewPanel } from './WeddingOcrReviewPanel';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import { pluralize, WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';
import {
  formatGuestSide,
  getIssuePriorityTone,
  getIssueStatusLabel,
  getIssueStatusTone,
  getRsvpStatusLabel,
  getRsvpStatusTone,
  getWeddingStatusClass,
} from './WeddingStatusTheme';

type GuestOriginKey = 'local' | 'outstation' | 'nri';

function formatGuestOriginLabel(origin?: string): string {
  return formatGuestOrigin(origin);
}

function computeBillablePhoneCount(hh: any): number {
  if (!hh) return 0;
  const set = new Set<string>();
  if (hh.primaryPhoneE164) set.add(String(hh.primaryPhoneE164).trim());
  const notifyAll = Boolean(hh.notifyAllMemberPhones);
  for (const m of hh.members || []) {
    if ((notifyAll || m.whatsappRecipient) && m.phoneE164) {
      set.add(String(m.phoneE164).trim());
    }
  }
  return Math.min(8, set.size);
}

function formatTravelLegTime(iso?: string | Date | null, tz = 'Asia/Kolkata'): string {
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

function formatTravelModeLabel(mode?: string): string {
  if (mode === 'train') return 'Train';
  if (mode === 'bus') return 'Bus';
  if (mode === 'road') return 'Car / Road';
  return 'Flight';
}

export interface HouseholdOpenIssuesPayload {
  householdId?: string | null;
  familyName?: string | null;
  roomId?: string | null;
  openCreateForm?: boolean;
  initialNote?: string | null;
  side?: 'bride' | 'groom' | 'both' | null;
  category?: string | null;
}

interface PlannerHouseholdsTabProps {
  wedding: any;
  host: string;
  households: any[];
  rooms?: any[];
  batches?: any[];
  ceremonies?: any[];
  guestRequests?: any[];
  guestIssues?: any[];
  showKpiWidgets?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
  onOpenIssues?: (target?: string | HouseholdOpenIssuesPayload) => void;
  openIssuesCount?: number;
}

interface HouseholdStatusSignal {
  state: 'needs' | 'allotted' | 'none' | 'pending';
  symbol: string;
  label: string;
  tone: 'amber' | 'emerald' | 'muted';
}

interface HouseholdNeedsNotesModel {
  isDeclined: boolean;
  isPendingUnknown: boolean;
  stayStatus: HouseholdStatusSignal | null;
  layer1StayNote: string;
  layer2StayNote: string;
  stayFlags: string[];
  travelStatus: HouseholdStatusSignal | null;
  travelNote: string;
  generalSummary: string;
  generalNote: string;
  importantNote: string;
  mealsNote: string;
  drinksNote: string;
  careFlags: string[];
  declineNote: string;
  songRequest: string;
  sangeetPerformanceText: string;
  customAnswers: Array<{ label: string; value: string }>;
  openIssues: any[];
  hasNotesOrCare: boolean;
  attentionRank: number;
  prefillIssueNote: string;
  suggestedIssueCategory: string;
}

function buildHouseholdNeedsNotesModel(
  hh: any,
  assignedRooms: any[],
  assignedVehicles: any[],
  openIssues: any[],
  weddingQuestions?: any[]
): HouseholdNeedsNotesModel {
  const rsvp = normalizeRsvpStatus(hh?.rsvpStatus);
  const isDeclined = rsvp === 'declined';
  const rawNeedsRoom = String(hh?.needsRoom || 'unknown');
  const rawNeedsPickup = String(hh?.needsPickup || 'unknown');
  const isPendingUnknown =
    rsvp === 'pending' &&
    rawNeedsRoom === 'unknown' &&
    rawNeedsPickup === 'unknown' &&
    assignedRooms.length === 0 &&
    assignedVehicles.length === 0;

  const sNotes = hh?.sectionNotes || {};
  const roomsNote = String(sNotes.rooms || '').trim();
  const travelNote = String(sNotes.travel || '').trim();
  const generalNote = String(sNotes.general || '').trim();
  const importantNote = String(hh?.importantNotes || '').trim();
  const mealsNote = String(sNotes.meals || '').trim();
  const drinksNote = String(sNotes.drinks || '').trim();
  const declineNote = String(hh?.declineBlessingNote || '').trim();
  const songRequest = String(hh?.songRequest || '').trim();
  const sangeetPerformanceText = hh?.sangeetPerformanceOptIn
    ? String(hh?.sangeetPerformanceNote || 'Opted in').trim()
    : '';

  const stayFlags = [
    hh?.earlyArrivalRequested ? 'Early Check-In' : '',
    hh?.lateCheckoutRequested ? 'Late Check-Out' : '',
  ].filter(Boolean);

  const careFlags = [
    hh?.wheelchairNeeded ? 'Wheelchair' : '',
    hh?.cribNeeded ? 'Baby Crib' : '',
    hh?.elderlyFlag ? 'Elderly Care' : '',
  ].filter(Boolean);

  const customAnswers: Array<{ label: string; value: string }> = [];
  if (hh?.customQuestionAnswers && typeof hh.customQuestionAnswers === 'object') {
    for (const [k, v] of Object.entries(hh.customQuestionAnswers)) {
      if (v === undefined || v === null || String(v).trim() === '') continue;
      const qLabel =
        (Array.isArray(weddingQuestions)
          ? weddingQuestions.find((q: any) => q?.key === k)?.label
          : undefined) || k.replace(/_/g, ' ');
      const displayVal = Array.isArray(v)
        ? v.join(', ')
        : typeof v === 'boolean'
        ? v
          ? 'Yes'
          : 'No'
        : String(v);
      customAnswers.push({ label: qLabel, value: displayVal });
    }
  }

  let stayStatus: HouseholdStatusSignal | null = null;
  let travelStatus: HouseholdStatusSignal | null = null;

  if (!isDeclined && !isPendingUnknown) {
    if (assignedRooms.length > 0) {
      stayStatus = { state: 'allotted', symbol: '✓', label: 'Room Allotted', tone: 'emerald' };
    } else if (rawNeedsRoom === 'yes') {
      stayStatus = { state: 'needs', symbol: '•', label: 'Needs Room', tone: 'amber' };
    } else if (rawNeedsRoom === 'own_stay') {
      stayStatus = { state: 'none', symbol: '', label: 'Own Stay', tone: 'muted' };
    } else if (rawNeedsRoom === 'not_needed') {
      stayStatus = { state: 'none', symbol: '', label: 'No Stay', tone: 'muted' };
    } else {
      stayStatus = { state: 'pending', symbol: '', label: 'Not Set', tone: 'muted' };
    }

    if (assignedVehicles.length > 0) {
      travelStatus = { state: 'allotted', symbol: '✓', label: 'Pickup Allotted', tone: 'emerald' };
    } else if (rawNeedsPickup === 'yes') {
      travelStatus = { state: 'needs', symbol: '•', label: 'Needs Pickup', tone: 'amber' };
    } else if (rawNeedsPickup === 'self_arranged') {
      travelStatus = { state: 'none', symbol: '', label: 'Own Transport', tone: 'muted' };
    } else if (rawNeedsPickup === 'not_needed') {
      travelStatus = { state: 'none', symbol: '', label: 'No Pickup', tone: 'muted' };
    } else {
      travelStatus = { state: 'pending', symbol: '', label: 'Not Set', tone: 'muted' };
    }
  }

  // Fallback to stay flags ONLY when no room note exists (Layer 1)
  const layer1StayNote = roomsNote || stayFlags.join(' · ');

  const generalParts: string[] = [];
  if (generalNote) generalParts.push(generalNote);
  if (importantNote && importantNote !== mealsNote && importantNote !== generalNote) {
    generalParts.push(importantNote);
  }
  if (mealsNote) generalParts.push(`Meals: ${mealsNote}`);
  if (drinksNote) generalParts.push(`Drinks: ${drinksNote}`);
  if (careFlags.length > 0) generalParts.push(careFlags.join(', '));
  if (songRequest) generalParts.push(`Song: ${songRequest}`);
  if (sangeetPerformanceText) generalParts.push(`Dance: ${sangeetPerformanceText}`);
  const generalSummary = generalParts.join(' · ');

  const hasNotesOrCare = Boolean(
    roomsNote ||
      stayFlags.length > 0 ||
      travelNote ||
      generalSummary ||
      declineNote ||
      customAnswers.length > 0
  );

  // Deterministic Needs Attention First ranking:
  // 0: Open Issues -> 1: Unhandled Needs Room / Needs Pickup -> 2: Notes/Care -> 3: Allotted -> 4: Rest
  let attentionRank = 4;
  if (openIssues.length > 0) {
    attentionRank = 0;
  } else if (!isDeclined && (stayStatus?.state === 'needs' || travelStatus?.state === 'needs')) {
    attentionRank = 1;
  } else if (hasNotesOrCare) {
    attentionRank = 2;
  } else if (!isDeclined && (stayStatus?.state === 'allotted' || travelStatus?.state === 'allotted')) {
    attentionRank = 3;
  }

  const prefillLines: string[] = [];
  if (roomsNote || stayFlags.length > 0) {
    prefillLines.push(`Stay: ${[roomsNote, stayFlags.join(', ')].filter(Boolean).join(' · ')}`);
  }
  if (travelNote) prefillLines.push(`Travel: ${travelNote}`);
  if (generalSummary) prefillLines.push(`General & Care: ${generalSummary}`);
  if (declineNote) prefillLines.push(`Decline Note: ${declineNote}`);
  const prefillIssueNote = prefillLines.join('\n');

  const suggestedIssueCategory =
    careFlags.length > 0
      ? 'elder_medical'
      : assignedRooms.length > 0 || roomsNote || stayStatus?.state === 'needs'
      ? 'room_housekeeping'
      : travelNote || travelStatus?.state === 'needs'
      ? 'airport_delay'
      : mealsNote || drinksNote
      ? 'dietary_meal'
      : 'other';

  return {
    isDeclined,
    isPendingUnknown,
    stayStatus,
    layer1StayNote,
    layer2StayNote: roomsNote,
    stayFlags,
    travelStatus,
    travelNote,
    generalSummary,
    generalNote,
    importantNote,
    mealsNote,
    drinksNote,
    careFlags,
    declineNote,
    songRequest,
    sangeetPerformanceText,
    customAnswers,
    openIssues,
    hasNotesOrCare,
    attentionRank,
    prefillIssueNote,
    suggestedIssueCategory,
  };
}

type DrawerPanel =
  | 'inspector'
  | 'importer'
  | 'add_household'
  | 'walk_in'
  | 'host_requests'
  | 'ocr_review'
  | 'bulk_assign_group'
  | null;

export function PlannerHouseholdsTab({
  wedding,
  host,
  households,
  rooms = [],
  batches = [],
  ceremonies = [],
  guestRequests = [],
  guestIssues = [],
  headerWidgetSlot,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onOpenIssues,
  openIssuesCount = 0,
}: PlannerHouseholdsTabProps & { isRefreshing?: boolean }) {
  const { t } = useWeddingLocale();
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [csvMenuAnchorEl, setCsvMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [addMenuAnchorEl, setAddMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<'sample' | 'rsvp_answers' | null>(null);
  const downloadingLockRef = useRef<string | null>(null);
  const csvMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const addMenuChevronRef = useRef<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState<string>('all');
  const [sideFilter, setSideFilter] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<'all' | GuestOriginKey>('all');
  const [functionGroupFilter, setFunctionGroupFilter] = useState<string>('all');
  const [subTagFilter, setSubTagFilter] = useState<string>('all');
  const [logisticsFilter, setLogisticsFilter] = useState<
    | 'all'
    | 'needs_room'
    | 'room_assigned'
    | 'own_or_no_stay'
    | 'needs_pickup'
    | 'pickup_assigned'
    | 'own_or_no_pickup'
    | 'has_notes'
    | 'has_open_issues'
  >('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'members' | 'attention' | 'rsvp'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [inspectorEditMode, setInspectorEditMode] = useState(false);
  const [selectedHouseholdIds, setSelectedHouseholdIds] = useState<string[]>([]);
  const rowExpand = useWeddingRowExpandState();
  const [bulkGroupId, setBulkGroupId] = useState<string>('');
  const [bulkAssignBusy, setBulkAssignBusy] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('table');
  const [highlightedHouseholdId, triggerHouseholdPulse] = useSalonAtlasReturnPulse();
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{
    householdId: string;
    householdName: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [resetRsvpTarget, setResetRsvpTarget] = useState<{
    householdId: string;
    householdName: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const ceremoniesTouchedRef = useRef(false);
  const identityDirtyRef = useRef(false);
  const lastSelectedIdRef = useRef<string | null>(null);

  // Disclosure sections inside Left Filter Drawer (RSVP Status, Wedding Side & Sort By start OPEN; secondary sections start COLLAPSED)
  const [sideOpen, setSideOpen] = useState(true);
  const [originOpen, setOriginOpen] = useState(false);
  const [rsvpDrawerOpen, setRsvpDrawerOpen] = useState(true);
  const [functionGroupOpen, setFunctionGroupOpen] = useState(false);
  const [logisticsOpen, setLogisticsOpen] = useState(false);
  const [subTagOpen, setSubTagOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);

  // Walk-in / +1 form state
  const [walkInMode, setWalkInMode] = useState<'new_walk_in' | 'add_plus_one'>('new_walk_in');
  const [walkInTargetHhId, setWalkInTargetHhId] = useState<string>('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInSide, setWalkInSide] = useState<'bride' | 'groom' | 'both'>('both');
  const [walkInOrigin, setWalkInOrigin] = useState<GuestOriginKey>('local');
  const [walkInAge, setWalkInAge] = useState('');
  const configuredWalkInMeals = useMemo(() => {
    const opts = wedding?.rsvpConfig?.dietaryOptions;
    if (Array.isArray(opts) && opts.length > 0) {
      return opts
        .filter((o: any) => o && o.enabled !== false)
        .map((o: any) => (typeof o === 'string' ? o : String(o?.label || o?.key || '').trim()))
        .filter(Boolean);
    }
    return ['Vegetarian', 'Non-Vegetarian'];
  }, [wedding?.rsvpConfig?.dietaryOptions]);
  const [walkInDietary, setWalkInDietary] = useState<string>(() => configuredWalkInMeals[0] || 'Vegetarian');

  useEffect(() => {
    if (configuredWalkInMeals.length > 0 && !configuredWalkInMeals.includes(walkInDietary)) {
      setWalkInDietary(configuredWalkInMeals[0]);
    }
  }, [configuredWalkInMeals, walkInDietary]);
  const [walkInCeremonyIds, setWalkInCeremonyIds] = useState<string[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<DrawerPanel>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);

  // Inspector Editable Household Identity fields
  const [editHhName, setEditHhName] = useState('');
  const [editHhSalutation, setEditHhSalutation] = useState('');
  const [editHhPhone, setEditHhPhone] = useState('');
  const [editHhSide, setEditHhSide] = useState<'bride' | 'groom' | 'both'>('both');

  // CSV / XLSX Staging Import state
  const [stagedImport, setStagedImport] = useState<any | null>(null);
  const [importing, setImporting] = useState(false);

  // Manual Add Household inline form (WeddingPagedForm)
  const [newHhIsIndividual, setNewHhIsIndividual] = useState(false);
  const [newHhName, setNewHhName] = useState('');
  const [newHhSalutation, setNewHhSalutation] = useState('Shri & Smt.');
  const [newHhPhone, setNewHhPhone] = useState('');
  const [newHhSide, setNewHhSide] = useState<'bride' | 'groom' | 'both'>('bride');
  const [newHhOrigin, setNewHhOrigin] = useState<GuestOriginKey>('outstation');
  const [newHhEarlyArrival, setNewHhEarlyArrival] = useState(false);
  const [newHhLateCheckout, setNewHhLateCheckout] = useState(false);
  const [newHhElderlyFlag, setNewHhElderlyFlag] = useState(false);
  const [newHhGroupId, setNewHhGroupId] = useState<string>('');
  const [newHhScope, setNewHhScope] = useState<'individual' | 'couple' | 'sahparivar' | 'named_only'>('sahparivar');
  const [newHhSeatCapInput, setNewHhSeatCapInput] = useState<string>('6');
  const [newHhTagsText, setNewHhTagsText] = useState('');
  const [newHhNotifyAllPhones, setNewHhNotifyAllPhones] = useState(false);
  const [newHhCeremonyIds, setNewHhCeremonyIds] = useState<string[]>(() =>
    (ceremonies || []).map((c: any) => String(c._id))
  );

  useEffect(() => {
    if (!ceremoniesTouchedRef.current && ceremonies.length > 0 && newHhCeremonyIds.length === 0) {
      setNewHhCeremonyIds(ceremonies.map((c: any) => String(c._id)));
    }
  }, [ceremonies, newHhCeremonyIds.length]);
  const [newHhMembers, setNewHhMembers] = useState<
    Array<{ fullName: string; relationLabel: string; age: string; phoneE164: string; whatsappRecipient: boolean }>
  >([{ fullName: '', relationLabel: 'Family Head', age: '', phoneE164: '', whatsappRecipient: true }]);
  const [requestGroupById, setRequestGroupById] = useState<Record<string, string>>({});
  const [requestNoteById, setRequestNoteById] = useState<Record<string, string>>({});
  const weddingFunctionGroups = useMemo(() => readWeddingFunctionGroupsClient(wedding), [wedding]);

  // Inspector Member / Sub-Tag / Ticket / Guest ID Proof management states
  const [newSubTagInput, setNewSubTagInput] = useState('');
  const [showAddMemberForm, setShowAddMemberForm] = useState(false);
  const [memberDraftName, setMemberDraftName] = useState('');
  const [memberDraftRelation, setMemberDraftRelation] = useState('');
  const [memberDraftAge, setMemberDraftAge] = useState('');
  const [memberDraftPhone, setMemberDraftPhone] = useState('');
  const [memberDraftWa, setMemberDraftWa] = useState(true);
  const [memberDraftBumpCap, setMemberDraftBumpCap] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberRelation, setEditMemberRelation] = useState('');
  const [editMemberAge, setEditMemberAge] = useState('');
  const [editMemberPhone, setEditMemberPhone] = useState('');
  const [editMemberCeremonies, setEditMemberCeremonies] = useState<string[]>([]);
  const [ticketDirection, setTicketDirection] = useState<'arrival' | 'departure' | 'roundtrip'>('arrival');
  const [ticketMemberIds, setTicketMemberIds] = useState<string[]>([]);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [ocrEngineStatus, setOcrEngineStatus] = useState<{
    enabled: boolean;
    engine: 'gemini' | 'mock';
    model: string;
    geminiConfigured: boolean;
  } | null>(null);
  const [batchScanBusy, setBatchScanBusy] = useState(false);
  const [lastBatchScan, setLastBatchScan] = useState<{
    householdId: string;
    engine: 'gemini' | 'mock';
    model: string;
    summary: {
      totalFiles: number;
      autoAppliedLegs: number;
      autoAppliedIds: number;
      needsReviewCount: number;
      ignoredCount: number;
      failedCount: number;
    };
    results: Array<{
      fileName: string;
      documentClass: string;
      status: 'auto_applied' | 'partial' | 'needs_review' | 'ignored' | 'failed';
      confidence: number;
      matchedMemberNames: string[];
      unmatchedNames: string[];
      legsSummary: string[];
      idsSummary: string[];
      message: string;
    }>;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!wedding?._id) return;
    weddingApiFetch<{
      enabled: boolean;
      engine: 'gemini' | 'mock';
      model: string;
      geminiConfigured: boolean;
    }>(`/planner/weddings/${encodeURIComponent(wedding._id)}/ocr-status`)
      .then((res) => {
        if (active && res) setOcrEngineStatus(res);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [wedding?._id]);

  const pendingHostRequests = useMemo(
    () => guestRequests.filter((r) => r.status === 'pending_review'),
    [guestRequests]
  );

  const ocrNeedsReviewCount = useMemo(
    () =>
      households.reduce(
        (sum, h) => sum + (h.ocrReviewQueue || []).filter((q: any) => q.status === 'needs_review').length,
        0
      ),
    [households]
  );

  const availableSubTags = useMemo(() => {
    const set = new Set<string>();
    for (const h of households) {
      for (const t of h.customTags || []) {
        if (String(t || '').trim()) set.add(String(t).trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [households]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(t);
  }, [search]);

  const roomsByHouseholdId = useMemo(() => {
    const map = new Map<string, any[]>();
    const roomById = new Map<string, any>();
    for (const r of rooms || []) {
      roomById.set(String(r._id), r);
      if (r.assignedHouseholdId) {
        const hhId = String(r.assignedHouseholdId);
        const list = map.get(hhId) || [];
        list.push(r);
        map.set(hhId, list);
      }
    }
    for (const h of households) {
      const hhId = String(h._id);
      const existing = map.get(hhId) || [];
      const seen = new Set(existing.map((r: any) => String(r._id)));
      for (const rid of h.roomIds || []) {
        const found = roomById.get(String(rid));
        if (found && !seen.has(String(found._id))) {
          existing.push(found);
          seen.add(String(found._id));
        }
      }
      if (existing.length > 0) map.set(hhId, existing);
    }
    return map;
  }, [rooms, households]);

  const batchesByHouseholdId = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const b of batches || []) {
      const seenHh = new Set<string>();
      for (const stop of b.memberStops || []) {
        const hhId = String(stop.householdId || '');
        if (!hhId || seenHh.has(hhId)) continue;
        seenHh.add(hhId);
        const list = map.get(hhId) || [];
        list.push(b);
        map.set(hhId, list);
      }
    }
    return map;
  }, [batches]);

  const openIssuesByHouseholdId = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const iss of guestIssues || []) {
      if (iss?.status !== 'open' && iss?.status !== 'in_progress') continue;
      const hhId = iss?.householdId ? String(iss.householdId) : '';
      if (!hhId) continue;
      const list = map.get(hhId) || [];
      list.push(iss);
      map.set(hhId, list);
    }
    return map;
  }, [guestIssues]);

  const weddingQuestions = useMemo(
    () => (Array.isArray(wedding?.rsvpConfig?.questions) ? wedding.rsvpConfig.questions : []),
    [wedding?.rsvpConfig?.questions]
  );

  const needsNotesByHouseholdId = useMemo(() => {
    const map = new Map<string, HouseholdNeedsNotesModel>();
    for (const h of households) {
      const hhId = String(h._id);
      map.set(
        hhId,
        buildHouseholdNeedsNotesModel(
          h,
          roomsByHouseholdId.get(hhId) || [],
          batchesByHouseholdId.get(hhId) || [],
          openIssuesByHouseholdId.get(hhId) || [],
          weddingQuestions
        )
      );
    }
    return map;
  }, [households, roomsByHouseholdId, batchesByHouseholdId, openIssuesByHouseholdId, weddingQuestions]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = households.filter((h) => {
      if (
        rsvpFilter !== 'all' &&
        normalizeRsvpStatus(h.rsvpStatus) !== rsvpFilter
      ) {
        return false;
      }
      if (sideFilter !== 'all' && h.side !== sideFilter) return false;
      if (originFilter !== 'all' && (h.guestOrigin || 'outstation') !== originFilter) return false;
      if (functionGroupFilter !== 'all') {
        const hhFg = readHouseholdFunctionGroupIdClient(h);
        if (functionGroupFilter === '__unassigned__') {
          if (hhFg) return false;
        } else if (hhFg !== functionGroupFilter) {
          return false;
        }
      }
      if (
        subTagFilter !== 'all' &&
        !(h.customTags || []).some((t: string) => String(t).toLowerCase() === subTagFilter.toLowerCase())
      ) {
        return false;
      }
      if (logisticsFilter !== 'all') {
        const hhId = String(h._id);
        const model = needsNotesByHouseholdId.get(hhId);
        const assignedRooms = roomsByHouseholdId.get(hhId) || [];
        const assignedVehicles = batchesByHouseholdId.get(hhId) || [];
        if (logisticsFilter === 'needs_room' && !(model && !model.isDeclined && model.stayStatus?.state === 'needs')) {
          return false;
        }
        if (logisticsFilter === 'room_assigned' && assignedRooms.length === 0) {
          return false;
        }
        if (
          logisticsFilter === 'own_or_no_stay' &&
          !(assignedRooms.length === 0 && (h.needsRoom === 'own_stay' || h.needsRoom === 'not_needed'))
        ) {
          return false;
        }
        if (logisticsFilter === 'needs_pickup' && !(model && !model.isDeclined && model.travelStatus?.state === 'needs')) {
          return false;
        }
        if (logisticsFilter === 'pickup_assigned' && assignedVehicles.length === 0) {
          return false;
        }
        if (
          logisticsFilter === 'own_or_no_pickup' &&
          !(assignedVehicles.length === 0 && (h.needsPickup === 'self_arranged' || h.needsPickup === 'not_needed'))
        ) {
          return false;
        }
        if (logisticsFilter === 'has_notes' && !model?.hasNotesOrCare) {
          return false;
        }
        if (logisticsFilter === 'has_open_issues' && !(model && model.openIssues.length > 0)) {
          return false;
        }
      }
      if (!q) return true;
      const inName = String(h.householdName || '').toLowerCase().includes(q);
      const inPhone = String(h.primaryPhoneE164 || '').toLowerCase().includes(q);
      const inCode = String(h.familyInviteCode || '').toLowerCase().includes(q);
      const inTags = (h.customTags || []).some((t: string) => String(t).toLowerCase().includes(q));
      const inMembers = (h.members || []).some((m: any) =>
        String(m.fullName || '').toLowerCase().includes(q)
      );
      return inName || inPhone || inCode || inTags || inMembers;
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    const rsvpOrder: Record<string, number> = { confirmed: 0, pending: 1, declined: 2 };
    return [...list].sort((a, b) => {
      if (sortBy === 'newest') {
        return (new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()) * mult;
      }
      if (sortBy === 'rsvp') {
        const ra = rsvpOrder[normalizeRsvpStatus(a.rsvpStatus)] ?? 1;
        const rb = rsvpOrder[normalizeRsvpStatus(b.rsvpStatus)] ?? 1;
        if (ra !== rb) return (ra - rb) * mult;
      }
      if (sortBy === 'members') return ((a.members?.length || 0) - (b.members?.length || 0)) * mult;
      if (sortBy === 'attention') {
        const ma = needsNotesByHouseholdId.get(String(a._id));
        const mb = needsNotesByHouseholdId.get(String(b._id));
        const ra = ma?.attentionRank ?? 4;
        const rb = mb?.attentionRank ?? 4;
        if (ra !== rb) return (ra - rb) * mult;
        const ia = ma?.openIssues.length ?? 0;
        const ib = mb?.openIssues.length ?? 0;
        if (ia !== ib) return (ib - ia) * mult;
      }
      return String(a.householdName || '').localeCompare(String(b.householdName || '')) * mult;
    });
  }, [households, debouncedSearch, rsvpFilter, sideFilter, originFilter, functionGroupFilter, subTagFilter, logisticsFilter, sortBy, sortDir, roomsByHouseholdId, batchesByHouseholdId, needsNotesByHouseholdId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, rsvpFilter, sideFilter, originFilter, functionGroupFilter, subTagFilter, logisticsFilter, sortBy, sortDir]);

  useEffect(() => {
    const applySearchSelection = (detail?: { type?: string; id?: string; query?: string }) => {
      if (!detail || detail.type !== 'household' || !detail.id) return;
      const found = households.find((h) => String(h._id) === String(detail.id));
      if (found) {
        setSelectedId(String(found._id));
        setInspectorEditMode(false);
        setActiveDrawer('inspector');
      } else if (detail.query) {
        setSearch(detail.query);
      }
    };
    const handler = (e: Event) => {
      applySearchSelection((e as CustomEvent<any>).detail);
    };
    try {
      const pendingRaw = window.sessionStorage.getItem('tharo_wedding_search_target');
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed?.type === 'household') {
          applySearchSelection(parsed);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, [households]);

  const selectedHousehold = useMemo(
    () => households.find((h) => String(h._id) === selectedId) || null,
    [households, selectedId]
  );

  useEffect(() => {
    const nextId = selectedHousehold?._id ? String(selectedHousehold._id) : null;
    if (lastSelectedIdRef.current !== nextId) {
      lastSelectedIdRef.current = nextId;
      identityDirtyRef.current = false;
      setTicketMemberIds([]);
    }
    if (selectedHousehold && !identityDirtyRef.current) {
      setEditHhName(String(selectedHousehold.householdName || ''));
      setEditHhSalutation(String(selectedHousehold.salutation || ''));
      setEditHhPhone(String(selectedHousehold.primaryPhoneE164 || ''));
      setEditHhSide((selectedHousehold.side || 'both') as any);
    }
  }, [selectedHousehold?._id, selectedHousehold?.householdName, selectedHousehold?.salutation, selectedHousehold?.primaryPhoneE164, selectedHousehold?.side]);

  useEffect(() => {
    setSelectedId(null);
    setSelectedHouseholdIds([]);
    setBulkGroupId('');
    setActiveDrawer(null);
    setInspectorEditMode(false);
    setTicketMemberIds([]);
    setCsvMenuAnchorEl(null);
    setAddMenuAnchorEl(null);
  }, [wedding?._id]);

  const handleDownloadHouseholdSheet = async (kind: 'sample' | 'rsvp_answers') => {
    if (!wedding?._id || downloadingLockRef.current) return;
    downloadingLockRef.current = kind;
    setDownloadingKey(kind);
    setStatusMsg(null);
    const slugSafe =
      String(wedding?.subdomainSlug || wedding?.title || 'wedding')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || 'wedding';
    const path =
      kind === 'sample'
        ? `/planner/weddings/${encodeURIComponent(wedding._id)}/households/import/sample?format=xlsx`
        : `/planner/weddings/${encodeURIComponent(wedding._id)}/exports/rsvp_answers?format=xlsx`;
    const fallbackFileName =
      kind === 'sample'
        ? `${slugSafe}-starter-guest-sheet.xlsx`
        : `${slugSafe}-households-export.xlsx`;
    try {
      await weddingApiDownload(path, fallbackFileName);
      setStatusMsg(
        kind === 'sample'
          ? t('msg_starter_template_downloaded')
          : t('msg_household_export_downloaded')
      );
      setCsvMenuAnchorEl(null);
    } catch (err: any) {
      setStatusMsg(err?.message || t('msg_sheet_download_failed'));
    } finally {
      downloadingLockRef.current = null;
      setDownloadingKey(null);
    }
  };

  const metrics = useMemo(() => {
    let confirmed = 0;
    let pending = 0;
    let declined = 0;
    let totalMembers = 0;
    let totalRooms = 0;
    const sideCounts: Record<string, number> = { all: households.length, bride: 0, groom: 0, both: 0 };
    const originCounts: Record<'all' | GuestOriginKey, number> = { all: households.length, local: 0, outstation: 0, nri: 0 };
    const functionGroupCounts: Record<string, number> = { all: households.length, __unassigned__: 0 };
    for (const h of households) {
      const norm = normalizeRsvpStatus(h.rsvpStatus);
      if (norm === 'confirmed') confirmed++;
      else if (norm === 'declined') declined++;
      else pending++;
      totalMembers += h.members?.length || 0;
      totalRooms += (roomsByHouseholdId.get(String(h._id)) || h.roomIds || []).length;
      if (sideCounts[h.side] !== undefined) sideCounts[h.side]++;
      const orig = (h.guestOrigin || 'outstation') as GuestOriginKey;
      if (originCounts[orig] !== undefined) originCounts[orig]++;
      const hhFg = readHouseholdFunctionGroupIdClient(h);
      if (!hhFg) {
        functionGroupCounts.__unassigned__ += 1;
      } else {
        functionGroupCounts[hhFg] = (functionGroupCounts[hhFg] || 0) + 1;
      }
    }
    return {
      confirmed,
      pending,
      declined,
      totalMembers,
      totalRooms,
      sideCounts,
      originCounts,
      functionGroupCounts,
    };
  }, [households, roomsByHouseholdId]);

  const openInspector = (id: string) => {
    setSelectedId(id);
    setInspectorEditMode(false);
    setShowAddMemberForm(false);
    setEditingMemberId(null);
    setTicketMemberIds([]);
    setActiveDrawer('inspector');
  };

  const closeDrawer = () => {
    setInspectorEditMode(false);
    setShowAddMemberForm(false);
    setEditingMemberId(null);
    setTicketMemberIds([]);
    setActiveDrawer(null);
    setSelectedId(null);
  };

  const copyText = async (text: string) => {
    if (await copyTextSafe(text)) {
      setCopiedCode(text);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  const handleResetInviteCode = async (householdId: string) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/invite-code/reset`,
        { method: 'POST' }
      );
      setStatusMsg('Family invite code regenerated');
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to reset invite code');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateCap = async (householdId: string, nextCap: number) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/invite-code/cap`,
        {
          method: 'PATCH',
          body: JSON.stringify({ maxMembersCap: nextCap }),
        }
      );
      setStatusMsg(`Family member cap updated to ${nextCap}`);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to update cap');
    } finally {
      setActionBusy(false);
    }
  };

  const handleStageFile = async (file: File) => {
    setImporting(true);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const data = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/import/stage`,
        {
          method: 'POST',
          body: form,
        }
      );
      setStagedImport(data);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not parse spreadsheet');
    } finally {
      setImporting(false);
    }
  };

  const handleCommitImport = async () => {
    if (!stagedImport?.rows?.length) return;
    setImporting(true);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/import/commit`,
        {
          method: 'POST',
          body: JSON.stringify({ rows: stagedImport.rows }),
        }
      );
      setStatusMsg(`Imported ${out.createdHouseholds || 0} households (${out.createdMembers || out.totalMembers || 0} members)`);
      setStagedImport(null);
      setActiveDrawer(null);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Commit failed');
    } finally {
      setImporting(false);
    }
  };

  const handleReviewGuestRequest = async (requestId: string, decision: 'approve' | 'decline') => {
    setActionBusy(true);
    setStatusMsg(null);
    try {
      const selectedGroupId =
        requestGroupById[requestId] || (weddingFunctionGroups[0]?.groupId ?? undefined);
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/guest-requests/${encodeURIComponent(requestId)}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            ...(decision === 'approve' && selectedGroupId ? { functionGroupId: selectedGroupId } : {}),
            ...(requestNoteById[requestId]?.trim()
              ? { plannerNote: requestNoteById[requestId].trim() }
              : {}),
          }),
        }
      );
      setStatusMsg(
        decision === 'approve'
          ? `Approved "${out.household?.householdName || 'guest'}" and added to Household list.`
          : 'Declined host guest suggestion.'
      );
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not review guest suggestion');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePatchHousehold = async (householdId: string, patch: Record<string, any>, msg?: string) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      if (msg) setStatusMsg(msg);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not update household');
    } finally {
      setActionBusy(false);
    }
  };

  const [unlinkConfirmTarget, setUnlinkConfirmTarget] = useState<{
    householdId: string;
    memberId: string;
    memberName: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const handleConfirmUnlinkMember = async () => {
    if (!unlinkConfirmTarget) return;
    setActionBusy(true);
    try {
      const out = await weddingApiFetch<{ revokedSessions?: number }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          unlinkConfirmTarget.householdId
        )}/members/${encodeURIComponent(unlinkConfirmTarget.memberId)}/unlink`,
        { method: 'POST' }
      );
      setStatusMsg(
        `Unlinked phone for ${unlinkConfirmTarget.memberName} (${out.revokedSessions || 0} session(s) revoked)`
      );
      setUnlinkConfirmTarget(null);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not unlink member phone');
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleFamilyLinkLock = async (householdId: string, nextLocked: boolean) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          householdId
        )}/family-link-lock`,
        {
          method: 'PATCH',
          body: JSON.stringify({ locked: nextLocked }),
        }
      );
      setStatusMsg(nextLocked ? 'Locked family invite link' : 'Unlocked family invite link');
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not update family link lock');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateManualHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHhName.trim() || !newHhPhone.trim()) return;
    setActionBusy(true);
    try {
      const parsedTags = newHhTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const preparedMembers = newHhIsIndividual
        ? [
            {
              fullName: newHhName.trim(),
              phoneE164: newHhPhone.trim(),
              relationLabel: 'Solo Guest',
              whatsappRecipient: true,
              invitedCeremonyIds: newHhCeremonyIds,
            },
          ]
        : newHhMembers
            .map((m, idx) => ({
              fullName: m.fullName.trim() || (idx === 0 ? newHhName.trim() : ''),
              relationLabel: m.relationLabel.trim() || undefined,
              age: m.age.trim() ? Number(m.age) : undefined,
              phoneE164: m.phoneE164.trim() || (idx === 0 ? newHhPhone.trim() : undefined),
              whatsappRecipient: idx === 0 ? true : m.whatsappRecipient,
              invitedCeremonyIds: newHhCeremonyIds,
            }))
            .filter((m) => m.fullName);

      const created = await weddingApiFetch<{ household?: { _id?: string } }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households`,
        {
          method: 'POST',
          body: JSON.stringify({
            householdName: newHhName.trim(),
            isIndividualGuest: newHhIsIndividual,
            salutation: newHhIsIndividual ? 'Dear' : newHhSalutation.trim() || 'Dear',
            primaryPhoneE164: newHhPhone.trim(),
            side: newHhSide,
            guestOrigin: newHhOrigin,
            earlyArrivalRequested: newHhOrigin !== 'local' && newHhEarlyArrival,
            lateCheckoutRequested: newHhOrigin !== 'local' && newHhLateCheckout,
            elderlyFlag: newHhElderlyFlag,
            functionGroupId: newHhGroupId || undefined,
            inviteScope: newHhIsIndividual ? 'individual' : newHhScope,
            invitedSeatCap: newHhIsIndividual
              ? 1
              : newHhScope === 'individual'
              ? 1
              : newHhScope === 'couple'
              ? 2
              : Math.min(30, Math.max(1, Number(newHhSeatCapInput) || 6)),
            customTags: parsedTags,
            notifyAllMemberPhones: newHhNotifyAllPhones,
            invitedCeremonyIds: newHhCeremonyIds,
            members: preparedMembers,
          }),
        }
      );
      setStatusMsg(`Added ${newHhIsIndividual ? 'guest' : 'household'} "${newHhName.trim()}"`);
      setNewHhIsIndividual(false);
      setNewHhName('');
      setNewHhSalutation('Shri & Smt.');
      setNewHhPhone('');
      setNewHhSide('bride');
      setNewHhTagsText('');
      setNewHhNotifyAllPhones(false);
      setNewHhMembers([{ fullName: '', relationLabel: 'Family Head', age: '', phoneE164: '', whatsappRecipient: true }]);
      setNewHhOrigin('outstation');
      setNewHhEarlyArrival(false);
      setNewHhLateCheckout(false);
      setNewHhElderlyFlag(false);
      setNewHhGroupId('');
      setNewHhScope('sahparivar');
      setNewHhSeatCapInput('6');
      ceremoniesTouchedRef.current = false;
      setNewHhCeremonyIds((ceremonies || []).map((c: any) => String(c._id)));
      await onRefresh();
      if (created?.household?._id) {
        setSelectedId(String(created.household._id));
        setActiveDrawer('inspector');
      } else {
        setActiveDrawer(null);
      }
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not create household');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddMemberToHousehold = async (householdId: string) => {
    if (!memberDraftName.trim()) {
      setStatusMsg('Enter member full name.');
      return;
    }
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/members`,
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: memberDraftName.trim(),
            relationLabel: memberDraftRelation.trim() || undefined,
            age: memberDraftAge.trim() ? Number(memberDraftAge) : undefined,
            phoneE164: memberDraftPhone.trim() || undefined,
            whatsappRecipient: memberDraftWa && Boolean(memberDraftPhone.trim()),
            bumpCapIfNeeded: memberDraftBumpCap,
          }),
        }
      );
      setMemberDraftName('');
      setMemberDraftRelation('');
      setMemberDraftAge('');
      setMemberDraftPhone('');
      setMemberDraftBumpCap(false);
      setShowAddMemberForm(false);
      setStatusMsg(`Added ${memberDraftName.trim()} to family`);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not add family member');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePatchMember = async (
    householdId: string,
    memberId: string,
    patch: Record<string, any>,
    msg?: string
  ) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          householdId
        )}/members/${encodeURIComponent(memberId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      if (msg) setStatusMsg(msg);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not update family member');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveMember = async (householdId: string, memberId: string, memberName: string) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          householdId
        )}/members/${encodeURIComponent(memberId)}`,
        { method: 'DELETE' }
      );
      setStatusMsg(`Removed ${memberName} from family`);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not remove family member');
    } finally {
      setActionBusy(false);
    }
  };

  const handleBatchSmartOcrUpload = async (householdId: string, files: FileList | File[]) => {
    const fileArr = Array.from(files || []).slice(0, 10);
    if (fileArr.length === 0) return;
    setBatchScanBusy(true);
    setStatusMsg(null);
    try {
      const formData = new FormData();
      for (const f of fileArr) {
        formData.append('files', f);
      }
      const data = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(
          wedding._id
        )}/households/${encodeURIComponent(householdId)}/ocr-upload`,
        {
          method: 'POST',
          body: formData,
        }
      );
      setLastBatchScan({
        householdId,
        engine: data.engine || 'mock',
        model: data.model || 'gemini-3.1-flash-lite',
        summary: data.summary || {
          totalFiles: fileArr.length,
          autoAppliedLegs: 0,
          autoAppliedIds: 0,
          needsReviewCount: 0,
          ignoredCount: 0,
          failedCount: 0,
        },
        results: Array.isArray(data.results) ? data.results : [],
      });
      const s = data.summary || {};
      const pieces: string[] = [];
      if (s.autoAppliedLegs) pieces.push(`${s.autoAppliedLegs} travel leg${s.autoAppliedLegs > 1 ? 's' : ''} saved`);
      if (s.autoAppliedIds) pieces.push(`${s.autoAppliedIds} masked ID${s.autoAppliedIds > 1 ? 's' : ''} saved`);
      if (s.needsReviewCount) pieces.push(`${s.needsReviewCount} queued in Needs Review`);
      setStatusMsg(
        pieces.length > 0
          ? `Scanned ${fileArr.length} file${fileArr.length > 1 ? 's' : ''}: ${pieces.join(' · ')}`
          : `Scanned ${fileArr.length} file${fileArr.length > 1 ? 's' : ''} — check scan summary below.`
      );
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not scan documents.');
    } finally {
      setBatchScanBusy(false);
    }
  };

  const handleUploadTicketPdf = async (householdId: string, file: File) => {
    setUploadingAsset(true);
    try {
      const signed = await weddingApiFetch<{ uploadUrl: string; storageKey: string; headers?: Record<string, string> }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'travel_ticket',
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            fileSizeBytes: file.size,
          }),
        }
      );
      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/pdf', ...(signed.headers || {}) },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Ticket upload failed (${putRes.status}). Please retry.`);
      }
      const ticketRes = await weddingApiFetch<{ ocr?: { status?: string; summaryText?: string } | null }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/tickets`,
        {
          method: 'POST',
          body: JSON.stringify({
            storageKey: signed.storageKey,
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            direction: ticketDirection,
            appliesToMemberIds: ticketMemberIds,
          }),
        }
      );
      if (ticketRes?.ocr?.status === 'auto_applied') {
        setStatusMsg(`Uploaded "${file.name}" · Auto-filled travel details (${ticketRes.ocr.summaryText || 'applied'})`);
      } else if (ticketRes?.ocr?.status === 'needs_review') {
        setStatusMsg(`Uploaded "${file.name}" · Queued in Needs Review for verification`);
      } else {
        setStatusMsg(`Uploaded ticket "${file.name}"`);
      }
      setTicketMemberIds([]);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not upload ticket');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleUploadMemberIdProof = async (householdId: string, memberId: string, file: File) => {
    setUploadingAsset(true);
    try {
      const flatFile = await ensureFlatIdImageFile(file);
      const signed = await weddingApiFetch<{ uploadUrl: string; storageKey: string; headers?: Record<string, string> }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'id_doc',
            fileName: flatFile.name,
            mimeType: flatFile.type || 'image/png',
            fileSizeBytes: flatFile.size,
          }),
        }
      );
      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': flatFile.type || 'image/png', ...(signed.headers || {}) },
        body: flatFile,
      });
      if (!putRes.ok) {
        throw new Error(`Guest ID Proof upload failed (${putRes.status}). Please retry.`);
      }
      const idRes = await weddingApiFetch<{ ocr?: { maskedOnServer?: boolean; maskedLast4?: string | null } }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          householdId
        )}/members/${encodeURIComponent(memberId)}/id-proof`,
        {
          method: 'POST',
          body: JSON.stringify({ idDocKey: signed.storageKey, idDocumentType: 'aadhaar_masked' }),
        }
      );
      setStatusMsg(
        idRes?.ocr?.maskedOnServer
          ? `Masked & saved Guest ID Proof${idRes.ocr.maskedLast4 ? ` (XXXX-${idRes.ocr.maskedLast4})` : ''}`
          : 'Saved Guest ID Proof'
      );
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not upload Guest ID Proof');
    } finally {
      setUploadingAsset(false);
    }
  };

  const inspectorOpen =
    activeDrawer === 'importer' ||
    activeDrawer === 'add_household' ||
    activeDrawer === 'walk_in' ||
    activeDrawer === 'host_requests' ||
    activeDrawer === 'ocr_review' ||
    activeDrawer === 'bulk_assign_group' ||
    (activeDrawer === 'inspector' && Boolean(selectedHousehold));

  useEffect(() => {
    if (selectedHouseholdIds.length === 0 && activeDrawer === 'bulk_assign_group') {
      setActiveDrawer(null);
    }
  }, [selectedHouseholdIds.length, activeDrawer]);

  const toggleSort = (col: 'newest' | 'name' | 'members' | 'attention' | 'rsvp') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'name' || col === 'rsvp' || col === 'attention' ? 'asc' : 'desc');
    }
  };

  const renderNeedsAndNotesBlock = (hh: any, model?: HouseholdNeedsNotesModel) => {
    if (!model) {
      return <span className="text-[11px] text-slate-400 dark:text-zinc-500">—</span>;
    }
    const hhId = String(hh._id);
    const toneClass = (tone: HouseholdStatusSignal['tone']) =>
      tone === 'amber'
        ? 'text-amber-700 dark:text-amber-400 font-semibold'
        : tone === 'emerald'
        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
        : 'text-slate-500 dark:text-zinc-400 font-medium';

    const showStayAndTravel = !model.isDeclined && !model.isPendingUnknown;
    const showDeclineLine = model.isDeclined && Boolean(model.declineNote);
    const showGeneralLine = Boolean(model.generalSummary);
    const showIssueLine = model.openIssues.length > 0;

    if (!showStayAndTravel && !showDeclineLine && !showGeneralLine && !showIssueLine) {
      return <span className="text-[11px] text-slate-400 dark:text-zinc-500">—</span>;
    }

    const stayFullText = model.stayStatus
      ? `Stay: ${[model.stayStatus.symbol, model.stayStatus.label].filter(Boolean).join(' ')}${
          model.layer1StayNote ? ` — ${model.layer1StayNote}` : ''
        }`
      : '';
    const travelFullText = model.travelStatus
      ? `Travel: ${[model.travelStatus.symbol, model.travelStatus.label].filter(Boolean).join(' ')}${
          model.travelNote ? ` — ${model.travelNote}` : ''
        }`
      : '';
    const generalFullText = showGeneralLine ? `General: ${model.generalSummary}` : '';
    const declineFullText = showDeclineLine ? `Decline Note: ${model.declineNote}` : '';

    return (
      <div className="min-w-0 space-y-0.5 text-left text-[11px] leading-[1.35]">
        {showStayAndTravel && model.stayStatus && (
          <div className="min-w-0 whitespace-normal break-words" title={stayFullText}>
            <span className="text-slate-500 dark:text-zinc-400 font-medium">Stay: </span>
            <span className={toneClass(model.stayStatus.tone)}>
              {model.stayStatus.symbol ? `${model.stayStatus.symbol} ` : ''}
              {model.stayStatus.label}
            </span>
            {model.layer1StayNote && (
              <span className="text-slate-600 dark:text-zinc-300"> — {model.layer1StayNote}</span>
            )}
          </div>
        )}
        {showStayAndTravel && model.travelStatus && (
          <div className="min-w-0 whitespace-normal break-words" title={travelFullText}>
            <span className="text-slate-500 dark:text-zinc-400 font-medium">Travel: </span>
            <span className={toneClass(model.travelStatus.tone)}>
              {model.travelStatus.symbol ? `${model.travelStatus.symbol} ` : ''}
              {model.travelStatus.label}
            </span>
            {model.travelNote && (
              <span className="text-slate-600 dark:text-zinc-300"> — {model.travelNote}</span>
            )}
          </div>
        )}
        {showDeclineLine && (
          <div className="min-w-0 whitespace-normal break-words text-slate-600 dark:text-zinc-300" title={declineFullText}>
            <span className="text-slate-500 dark:text-zinc-400 font-medium">Decline Note: </span>
            <span>{model.declineNote}</span>
          </div>
        )}
        {showGeneralLine && (
          <div className="min-w-0 whitespace-normal break-words text-slate-600 dark:text-zinc-300" title={generalFullText}>
            <span className="text-slate-500 dark:text-zinc-400 font-medium">General: </span>
            <span>{model.generalSummary}</span>
          </div>
        )}
        {showIssueLine && (
          <div className="pt-0.5 min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenIssues?.({
                  householdId: hhId,
                  familyName: hh.householdName || 'Family',
                });
              }}
              title={`View ${model.openIssues.length} open ${pluralize(model.openIssues.length, 'issue')} for ${hh.householdName}`}
              className="inline-flex items-center gap-1 max-w-full text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer tabular-nums"
            >
              <Flag className="w-3 h-3 shrink-0" />
              <span className="whitespace-normal break-words text-left">
                {model.openIssues.length} Open {pluralize(model.openIssues.length, 'Issue')} ↗
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInName.trim()) {
      setStatusMsg('Enter guest full name.');
      return;
    }
    if (walkInMode === 'add_plus_one' && !walkInTargetHhId) {
      setStatusMsg('Select a household to add this +1 guest to.');
      return;
    }
    setActionBusy(true);
    setStatusMsg(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/walk-in`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: walkInMode,
            ...(walkInMode === 'add_plus_one' ? { householdId: walkInTargetHhId } : {}),
            fullName: walkInName.trim(),
            ...(walkInPhone.trim() ? { phoneE164: walkInPhone.trim() } : {}),
            side: walkInSide,
            guestOrigin: walkInOrigin,
            ...(walkInAge.trim() ? { age: Number(walkInAge) } : {}),
            dietaryTags: walkInDietary ? [walkInDietary] : configuredWalkInMeals[0] ? [configuredWalkInMeals[0]] : [],
            ceremonyIds: walkInCeremonyIds.length > 0 ? walkInCeremonyIds : ceremonies.map((c) => String(c._id)),
          }),
        }
      );
      setStatusMsg(`Added walk-in guest "${walkInName.trim()}".`);
      setWalkInName('');
      setWalkInPhone('');
      setWalkInAge('');
      setWalkInCeremonyIds([]);
      setActiveDrawer(null);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to add walk-in guest.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleResetInitialRsvp = async () => {
    if (!resetRsvpTarget) return;
    setActionBusy(true);
    setStatusMsg(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          resetRsvpTarget.householdId
        )}/reset-initial-rsvp`,
        { method: 'POST' }
      );
      setStatusMsg(`Reset initial one-shot RSVP link for "${resetRsvpTarget.householdName}".`);
      setResetRsvpTarget(null);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to reset initial RSVP.');
    } finally {
      setActionBusy(false);
    }
  };

  const filterController = useWeddingFilterController(
    'tharo_wedding_households_filters_open',
    true,
    inspectorOpen,
    'wedding-os-workspace'
  );
  const householdsToolbar = useWeddingToolbarLayout(filterController, 980);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-households',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'wide',
    deterministicTransition: true,
    hasKpiRow: false,
    tableRowHeight: 74,
    gridCardHeight: 220,
    mobileCardHeight: 196,
    maxGridCols: 4,
    workspaceId: 'wedding-os-workspace',
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedHouseholds, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: filtered,
    getItemId: (item) => String(item._id),
    activeId: selectedId,
    pageSize,
    currentPage: safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    selectedId,
    activeDrawer === 'inspector' && viewMode !== 'atlas'
  );

  const atlasHouseholdItems = useMemo(
    () =>
      filtered.map((h, index) => {
        const st = String(h.rsvpStatus || 'pending');
        return {
          id: String(h._id),
          index,
          title: `${h.salutation ? `${h.salutation} ` : ''}${h.householdName}`,
          subtitle: `${(h.members || []).length} ${pluralize((h.members || []).length, 'member')} · ${formatGuestOriginLabel(h.guestOrigin)} · ${formatGuestSide(h.side)}`,
          metric: h.familyInviteCode || undefined,
          statusLabel: getRsvpStatusLabel(st),
          statusBadgeClass: getWeddingStatusClass(getRsvpStatusTone(st)),
          secondaryBadge: h.customTags?.[0] ? String(h.customTags[0]) : undefined,
          domainGroup: getRsvpStatusLabel(st),
          dateValue: h.createdAt,
          isSelected: activeDrawer === 'inspector' && String(h._id) === selectedId,
        };
      }),
    [filtered, activeDrawer, selectedId]
  );

  const activeFiltersCount =
    (rsvpFilter !== 'all' ? 1 : 0) +
    (sideFilter !== 'all' ? 1 : 0) +
    (originFilter !== 'all' ? 1 : 0) +
    (functionGroupFilter !== 'all' ? 1 : 0) +
    (subTagFilter !== 'all' ? 1 : 0) +
    (logisticsFilter !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setRsvpFilter('all');
    setSideFilter('all');
    setOriginFilter('all');
    setFunctionGroupFilter('all');
    setSubTagFilter('all');
    setLogisticsFilter('all');
    setSortBy('name');
    setSortDir('asc');
    setSearch('');
    setCurrentPage(1);
  };

  const addHouseholdBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'hh-kind-toggle',
      content: (
        <SalonSegmentedControl
          layoutId="new-hh-kind-toggle"
          ariaLabel="Guest entry type"
          value={newHhIsIndividual ? 'individual' : 'family'}
          onChange={(val) => {
            const solo = val === 'individual';
            setNewHhIsIndividual(solo);
            if (solo) {
              setNewHhScope('individual');
              setNewHhSeatCapInput('1');
            } else {
              setNewHhScope('sahparivar');
              setNewHhSeatCapInput('6');
            }
          }}
          options={[
            { value: 'family', label: 'Family / Group' },
            { value: 'individual', label: 'Individual Solo Guest' },
          ]}
        />
      ),
    },
    {
      id: 'hh-name-row',
      content: (
        <div className="grid grid-cols-3 gap-2">
          {!newHhIsIndividual && (
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Salutation</span>
              <input
                type="text"
                value={newHhSalutation}
                onChange={(e) => setNewHhSalutation(e.target.value)}
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          )}
          <label className={`${newHhIsIndividual ? 'col-span-3' : 'col-span-2'} block space-y-1`}>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              {newHhIsIndividual ? 'Guest Full Name' : 'Family / Head Name'}
            </span>
            <input
              type="text"
              required
              value={newHhName}
              onChange={(e) => setNewHhName(e.target.value)}
              placeholder={newHhIsIndividual ? 'e.g. Rhea Kapoor' : 'e.g. Vikrant Lalani & Family'}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'hh-phone-side',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Primary WhatsApp Number
            </span>
            <input
              type="tel"
              required
              value={newHhPhone}
              onChange={(e) => setNewHhPhone(e.target.value)}
              placeholder="+91 98200 12345"
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
          <div className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Side</span>
            <SalonSelect
              aria-label="Household Side"
              value={newHhSide}
              onChange={(e) => setNewHhSide(e.target.value as any)}
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="bride">Bride Side</option>
              <option value="groom">Groom Side</option>
              <option value="both">Both / Common</option>
            </SalonSelect>
          </div>
        </div>
      ),
    },
    {
      id: 'hh-subtags',
      content: (
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Sub-Tags (Comma Separated)
          </span>
          <input
            type="text"
            value={newHhTagsText}
            onChange={(e) => setNewHhTagsText(e.target.value)}
            placeholder="e.g. Chacha Side, Mumbai Relatives, College Friends"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'hh-origin-tier',
      content: (
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
            Guest Geography (Controls Travel &amp; Stay Prompts)
          </span>
          <SalonSegmentedControl
            layoutId="new-hh-origin"
            ariaLabel="Guest geography"
            value={newHhOrigin}
            onChange={(v) => setNewHhOrigin(v as GuestOriginKey)}
            options={[
              { value: 'local', label: 'Native' },
              { value: 'outstation', label: 'Domestic' },
              { value: 'nri', label: 'NRI' },
            ]}
          />
        </div>
      ),
    },
    ...(!newHhIsIndividual
      ? [
          {
            id: 'hh-members-inline',
            content: (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                    Family Members ({newHhMembers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewHhMembers((prev) => [
                        ...prev,
                        { fullName: '', relationLabel: '', age: '', phoneE164: '', whatsappRecipient: false },
                      ])
                    }
                    className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Member</span>
                  </button>
                </div>
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5 scrollbar-none">
                  {newHhMembers.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                          {idx === 0 ? 'Primary Member' : `Member ${idx + 1}`}
                        </span>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => setNewHhMembers((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[10.5px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          value={m.fullName}
                          onChange={(e) =>
                            setNewHhMembers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, fullName: e.target.value } : x))
                            )
                          }
                          placeholder={idx === 0 ? newHhName || 'Full Name' : 'Member Name'}
                          className="col-span-2 h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                        />
                        <input
                          type="number"
                          min={0}
                          max={120}
                          value={m.age}
                          onChange={(e) =>
                            setNewHhMembers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, age: e.target.value } : x))
                            )
                          }
                          placeholder="Age"
                          className="h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100 tabular-nums"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={m.relationLabel}
                          onChange={(e) =>
                            setNewHhMembers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, relationLabel: e.target.value } : x))
                            )
                          }
                          placeholder="Relation (Spouse, Son)"
                          className="h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                        />
                        <input
                          type="tel"
                          value={m.phoneE164}
                          onChange={(e) =>
                            setNewHhMembers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, phoneE164: e.target.value } : x))
                            )
                          }
                          placeholder={idx === 0 ? newHhPhone || 'Phone (Primary)' : 'Phone (Optional)'}
                          className="h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100 tabular-nums"
                        />
                      </div>
                      {idx > 0 && m.phoneE164.trim() && (
                        <WeddingTahoeToggle
                          compact
                          checked={m.whatsappRecipient}
                          onChange={(checked) =>
                            setNewHhMembers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, whatsappRecipient: checked } : x))
                            )
                          }
                          label="Send WhatsApp updates to this number"
                        />
                      )}
                    </div>
                  ))}
                </div>
                <WeddingTahoeToggle
                  compact
                  checked={newHhNotifyAllPhones}
                  onChange={setNewHhNotifyAllPhones}
                  label="Notify all members with phone (max 8)"
                  description={(() => {
                    const phones = new Set<string>();
                    if (newHhPhone.trim()) phones.add(newHhPhone.trim());
                    newHhMembers.forEach((m, idx) => {
                      if (
                        idx > 0 &&
                        m.phoneE164.trim() &&
                        (newHhNotifyAllPhones || m.whatsappRecipient)
                      ) {
                        phones.add(m.phoneE164.trim());
                      }
                    });
                    const count = Math.min(8, Math.max(1, phones.size));
                    return `Billable WhatsApp recipients: ${count} ${pluralize(count, 'phone')}`;
                  })()}
                />
              </div>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    ...(weddingFunctionGroups.length > 0
      ? [
          {
            id: 'hh-function-group',
            content: (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Function Group
                  </span>
                  <button
                    type="button"
                    onClick={() => openFunctionGroupsManager()}
                    className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Manage groups ↗
                  </button>
                </div>
                <SalonSelect
                  aria-label="Function Group"
                  value={newHhGroupId}
                  onChange={(e) => {
                    const gid = e.target.value;
                    setNewHhGroupId(gid);
                    const found = weddingFunctionGroups.find((g) => g.groupId === gid);
                    if (found) {
                      setNewHhScope(found.defaultInviteScope || 'sahparivar');
                      setNewHhSeatCapInput(String(found.defaultSeatCap || 4));
                      if (Array.isArray(found.ceremonyIds) && found.ceremonyIds.length > 0) {
                        ceremoniesTouchedRef.current = true;
                        setNewHhCeremonyIds(found.ceremonyIds.map(String));
                      }
                    }
                  }}
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="">Custom Ceremonies</option>
                  {weddingFunctionGroups.map((g) => (
                    <option key={g.groupId} value={g.groupId}>
                      {g.label}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    ...(ceremonies.length > 0
      ? [
          {
            id: 'hh-ceremonies-pick',
            content: (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                  Invited Ceremonies ({newHhCeremonyIds.length}/{ceremonies.length})
                </span>
                <div className="grid grid-cols-2 gap-1.5 max-h-[120px] overflow-y-auto scrollbar-none">
                  {ceremonies.map((c: any) => {
                    const cid = String(c._id);
                    const checked = newHhCeremonyIds.includes(cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          ceremoniesTouchedRef.current = true;
                          setNewHhCeremonyIds((prev) =>
                            checked ? prev.filter((id) => id !== cid) : [...prev, cid]
                          );
                        }}
                        className={`rounded-lg px-2 py-1.5 text-[11px] border flex items-center gap-1.5 cursor-pointer text-left transition ${
                          checked
                            ? 'bg-teal-600/12 border-teal-600/40 text-teal-800 dark:text-teal-200 font-semibold'
                            : 'bg-white/80 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'border-slate-300 dark:border-white/20'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span className="truncate">{c.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    ...(!newHhIsIndividual
      ? [
          {
            id: 'hh-scope-cap',
            content: (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                    Invite Scope
                  </span>
                  <SalonSelect
                    aria-label="Invite Scope"
                    value={newHhScope}
                    onChange={(e) => {
                      const sc = e.target.value as any;
                      setNewHhScope(sc);
                      if (sc === 'individual') setNewHhSeatCapInput('1');
                      else if (sc === 'couple') setNewHhSeatCapInput('2');
                    }}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    <option value="sahparivar">Sahparivar (Family)</option>
                    <option value="couple">Couple (2)</option>
                    <option value="individual">Individual (1)</option>
                    <option value="named_only">Named Only</option>
                  </SalonSelect>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Invited Seat Cap
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    disabled={newHhScope === 'individual' || newHhScope === 'couple'}
                    value={newHhScope === 'individual' ? '1' : newHhScope === 'couple' ? '2' : newHhSeatCapInput}
                    onChange={(e) => setNewHhSeatCapInput(e.target.value)}
                    onBlur={() => {
                      const parsed = Number(newHhSeatCapInput);
                      if (!Number.isFinite(parsed) || parsed < 1) setNewHhSeatCapInput('4');
                      else setNewHhSeatCapInput(String(Math.min(30, Math.floor(parsed))));
                    }}
                    className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums disabled:opacity-60`}
                  />
                </label>
              </div>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    ...(newHhOrigin !== 'local'
      ? [
          {
            id: 'hh-early-arrival',
            content: (
              <WeddingTahoeToggle
                compact
                checked={newHhEarlyArrival}
                onChange={setNewHhEarlyArrival}
                label="Early Arrival Room Needed"
                description="Flags family for manual early-check-in room assignment (never auto-assigned)"
              />
            ),
          } satisfies WeddingPagedFormBlock,
          {
            id: 'hh-late-checkout',
            content: (
              <WeddingTahoeToggle
                compact
                checked={newHhLateCheckout}
                onChange={setNewHhLateCheckout}
                label="Late Check-Out Requested"
                description="Marks room coordination desk for extended departure hold"
              />
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    {
      id: 'hh-elderly-flag',
      content: (
        <WeddingTahoeToggle
          compact
          checked={newHhElderlyFlag}
          onChange={setNewHhElderlyFlag}
          label="Elder / Accessibility Care Flag"
          description="Prioritizes ground-floor / lift-accessible rooms & care notes"
        />
      ),
    } satisfies WeddingPagedFormBlock,
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      <WeddingHeaderSummaryWidget
        sectionKey="households"
        portalTarget={headerWidgetSlot}
        title="Households"
        total={households.length}
        subtitle={`${metrics.totalMembers} ${pluralize(metrics.totalMembers, 'member')}`}
        isAllActive={rsvpFilter === 'all'}
        onResetFilter={() => {
          setRsvpFilter('all');
          setCurrentPage(1);
        }}
        segments={[
          {
            id: 'confirmed',
            label: 'Confirmed',
            count: metrics.confirmed,
            tone: 'emerald',
            isActive: rsvpFilter === 'confirmed',
            onSelect: () => {
              setRsvpFilter((r) => (r === 'confirmed' ? 'all' : 'confirmed'));
              setCurrentPage(1);
            },
          },
          {
            id: 'pending',
            label: 'Pending',
            count: metrics.pending,
            tone: 'amber',
            isActive: rsvpFilter === 'pending',
            onSelect: () => {
              setRsvpFilter((r) => (r === 'pending' ? 'all' : 'pending'));
              setCurrentPage(1);
            },
          },
          {
            id: 'declined',
            label: 'Declined',
            count: metrics.declined,
            tone: 'rose',
            isActive: rsvpFilter === 'declined',
            onSelect: () => {
              setRsvpFilter((r) => (r === 'declined' ? 'all' : 'declined'));
              setCurrentPage(1);
            },
          },
        ]}
      />

      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        {/* Adaptive Left Filter Drawer (Matches SalonClientsView 1:1) */}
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
                {(activeFiltersCount > 0 || sortBy !== 'name' || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                    aria-label="Hide filters"
                    data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters' : 'Close Filters'}
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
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
                layoutId="wedding-households-atlas"
                domainLabel="RSVP Status"
                hasDateValues
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="RSVP Status"
                isOpen={rsvpDrawerOpen}
                onToggle={() => setRsvpDrawerOpen((v) => !v)}
                summary={
                  rsvpFilter === 'all'
                    ? 'All'
                    : rsvpFilter === 'confirmed'
                    ? 'Confirmed'
                    : rsvpFilter === 'pending'
                    ? 'Pending'
                    : rsvpFilter === 'declined'
                    ? 'Declined'
                    : rsvpFilter
                }
              >
                {[
                  { value: 'all', label: 'All Statuses', count: households.length },
                  { value: 'confirmed', label: 'Confirmed', count: metrics.confirmed },
                  { value: 'pending', label: 'Pending', count: metrics.pending },
                  { value: 'declined', label: 'Declined', count: metrics.declined },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRsvpFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      rsvpFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Wedding Side"
                isOpen={sideOpen}
                onToggle={() => setSideOpen((v) => !v)}
                summary={
                  sideFilter === 'all'
                    ? 'All'
                    : sideFilter === 'bride'
                    ? 'Bride Side'
                    : sideFilter === 'groom'
                    ? 'Groom Side'
                    : sideFilter === 'both'
                    ? 'Both Sides'
                    : sideFilter
                }
              >
                {[
                  { value: 'all', label: 'All Sides', count: metrics.sideCounts.all },
                  { value: 'bride', label: 'Bride Side', count: metrics.sideCounts.bride },
                  { value: 'groom', label: 'Groom Side', count: metrics.sideCounts.groom },
                  { value: 'both', label: 'Both / Common', count: metrics.sideCounts.both },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSideFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      sideFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Guest Geography"
                isOpen={originOpen}
                onToggle={() => setOriginOpen((v) => !v)}
                summary={originFilter === 'all' ? 'All' : formatGuestOriginLabel(originFilter)}
              >
                {[
                  { value: 'all', label: 'All Geographies', count: metrics.originCounts.all },
                  { value: 'local', label: 'Native', count: metrics.originCounts.local },
                  { value: 'outstation', label: 'Domestic', count: metrics.originCounts.outstation },
                  { value: 'nri', label: 'NRI', count: metrics.originCounts.nri },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setOriginFilter(opt.value as 'all' | GuestOriginKey)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      originFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Function Group"
                isOpen={functionGroupOpen}
                onToggle={() => setFunctionGroupOpen((v) => !v)}
                summary={
                  functionGroupFilter === 'all'
                    ? 'All'
                    : functionGroupFilter === '__unassigned__'
                    ? 'Custom / Unassigned'
                    : weddingFunctionGroups.find((g) => g.groupId === functionGroupFilter)?.label || 'Filtered'
                }
              >
                {[
                  { value: 'all', label: 'All Groups', count: metrics.functionGroupCounts.all },
                  ...weddingFunctionGroups.map((g) => ({
                    value: g.groupId,
                    label: g.label,
                    count: metrics.functionGroupCounts[g.groupId] || 0,
                  })),
                  {
                    value: '__unassigned__',
                    label: 'Custom / Unassigned',
                    count: metrics.functionGroupCounts.__unassigned__ || 0,
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFunctionGroupFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      functionGroupFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75 shrink-0 ml-1">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              {availableSubTags.length > 0 && (
                <SalonFilterDisclosureSection
                  title="Sub-Tags"
                  isOpen={subTagOpen}
                  onToggle={() => setSubTagOpen((v) => !v)}
                  summary={subTagFilter === 'all' ? 'All' : subTagFilter}
                >
                  <button
                    type="button"
                    onClick={() => setSubTagFilter('all')}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      subTagFilter === 'all'
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>All Sub-Tags</span>
                  </button>
                  {availableSubTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSubTagFilter(tag)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        subTagFilter === tag
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate">{tag}</span>
                    </button>
                  ))}
                </SalonFilterDisclosureSection>
              )}

              <SalonFilterDisclosureSection
                title="Needs &amp; Notes"
                isOpen={logisticsOpen}
                onToggle={() => setLogisticsOpen((v) => !v)}
                summary={
                  logisticsFilter === 'all'
                    ? 'All'
                    : logisticsFilter === 'needs_room'
                    ? 'Needs Room'
                    : logisticsFilter === 'room_assigned'
                    ? 'Room Allotted'
                    : logisticsFilter === 'own_or_no_stay'
                    ? 'Own / No Stay'
                    : logisticsFilter === 'needs_pickup'
                    ? 'Needs Pickup'
                    : logisticsFilter === 'pickup_assigned'
                    ? 'Pickup Allotted'
                    : logisticsFilter === 'own_or_no_pickup'
                    ? 'Own / No Pickup'
                    : logisticsFilter === 'has_notes'
                    ? 'Has Notes / Care'
                    : 'Has Open Issues'
                }
              >
                {(
                  [
                    { value: 'all', label: 'All Families' },
                    { value: 'needs_room', label: 'Needs Room' },
                    { value: 'room_assigned', label: 'Room Allotted' },
                    { value: 'own_or_no_stay', label: 'Own Stay / No Stay' },
                    { value: 'needs_pickup', label: 'Needs Pickup' },
                    { value: 'pickup_assigned', label: 'Pickup Allotted' },
                    { value: 'own_or_no_pickup', label: 'Own Transport / No Pickup' },
                    { value: 'has_notes', label: 'Has Notes / Care' },
                    { value: 'has_open_issues', label: 'Has Open Issues' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLogisticsFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      logisticsFilter === opt.value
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
                defaultValue="name"
                options={[
                  { value: 'attention', label: 'Needs Attention First', direction: sortBy === 'attention' ? sortDir : 'asc' },
                  { value: 'newest', label: 'Newest Added', direction: sortBy === 'newest' ? sortDir : 'desc' },
                  { value: 'name', label: 'Family Name (A–Z)', direction: sortBy === 'name' ? sortDir : 'asc' },
                  { value: 'rsvp', label: 'RSVP Status', direction: sortBy === 'rsvp' ? sortDir : 'asc' },
                  { value: 'members', label: 'Most Members', direction: sortBy === 'members' ? sortDir : 'desc' },
                ]}
                onSelect={(val) => toggleSort(val as 'newest' | 'name' | 'members' | 'attention' | 'rsvp')}
              />
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        {/* Center Operational Workspace Column */}
        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar
            workspaceId="wedding-os-workspace"
            compact={householdsToolbar.isCompact}
            nowrap={householdsToolbar.useSingleRow}
            onWidthChange={householdsToolbar.setToolbarWidth}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={householdsToolbar.isCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search family, member, code"
                compact={householdsToolbar.isCompact}
                className="flex-1 min-w-0 max-w-[300px]"
              />
              {pendingHostRequests.length > 0 && activeDrawer !== 'host_requests' && (
                <WeddingToolbarActionButton
                  icon={<UserPlus className="w-3.5 h-3.5 shrink-0" />}
                  label="Host Requests"
                  badgeCount={pendingHostRequests.length}
                  compact
                  tone="amber"
                  onClick={() => setActiveDrawer('host_requests')}
                />
              )}
              {ocrNeedsReviewCount > 0 && activeDrawer !== 'ocr_review' && (
                <WeddingToolbarActionButton
                  icon={<ScanText className="w-3.5 h-3.5 shrink-0" />}
                  label="Needs Review"
                  badgeCount={ocrNeedsReviewCount}
                  compact
                  tone="amber"
                  onClick={() => setActiveDrawer('ocr_review')}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filtered.length}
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
                label="Refresh households"
                title="Refresh households"
                onClick={async () => {
                  setLocalRefreshing(true);
                  try {
                    await Promise.resolve(onRefresh());
                  } finally {
                    setLocalRefreshing(false);
                  }
                }}
              />
              <WeddingToolbarActionButton
                buttonRef={csvMenuBtnRef}
                icon={
                  downloadingKey !== null ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-300 shrink-0" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                  )
                }
                label={t('cta_csv_export')}
                tooltip={t('cta_csv_export')}
                ariaHasPopup="menu"
                ariaExpanded={Boolean(csvMenuAnchorEl)}
                ariaControls={csvMenuAnchorEl ? 'households-csv-export-menu' : undefined}
                testId="households-csv-export-btn"
                hasDropdown
                compact
                isActive={Boolean(csvMenuAnchorEl)}
                onClick={() => {
                  const trigger = csvMenuBtnRef.current;
                  if (!trigger) return;
                  setAddMenuAnchorEl(null);
                  setCsvMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
                }}
              />
              <SalonToolbarOverflowMenu
                compact={householdsToolbar.isOverflowCompact}
                viewToggle={{
                  layoutId: 'wedding-households-view',
                  ariaLabel: 'Households layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[]}
              />
              {!isReadOnly && activeDrawer !== 'add_household' && (
                <WeddingToolbarSplitPrimaryButton
                  rootTestId="households-add-split-btn"
                  primaryTestId="households-add-primary-btn"
                  chevronTestId="households-add-chevron-btn"
                  chevronRef={addMenuChevronRef}
                  icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                  label={t('cta_add_household')}
                  mobileLabel={t('cta_add_short')}
                  compact={householdsToolbar.isCompact}
                  isMenuOpen={Boolean(addMenuAnchorEl)}
                  menuId="households-add-options-menu"
                  menuAriaLabel={t('tooltip_add_household_options')}
                  onPrimaryClick={() => {
                    setAddMenuAnchorEl(null);
                    setCsvMenuAnchorEl(null);
                    setActiveDrawer('add_household');
                  }}
                  onChevronClick={() => {
                    const trigger = addMenuChevronRef.current;
                    if (!trigger) return;
                    setCsvMenuAnchorEl(null);
                    setAddMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
                  }}
                />
              )}
            </div>
          </SalonToolbarBar>

          {!isReadOnly && selectedHouseholdIds.length > 0 && (
            <div
              data-testid="households-selection-action-bar"
              className="flex flex-wrap items-center justify-start gap-2 shrink-0"
            >
              <div
                className={`inline-flex items-center h-8 rounded-xl border shrink-0 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${
                  activeDrawer === 'bulk_assign_group'
                    ? 'bg-teal-700 border-teal-700 text-white dark:bg-teal-600 dark:border-teal-500'
                    : 'bg-teal-50/95 hover:bg-teal-100/90 border-teal-600/35 text-teal-900 dark:bg-teal-500/18 dark:hover:bg-teal-500/24 dark:border-teal-400/35 dark:text-teal-100'
                }`}
              >
                <button
                  type="button"
                  aria-label={`Assign Function Group to ${selectedHouseholdIds.length} selected families`}
                  aria-pressed={activeDrawer === 'bulk_assign_group'}
                  data-tahoe-tooltip={`Assign Function Group to ${selectedHouseholdIds.length} selected ${pluralize(selectedHouseholdIds.length, 'family', 'families')}`}
                  data-testid="households-bulk-assign-btn"
                  onClick={() => {
                    if (activeDrawer === 'bulk_assign_group') {
                      setActiveDrawer(null);
                    } else {
                      if (!bulkGroupId) {
                        setBulkGroupId(weddingFunctionGroups[0]?.groupId || '');
                      }
                      setActiveDrawer('bulk_assign_group');
                    }
                  }}
                  className="tahoe-touch-target relative h-full px-2.5 rounded-l-xl inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer tabular-nums"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Assign Group</span>
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center leading-none ${
                      activeDrawer === 'bulk_assign_group'
                        ? 'bg-white/22 text-white'
                        : 'bg-teal-700 dark:bg-teal-500 text-white'
                    }`}
                  >
                    {selectedHouseholdIds.length}
                  </span>
                </button>
                <span
                  className={`w-px h-4 shrink-0 ${
                    activeDrawer === 'bulk_assign_group'
                      ? 'bg-white/25'
                      : 'bg-teal-600/25 dark:bg-teal-300/20'
                  }`}
                />
                <button
                  type="button"
                  aria-label="Clear selected families"
                  data-tahoe-tooltip="Clear selection"
                  onClick={() => {
                    setSelectedHouseholdIds([]);
                    if (activeDrawer === 'bulk_assign_group') setActiveDrawer(null);
                  }}
                  className={`tahoe-touch-target relative h-full w-7 rounded-r-xl inline-flex items-center justify-center cursor-pointer transition-colors ${
                    activeDrawer === 'bulk_assign_group'
                      ? 'text-white/85 hover:text-white hover:bg-white/15'
                      : 'text-teal-700/80 hover:text-teal-950 dark:text-teal-300 dark:hover:text-white hover:bg-teal-500/15'
                  }`}
                >
                  <X className="w-3 h-3 shrink-0" />
                </button>
              </div>
            </div>
          )}

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              viewMode === 'table' && pagedHouseholds.length > 0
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
                icon={<Users className="w-5 h-5" />}
                title={households.length === 0 ? 'No households added yet' : 'No matching households'}
                hint={
                  households.length === 0
                    ? 'Import a CSV/Excel guest sheet or add your first family workspace.'
                    : 'Adjust your RSVP, side, geography, group, logistics, or sub-tag filters.'
                }
                actionLabel={households.length === 0 && !isReadOnly ? 'Add Household' : undefined}
                onAction={households.length === 0 && !isReadOnly ? () => setActiveDrawer('add_household') : undefined}
                secondaryLabel={households.length > 0 ? 'Clear Filters' : undefined}
                onSecondaryAction={households.length > 0 ? resetAllFilters : undefined}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-households-atlas"
                domainLabel="RSVP Status"
                gridPageSize={pageSize}
                items={atlasHouseholdItems}
                onSelectItem={(item, targetPage) => {
                  const target = filtered[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerHouseholdPulse(item.id);
                  if (target) openInspector(String(target._id));
                }}
                onFocusGroup={(groupKey) => {
                  const key = groupKey.toLowerCase();
                  if (['confirmed', 'pending', 'declined'].includes(key)) {
                    setRsvpFilter(key);
                    setCurrentPage(1);
                  }
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : (
              <>
                {/* Desktop Table View (Responsive container-query column folding, zero horizontal scroll) */}
                {viewMode === 'table' && (() => {
                  const pageIds = pagedHouseholds.map((hh) => String(hh._id));
                  const allPageSelected =
                    pageIds.length > 0 && pageIds.every((id) => selectedHouseholdIds.includes(id));
                  return (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden min-w-0 w-full">
                    <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full table-fixed text-xs border-collapse">
                        <thead className="sticky top-0 z-20">
                          <tr>
                            {!isReadOnly && (
                              <th className="w-11 py-2.5 px-2 text-center align-middle">
                                <button
                                  type="button"
                                  aria-label={allPageSelected ? 'Deselect visible families' : 'Select visible families'}
                                  onClick={() => {
                                    if (allPageSelected) {
                                      setSelectedHouseholdIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                                    } else {
                                      setSelectedHouseholdIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                                    }
                                  }}
                                  className="tahoe-touch-target relative inline-flex items-center justify-center w-6 h-6 rounded-md cursor-pointer"
                                >
                                  <span
                                    className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                                      allPageSelected
                                        ? 'bg-teal-600 border-teal-600 text-white'
                                        : 'bg-white/90 dark:bg-[#17181b] border-slate-300 dark:border-white/25'
                                    }`}
                                  >
                                    {allPageSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                                  </span>
                                </button>
                              </th>
                            )}
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Family & Headcount"
                                active={sortBy === 'name' || sortBy === 'newest' || sortBy === 'members'}
                                direction={sortBy === 'name' || sortBy === 'newest' || sortBy === 'members' ? sortDir : null}
                                onClick={() => toggleSort('name')}
                              />
                            </th>
                            <th className="hidden @[680px]:table-cell w-[19%] py-2.5 px-2.5 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Function Group
                            </th>
                            <th className="hidden @[820px]:table-cell w-[27%] py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Needs & Notes"
                                active={sortBy === 'attention'}
                                direction={sortBy === 'attention' ? sortDir : null}
                                onClick={() => toggleSort('attention')}
                              />
                            </th>
                            <th className="w-[132px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="RSVP"
                                active={sortBy === 'rsvp'}
                                direction={sortBy === 'rsvp' ? sortDir : null}
                                onClick={() => toggleSort('rsvp')}
                              />
                            </th>
                            <th className="w-[96px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedHouseholds.map((hh) => {
                            const hhId = String(hh._id);
                            const isChecked = selectedHouseholdIds.includes(hhId);
                            const isSelected = activeDrawer === 'inspector' && hhId === selectedId;
                            const isExpanded = rowExpand.isRowExpanded(hhId);
                            const canExpand = rowExpand.canRowExpand(hhId);
                            const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                            const rsvpSum = getHouseholdRsvpSummary(hh);
                            const rsvpText = [rsvpSum.badgeText, rsvpSum.inlineCountSuffix].filter(Boolean).join(' | ');
                            const hhGroupId = readHouseholdFunctionGroupIdClient(hh);
                            const groupLabel =
                              weddingFunctionGroups.find((g) => g.groupId === hhGroupId)?.label || 'Custom';
                            const needsModel = needsNotesByHouseholdId.get(hhId);
                            const hasNeedsNotes = Boolean(
                              needsModel &&
                                ((!needsModel.isDeclined && !needsModel.isPendingUnknown && (needsModel.stayStatus || needsModel.travelStatus)) ||
                                  (needsModel.isDeclined && needsModel.declineNote) ||
                                  needsModel.generalSummary ||
                                  needsModel.openIssues.length > 0)
                            );
                            const membersCount = (hh.members || []).length;
                            const metaSegments = [
                              `${membersCount} ${pluralize(membersCount, 'member')}`,
                              formatGuestSide(hh.side),
                              formatGuestOriginLabel(hh.guestOrigin),
                              hh.primaryPhoneE164 ? String(hh.primaryPhoneE164).trim() : '',
                            ];
                            return (
                              <tr
                                key={hhId}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => openInspector(hhId)}
                                onDoubleClick={() => openInspector(hhId)}
                                className={`cursor-pointer ${
                                  isSelected ? 'salon-row-selected' : ''
                                }`}
                              >
                                {!isReadOnly && (
                                  <td
                                    className={`py-2.5 px-2 ${tdAlign} text-center`}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      aria-label={`Select ${hh.householdName}`}
                                      onClick={() =>
                                        setSelectedHouseholdIds((prev) =>
                                          prev.includes(hhId)
                                            ? prev.filter((id) => id !== hhId)
                                            : [...prev, hhId]
                                        )
                                      }
                                      className="tahoe-touch-target relative inline-flex items-center justify-center w-6 h-6 rounded-md cursor-pointer"
                                    >
                                      <span
                                        className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                                          isChecked
                                            ? 'bg-teal-600 border-teal-600 text-white'
                                            : 'bg-white/90 dark:bg-[#17181b] border-slate-300 dark:border-white/25'
                                        }`}
                                      >
                                        {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                                      </span>
                                    </button>
                                  </td>
                                )}
                                <td className={`py-2.5 px-3 ${tdAlign} text-left min-w-0`}>
                                  <WeddingExpandableCell
                                    rowKey={hhId}
                                    expanded={isExpanded}
                                    onCanExpandChange={rowExpand.reportCanExpand}
                                  >
                                    <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                      {hh.salutation ? `${hh.salutation} ` : ''}{hh.householdName}
                                    </p>
                                    <WeddingMetaPipeRow
                                      as="p"
                                      segments={metaSegments}
                                      className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5"
                                    />
                                    <WeddingFoldedColumnBlock
                                      className="mt-1"
                                      entries={[
                                        {
                                          columnLabel: 'Function Group',
                                          visibleWhenClass: '@[680px]:hidden',
                                          content: (
                                            <span className="text-slate-700 dark:text-zinc-300">{groupLabel}</span>
                                          ),
                                        },
                                        {
                                          columnLabel: 'Needs & Notes',
                                          visibleWhenClass: '@[820px]:hidden',
                                          content: hasNeedsNotes ? renderNeedsAndNotesBlock(hh, needsModel) : null,
                                          className: 'flex flex-col gap-0.5',
                                        },
                                      ]}
                                    />
                                  </WeddingExpandableCell>
                                </td>
                                <td className={`hidden @[680px]:table-cell py-2.5 px-2.5 ${tdAlign} text-center text-slate-700 dark:text-zinc-300`}>
                                  <span className="block whitespace-normal break-words leading-snug">{groupLabel}</span>
                                </td>
                                <td className={`hidden @[820px]:table-cell py-2.5 px-3 ${tdAlign} text-left min-w-0`}>
                                  {renderNeedsAndNotesBlock(hh, needsModel)}
                                </td>
                                <td className={`py-2.5 px-2 ${tdAlign} text-center whitespace-nowrap`}>
                                  <span className={getWeddingStatusClass(getRsvpStatusTone(rsvpSum.status))}>
                                    {rsvpText}
                                  </span>
                                </td>
                                <td className={`py-2.5 px-2 ${tdAlign} text-center`}>
                                  <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                                    <WeddingRowExpandButton
                                      expanded={isExpanded}
                                      canExpand={canExpand}
                                      onToggle={() => rowExpand.toggleRowExpand(hhId)}
                                      rowLabel={hh.householdName}
                                    />
                                    <SalonViewActionButton
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openInspector(hhId);
                                      }}
                                      isSelected={isSelected}
                                      tooltip="View household"
                                      label={`View ${hh.householdName}`}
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
                  );
                })()}

                {/* Mobile Auto-Cards (< 1024px) & Desktop Card Grid */}
                <SalonZoomCanvas modeKey="wedding-households-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {pagedHouseholds.map((hh) => {
                      const hhId = String(hh._id);
                      const isChecked = selectedHouseholdIds.includes(hhId);
                      const isSelected = activeDrawer === 'inspector' && hhId === selectedId;
                      const rsvpSum = getHouseholdRsvpSummary(hh);
                      const rsvpText = [rsvpSum.badgeText, rsvpSum.inlineCountSuffix].filter(Boolean).join(' · ');
                      const hhGroupId = readHouseholdFunctionGroupIdClient(hh);
                      const groupLabel =
                        weddingFunctionGroups.find((g) => g.groupId === hhGroupId)?.label || 'Custom';
                      const needsModel = needsNotesByHouseholdId.get(hhId);
                      const membersCount = (hh.members || []).length;
                      const metaLine = [
                        `${membersCount} ${pluralize(membersCount, 'member')}`,
                        formatGuestSide(hh.side),
                        formatGuestOriginLabel(hh.guestOrigin),
                        hh.primaryPhoneE164 ? String(hh.primaryPhoneE164).trim() : '',
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <div
                          key={hhId}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => openInspector(hhId)}
                          onDoubleClick={() => openInspector(hhId)}
                          className={`h-full flex flex-col justify-between salon-tahoe-grid-card rounded-2xl p-4 cursor-pointer min-w-0 ${
                            isSelected ? 'salon-card-selected' : ''
                          } ${highlightedHouseholdId === hhId ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-2.5 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                {!isReadOnly && (
                                  <button
                                    type="button"
                                    aria-label={`Select ${hh.householdName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedHouseholdIds((prev) =>
                                        prev.includes(hhId)
                                          ? prev.filter((id) => id !== hhId)
                                          : [...prev, hhId]
                                      );
                                    }}
                                    className="tahoe-touch-target relative mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded-md cursor-pointer shrink-0"
                                  >
                                    <span
                                      className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                                        isChecked
                                          ? 'bg-teal-600 border-teal-600 text-white'
                                          : 'bg-white/90 dark:bg-[#17181b] border-slate-300 dark:border-white/25'
                                      }`}
                                    >
                                      {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                                    </span>
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {hh.salutation ? `${hh.salutation} ` : ''}{hh.householdName}
                                  </h3>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 truncate" title={metaLine}>
                                    {metaLine}
                                  </p>
                                </div>
                              </div>
                              <span className={`${getWeddingStatusClass(getRsvpStatusTone(rsvpSum.status))} shrink-0`}>
                                {rsvpText}
                              </span>
                            </div>

                            <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-2 min-w-0 space-y-1">
                              <span className="text-[10.5px] font-medium text-slate-400 dark:text-zinc-500 block">
                                Needs &amp; Notes
                              </span>
                              {renderNeedsAndNotesBlock(hh, needsModel)}
                            </div>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs min-w-0">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate" title={groupLabel}>
                              {groupLabel}
                            </span>
                            <SalonViewActionButton
                              onClick={(e) => {
                                e.stopPropagation();
                                openInspector(hhId);
                              }}
                              isSelected={isSelected}
                              tooltip="View household"
                              label={`View ${hh.householdName}`}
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

        {/* Non-Blocking Right Split Inspector (Slate Operational Drawer) */}
        <WeddingSplitInspector
          isOpen={inspectorOpen}
          panelKey={activeDrawer === 'inspector' ? `hh-${selectedId}` : activeDrawer}
          onClose={closeDrawer}
          size="wide"
          workspaceId="wedding-os-workspace"
          ariaLabel="Household operations drawer"
        >
          {activeDrawer === 'bulk_assign_group' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Assign Function Group ({selectedHouseholdIds.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Syncs ceremony invites, Ceremonies headcounts, and Broadcast targeting while preserving existing RSVPs
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close bulk assign drawer"
                  onClick={closeDrawer}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-4 space-y-3 text-xs">
                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                    Selected Families ({selectedHouseholdIds.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedHouseholdIds.slice(0, 12).map((hid) => {
                      const hh = households.find((x) => String(x._id) === hid);
                      return (
                        <span key={hid} className={getWeddingStatusClass('teal')}>
                          {hh?.householdName || 'Family'}
                        </span>
                      );
                    })}
                    {selectedHouseholdIds.length > 12 && (
                      <span className={getWeddingStatusClass('neutral')}>
                        +{selectedHouseholdIds.length - 12} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                      Target Function Group
                    </span>
                    <button
                      type="button"
                      onClick={() => openFunctionGroupsManager()}
                      className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Manage groups ↗
                    </button>
                  </div>
                  <SalonSelect
                    aria-label="Bulk target Function Group"
                    value={bulkGroupId}
                    onChange={(e) => setBulkGroupId(e.target.value)}
                    className="w-full h-9 rounded-xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs font-semibold"
                  >
                    <option value="">Custom / Unassigned (Clear Group)</option>
                    {weddingFunctionGroups.map((g) => (
                      <option key={g.groupId} value={g.groupId}>
                        {g.label} ({(g.ceremonyIds || []).length} {pluralize((g.ceremonyIds || []).length, 'ceremony', 'ceremonies')})
                      </option>
                    ))}
                  </SalonSelect>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Existing confirmed or declined RSVPs for shared ceremonies are preserved automatically, and family seat caps will never drop below current members.
                  </p>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  disabled={bulkAssignBusy}
                  onClick={closeDrawer}
                  className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkAssignBusy || selectedHouseholdIds.length === 0}
                  onClick={async () => {
                    if (!wedding?._id || selectedHouseholdIds.length === 0) return;
                    setBulkAssignBusy(true);
                    setStatusMsg(null);
                    try {
                      const res = await weddingApiFetch<{
                        updatedCount?: number;
                        functionGroupLabel?: string;
                      }>(
                        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/bulk-function-group`,
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            householdIds: selectedHouseholdIds,
                            functionGroupId: bulkGroupId,
                          }),
                        }
                      );
                      const cnt = Number(res?.updatedCount ?? selectedHouseholdIds.length);
                      const lbl = res?.functionGroupLabel || 'selected Function Group';
                      setSelectedHouseholdIds([]);
                      setActiveDrawer(null);
                      setStatusMsg(`Assigned ${cnt} ${pluralize(cnt, 'family', 'families')} to "${lbl}" — synced to Ceremonies & Broadcast`);
                      await onRefresh();
                    } catch (err: any) {
                      setStatusMsg(err?.message || 'Unable to assign Function Group');
                    } finally {
                      setBulkAssignBusy(false);
                    }
                  }}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {bulkAssignBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>Confirm Assignment</span>
                </button>
              </div>
            </div>
          )}

          {activeDrawer === 'ocr_review' && (
            <WeddingOcrReviewPanel
              weddingId={wedding._id}
              venueTimezone={wedding?.venueTimezone || 'Asia/Kolkata'}
              isReadOnly={isReadOnly}
              onClose={closeDrawer}
              onChanged={async () => {
                await onRefresh();
              }}
            />
          )}

          {activeDrawer === 'host_requests' && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Host Guest Suggestions ({guestRequests.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Assign a Function Group and approve to create the household, or decline with a note
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={closeDrawer}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              {guestRequests.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400 py-8 text-center">
                  No host guest suggestions yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {guestRequests.map((reqItem: any) => {
                    const rid = String(reqItem._id);
                    const isPending = reqItem.status === 'pending_review';
                    return (
                      <div
                        key={rid}
                        className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                {reqItem.householdName}
                              </p>
                              <span
                                className={`${getWeddingStatusClass(
                                  reqItem.requestType === 'extra_seat' ? 'amber' : 'teal'
                                )} !px-1.5 !text-[10px]`}
                              >
                                {reqItem.requestType === 'extra_seat' ? 'Extra Seat (+1)' : 'New Family'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize tabular-nums">
                              {reqItem.side} · {reqItem.estimatedSeats} seats · {reqItem.primaryPhoneE164}
                            </p>
                          </div>
                          <span
                            className={`${getWeddingStatusClass(
                              reqItem.status === 'approved'
                                ? 'emerald'
                                : reqItem.status === 'declined'
                                ? 'rose'
                                : 'amber'
                            )} !text-[10px] capitalize`}
                          >
                            {String(reqItem.status || '').replace('_', ' ')}
                          </span>
                        </div>
                        {reqItem.notes && (
                          <p className="text-[11px] text-slate-600 dark:text-zinc-300 italic">
                            Host note: &ldquo;{reqItem.notes}&rdquo;
                          </p>
                        )}
                        {isPending && (
                          <div className="space-y-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                            {weddingFunctionGroups.length > 0 && (
                              <SalonSelect
                                value={requestGroupById[rid] || weddingFunctionGroups[0].groupId}
                                onChange={(e) =>
                                  setRequestGroupById((prev) => ({ ...prev, [rid]: e.target.value }))
                                }
                                className="w-full h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                              >
                                {weddingFunctionGroups.map((g) => (
                                  <option key={g.groupId} value={g.groupId}>
                                    {g.label} ({g.defaultSeatCap} seats)
                                  </option>
                                ))}
                              </SalonSelect>
                            )}
                            <input
                              type="text"
                              value={requestNoteById[rid] || ''}
                              onChange={(e) =>
                                setRequestNoteById((prev) => ({ ...prev, [rid]: e.target.value }))
                              }
                              placeholder="Optional note back to Host"
                              className="w-full h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => handleReviewGuestRequest(rid, 'approve')}
                                className="flex-1 h-8 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {reqItem.requestType === 'extra_seat'
                                  ? `Approve +${reqItem.estimatedSeats || 1} Seats`
                                  : 'Approve & Invite'}
                              </button>
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => handleReviewGuestRequest(rid, 'decline')}
                                className="h-8 px-3 rounded-lg border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeDrawer === 'walk_in' && (
            <form onSubmit={handleCreateWalkIn} className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Add Walk-In Guest / +1
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Instantly mark a surprise arrival or family +1 as confirmed
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={closeDrawer}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-3 text-xs">
                <SalonSegmentedControl
                  layoutId="wedding-walkin-mode"
                  ariaLabel="Walk-in mode"
                  value={walkInMode}
                  onChange={(v) => setWalkInMode(v as 'new_walk_in' | 'add_plus_one')}
                  options={[
                    { value: 'new_walk_in', label: 'New Walk-In Guest' },
                    { value: 'add_plus_one', label: 'Add +1 to Family' },
                  ]}
                />
                {walkInMode === 'add_plus_one' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Target Household</span>
                    <SalonSelect
                      value={walkInTargetHhId}
                      onChange={(e) => setWalkInTargetHhId(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      <option value="">Select household...</option>
                      {households.map((h) => (
                        <option key={String(h._id)} value={String(h._id)}>
                          {h.householdName} ({h.side})
                        </option>
                      ))}
                    </SalonSelect>
                  </label>
                )}
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Full Name</span>
                  <input
                    type="text"
                    required
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="e.g. Rohan Deshmukh"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Phone (Optional)</span>
                    <input
                      type="tel"
                      value={walkInPhone}
                      onChange={(e) => setWalkInPhone(e.target.value)}
                      placeholder="+919820000000"
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Age (Optional)</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={walkInAge}
                      onChange={(e) => setWalkInAge(e.target.value)}
                      placeholder="32"
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Side</span>
                    <SalonSelect
                      value={walkInSide}
                      onChange={(e) => setWalkInSide(e.target.value as any)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      <option value="bride">Bride Side</option>
                      <option value="groom">Groom Side</option>
                      <option value="both">Both / Common</option>
                    </SalonSelect>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Meal Preference</span>
                    <SalonSelect
                      value={walkInDietary}
                      onChange={(e) => setWalkInDietary(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      {(Array.isArray(wedding?.rsvpConfig?.dietaryOptions) && wedding.rsvpConfig.dietaryOptions.length > 0
                        ? wedding.rsvpConfig.dietaryOptions
                            .filter((o: any) => o && o.enabled !== false)
                            .map((o: any) => (typeof o === 'string' ? o : String(o?.label || o?.key || 'Vegetarian')))
                        : ['Vegetarian', 'Non-Vegetarian']
                      ).map((label: string) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </SalonSelect>
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Guest Geography</span>
                  <SalonSelect
                    value={walkInOrigin}
                    onChange={(e) => setWalkInOrigin(e.target.value as GuestOriginKey)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    <option value="local">Native</option>
                    <option value="outstation">Domestic</option>
                    <option value="nri">NRI</option>
                  </SalonSelect>
                </label>
                {ceremonies.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Attending Ceremonies ({walkInCeremonyIds.length}/{ceremonies.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ceremonies.map((c) => {
                        const cid = String(c._id);
                        const checked = walkInCeremonyIds.includes(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() =>
                              setWalkInCeremonyIds((prev) =>
                                checked ? prev.filter((x) => x !== cid) : [...prev, cid]
                              )
                            }
                            className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              checked
                                ? 'bg-teal-600/15 border-teal-500/40 text-teal-800 dark:text-teal-200'
                                : 'bg-white dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                            }`}
                          >
                            {c.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy || !walkInName.trim() || (walkInMode === 'add_plus_one' && !walkInTargetHhId)}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {actionBusy ? 'Adding...' : 'Add Guest'}
                </button>
              </div>
            </form>
          )}

          {activeDrawer === 'add_household' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Add Invited Household
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Set guest origin, ceremony access &amp; seat cap across zero-scroll steps
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  data-tahoe-tooltip="Close"
                  onClick={closeDrawer}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <WeddingPagedForm
                resetKey={`add-hh-${activeDrawer}`}
                blocks={addHouseholdBlocks}
                onSubmit={handleCreateManualHousehold}
                onCancel={closeDrawer}
                cancelLabel="Cancel"
                submitLabel="Create Household"
                submittingLabel="Saving"
                isSubmitting={actionBusy}
                submitDisabled={!newHhName.trim() || !newHhPhone.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}

          {activeDrawer === 'importer' && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    CSV / XLSX Guest Import
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Download the sample sheet first. Family / Head Name is optional (leave blank for solo guests).
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={closeDrawer}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="rounded-xl bg-teal-500/8 border border-teal-600/25 p-3 space-y-2">
                <p className="text-[11.5px] font-semibold text-slate-900 dark:text-white">
                  1. Download Sample Sheet First
                </p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-snug">
                  Includes examples for distinct families (e.g. Vikrant Lalani &amp; Family vs Manoj Lalani &amp; Family), solo guests, Relations, Ages, Sub-Tags, and Notify WhatsApp flags.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={downloadingKey !== null}
                    onClick={() => void handleDownloadHouseholdSheet('sample')}
                    className="h-8 px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {downloadingKey === 'sample' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Sample (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(
                          wedding._id
                        )}/households/import/sample?format=csv`,
                        '_blank'
                      )
                    }
                    className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sample (.csv)</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
                <p className="text-[11.5px] font-semibold text-slate-900 dark:text-white">
                  2. Upload Filled CSV or Excel File
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleStageFile(f);
                  }}
                  className="block w-full text-xs text-slate-700 dark:text-zinc-300 file:mr-3 file:h-8 file:px-3 file:rounded-xl file:border-0 file:bg-slate-900 dark:file:bg-white file:text-white dark:file:text-slate-950 file:text-xs file:font-semibold"
                />
                {importing && (
                  <p className="text-[11px] text-teal-700 dark:text-teal-400">Parsing spreadsheet rows</p>
                )}
              </div>

              {stagedImport && (
                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    Staged {stagedImport.validRows ?? stagedImport.rows?.length ?? 0} valid of{' '}
                    {stagedImport.totalRows ?? stagedImport.rows?.length ?? 0} rows ·{' '}
                    {stagedImport.duplicateCount ?? 0} existing duplicates
                  </div>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleCommitImport}
                    className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {importing ? 'Importing' : 'Commit Households'}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeDrawer === 'inspector' && selectedHousehold && (
            <div className="flex flex-col h-full min-h-0">
              <div className="shrink-0 px-4 pt-4 pb-3 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                    {selectedHousehold.salutation ? `${selectedHousehold.salutation} ` : ''}
                    {selectedHousehold.householdName}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {[selectedHousehold.primaryPhoneE164, formatGuestSide(selectedHousehold.side), formatGuestOriginLabel(selectedHousehold.guestOrigin)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div ref={actionsMenuWrapRef} className="flex items-center gap-1 shrink-0">
                  {!isReadOnly && inspectorEditMode && (
                    <button
                      type="button"
                      onClick={() => setInspectorEditMode(false)}
                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Done</span>
                    </button>
                  )}
                  <SalonDrawerActionsMenu
                    ariaLabel="Household actions"
                    actions={[
                      ...(!isReadOnly
                        ? [
                            {
                              id: 'edit-household',
                              label: inspectorEditMode ? 'Exit Edit Mode' : 'Edit Household',
                              icon: <Pencil className="w-3.5 h-3.5" />,
                              onSelect: () => setInspectorEditMode((v) => !v),
                            },
                            {
                              id: 'reset-code',
                              label: 'Reset Invite Code',
                              icon: <RefreshCw className="w-3.5 h-3.5" />,
                              disabled: actionBusy,
                              onSelect: () => void handleResetInviteCode(String(selectedHousehold._id)),
                            },
                            {
                              id: 'reset-initial-rsvp',
                              label: 'Reset Initial RSVP Link',
                              icon: <RotateCcw className="w-3.5 h-3.5" />,
                              disabled: actionBusy,
                              onSelect: () =>
                                setResetRsvpTarget({
                                  householdId: String(selectedHousehold._id),
                                  householdName: String(selectedHousehold.householdName || 'this household'),
                                  anchorEl: actionsMenuWrapRef.current,
                                }),
                            },
                            {
                              id: 'add-plus-one',
                              label: 'Add +1 Walk-In',
                              icon: <Plus className="w-3.5 h-3.5" />,
                              onSelect: () => {
                                setWalkInMode('add_plus_one');
                                setWalkInTargetHhId(String(selectedHousehold._id));
                                setWalkInSide((selectedHousehold.side || 'both') as any);
                                setWalkInCeremonyIds(ceremonies.map((c) => String(c._id)));
                                setActiveDrawer('walk_in');
                              },
                            },
                            ...(onOpenIssues
                              ? [
                                  {
                                    id: 'log-issue',
                                    label: 'View / Log Guest Issue',
                                    icon: <AlertCircle className="w-3.5 h-3.5" />,
                                    onSelect: () => {
                                      const hhId = String(selectedHousehold._id);
                                      const assignedRooms = roomsByHouseholdId.get(hhId) || [];
                                      const model = needsNotesByHouseholdId.get(hhId);
                                      onOpenIssues({
                                        householdId: hhId,
                                        familyName: selectedHousehold.householdName || 'Family',
                                        roomId: assignedRooms[0]?._id ? String(assignedRooms[0]._id) : null,
                                        openCreateForm: (model?.openIssues.length ?? 0) === 0,
                                        initialNote: model?.prefillIssueNote || null,
                                        side: selectedHousehold.side || 'both',
                                        category: model?.suggestedIssueCategory || 'other',
                                      });
                                    },
                                  },
                                ]
                              : []),
                            {
                              id: 'lock-link',
                              label: selectedHousehold.familyLinkLocked
                                ? 'Unlock Shared Link'
                                : 'Lock Shared Link',
                              icon: selectedHousehold.familyLinkLocked ? (
                                <Unlock className="w-3.5 h-3.5" />
                              ) : (
                                <Lock className="w-3.5 h-3.5" />
                              ),
                              disabled: actionBusy,
                              onSelect: () =>
                                void handleToggleFamilyLinkLock(
                                  String(selectedHousehold._id),
                                  !Boolean(selectedHousehold.familyLinkLocked)
                                ),
                            },
                          ]
                        : []),
                      ...(selectedHousehold.accessToken
                        ? [
                            {
                              id: 'preview-portal',
                              label: 'Preview Guest Link',
                              icon: <ExternalLink className="w-3.5 h-3.5" />,
                              onSelect: () => {
                                window.open(
                                  buildWeddingHref(
                                    host,
                                    wedding.subdomainSlug,
                                    `g/${encodeURIComponent(selectedHousehold.accessToken)}`
                                  ),
                                  '_blank',
                                  'noopener,noreferrer'
                                );
                              },
                            },
                          ]
                        : []),
                      ...(!isReadOnly
                        ? [
                            {
                              id: 'delete-household',
                              label: 'Remove Household',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              tone: 'danger' as const,
                              disabled: actionBusy,
                              onSelect: () =>
                                setDeleteConfirmTarget({
                                  householdId: String(selectedHousehold._id),
                                  householdName: String(selectedHousehold.householdName || 'this household'),
                                  anchorEl: actionsMenuWrapRef.current,
                                }),
                            },
                          ]
                        : []),
                    ]}
                  />
                  <button
                    type="button"
                    onClick={closeDrawer}
                    aria-label="Close household inspector"
                    data-tahoe-tooltip="Close"
                    className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-4 space-y-3">
                {/* Structured Salon Inspector Overview Card */}
                <SalonInspectorOverviewCard
                  title="Invite & Operations Overview"
                  className="dark:!bg-[#17181b]"
                >
                  <SalonInspectorKvRow
                    label="Invite Status"
                    value={
                      <span className={getWeddingStatusClass(getRsvpStatusTone(getHouseholdRsvpSummary(selectedHousehold).status))}>
                        {getHouseholdRsvpSummary(selectedHousehold).badgeText}
                        {selectedHousehold.inviteLinkClicks
                          ? ` · ${selectedHousehold.inviteLinkClicks} ${pluralize(selectedHousehold.inviteLinkClicks, 'open')}`
                          : ''}
                      </span>
                    }
                  />
                  {selectedHousehold.initialRsvpSubmittedAt && (
                    <SalonInspectorKvRow
                      label="RSVP Submitted"
                      value={formatTravelLegTime(selectedHousehold.initialRsvpSubmittedAt, wedding?.venueTimezone || 'Asia/Kolkata')}
                      tabular
                    />
                  )}
                  {selectedHousehold.rsvpSubmittedByName && (
                    <SalonInspectorKvRow
                      label="RSVP Filled By"
                      value={selectedHousehold.rsvpSubmittedByName}
                    />
                  )}
                  {selectedHousehold.gateCheckedInAt && (
                    <SalonInspectorKvRow
                      label="Gate Check-In"
                      value={[
                        formatTravelLegTime(selectedHousehold.gateCheckedInAt, wedding?.venueTimezone || 'Asia/Kolkata'),
                        selectedHousehold.gateCheckedInBy ? `by ${selectedHousehold.gateCheckedInBy}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      tabular
                    />
                  )}
                  {selectedHousehold.elderlyFlag && (
                    <SalonInspectorKvRow label="Care Flag" value="Elder / Priority Accessibility" />
                  )}
                  <SalonInspectorKvRow
                    label="Assigned Rooms"
                    value={(() => {
                      const rList = roomsByHouseholdId.get(String(selectedHousehold._id)) || [];
                      return rList.length > 0
                        ? rList
                            .map((r: any) =>
                              r.hotelName ? `Room ${r.roomNumber} (${r.hotelName})` : `Room ${r.roomNumber}`
                            )
                            .join(', ')
                        : 'None allotted';
                    })()}
                  />
                  <SalonInspectorKvRow
                    label="Assigned Vehicle"
                    value={(() => {
                      const bList = batchesByHouseholdId.get(String(selectedHousehold._id)) || [];
                      return bList.length > 0
                        ? bList
                            .map((b: any) =>
                              [b.vehicleLabel || b.batchLabel, b.driverName ? `(${b.driverName})` : '']
                                .filter(Boolean)
                                .join(' ')
                            )
                            .join(', ')
                        : 'Not assigned';
                    })()}
                  />
                  {Array.isArray(selectedHousehold.beverageSelections) &&
                    selectedHousehold.beverageSelections.length > 0 && (
                      <SalonInspectorKvRow
                        label="Drinks & Bar"
                        value={selectedHousehold.beverageSelections.join(', ')}
                      />
                    )}
                  <SalonInspectorKvRow
                    label="Geography"
                    value={formatGuestOriginLabel(selectedHousehold.guestOrigin)}
                  />
                  <SalonInspectorKvRow
                    label="Function Group"
                    value={
                      weddingFunctionGroups.find(
                        (g) => g.groupId === readHouseholdFunctionGroupIdClient(selectedHousehold)
                      )?.label || 'Custom / Unassigned'
                    }
                  />
                  <SalonInspectorKvRow
                    label="Hotel Room"
                    value={
                      selectedHousehold.needsRoom === 'yes'
                        ? 'Needs Room'
                        : selectedHousehold.needsRoom === 'own_stay'
                        ? 'Own Stay'
                        : selectedHousehold.needsRoom === 'not_needed'
                        ? 'Not Needed'
                        : 'Not Set'
                    }
                  />
                  <SalonInspectorKvRow
                    label="Pickup"
                    value={
                      selectedHousehold.needsPickup === 'yes'
                        ? 'Needs Pickup'
                        : selectedHousehold.needsPickup === 'self_arranged'
                        ? 'Self-Arranged'
                        : selectedHousehold.needsPickup === 'not_needed'
                        ? 'Not Needed'
                        : 'Not Set'
                    }
                  />
                  <SalonInspectorKvRow
                    label="Seat Cap & WA Phones"
                    value={`${(selectedHousehold.members || []).length} / ${selectedHousehold.maxMembersCap || 6} · ${computeBillablePhoneCount(selectedHousehold)} ${pluralize(computeBillablePhoneCount(selectedHousehold), 'phone')}`}
                  />
                  <SalonInspectorKvRow
                    label="Family Invite Code"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <code className="font-mono font-bold text-slate-900 dark:text-white">
                          {selectedHousehold.familyInviteCode || 'NOT SET'}
                        </code>
                        {selectedHousehold.familyInviteCode && (
                          <button
                            type="button"
                            onClick={() => copyText(selectedHousehold.familyInviteCode)}
                            className="tahoe-touch-target relative h-6 px-2 rounded-md border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151a] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedCode === selectedHousehold.familyInviteCode ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedCode === selectedHousehold.familyInviteCode ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                      </span>
                    }
                  />
                  {selectedHousehold.familyLinkLocked && (
                    <SalonInspectorKvRow
                      label="Shared Family Link"
                      value={<span className="text-amber-700 dark:text-amber-300 font-semibold">Locked</span>}
                    />
                  )}
                  {(selectedHousehold.customTags || []).length > 0 && !inspectorEditMode && (
                    <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-200/60 dark:border-white/[0.08]">
                      {(selectedHousehold.customTags || []).map((tag: string) => (
                        <span
                          key={tag}
                          className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 text-[10.5px] font-medium text-slate-700 dark:text-zinc-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {selectedHousehold.whatsappOptOut && (
                    <div className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/30 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 w-full">
                      <BellOff className="w-3.5 h-3.5 shrink-0" />
                      <span>WhatsApp automated reminders &amp; blasts are muted for this family.</span>
                    </div>
                  )}
                </SalonInspectorOverviewCard>

                {/* Read-Mode Guest Notes & Care Card + 1-Click + Log as Issue Escalation */}
                {(() => {
                  const hhId = String(selectedHousehold._id);
                  const model = needsNotesByHouseholdId.get(hhId);
                  const assignedRooms = roomsByHouseholdId.get(hhId) || [];
                  const stayLines = [
                    model?.layer2StayNote || '',
                    model && model.stayFlags.length > 0 ? model.stayFlags.join(' · ') : '',
                  ].filter(Boolean);
                  const generalDetailItems: Array<{ label: string; value: string }> = [];
                  if (model?.generalNote) generalDetailItems.push({ label: 'General Note', value: model.generalNote });
                  if (model?.importantNote && model.importantNote !== model.mealsNote && model.importantNote !== model.generalNote) {
                    generalDetailItems.push({ label: 'Important Note', value: model.importantNote });
                  }
                  if (model?.mealsNote) generalDetailItems.push({ label: 'Meals & Allergies', value: model.mealsNote });
                  if (model?.drinksNote) generalDetailItems.push({ label: 'Drinks & Bar', value: model.drinksNote });
                  if (model && model.careFlags.length > 0) {
                    generalDetailItems.push({ label: 'Care Flags', value: model.careFlags.join(' · ') });
                  }
                  if (model?.songRequest) generalDetailItems.push({ label: 'Sangeet Song', value: model.songRequest });
                  if (model?.sangeetPerformanceText) {
                    generalDetailItems.push({ label: 'Dance Performance', value: model.sangeetPerformanceText });
                  }
                  if (model?.declineNote) generalDetailItems.push({ label: 'Decline Note', value: model.declineNote });
                  for (const ans of model?.customAnswers || []) {
                    generalDetailItems.push(ans);
                  }
                  const hasAny = Boolean(stayLines.length > 0 || model?.travelNote || generalDetailItems.length > 0);
                  const openIssues = model?.openIssues || [];

                  return (
                    <>
                      <div className="rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-white">
                            <MessageSquareText className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                            <span>Guest Notes &amp; Care</span>
                          </span>
                          {!isReadOnly && onOpenIssues && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenIssues({
                                  householdId: hhId,
                                  familyName: selectedHousehold.householdName || 'Family',
                                  roomId: assignedRooms[0]?._id ? String(assignedRooms[0]._id) : null,
                                  openCreateForm: true,
                                  initialNote: model?.prefillIssueNote || null,
                                  side: selectedHousehold.side || 'both',
                                  category: model?.suggestedIssueCategory || 'other',
                                })
                              }
                              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-teal-800 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Plus className="w-3 h-3 shrink-0" />
                              <span>Log as Issue</span>
                            </button>
                          )}
                        </div>

                        {!hasAny ? (
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            No guest notes or special care requests logged.
                          </p>
                        ) : (
                          <div className="space-y-2 text-[11.5px]">
                            {stayLines.length > 0 && (
                              <div className="space-y-0.5">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500 block">
                                  Stay
                                </span>
                                <p className="text-slate-700 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                                  {stayLines.join('\n')}
                                </p>
                              </div>
                            )}
                            {model?.travelNote && (
                              <div className="space-y-0.5 pt-1.5 first:pt-0 border-t first:border-t-0 border-slate-200/60 dark:border-white/[0.07]">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500 block">
                                  Travel
                                </span>
                                <p className="text-slate-700 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                                  {model.travelNote}
                                </p>
                              </div>
                            )}
                            {generalDetailItems.length > 0 && (
                              <div className="space-y-1 pt-1.5 first:pt-0 border-t first:border-t-0 border-slate-200/60 dark:border-white/[0.07]">
                                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500 block">
                                  General &amp; Care
                                </span>
                                {generalDetailItems.map((item, idx) => (
                                  <p
                                    key={`${item.label}-${idx}`}
                                    className="text-slate-700 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed"
                                  >
                                    <span className="font-semibold text-slate-800 dark:text-zinc-100">
                                      {item.label}:
                                    </span>{' '}
                                    {item.value}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {openIssues.length > 0 && (
                        <div className="rounded-xl bg-white dark:bg-[#17181b] border border-rose-200/80 dark:border-rose-500/25 p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-white tabular-nums">
                              <Flag className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                              <span>
                                Open {pluralize(openIssues.length, 'Issue')} ({openIssues.length})
                              </span>
                            </span>
                            {onOpenIssues && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenIssues({
                                    householdId: hhId,
                                    familyName: selectedHousehold.householdName || 'Family',
                                  })
                                }
                                className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                              >
                                View in Issues ↗
                              </button>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            {openIssues.map((iss: any) => (
                              <div
                                key={String(iss._id)}
                                className="rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/[0.08] px-2.5 py-2 space-y-1"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={getWeddingStatusClass(getIssueStatusTone(iss.status))}>
                                    {getIssueStatusLabel(iss.status)}
                                  </span>
                                  {iss.priority === 'urgent' && (
                                    <span className={getWeddingStatusClass(getIssuePriorityTone('urgent'))}>
                                      Urgent
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11.5px] font-medium text-slate-900 dark:text-white break-words">
                                  {iss.title}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {inspectorEditMode && !isReadOnly && (
                  <>
                    {/* Household Identity (Name, Salutation, Primary Phone & Side) */}
                    <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Household Identity
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">Salutation</span>
                          <input
                            type="text"
                            value={editHhSalutation}
                            onChange={(e) => {
                              identityDirtyRef.current = true;
                              setEditHhSalutation(e.target.value);
                            }}
                            placeholder="Shri & Smt."
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                          />
                        </label>
                        <label className="sm:col-span-2 flex flex-col gap-1">
                          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">Household / Family Name</span>
                          <input
                            type="text"
                            value={editHhName}
                            onChange={(e) => {
                              identityDirtyRef.current = true;
                              setEditHhName(e.target.value);
                            }}
                            placeholder="Sharma Family"
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">Primary WhatsApp</span>
                          <input
                            type="tel"
                            value={editHhPhone}
                            onChange={(e) => {
                              identityDirtyRef.current = true;
                              setEditHhPhone(e.target.value);
                            }}
                            placeholder="+91 98201 11222"
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums text-slate-900 dark:text-zinc-100"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">Family Side</span>
                          <SalonSelect
                            aria-label="Edit Household Side"
                            value={editHhSide}
                            onChange={(e) => {
                              identityDirtyRef.current = true;
                              setEditHhSide(e.target.value as any);
                            }}
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                          >
                            <option value="bride">Bride Side</option>
                            <option value="groom">Groom Side</option>
                            <option value="both">Both / Common</option>
                          </SalonSelect>
                        </label>
                      </div>
                      <WeddingTahoeToggle
                        compact
                        checked={Boolean(selectedHousehold.elderlyFlag)}
                        onChange={(checked) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { elderlyFlag: checked },
                            checked ? 'Marked Elder / Care Priority' : 'Cleared Elder / Care flag'
                          )
                        }
                        label="Elder / Accessibility Care Flag"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={actionBusy || !editHhName.trim()}
                          onClick={() => {
                            identityDirtyRef.current = false;
                            void handlePatchHousehold(
                              String(selectedHousehold._id),
                              {
                                householdName: editHhName.trim(),
                                salutation: editHhSalutation.trim(),
                                primaryPhoneE164: editHhPhone.trim(),
                                side: editHhSide,
                              },
                              'Updated household identity'
                            );
                          }}
                          className="h-7 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Save Identity
                        </button>
                      </div>
                    </div>

                    {/* Stay, Pickup & WhatsApp Mute */}
                    <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Stay, Pickup &amp; WhatsApp Mute
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <SalonSelect
                          aria-label="Room Need"
                          value={selectedHousehold.needsRoom || 'unknown'}
                          onChange={(e) =>
                            void handlePatchHousehold(
                              String(selectedHousehold._id),
                              { needsRoom: e.target.value },
                              'Updated hotel room requirement'
                          )
                        }
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                      >
                        <option value="unknown">Room: Pending</option>
                        <option value="yes">Needs Room</option>
                        <option value="own_stay">Own Stay</option>
                        <option value="not_needed">Not Needed</option>
                      </SalonSelect>
                      <SalonSelect
                        aria-label="Pickup Need"
                        value={selectedHousehold.needsPickup || 'unknown'}
                        onChange={(e) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { needsPickup: e.target.value },
                            'Updated pickup requirement'
                          )
                        }
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                      >
                        <option value="unknown">Pickup: Pending</option>
                        <option value="yes">Needs Pickup</option>
                        <option value="self_arranged">Self-Arranged</option>
                        <option value="not_needed">Not Needed</option>
                      </SalonSelect>
                    </div>
                    <WeddingTahoeToggle
                      compact
                      checked={Boolean(selectedHousehold.whatsappOptOut)}
                      onChange={(checked) =>
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { whatsappOptOut: checked },
                          checked ? 'Muted automated WhatsApp updates for this family' : 'Re-enabled WhatsApp updates'
                        )
                      }
                      label="Mute Automated WhatsApp Reminders (Do Not Disturb)"
                    />
                  </div>

                  {/* Guest Geography Tier & Early/Late Stay Flags */}
                  <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                      Guest Geography &amp; Stay Flags
                    </span>
                    <SalonSegmentedControl
                      layoutId={`inspector-origin-${selectedHousehold._id}`}
                      ariaLabel="Update guest geography tier"
                      value={(selectedHousehold.guestOrigin || 'outstation') as GuestOriginKey}
                      onChange={(nextOrigin) =>
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { guestOrigin: nextOrigin },
                          `Updated guest geography to ${formatGuestOriginLabel(nextOrigin)}`
                        )
                      }
                      options={[
                        { value: 'local', label: 'Native' },
                        { value: 'outstation', label: 'Domestic' },
                        { value: 'nri', label: 'NRI' },
                      ]}
                    />
                    {(selectedHousehold.guestOrigin || 'outstation') !== 'local' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <WeddingTahoeToggle
                          compact
                          checked={Boolean(selectedHousehold.earlyArrivalRequested)}
                          onChange={(checked) =>
                            void handlePatchHousehold(
                              String(selectedHousehold._id),
                              { earlyArrivalRequested: checked },
                              checked ? 'Marked Early Arrival Requested (manual room assign)' : 'Cleared Early Arrival flag'
                            )
                          }
                          label="Early Arrival"
                        />
                        <WeddingTahoeToggle
                          compact
                          checked={Boolean(selectedHousehold.lateCheckoutRequested)}
                          onChange={(checked) =>
                            void handlePatchHousehold(
                              String(selectedHousehold._id),
                              { lateCheckoutRequested: checked },
                              checked ? 'Marked Late Check-Out Requested' : 'Cleared Late Check-Out flag'
                            )
                          }
                          label="Late Check-Out"
                        />
                      </div>
                    )}
                  </div>

                  {/* Function Group, Scope & Strict Seat Cap Override */}
                  <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Function Group &amp; Scope
                      </span>
                      <button
                        type="button"
                        onClick={() => openFunctionGroupsManager()}
                        className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        Manage groups ↗
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SalonSelect
                        aria-label="Household Function Group"
                        value={readHouseholdFunctionGroupIdClient(selectedHousehold)}
                        onChange={(e) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { functionGroupId: e.target.value || '' },
                            'Updated household Function Group & ceremony access'
                          )
                        }
                        className="w-full h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px] font-semibold"
                      >
                        <option value="">Custom / Unassigned</option>
                        {weddingFunctionGroups.map((g) => (
                          <option key={g.groupId} value={g.groupId}>
                            {g.label}
                          </option>
                        ))}
                      </SalonSelect>
                      <SalonSelect
                        aria-label="Household Invite Scope"
                        value={selectedHousehold.inviteScope || 'sahparivar'}
                        onChange={(e) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { inviteScope: e.target.value },
                            'Updated household Invite Scope & strict seat cap'
                          )
                        }
                        className="w-full h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px] font-semibold"
                      >
                        <option value="sahparivar">Sahparivar (Family)</option>
                        <option value="couple">Couple (2 Seats)</option>
                        <option value="individual">Individual (1 Seat)</option>
                        <option value="named_only">Named Only</option>
                      </SalonSelect>
                    </div>
                    {wedding?.rsvpConfig?.allowMomentsViewerSharing && selectedHousehold.momentsViewerCode && (
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] text-[11px]">
                        <span className="text-slate-500 dark:text-zinc-400">0-Seat Moments Code</span>
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                            {selectedHousehold.momentsViewerCode}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(selectedHousehold.momentsViewerCode)}
                            className="tahoe-touch-target relative px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-semibold cursor-pointer"
                          >
                            {copiedCode === selectedHousehold.momentsViewerCode ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Family Invite Code & Cap Overrides (Edit Mode Only) */}
                  <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Shared Link &amp; Cap Settings
                      </span>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleResetInviteCode(String(selectedHousehold._id))}
                        className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151a] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Reset Code
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">Shared Family Link</span>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          handleToggleFamilyLinkLock(
                            String(selectedHousehold._id),
                            !Boolean(selectedHousehold.familyLinkLocked)
                          )
                        }
                        className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          selectedHousehold.familyLinkLocked
                            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                            : 'border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151a] text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {selectedHousehold.familyLinkLocked ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked (Unlock)</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Open (Lock Link)</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">Max Household Cap</span>
                      <div className="flex items-center gap-1">
                        {[4, 6, 10, 15].map((cap) => (
                          <button
                            key={cap}
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleUpdateCap(String(selectedHousehold._id), cap)}
                            className={`tahoe-touch-target relative px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                              (selectedHousehold.maxMembersCap || 6) === cap
                                ? 'bg-teal-700 dark:bg-teal-600 text-white'
                                : 'bg-slate-100 dark:bg-[#14151a] text-slate-700 dark:text-zinc-200'
                            }`}
                          >
                            {cap}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Sub-Tags & Multi-Recipient WhatsApp Controls (Edit Mode Only) */}
                  <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        Sub-Tags &amp; WhatsApp Recipients
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
                        {computeBillablePhoneCount(selectedHousehold)} {pluralize(computeBillablePhoneCount(selectedHousehold), 'phone')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedHousehold.customTags || []).map((tag: string) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-zinc-200"
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void handlePatchHousehold(
                                String(selectedHousehold._id),
                                {
                                  customTags: (selectedHousehold.customTags || []).filter(
                                    (t: string) => t !== tag
                                  ),
                                },
                                `Removed tag "${tag}"`
                              )
                            }
                            aria-label={`Remove tag ${tag}`}
                            className="opacity-60 hover:opacity-100 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newSubTagInput}
                        onChange={(e) => setNewSubTagInput(e.target.value)}
                        placeholder="Add Sub-Tag (e.g. Chacha Side)"
                        className="flex-1 h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        disabled={actionBusy || !newSubTagInput.trim()}
                        onClick={() => {
                          const clean = newSubTagInput.trim();
                          if (!clean) return;
                          const next = Array.from(new Set([...(selectedHousehold.customTags || []), clean]));
                          setNewSubTagInput('');
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { customTags: next },
                            `Added Sub-Tag "${clean}"`
                          );
                        }}
                        className="h-8 px-2.5 rounded-lg salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                    <WeddingTahoeToggle
                      compact
                      checked={Boolean(selectedHousehold.notifyAllMemberPhones)}
                      onChange={(checked) =>
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { notifyAllMemberPhones: checked },
                          checked
                            ? 'Enabled WhatsApp delivery for all family phones (max 8)'
                            : 'Switched to selected WhatsApp recipients'
                        )
                      }
                      label={`Notify all members with phone (max 8) · ${computeBillablePhoneCount({
                        ...selectedHousehold,
                        notifyAllMemberPhones: true,
                      })} ${pluralize(
                        computeBillablePhoneCount({
                          ...selectedHousehold,
                          notifyAllMemberPhones: true,
                        }),
                        'phone'
                      )}`}
                      description={`Currently sending to ${computeBillablePhoneCount(selectedHousehold)} ${pluralize(
                        computeBillablePhoneCount(selectedHousehold),
                        'phone'
                      )} via 1:1 WhatsApp`}
                    />
                  </div>
                  </>
                )}

                {/* Members List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Family Members ({(selectedHousehold.members || []).length})
                    </p>
                    {!isReadOnly && inspectorEditMode && (
                      <button
                        type="button"
                        onClick={() => setShowAddMemberForm((v) => !v)}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{showAddMemberForm ? 'Cancel' : 'Add Member'}</span>
                      </button>
                    )}
                  </div>

                  {showAddMemberForm && !isReadOnly && inspectorEditMode && (() => {
                    const isHardCapped =
                      (selectedHousehold.inviteScope || 'sahparivar') !== 'sahparivar' &&
                      (selectedHousehold.members || []).length >=
                        (selectedHousehold.invitedSeatCap ?? selectedHousehold.maxMembersCap ?? 6);
                    return (
                      <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-teal-500/30 p-3 space-y-2">
                        {isHardCapped && (
                          <p className="text-[11px] text-amber-800 dark:text-amber-200 font-medium">
                            Seat limit reached ({selectedHousehold.invitedSeatCap} seats). Enable below to increase cap by +1.
                          </p>
                        )}
                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            type="text"
                            value={memberDraftName}
                            onChange={(e) => setMemberDraftName(e.target.value)}
                            placeholder="Full Name"
                            className="col-span-2 h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                          />
                          <input
                            type="number"
                            min={0}
                            max={120}
                            value={memberDraftAge}
                            onChange={(e) => setMemberDraftAge(e.target.value)}
                            placeholder="Age"
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100 tabular-nums"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={memberDraftRelation}
                            onChange={(e) => setMemberDraftRelation(e.target.value)}
                            placeholder="Relation (Spouse, Son)"
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100"
                          />
                          <input
                            type="tel"
                            value={memberDraftPhone}
                            onChange={(e) => setMemberDraftPhone(e.target.value)}
                            placeholder="Phone (Optional)"
                            className="h-8 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-zinc-100 tabular-nums"
                          />
                        </div>
                        {memberDraftPhone.trim() && (
                          <WeddingTahoeToggle
                            compact
                            checked={memberDraftWa}
                            onChange={setMemberDraftWa}
                            label="Include phone in WhatsApp notifications"
                          />
                        )}
                        {isHardCapped && (
                          <WeddingTahoeToggle
                            compact
                            checked={memberDraftBumpCap}
                            onChange={setMemberDraftBumpCap}
                            label="Increase Seat Cap (+1)"
                          />
                        )}
                        <button
                          type="button"
                          disabled={actionBusy || !memberDraftName.trim() || (isHardCapped && !memberDraftBumpCap)}
                          onClick={() => void handleAddMemberToHousehold(String(selectedHousehold._id))}
                          className="w-full h-8 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Save Member
                        </button>
                      </div>
                    );
                  })()}

                <div className="space-y-1.5">
                  {(selectedHousehold.members || []).map((m: any, mIdx: number) => {
                    const anyExplicitPrimary = (selectedHousehold.members || []).some(
                      (x: any) => x.isPrimary === true
                    );
                    const isPrimary = m.isPrimary === true || (!anyExplicitPrimary && mIdx === 0);
                    const hasOwnPhone = Boolean(
                      m.phoneE164 &&
                        (isPrimary ||
                          m.phoneE164 !== selectedHousehold.primaryPhoneE164 ||
                          Boolean(m.claimedAt) ||
                          Boolean(m.whatsappRecipient))
                    );
                    const hasIdDoc = Boolean(m.idDocKey || m.hasIdDoc);
                    const memberIdStr = String(m._id);
                    const isEditingThisMember = editingMemberId === memberIdStr;
                    const memberRsvps: any[] = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
                    const mHasGoing = memberRsvps.some((r) => r.status === 'attending' || r.status === 'confirmed');
                    const mAllDeclined = memberRsvps.length > 0 && memberRsvps.every((r) => r.status === 'declined');
                    const currentMemberRsvp = mHasGoing
                      ? 'attending'
                      : mAllDeclined
                      ? 'declined'
                      : 'pending';
                    return (
                      <div
                        key={String(m._id || m.fullName)}
                        className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                            {m.fullName}
                            {m.relationLabel ? (
                              <span className="text-[10.5px] font-normal text-slate-500 dark:text-zinc-400">
                                {' '}
                                ({m.relationLabel})
                              </span>
                            ) : null}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 tabular-nums">
                              {m.age !== undefined ? `${m.age}y` : m.ageGroup || 'adult'}
                              {m.gender ? ` · ${m.gender === 'male' ? 'M' : m.gender === 'female' ? 'F' : 'Other'}` : ''}
                            </span>
                            {(m.dateOfBirth || m.idDateOfBirth) && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400 tabular-nums">
                                DOB {m.dateOfBirth || m.idDateOfBirth}
                              </span>
                            )}
                            {!isReadOnly && inspectorEditMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingThisMember) {
                                    setEditingMemberId(null);
                                  } else {
                                    setEditingMemberId(memberIdStr);
                                    setEditMemberName(m.fullName || '');
                                    setEditMemberRelation(m.relationLabel || '');
                                    setEditMemberAge(m.age !== undefined ? String(m.age) : '');
                                    setEditMemberPhone(m.phoneE164 || '');
                                    setEditMemberCeremonies((m.invitedCeremonyIds || []).map(String));
                                  }
                                }}
                                aria-label={`Edit ${m.fullName}`}
                                className="tahoe-touch-target relative w-6 h-6 rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 dark:text-zinc-300 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {!isReadOnly && inspectorEditMode && !isPrimary && (selectedHousehold.members || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRemoveMember(String(selectedHousehold._id), memberIdStr, m.fullName)
                                }
                                aria-label={`Remove ${m.fullName}`}
                                className="tahoe-touch-target relative w-6 h-6 rounded-md hover:bg-rose-100 dark:hover:bg-rose-500/20 inline-flex items-center justify-center text-rose-600 dark:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingThisMember ? (
                          <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                            <div className="grid grid-cols-3 gap-1.5">
                              <input
                                type="text"
                                value={editMemberName}
                                onChange={(e) => setEditMemberName(e.target.value)}
                                placeholder="Full Name"
                                className="col-span-2 h-7 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                              />
                              <input
                                type="number"
                                min={0}
                                max={120}
                                value={editMemberAge}
                                onChange={(e) => setEditMemberAge(e.target.value)}
                                placeholder="Age"
                                className="h-7 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px] tabular-nums"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={editMemberRelation}
                                onChange={(e) => setEditMemberRelation(e.target.value)}
                                placeholder="Relation"
                                className="h-7 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                              />
                              <input
                                type="tel"
                                value={editMemberPhone}
                                onChange={(e) => setEditMemberPhone(e.target.value)}
                                placeholder="Phone"
                                className="h-7 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px] tabular-nums"
                              />
                            </div>
                            {ceremonies.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {ceremonies.map((c: any) => {
                                  const cid = String(c._id);
                                  const on = editMemberCeremonies.includes(cid);
                                  return (
                                    <button
                                      key={cid}
                                      type="button"
                                      onClick={() =>
                                        setEditMemberCeremonies((prev) =>
                                          on ? prev.filter((id) => id !== cid) : [...prev, cid]
                                        )
                                      }
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                        on
                                          ? 'bg-teal-700 text-white'
                                          : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                                      }`}
                                    >
                                      {c.title}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMemberId(null)}
                                className="tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={actionBusy || !editMemberName.trim()}
                                onClick={() => {
                                  void handlePatchMember(
                                    String(selectedHousehold._id),
                                    memberIdStr,
                                    {
                                      fullName: editMemberName.trim(),
                                      relationLabel: editMemberRelation.trim(),
                                      age: editMemberAge.trim() ? Number(editMemberAge) : null,
                                      phoneE164: editMemberPhone.trim(),
                                      invitedCeremonyIds: editMemberCeremonies,
                                    },
                                    `Updated ${editMemberName.trim()}`
                                  );
                                  setEditingMemberId(null);
                                }}
                                className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                              <span
                                className={
                                  isPrimary
                                    ? 'font-semibold text-teal-700 dark:text-teal-300'
                                    : hasOwnPhone
                                    ? 'font-medium text-emerald-700 dark:text-emerald-300 tabular-nums'
                                    : 'text-amber-700 dark:text-amber-300'
                                }
                              >
                                {isPrimary
                                  ? `Primary · ${selectedHousehold.primaryPhoneE164}`
                                  : hasOwnPhone
                                  ? `${m.phoneE164}`
                                  : 'No separate phone'}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {selectedHousehold.accessToken && wedding?.subdomainSlug && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const personalUrl = buildWeddingAbsoluteUrl(
                                        wedding.subdomainSlug,
                                        `g/${encodeURIComponent(selectedHousehold.accessToken)}?m=${encodeURIComponent(memberIdStr)}`,
                                        host
                                      );
                                      await copyTextSafe(personalUrl);
                                      setStatusMsg(`Copied personal RSVP link for ${m.fullName}`);
                                    }}
                                    title={`Copy personal link for ${m.fullName}`}
                                    className="tahoe-touch-target relative h-5 px-2 rounded bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-[10px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Copy className="w-2.5 h-2.5" />
                                    <span>Personal Link</span>
                                  </button>
                                )}
                                {!isReadOnly && inspectorEditMode && hasOwnPhone && !isPrimary && (
                                  <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() =>
                                      void handlePatchMember(
                                        String(selectedHousehold._id),
                                        memberIdStr,
                                        { whatsappRecipient: !Boolean(m.whatsappRecipient) },
                                        `Updated WhatsApp recipient for ${m.fullName}`
                                      )
                                    }
                                    className={`tahoe-touch-target relative h-5 px-1.5 rounded text-[10px] font-semibold cursor-pointer ${
                                      m.whatsappRecipient || selectedHousehold.notifyAllMemberPhones
                                        ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                        : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                                    }`}
                                  >
                                    {m.whatsappRecipient || selectedHousehold.notifyAllMemberPhones ? 'WA On' : 'WA Off'}
                                  </button>
                                )}
                                {!isReadOnly && inspectorEditMode && !isPrimary && hasOwnPhone && (
                                  <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={(e) =>
                                      setUnlinkConfirmTarget({
                                        householdId: String(selectedHousehold._id),
                                        memberId: String(m._id),
                                        memberName: m.fullName,
                                        anchorEl: e.currentTarget,
                                      })
                                    }
                                    className="tahoe-touch-target relative h-6 px-2 rounded-md border border-rose-200 dark:border-rose-500/30 text-[10.5px] font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Link2Off className="w-3 h-3" />
                                    <span>Unlink</span>
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                              {!isReadOnly ? (
                                <div className="flex items-center gap-1">
                                  {(['attending', 'pending', 'declined'] as const).map((st) => {
                                    const label = st === 'attending' ? 'Confirmed' : st === 'declined' ? 'Declined' : 'Pending';
                                    return (
                                      <button
                                        key={st}
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={() =>
                                          void handlePatchMember(
                                            String(selectedHousehold._id),
                                            memberIdStr,
                                            { rsvpStatus: st },
                                            `${m.fullName} marked ${label}`
                                          )
                                        }
                                        className={`tahoe-touch-target relative h-6 px-2 rounded text-[10px] font-semibold cursor-pointer ${
                                          currentMemberRsvp === st
                                            ? st === 'attending'
                                              ? 'bg-teal-700 dark:bg-teal-600 text-white'
                                              : st === 'declined'
                                              ? 'bg-rose-600 text-white'
                                              : 'bg-amber-600 text-white'
                                            : 'bg-slate-100 dark:bg-[#14151a] text-slate-600 dark:text-zinc-300'
                                        }`}
                                      >
                                        {label}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">
                                  RSVP: {currentMemberRsvp === 'attending' ? 'Confirmed' : currentMemberRsvp === 'declined' ? 'Declined' : 'Pending'}
                                </span>
                              )}
                              <div className="flex items-center gap-1">
                                {hasIdDoc ? (
                                  <>
                                    <a
                                      href={`${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(
                                        wedding._id
                                      )}/households/${encodeURIComponent(
                                        selectedHousehold._id
                                      )}/members/${encodeURIComponent(memberIdStr)}/id-proof/preview`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      {wedding?.maskSensitiveIds === false && m.idNumber
                                        ? `${
                                            m.idDocumentType === 'pan'
                                              ? 'PAN'
                                              : m.idDocumentType === 'passport'
                                              ? 'Passport'
                                              : m.idDocumentType === 'driving_license'
                                              ? 'DL'
                                              : m.idDocumentType === 'voter_id'
                                              ? 'Voter ID'
                                              : 'Aadhaar'
                                          } · ${m.idNumber}`
                                        : m.idMaskedLast4
                                        ? `${
                                            m.idDocumentType === 'pan'
                                              ? 'PAN'
                                              : m.idDocumentType === 'passport'
                                              ? 'Passport'
                                              : m.idDocumentType === 'driving_license'
                                              ? 'DL'
                                              : m.idDocumentType === 'voter_id'
                                              ? 'Voter ID'
                                              : 'Masked ID'
                                          } · XXXX-${m.idMaskedLast4}`
                                        : 'Guest ID Proof'}
                                    </a>
                                    {!isReadOnly && inspectorEditMode && (
                                      <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={async () => {
                                          setActionBusy(true);
                                          try {
                                            await weddingApiFetch(
                                              `/planner/weddings/${encodeURIComponent(
                                                wedding._id
                                              )}/households/${encodeURIComponent(
                                                selectedHousehold._id
                                              )}/members/${encodeURIComponent(memberIdStr)}/id-proof`,
                                              { method: 'DELETE' }
                                            );
                                            setStatusMsg('Removed Guest ID Proof');
                                            await onRefresh();
                                          } catch (err: any) {
                                            setStatusMsg(err?.message || 'Could not remove Guest ID Proof');
                                          } finally {
                                            setActionBusy(false);
                                          }
                                        }}
                                        aria-label="Delete Guest ID Proof"
                                        className="text-rose-600 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </>
                                ) : !isReadOnly && inspectorEditMode ? (
                                  <label className="tahoe-touch-target relative h-6 px-2 rounded bg-slate-100 dark:bg-[#14151a] text-[10px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer">
                                    <Upload className="w-2.5 h-2.5" />
                                    <span>Guest ID Proof</span>
                                    <input
                                      type="file"
                                      accept="image/*,.pdf"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void handleUploadMemberIdProof(String(selectedHousehold._id), memberIdStr, f);
                                        e.currentTarget.value = '';
                                      }}
                                    />
                                  </label>
                                ) : (
                                  <span className="text-[10px] font-medium text-slate-400 dark:text-zinc-500">
                                    ID Pending
                                  </span>
                                )}
                              </div>
                            </div>
                          </>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Diet: {(m.dietaryTags || ['Vegetarian']).join(', ')}
                          {m.beverageChoice ? ` · Drink: ${m.beverageChoice}` : ''}
                          {m.joinSource === 'invite_code'
                            ? ' · Joined via Family Code'
                            : m.joinSource === 'slot_claim'
                            ? ' · Claimed via Shared Link'
                            : ''}
                        </p>
                        {ceremonies.length > 0 && memberRsvps.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {ceremonies
                              .filter((c: any) =>
                                memberRsvps.some((r: any) => String(r.ceremonyId) === String(c._id)) ||
                                (m.invitedCeremonyIds || []).some((cid: any) => String(cid) === String(c._id))
                              )
                              .map((c: any) => {
                                const cidStr = String(c._id);
                                const rEntry = memberRsvps.find((r: any) => String(r.ceremonyId) === cidStr);
                                const st = String(rEntry?.status || 'pending').toLowerCase();
                                const tone =
                                  st === 'attending' || st === 'confirmed'
                                    ? 'emerald'
                                    : st === 'declined'
                                    ? 'rose'
                                    : 'amber';
                                return (
                                  <span
                                    key={cidStr}
                                    className={`${getWeddingStatusClass(tone)} !px-1.5 !py-0.5 !text-[9.5px]`}
                                  >
                                    {c.title}
                                  </span>
                                );
                              })}
                          </div>
                        )}
                        {m.rsvpAnswers && Object.keys(m.rsvpAnswers).length > 0 && (
                          <div className="rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 space-y-0.5 text-[11px]">
                            <span className="font-semibold text-slate-700 dark:text-zinc-200 block">
                              RSVP Question Responses
                            </span>
                            {Object.entries(m.rsvpAnswers).map(([qKey, qVal]) => {
                              const qMeta = (wedding?.rsvpConfig?.questions || []).find(
                                (q: any) => q.key === qKey
                              );
                              const qLabel = qMeta?.label || qKey.replace(/_/g, ' ');
                              const displayVal = Array.isArray(qVal)
                                ? qVal.join(', ')
                                : typeof qVal === 'boolean'
                                  ? qVal
                                    ? 'Yes'
                                    : 'No'
                                  : String(qVal);
                              if (!displayVal) return null;
                              return (
                                <p key={qKey} className="text-slate-600 dark:text-zinc-300">
                                  <span className="font-medium">{qLabel}:</span> {displayVal}
                                </p>
                              );
                            })}
                          </div>
                        )}
                        {(m.travelLegs || []).length > 0 && (
                          <div className="space-y-1 pt-0.5">
                            {(m.travelLegs || []).map((leg: any, legIdx: number) => {
                              const isDep = leg.direction === 'departure';
                              const timeStr = formatTravelLegTime(
                                isDep ? leg.departureTime || leg.arrivalTime : leg.arrivalTime || leg.departureTime,
                                wedding.venueTimezone || 'Asia/Kolkata'
                              );
                              const matchedItem =
                                leg.ocrMeta?.status === 'auto_applied' && !isReadOnly
                                  ? (selectedHousehold.ocrReviewQueue || []).find(
                                      (q: any) =>
                                        q.status === 'auto_applied' &&
                                        q.kind === 'travel_ticket' &&
                                        (q.appliedLegIds || []).map(String).includes(String(leg._id))
                                    )
                                  : null;
                              return (
                                <div
                                  key={String(leg._id || legIdx)}
                                  className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums"
                                >
                                  <span
                                    className={`${getWeddingStatusClass(
                                      isDep ? 'neutral' : 'teal'
                                    )} !px-1.5 !text-[10px]`}
                                  >
                                    {isDep ? 'Departure' : 'Arrival'} · {formatTravelModeLabel(leg.mode)}
                                  </span>
                                  <span className="text-slate-700 dark:text-zinc-200 font-medium">
                                    {leg.carrierCode || formatTravelModeLabel(leg.mode)}
                                    {timeStr ? ` · ${timeStr}` : ''}
                                  </span>
                                  {(leg.originCity || leg.destinationCity) && (
                                    <span className="text-[10.5px] text-slate-600 dark:text-zinc-300 font-medium">
                                      {[leg.originCity, leg.destinationCity].filter(Boolean).join(' → ')}
                                    </span>
                                  )}
                                  {leg.terminalOrStation && (
                                    <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                                      ({leg.terminalOrStation})
                                    </span>
                                  )}
                                  {leg.pnrOrBookingRef && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[10px] font-medium tabular-nums">
                                      PNR {leg.pnrOrBookingRef}
                                    </span>
                                  )}
                                  {leg.bookingStatus && leg.bookingStatus !== 'unknown' && (
                                    <span
                                      className={`${getWeddingStatusClass(
                                        leg.bookingStatus === 'confirmed'
                                          ? 'emerald'
                                          : leg.bookingStatus === 'cancelled'
                                          ? 'rose'
                                          : 'amber'
                                      )} !px-1.5 !text-[10px]`}
                                    >
                                      {leg.bookingStatus === 'confirmed'
                                        ? leg.bookingStatusDetail || 'Confirmed'
                                        : leg.bookingStatus === 'rac'
                                        ? leg.bookingStatusDetail || 'RAC'
                                        : leg.bookingStatus === 'waitlisted'
                                        ? `Waitlisted${leg.bookingStatusDetail ? ` · ${leg.bookingStatusDetail}` : ''}`
                                        : `Cancelled${leg.bookingStatusDetail ? ` · ${leg.bookingStatusDetail}` : ''}`}
                                    </span>
                                  )}
                                  {matchedItem && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await weddingApiFetch(
                                            `/planner/weddings/${encodeURIComponent(
                                              wedding._id
                                            )}/households/${encodeURIComponent(
                                              String(selectedHousehold._id)
                                            )}/ocr-review/${encodeURIComponent(String(matchedItem._id))}/undo`,
                                            { method: 'POST' }
                                          );
                                          setStatusMsg('Reverted auto-filled travel leg.');
                                          await onRefresh();
                                        } catch (err: any) {
                                          setStatusMsg(err?.message || 'Could not undo auto-fill.');
                                        }
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-2.5 h-2.5" />
                                      <span>Undo Auto-Fill</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Household Pending OCR Review Banner (View & Edit Mode) */}
              {(() => {
                const hhPendingOcr = (selectedHousehold.ocrReviewQueue || []).filter(
                  (q: any) => q.status === 'needs_review'
                ).length;
                if (hhPendingOcr === 0) return null;
                return (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                      <ScanText className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {hhPendingOcr} scanned doc{hhPendingOcr > 1 ? 's' : ''} awaiting review
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDrawer('ocr_review')}
                      className="min-h-[32px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Review &amp; Apply
                    </button>
                  </div>
                );
              })()}

              {/* Smart Multi-File Document Upload (Edit Mode) & Last Scan Breakdown */}
              {!isReadOnly && inspectorEditMode && (
                <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-teal-500/30 dark:border-[#80ef80]/25 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <ScanText className="w-3.5 h-3.5 text-teal-600 dark:text-[#80ef80] shrink-0" />
                      <span>Smart Document Upload &amp; Scan</span>
                    </span>
                    {ocrEngineStatus && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                          ocrEngineStatus.engine === 'gemini'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#80ef80]'
                            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {ocrEngineStatus.engine === 'gemini'
                          ? `${ocrEngineStatus.model} · Live`
                          : 'Demo Mock Mode · Add GEMINI_API_KEY'}
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] leading-snug text-slate-500 dark:text-zinc-400">
                    Select 1 combined PDF or multiple PDFs/images (up to 10 files) — Guest Gov IDs (masked in memory), Arrival (Flight / Train / Bus final leg), and optional Departure. Family names are matched automatically.
                  </p>
                  <label className="tahoe-touch-target relative w-full min-h-[44px] px-3 py-2 rounded-xl border border-dashed border-teal-500/45 dark:border-[#80ef80]/35 bg-teal-500/[0.04] dark:bg-[#80ef80]/[0.05] hover:bg-teal-500/[0.08] text-xs font-semibold text-teal-800 dark:text-[#80ef80] inline-flex items-center justify-center gap-2 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {batchScanBusy
                        ? 'Scanning & matching documents...'
                        : 'Upload 1 or Multiple PDFs / Images (ID, Arrival, Departure)'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,image/*"
                      disabled={batchScanBusy || uploadingAsset}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          void handleBatchSmartOcrUpload(String(selectedHousehold._id), e.target.files);
                        }
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
              )}

              {lastBatchScan && lastBatchScan.householdId === String(selectedHousehold._id) && (
                <div className="rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100">
                      Last Scan Summary ({lastBatchScan.summary.totalFiles} file
                      {lastBatchScan.summary.totalFiles > 1 ? 's' : ''})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {lastBatchScan.summary.needsReviewCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveDrawer('ocr_review')}
                          className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold cursor-pointer"
                        >
                          Review ({lastBatchScan.summary.needsReviewCount})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLastBatchScan(null)}
                        aria-label="Dismiss scan summary"
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {lastBatchScan.results.map((r, idx) => (
                      <div
                        key={`${r.fileName}-${idx}`}
                        className="rounded-lg bg-slate-50 dark:bg-[#14151a] px-2.5 py-2 space-y-1 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate">
                            {r.fileName}
                          </span>
                          <span
                            className={`${getWeddingStatusClass(
                              r.status === 'auto_applied'
                                ? 'emerald'
                                : r.status === 'partial' || r.status === 'needs_review'
                                ? 'amber'
                                : r.status === 'failed'
                                ? 'rose'
                                : 'neutral'
                            )} !px-1.5 !text-[10px] shrink-0`}
                          >
                            {r.status === 'auto_applied'
                              ? 'Auto-Applied'
                              : r.status === 'partial'
                              ? 'Partial · Review Unmatched'
                              : r.status === 'needs_review'
                              ? 'Needs Review'
                              : r.status === 'failed'
                              ? 'Failed'
                              : 'Ignored'}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-600 dark:text-zinc-300 leading-snug">
                          {r.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Multi-Ticket PDF Mapping Section */}
              <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Travel Ticket PDFs ({(selectedHousehold.ticketAttachments || []).length})
                  </span>
                </div>
                {(selectedHousehold.ticketAttachments || []).length > 0 && (
                  <div className="space-y-1.5">
                    {(selectedHousehold.ticketAttachments || []).map((att: any) => {
                      const mappedNames = (att.appliesToMemberIds || [])
                        .map((id: any) =>
                          (selectedHousehold.members || []).find((m: any) => String(m._id) === String(id))?.fullName
                        )
                        .filter(Boolean);
                      return (
                        <div
                          key={String(att._id)}
                          className="rounded-lg bg-slate-50 dark:bg-[#14151a] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-zinc-100 truncate">
                              {att.fileName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 capitalize truncate">
                              {att.direction || 'arrival'} · {mappedNames.join(', ') || 'All family'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <SalonViewActionButton
                              variant="subtle"
                              label="View ticket"
                              tooltip="View ticket"
                              onClick={async () => {
                                try {
                                  const res = await weddingApiFetch<{ url?: string }>(
                                    `/planner/weddings/${encodeURIComponent(
                                      wedding._id
                                    )}/households/${encodeURIComponent(
                                      selectedHousehold._id
                                    )}/tickets/${encodeURIComponent(att._id)}/url`
                                  );
                                  if (res?.url) window.open(res.url, '_blank');
                                } catch (err: any) {
                                  setStatusMsg(err?.message || 'Could not open travel ticket');
                                }
                              }}
                            />
                            {!isReadOnly && inspectorEditMode && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={async () => {
                                  setActionBusy(true);
                                  try {
                                    await weddingApiFetch(
                                      `/planner/weddings/${encodeURIComponent(
                                        wedding._id
                                      )}/households/${encodeURIComponent(
                                        selectedHousehold._id
                                      )}/tickets/${encodeURIComponent(att._id)}`,
                                      { method: 'DELETE' }
                                    );
                                    setStatusMsg('Removed ticket attachment');
                                    await onRefresh();
                                  } catch (err: any) {
                                    setStatusMsg(err?.message || 'Could not remove ticket attachment');
                                  } finally {
                                    setActionBusy(false);
                                  }
                                }}
                                aria-label="Delete ticket"
                                className="tahoe-touch-target relative w-6 h-6 rounded-md hover:bg-rose-100 dark:hover:bg-rose-500/20 inline-flex items-center justify-center text-rose-600 dark:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {!isReadOnly && inspectorEditMode && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                    <div className="flex items-center gap-1.5">
                      <SalonSelect
                        aria-label="Ticket Direction"
                        value={ticketDirection}
                        onChange={(e) => setTicketDirection(e.target.value as any)}
                        className="h-7 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                      >
                        <option value="arrival">Arrival</option>
                        <option value="departure">Departure</option>
                        <option value="roundtrip">Roundtrip</option>
                      </SalonSelect>
                      <label className="tahoe-touch-target relative flex-1 h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3 h-3 text-teal-600" />
                        <span>{uploadingAsset ? 'Uploading' : 'Attach Ticket PDF/Image'}</span>
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          disabled={uploadingAsset}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadTicketPdf(String(selectedHousehold._id), f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(selectedHousehold.members || []).map((m: any) => {
                        const mid = String(m._id);
                        const checked = ticketMemberIds.includes(mid);
                        return (
                          <button
                            key={mid}
                            type="button"
                            onClick={() =>
                              setTicketMemberIds((prev) =>
                                checked ? prev.filter((id) => id !== mid) : [...prev, mid]
                              )
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                              checked
                                ? 'bg-teal-700 dark:bg-teal-600 text-white'
                                : 'bg-slate-100 dark:bg-[#14151a] text-slate-600 dark:text-zinc-300'
                            }`}
                          >
                            {m.fullName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              </div>

              {/* Sticky Footer: Guest Portal Preview & Quick Edit */}
              <div className="shrink-0 px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] space-y-1.5">
                <div className="flex items-center gap-2">
                  {selectedHousehold.accessToken && (
                    <a
                      href={buildWeddingHref(
                        host,
                        wedding.subdomainSlug,
                        `g/${encodeURIComponent(selectedHousehold.accessToken)}`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Preview Guest Link</span>
                    </a>
                  )}
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setInspectorEditMode((v) => !v)}
                      className={`${selectedHousehold.accessToken ? 'px-3.5' : 'flex-1'} h-9 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{inspectorEditMode ? 'Done Editing' : 'Edit'}</span>
                    </button>
                  )}
                </div>
                {wedding.isDemo && selectedHousehold.accessToken && (
                  <p className="text-[10.5px] leading-snug text-slate-500 dark:text-zinc-400">
                    Demo Sandbox preview works inside this Planner session. Create a Live Wedding (+ New Wedding) to test public Incognito &amp; mobile OTP links.
                  </p>
                )}
              </div>
            </div>
          )}
        </WeddingSplitInspector>
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteConfirmTarget)}
        anchorEl={deleteConfirmTarget?.anchorEl || null}
        title="Remove Household"
        description={
          deleteConfirmTarget
            ? `Permanently remove "${deleteConfirmTarget.householdName}" from this wedding? Any assigned hotel rooms will become available again and active guest sessions will be signed out.`
            : ''
        }
        confirmLabel="Remove Household"
        tone="danger"
        isBusy={actionBusy}
        onConfirm={async () => {
          if (!deleteConfirmTarget) return;
          setActionBusy(true);
          try {
            await weddingApiFetch(
              `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
                deleteConfirmTarget.householdId
              )}`,
              { method: 'DELETE' }
            );
            setStatusMsg(`Removed "${deleteConfirmTarget.householdName}" from guest list.`);
            setDeleteConfirmTarget(null);
            closeDrawer();
            await onRefresh();
          } catch (err: any) {
            setStatusMsg(err?.message || 'Unable to remove household');
          } finally {
            setActionBusy(false);
          }
        }}
        onCancel={() => setDeleteConfirmTarget(null)}
      />

      <TahoeConfirmPopover
        open={Boolean(unlinkConfirmTarget)}
        anchorEl={unlinkConfirmTarget?.anchorEl || null}
        title="Unlink Member Phone"
        description={
          unlinkConfirmTarget
            ? `Unlink ${unlinkConfirmTarget.memberName}'s phone number and immediately sign out their active guest session(s)? Their slot will become available to claim again.`
            : ''
        }
        confirmLabel="Unlink Phone"
        tone="danger"
        isBusy={actionBusy}
        onConfirm={handleConfirmUnlinkMember}
        onCancel={() => setUnlinkConfirmTarget(null)}
      />

      <WeddingAnchoredPopover
        open={Boolean(csvMenuAnchorEl)}
        anchorEl={csvMenuAnchorEl}
        onClose={() => setCsvMenuAnchorEl(null)}
        preferredPlacement="bottom-end"
        mobileMode="popover"
        showArrow
        width={300}
        maxHeight={380}
        zIndex={270}
        role="menu"
        ariaLabel={t('cta_csv_export')}
      >
        <div id="households-csv-export-menu" className="p-2.5 space-y-1.5">
          <div className="px-2 pt-0.5 pb-1">
            <span className="text-[10.5px] font-semibold tracking-wide uppercase text-slate-500 dark:text-zinc-400">
              {t('section_import')}
            </span>
          </div>
          {!isReadOnly && (
            <button
              type="button"
              role="menuitem"
              data-wedding-mutating="true"
              data-testid="households-menu-bulk-import-btn"
              onClick={() => {
                setCsvMenuAnchorEl(null);
                setActiveDrawer((prev) => (prev === 'importer' ? null : 'importer'));
              }}
              className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                  {t('cta_bulk_import_sheet')}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                  {t('sub_bulk_import_sheet')}
                </div>
              </div>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={downloadingKey !== null}
            data-testid="households-menu-starter-template-btn"
            onClick={() => void handleDownloadHouseholdSheet('sample')}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
          >
            {downloadingKey === 'sample' ? (
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {t('cta_starter_template_xlsx')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                {downloadingKey === 'sample'
                  ? t('msg_downloading_sheet')
                  : t('sub_starter_template_xlsx')}
              </div>
            </div>
          </button>

          <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-1">
            <div className="px-2 pb-0.5">
              <span className="text-[10.5px] font-semibold tracking-wide uppercase text-slate-500 dark:text-zinc-400">
                {t('section_export')}
              </span>
            </div>
            <button
              type="button"
              role="menuitem"
              disabled={downloadingKey !== null}
              data-testid="households-menu-full-export-btn"
              onClick={() => void handleDownloadHouseholdSheet('rsvp_answers')}
              className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
            >
              {downloadingKey === 'rsvp_answers' ? (
                <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
              ) : (
                <Download className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                  {t('cta_full_household_export_xlsx')}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                  {downloadingKey === 'rsvp_answers'
                    ? t('msg_downloading_sheet')
                    : t('sub_full_household_export_xlsx')}
                </div>
              </div>
            </button>
          </div>
        </div>
      </WeddingAnchoredPopover>

      <WeddingAnchoredPopover
        open={Boolean(addMenuAnchorEl) && !isReadOnly}
        anchorEl={addMenuAnchorEl}
        onClose={() => setAddMenuAnchorEl(null)}
        preferredPlacement="bottom-end"
        mobileMode="popover"
        showArrow
        width={272}
        maxHeight={240}
        zIndex={270}
        role="menu"
        ariaLabel={t('tooltip_add_household_options')}
      >
        <div id="households-add-options-menu" className="p-2">
          <button
            type="button"
            role="menuitem"
            data-wedding-mutating="true"
            data-testid="households-menu-walk-in-btn"
            onClick={() => {
              setAddMenuAnchorEl(null);
              setWalkInMode('new_walk_in');
              setWalkInTargetHhId('');
              setWalkInCeremonyIds(ceremonies.map((c) => String(c._id)));
              setActiveDrawer((prev) => (prev === 'walk_in' ? null : 'walk_in'));
            }}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors"
          >
            <UserPlus className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {t('cta_register_walk_in')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                {t('sub_register_walk_in')}
              </div>
            </div>
          </button>
        </div>
      </WeddingAnchoredPopover>

      <TahoeConfirmPopover
        open={Boolean(resetRsvpTarget)}
        anchorEl={resetRsvpTarget?.anchorEl || null}
        title="Reset Initial One-Shot RSVP?"
        description={
          resetRsvpTarget
            ? `Re-open the initial RSVP link for "${resetRsvpTarget.householdName}"? All family members will be reset to Pending so they can submit again.`
            : ''
        }
        confirmLabel="Reset RSVP Link"
        tone="danger"
        isBusy={actionBusy}
        onConfirm={() => void handleResetInitialRsvp()}
        onCancel={() => setResetRsvpTarget(null)}
      />
      <WeddingNoticeToast notice={statusMsg} onDismiss={() => setStatusMsg(null)} />
    </div>
  );
}
