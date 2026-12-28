'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Customer, MetaTemplate, TabType, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';
import { resolveAssigneeObject, TeamAgentOption } from '../chats/ChatAssignmentControls';
import {
  Ban,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  Grid3x3,
  IndianRupee,
  LayoutGrid,
  List,
  Megaphone,
  MessageSquare,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Square,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Eye,
  X,
} from 'lucide-react';
import { getStoredUserRole, RoleGuard } from '../auth/RoleGuard';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import {
  AddContactDrawerBody,
  ContactDetailDrawerBody,
  ContactEditDrawerBody,
  formatChatStatusLabel,
  formatContactDate,
  formatLeadStageLabel,
  formatSourceChannelLabel,
  getChatStatusBentoClass,
  getOptOutBentoClass,
  getSlaBreachedBentoClass,
  getWindowBentoClass,
  ImportCsvDrawerBody,
  isContactWindowActive,
  LEAD_STAGE_OPTIONS,
  ManageAttributesDrawerBody,
  ManageLabelsDrawerBody,
  MergeDuplicatesDrawerBody,
  TenantTagSummary,
} from './ContactsModals';
import {
  CustomAttributeDefinition,
  SmartSegmentBuilder,
  SmartSegmentRuleSet,
} from '@/components/shared/SmartSegmentBuilder';
import { DispatchTemplateModal } from '../templates/DispatchTemplateModal';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFilterSortOption,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonAtlasItem,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  SalonDateFilterSection,
  SalonDateFilterState,
  createDefaultSalonDateFilterState,
  resolveActiveSalonDateWindow,
} from '@/components/salon/shared/SalonDateFilterSection';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '@/components/salon/shared/SalonStatusTheme';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import {
  getSalonTableIconBtnClass,
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  SalonMobileListContainer,
  SalonMobileListRow,
} from '@/components/salon/shared/SalonMobileListRow';
import {
  SalonPhoneInline,
  SalonEmailInline,
  formatSalonPhone,
} from '@/components/salon/shared/salonPhone';

function renderContactIdentifier(cust: Customer) {
  if (cust.phone) return <SalonPhoneInline phone={cust.phone} />;
  const fallback = cust.whatsappUsername
    ? `@${cust.whatsappUsername}`
    : cust.bsuid || '—';
  return <span className="tabular-nums">{fallback}</span>;
}
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots,
} from '@/components/widgets/SalonBentoCharts';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';

const WRITE_ROLES = ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'];
const ADMIN_ROLES = ['TENANT_ADMIN', 'SUPER_ADMIN'];

const KPI_WIDGETS_STORAGE_KEY = 'tharo_contacts_show_kpi_widgets_v2';
const KPI_WIDGETS_STORAGE_EVENT = 'tharo-contacts-widgets-storage';

type ContactViewMode = 'table' | 'grid' | 'atlas';
type InspectorMode =
  | 'detail'
  | 'edit'
  | 'add'
  | 'import'
  | 'labels'
  | 'attributes'
  | 'duplicates'
  | null;
type SortOption =
  | 'recent'
  | 'oldest'
  | 'name_asc'
  | 'name_desc'
  | 'created_desc'
  | 'created_asc';

interface NoticeState {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface WorkflowSummary {
  _id: string;
  name: string;
  enabled: boolean;
}

interface ContactsSummary {
  total: number;
  optedOut: number;
  tagged: number;
  unlabeled: number;
  awaiting: number;
  slaBreached: number;
}

interface ContactsQueryResponse {
  customers?: Customer[];
  totalCount?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  estimatedCostINR?: number;
  estimatedCostFormatted?: string;
}

interface TagsListResponse {
  tags?: Array<string | { name?: string; count?: number }>;
}

interface WorkflowsListResponse {
  workflows?: WorkflowSummary[];
}

interface TemplatesListResponse {
  templates?: MetaTemplate[];
}

export interface BroadcastTargetPayload {
  customerIds?: string[];
  tags?: string[];
  tagMatch?: 'any' | 'all';
  inactiveDays?: number;
  sessionWindow?: 'active' | 'expired';
  status?: string;
  optOutMode?: 'active_only' | 'all' | 'opted_out';
  slaBreachedOnly?: boolean;
  assignedTo?: string;
  leadStage?: string;
  sourceChannel?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  dynamicRules?: SmartSegmentRuleSet;
  count?: number;
}

export interface ContactsViewProps {
  tenant: Tenant | null;
  onLaunchCampaign: (segmentRules: BroadcastTargetPayload) => void;
  onOpenChat: (customer: Customer) => void;
  isDarkMode?: boolean;
  onNavigateTab?: (tab: TabType) => void;
}

const SORT_OPTIONS: readonly SalonFilterSortOption<SortOption>[] = [
  { value: 'recent', label: 'Recent Activity', direction: 'desc' },
  { value: 'oldest', label: 'Oldest Activity', direction: 'asc' },
  { value: 'name_asc', label: 'Name (A–Z)', direction: 'asc' },
  { value: 'name_desc', label: 'Name (Z–A)', direction: 'desc' },
  { value: 'created_desc', label: 'Newest Added', direction: 'desc' },
  { value: 'created_asc', label: 'Oldest Added', direction: 'asc' },
];

const INACTIVE_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Any', value: '' },
  { label: '7d+', value: '7' },
  { label: '30d+', value: '30' },
  { label: '90d+', value: '90' },
  { label: '180d+', value: '180' },
];

const BASE_SOURCE_CHANNELS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'manual', label: 'Manual Entry' },
  { value: 'csv_import', label: 'CSV Import' },
  { value: 'meta_ctwa', label: 'Meta CTWA' },
  { value: 'meta_ads', label: 'Meta Ads' },
  { value: 'google_ads', label: 'Google Ads' },
  { value: 'web_widget', label: 'Web Chat' },
  { value: 'web', label: 'Website' },
  { value: 'instagram', label: 'Instagram DM' },
];

const REAL_ESTATE_SOURCE_CHANNELS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '99acres', label: '99acres' },
  { value: 'magicbricks', label: 'MagicBricks' },
  { value: 'housing', label: 'Housing.com' },
];

const FILTER_INPUT_CLASS =
  'w-full min-h-[34px] px-2.5 py-1.5 text-base lg:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors';

const subscribeUserRole = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('tharo:role_verified', callback);
  window.addEventListener('tharo:auth_changed', callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener('tharo:role_verified', callback);
    window.removeEventListener('tharo:auth_changed', callback);
    window.removeEventListener('storage', callback);
  };
};

function subscribeKpiWidgetsPref(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(KPI_WIDGETS_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(KPI_WIDGETS_STORAGE_EVENT, callback);
  };
}

function getKpiWidgetsSnapshot(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(KPI_WIDGETS_STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage access restrictions
  }
  return true;
}

function extractTags(rawTags?: Customer['tags']): string[] {
  if (!Array.isArray(rawTags)) return [];
  return rawTags
    .map((raw) => {
      if (typeof raw === 'string') return raw;
      if (typeof raw === 'object' && raw !== null && 'name' in raw) {
        return String((raw as { name?: unknown }).name || '');
      }
      return String(raw || '');
    })
    .filter(Boolean);
}

function getErrorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function formatInrAmount(amount: number): string {
  return `₹${Math.max(0, amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  tenant,
  onLaunchCampaign,
  onOpenChat,
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);

  const userRole = useSyncExternalStore(
    subscribeUserRole,
    () => getStoredUserRole(),
    () => null
  );
  const isAdmin = Boolean(userRole && ADMIN_ROLES.includes(userRole));
  const canWrite = Boolean(userRole && WRITE_ROLES.includes(userRole));
  const [canExportCsv, setCanExportCsv] = useState<boolean>(false);

  const showKpiWidgets = useSyncExternalStore(
    subscribeKpiWidgetsPref,
    getKpiWidgetsSnapshot,
    () => true
  );

  const toggleKpiWidgets = () => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(KPI_WIDGETS_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(KPI_WIDGETS_STORAGE_EVENT));
    } catch {
      // Ignore storage access restrictions
    }
  };

  // Filter & Sort State
  const [availableTags, setAvailableTags] = useState<TenantTagSummary[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMatch, setTagMatch] = useState<'any' | 'all'>('any');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [dateFilter, setDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedLeadStage, setSelectedLeadStage] = useState<string>('all');
  const [selectedSourceChannel, setSelectedSourceChannel] = useState<string>('all');
  const [sessionWindow, setSessionWindow] = useState<'all' | 'active' | 'expired'>('all');
  const [slaBreachedOnly, setSlaBreachedOnly] = useState<boolean>(false);
  const [kpiTaggedOnly, setKpiTaggedOnly] = useState<boolean>(false);
  const [optOutMode, setOptOutMode] = useState<'active_only' | 'all' | 'opted_out'>('all');
  const [inactiveDays, setInactiveDays] = useState<string>('');
  const [selectedOwner, setSelectedOwner] = useState<string>('all');
  const [teamAgents, setTeamAgents] = useState<TeamAgentOption[]>([]);
  const [customAttributes, setCustomAttributes] = useState<CustomAttributeDefinition[]>([]);
  const [smartSegment, setSmartSegment] = useState<SmartSegmentRuleSet>({
    logic: 'AND',
    conditions: [],
  });

  const leadAssignmentEnabled = Boolean(tenant?.settings?.leadAssignmentEnabled);

  // Left Filter Disclosure Sections (#1 Labels & Sort open by default; secondary collapsed)
  const [isLabelsSectionOpen, setIsLabelsSectionOpen] = useState<boolean>(true);
  const [showAllLabels, setShowAllLabels] = useState<boolean>(false);
  const [isSortSectionOpen, setIsSortSectionOpen] = useState<boolean>(true);
  const [isDateSectionOpen, setIsDateSectionOpen] = useState<boolean>(false);
  const [isSubscriptionSectionOpen, setIsSubscriptionSectionOpen] = useState<boolean>(false);
  const [isStatusSectionOpen, setIsStatusSectionOpen] = useState<boolean>(false);
  const [isLeadStageSectionOpen, setIsLeadStageSectionOpen] = useState<boolean>(false);
  const [isSourceChannelSectionOpen, setIsSourceChannelSectionOpen] = useState<boolean>(false);
  const [isInactiveSectionOpen, setIsInactiveSectionOpen] = useState<boolean>(false);
  const [isSlaSectionOpen, setIsSlaSectionOpen] = useState<boolean>(false);
  const [isOwnerSectionOpen, setIsOwnerSectionOpen] = useState<boolean>(false);
  const [isSegmentSectionOpen, setIsSegmentSectionOpen] = useState<boolean>(false);

  // Search, View & Pagination State
  const [viewMode, setViewMode] = useState<ContactViewMode>('table');
  const [savedGridPageSize, setSavedGridPageSize] = useState<number>(12);
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [persistedStages, setPersistedStages] = useState<string[]>([]);

  // Directory Data & Summary State
  const [contacts, setContacts] = useState<Customer[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [estimatedCost, setEstimatedCost] = useState<string>('₹0.00');
  const [summary, setSummary] = useState<ContactsSummary>({
    total: 0,
    optedOut: 0,
    tagged: 0,
    unlabeled: 0,
    awaiting: 0,
    slaBreached: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkAddTagInput, setBulkAddTagInput] = useState<string>('');
  const [bulkRemoveTagInput, setBulkRemoveTagInput] = useState<string>('');
  const [isBulkWorking, setIsBulkWorking] = useState<boolean>(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<WorkflowSummary[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');
  const [bulkMoreBtnEl, setBulkMoreBtnEl] = useState<HTMLButtonElement | null>(null);
  const [isBulkMoreOpen, setIsBulkMoreOpen] = useState<boolean>(false);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState<boolean>(false);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState<boolean>(false);

  // Unified Right Split Inspector State
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>(null);
  const [inspectedContact, setInspectedContact] = useState<Customer | null>(null);

  // Dispatch Template Inspector
  const [selectedTemplateCustomer, setSelectedTemplateCustomer] = useState<Customer | null>(null);
  const [approvedTemplates, setApprovedTemplates] = useState<MetaTemplate[]>([]);
  const [gridDeleteTarget, setGridDeleteTarget] = useState<{
    contact: Customer;
    anchorEl: HTMLButtonElement;
  } | null>(null);
  const [isDeletingGridContact, setIsDeletingGridContact] = useState<boolean>(false);

  const contactsCanvasRef = useRef<HTMLDivElement>(null);
  const fetchSeqRef = useRef(0);
  const [highlightedContactId, triggerContactPulse] = useSalonAtlasReturnPulse();

  const isRightInspectorOpen =
    inspectorMode !== null || Boolean(selectedTemplateCustomer);

  const filterController = useSalonFilterController(
    'tharo_contacts_filter_rail',
    false,
    isRightInspectorOpen,
    'contacts-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    workspaceId: 'contacts-workspace',
    containerRef: contactsCanvasRef,
    viewMode: viewMode === 'table' ? 'table' : viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    extraTopOffset: selectedIds.size > 0 ? 56 : 0,
    tableRowHeight: 70,
    gridCardHeight: 204,
    mobileCardHeight: 128,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / Math.max(1, dynamicPageSize)));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const selectedContactId =
    inspectedContact?._id &&
    (inspectorMode === 'detail' || inspectorMode === 'edit')
      ? inspectedContact._id
      : selectedTemplateCustomer?._id || null;

  useSalonScrollSelectedIntoView(
    contactsCanvasRef,
    selectedContactId,
    viewMode === 'grid'
  );

  const openAtlasView = useCallback(() => {
    if (viewMode === 'grid') {
      setSavedGridPageSize(Math.max(1, dynamicPageSize));
    }
    setViewMode('atlas');
  }, [viewMode, dynamicPageSize]);

  useSalonGridZoomGesture({
    containerRef: contactsCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: openAtlasView,
    onZoomIn: () => setViewMode('grid'),
  });

  const activeDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(dateFilter),
    [dateFilter]
  );

  const effectiveDynamicRules = useMemo<SmartSegmentRuleSet | undefined>(() => {
    const baseConditions = smartSegment.conditions.filter((c) => c.field.trim() !== '');
    if (!kpiTaggedOnly && baseConditions.length === 0) return undefined;
    if (!kpiTaggedOnly) {
      return { logic: smartSegment.logic, conditions: baseConditions };
    }
    const tagExistsRule = { field: 'tags', operator: 'exists' as const, value: 'true' };
    if (baseConditions.length === 0) {
      return { logic: 'AND', conditions: [tagExistsRule] };
    }
    return {
      logic: 'AND',
      conditions: [tagExistsRule, ...baseConditions],
    };
  }, [smartSegment, kpiTaggedOnly]);

  const availableLeadStages = useMemo(() => {
    const seen = new Set(LEAD_STAGE_OPTIONS.map((o) => o.value));
    const extras: Array<{ value: string; label: string }> = [];
    const registerStage = (stage?: string | null) => {
      if (stage && stage !== 'all' && !seen.has(stage)) {
        seen.add(stage);
        extras.push({ value: stage, label: formatLeadStageLabel(stage) });
      }
    };
    registerStage(selectedLeadStage);
    for (const stage of persistedStages) {
      registerStage(stage);
    }
    for (const c of contacts) {
      registerStage(c.leadStage);
    }
    return [...LEAD_STAGE_OPTIONS, ...extras];
  }, [contacts, persistedStages, selectedLeadStage]);

  const availableSourceChannels = useMemo(() => {
    const isRealEstate =
      activeVertical === 'developer_os' ||
      activeVertical === 'broker_os' ||
      tenant?.vertical === 'real_estate';
    const base = isRealEstate
      ? [...BASE_SOURCE_CHANNELS, ...REAL_ESTATE_SOURCE_CHANNELS]
      : [...BASE_SOURCE_CHANNELS];
    const seen = new Set(base.map((o) => o.value));
    for (const c of contacts) {
      if (c.sourceChannel && !seen.has(c.sourceChannel)) {
        seen.add(c.sourceChannel);
        base.push({
          value: c.sourceChannel,
          label: formatSourceChannelLabel(c.sourceChannel),
        });
      }
    }
    return base;
  }, [activeVertical, tenant?.vertical, contacts]);

  const showNotice = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
      setNotice({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        message,
        tone,
      });
    },
    []
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    apiClient<{ user?: { canExportCsv?: boolean } }>('/api/agents/me')
      .then((res) => {
        if (!cancelled) setCanExportCsv(Boolean(res?.user?.canExportCsv));
      })
      .catch(() => {
        if (!cancelled) setCanExportCsv(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tenant]);

  const fetchSummary = useCallback(async () => {
    if (!tenant) return;
    try {
      const res = await apiClient<{ summary?: Partial<ContactsSummary> }>(
        `/api/customers/summary?tenantId=${tenant.id}`
      );
      if (res?.summary) {
        setSummary({
          total: Number(res.summary.total || 0),
          optedOut: Number(res.summary.optedOut || 0),
          tagged: Number(res.summary.tagged || 0),
          unlabeled: Number(res.summary.unlabeled || 0),
          awaiting: Number(res.summary.awaiting || 0),
          slaBreached: Number(res.summary.slaBreached || 0),
        });
      }
    } catch {
      // Keep last known telemetry on transient errors
    }
  }, [tenant]);

  const fetchTags = useCallback(async () => {
    if (!tenant) return;
    try {
      const res = await apiClient<TagsListResponse>(`/api/customers/tags?tenantId=${tenant.id}`);
      const raw = res?.tags || [];
      setAvailableTags(
        raw.map((t) =>
          typeof t === 'string'
            ? { name: t }
            : { name: t.name || String(t), count: t.count }
        )
      );
    } catch {
      setAvailableTags([]);
    }
  }, [tenant]);

  const fetchCustomAttributes = useCallback(async () => {
    if (!tenant?.id) return;
    try {
      const res = await apiClient<{ attributes?: CustomAttributeDefinition[] }>(
        `/api/customers/attributes?tenantId=${tenant.id}`
      );
      setCustomAttributes(Array.isArray(res?.attributes) ? res.attributes : []);
    } catch {
      setCustomAttributes([]);
    }
  }, [tenant]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchCustomAttributes();
    }, 0);
    return () => window.clearTimeout(id);
  }, [fetchCustomAttributes]);

  const inFlightContactsKeyRef = useRef<string | null>(null);
  const fetchContactsRef = useRef<() => Promise<void>>(async () => {});

  const fetchContacts = useCallback(async (force = false) => {
    if (!tenant) return;
    const parsedInactiveDays =
      inactiveDays.trim() && Number(inactiveDays) > 0
        ? parseInt(inactiveDays, 10)
        : undefined;
    const isAtlas = viewMode === 'atlas';
    const queryPage = isAtlas ? 1 : safePage;
    const queryLimit = isAtlas ? 250 : dynamicPageSize;
    const queryBody = {
      tenantId: tenant.id,
      tags: selectedTags,
      tagMatch,
      statuses: selectedStatus === 'all' ? undefined : [selectedStatus],
      stages: selectedLeadStage === 'all' ? undefined : [selectedLeadStage],
      sourceChannel: selectedSourceChannel === 'all' ? undefined : selectedSourceChannel,
      sessionWindow: sessionWindow === 'all' ? undefined : sessionWindow,
      slaBreachedOnly,
      optOutMode,
      ...(leadAssignmentEnabled && selectedOwner !== 'all'
        ? { assignedTo: selectedOwner }
        : {}),
      inactiveDays: parsedInactiveDays,
      dateFrom: activeDateWindow?.startIso,
      dateTo: activeDateWindow?.endIso,
      search: debouncedSearch || undefined,
      ...(effectiveDynamicRules ? { dynamicRules: effectiveDynamicRules } : {}),
      sort: sortBy,
      page: queryPage,
      limit: queryLimit,
    };
    const queryKey = JSON.stringify(queryBody);
    if (!force && inFlightContactsKeyRef.current === queryKey) {
      return;
    }
    inFlightContactsKeyRef.current = queryKey;
    const seq = ++fetchSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient<ContactsQueryResponse>('/api/customers/contacts-query', {
        method: 'POST',
        body: queryKey,
      });

      if (seq !== fetchSeqRef.current) return;

      const list = Array.isArray(res?.customers) ? res.customers : [];
      const nextTotal = res?.totalCount || 0;
      const nextTotalPages = Math.max(
        1,
        Math.ceil(nextTotal / Math.max(1, dynamicPageSize))
      );

      if (!isAtlas && nextTotal > 0 && safePage > nextTotalPages) {
        setPage(nextTotalPages);
      }

      const rawCost =
        typeof res?.estimatedCostINR === 'number'
          ? res.estimatedCostINR
          : nextTotal * 0.85;

      setContacts(list);
      setPersistedStages((prev) => {
        const nextSet = new Set(prev);
        let changed = false;
        for (const c of list) {
          if (c.leadStage && !nextSet.has(c.leadStage)) {
            nextSet.add(c.leadStage);
            changed = true;
          }
        }
        return changed ? Array.from(nextSet) : prev;
      });
      setTotalCount(nextTotal);
      setEstimatedCost(formatInrAmount(rawCost));
      setInspectedContact((prev) =>
        prev ? list.find((c) => c._id === prev._id) || prev : null
      );
    } catch (err: unknown) {
      if (seq !== fetchSeqRef.current) return;
      const msg = getErrorText(err, 'Could not load contacts');
      setLoadError(msg);
      showNotice(msg, 'error');
    } finally {
      if (inFlightContactsKeyRef.current === queryKey) {
        inFlightContactsKeyRef.current = null;
      }
      if (seq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    tenant,
    selectedTags,
    tagMatch,
    selectedStatus,
    selectedLeadStage,
    selectedSourceChannel,
    sessionWindow,
    slaBreachedOnly,
    optOutMode,
    leadAssignmentEnabled,
    selectedOwner,
    inactiveDays,
    activeDateWindow,
    debouncedSearch,
    effectiveDynamicRules,
    sortBy,
    viewMode,
    safePage,
    dynamicPageSize,
    showNotice,
  ]);

  useEffect(() => {
    fetchContactsRef.current = () => fetchContacts(true);
  }, [fetchContacts]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchContacts();
    }, 0);
    return () => window.clearTimeout(id);
  }, [fetchContacts]);

  const tenantId = tenant?.id;
  const tenantSlug = tenant?.slug;

  useEffect(() => {
    if (!tenantId || !tenantSlug) return;
    let cancelled = false;
    const initTimer = window.setTimeout(() => {
      if (cancelled) return;
      void fetchTags();
      void fetchSummary();
      apiClient<TemplatesListResponse>(`/api/tenants/${tenantSlug}/templates?status=APPROVED`)
        .then((res) => {
          if (!cancelled) setApprovedTemplates(res?.templates || []);
        })
        .catch(() => {
          if (!cancelled) setApprovedTemplates([]);
        });
    }, 0);

    const handleMetadataSync = () => {
      void fetchTags();
      void fetchSummary();
      void fetchContactsRef.current();
    };
    window.addEventListener('tharo:metadata_updated', handleMetadataSync);
    window.addEventListener('tharo:vertical_changed', handleMetadataSync);
    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      window.removeEventListener('tharo:metadata_updated', handleMetadataSync);
      window.removeEventListener('tharo:vertical_changed', handleMetadataSync);
    };
  }, [tenantId, tenantSlug, fetchTags, fetchSummary]);

  useEffect(() => {
    if (!tenant) return;
    apiClient<WorkflowsListResponse>('/api/workflows')
      .then((res) => {
        const list = Array.isArray(res?.workflows) ? res.workflows : [];
        setAvailableWorkflows(list);
        if (list.length > 0) {
          setSelectedWorkflowId((prev) => prev || list[0]._id);
        }
      })
      .catch(() => setAvailableWorkflows([]));
  }, [tenant]);

  useEffect(() => {
    if (!tenant || !leadAssignmentEnabled) {
      const clearId = window.setTimeout(() => setTeamAgents([]), 0);
      return () => window.clearTimeout(clearId);
    }
    apiClient<{ agents?: TeamAgentOption[] }>('/api/agents')
      .then((res) => setTeamAgents(res?.agents || []))
      .catch(() => setTeamAgents([]));
  }, [tenant, leadAssignmentEnabled]);

  const activeSidebarFilterCount =
    (selectedTags.length > 0 ? 1 : 0) +
    (sortBy !== 'recent' ? 1 : 0) +
    (dateFilter.mode !== 'all' ? 1 : 0) +
    (optOutMode !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (selectedLeadStage !== 'all' ? 1 : 0) +
    (selectedSourceChannel !== 'all' ? 1 : 0) +
    (inactiveDays.trim() !== '' ? 1 : 0) +
    (slaBreachedOnly ? 1 : 0) +
    (leadAssignmentEnabled && selectedOwner !== 'all' ? 1 : 0) +
    (smartSegment.conditions.length > 0 || kpiTaggedOnly ? 1 : 0) +
    (sessionWindow !== 'all' ? 1 : 0);

  const hasAnyActiveFilter =
    activeSidebarFilterCount > 0 ||
    sessionWindow !== 'all' ||
    searchInput.trim() !== '';

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setBulkAddTagInput('');
    setBulkRemoveTagInput('');
  }, []);

  const resetFilters = () => {
    setSelectedTags([]);
    setTagMatch('any');
    setSortBy('recent');
    setDateFilter(createDefaultSalonDateFilterState());
    setSelectedStatus('all');
    setSelectedLeadStage('all');
    setSelectedSourceChannel('all');
    setSessionWindow('all');
    setSlaBreachedOnly(false);
    setKpiTaggedOnly(false);
    setOptOutMode('all');
    setSelectedOwner('all');
    setInactiveDays('');
    setSmartSegment({ logic: 'AND', conditions: [] });
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
    clearSelection();
  };

  const selectedIdsArray = Array.from(selectedIds);

  const runBulkAssign = async (agentId: string | null) => {
    if (!tenant || selectedIdsArray.length === 0) return;
    setIsBulkWorking(true);
    try {
      const res = await apiClient<{ message?: string }>('/api/customers/bulk-assign', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerIds: selectedIdsArray,
          agentId,
        }),
      });
      setIsBulkAssignOpen(false);
      showNotice(res?.message || 'Contacts updated', 'success');
      await Promise.all([fetchContacts(), fetchSummary()]);
    } catch (err: unknown) {
      showNotice(getErrorText(err, 'Bulk assign failed'), 'error');
    } finally {
      setIsBulkWorking(false);
    }
  };

  const handleCloseFilterDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const toggleTagFilter = (tagName: string) => {
    setPage(1);
    setKpiTaggedOnly(false);
    setSelectedTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  const toggleRowSelection = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
    if (next.size === 0) {
      setBulkAddTagInput('');
      setBulkRemoveTagInput('');
    }
  };

  const allVisibleSelected =
    contacts.length > 0 && contacts.every((c) => selectedIds.has(c._id));

  const toggleSelectAllVisible = () => {
    const next = new Set(selectedIds);
    if (allVisibleSelected) {
      contacts.forEach((c) => next.delete(c._id));
    } else {
      contacts.forEach((c) => next.add(c._id));
    }
    setSelectedIds(next);
    if (next.size === 0) {
      setBulkAddTagInput('');
      setBulkRemoveTagInput('');
    }
  };

  const closeInspector = useCallback(() => {
    setInspectorMode(null);
  }, []);

  const handleInspectContact = (cust: Customer) => {
    setSelectedTemplateCustomer(null);
    if (inspectorMode === 'detail' && inspectedContact?._id === cust._id) {
      closeInspector();
      return;
    }
    setInspectedContact(cust);
    setInspectorMode('detail');
  };

  const handleOpenTemplateInspector = (cust: Customer) => {
    setInspectorMode(null);
    setSelectedTemplateCustomer(cust);
  };

  const handleConfirmGridDelete = async () => {
    if (!tenant || !gridDeleteTarget) return;
    const deletedId = gridDeleteTarget.contact._id;
    setIsDeletingGridContact(true);
    try {
      const res = await apiClient<{ message?: string }>(
        `/api/customers/${deletedId}?tenantId=${tenant.id}`,
        { method: 'DELETE' }
      );
      if (inspectedContact?._id === deletedId) {
        setInspectedContact(null);
        if (inspectorMode === 'detail' || inspectorMode === 'edit') {
          setInspectorMode(null);
        }
      }
      if (selectedTemplateCustomer?._id === deletedId) {
        setSelectedTemplateCustomer(null);
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deletedId);
        return next;
      });
      setGridDeleteTarget(null);
      showNotice(res?.message || 'Contact deleted', 'success');
      void fetchContacts();
      void fetchTags();
      void fetchSummary();
    } catch (err: unknown) {
      showNotice(getErrorText(err, 'Could not delete contact'), 'error');
    } finally {
      setIsDeletingGridContact(false);
    }
  };

  const openPanel = (mode: Exclude<InspectorMode, 'detail' | 'edit'>) => {
    setSelectedTemplateCustomer(null);
    if (inspectorMode === mode) {
      closeInspector();
      return;
    }
    setInspectorMode(mode);
  };

  const runBulkLabels = async (action: 'add' | 'remove', explicitTag?: string) => {
    if (!tenant || selectedIds.size === 0) return;
    const rawTags = explicitTag ?? (action === 'add' ? bulkAddTagInput : bulkRemoveTagInput);
    if (!rawTags.trim()) return;

    setIsBulkWorking(true);
    try {
      const res = await apiClient<{ message?: string }>(
        `/api/customers/bulk-tags?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant.id,
            customerIds: selectedIdsArray,
            action,
            tags: rawTags,
          }),
        }
      );
      if (!explicitTag) {
        if (action === 'add') setBulkAddTagInput('');
        else setBulkRemoveTagInput('');
      }
      setIsBulkMoreOpen(false);
      showNotice(res?.message || 'Labels updated', 'success');
      if (action === 'add') {
        emitWorkspaceAction('contacts_labeled', {
          count: selectedIds.size,
          tags: rawTags,
        });
      }
      await Promise.all([fetchContacts(), fetchTags(), fetchSummary()]);
    } catch (err: unknown) {
      showNotice(getErrorText(err, 'Bulk label operation failed'), 'error');
    } finally {
      setIsBulkWorking(false);
    }
  };

  const runBulkAction = async (
    action: 'set_status' | 'set_opt_out' | 'delete',
    extra?: { chatStatus?: string; optOut?: boolean }
  ) => {
    if (!tenant || selectedIds.size === 0) return;

    setIsBulkWorking(true);
    try {
      const res = await apiClient<{ message?: string }>(
        `/api/customers/bulk-action?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant.id,
            customerIds: selectedIdsArray,
            action,
            ...extra,
          }),
        }
      );
      if (action === 'delete') {
        if (inspectedContact && selectedIds.has(inspectedContact._id)) {
          setInspectedContact(null);
          if (inspectorMode === 'detail' || inspectorMode === 'edit') {
            setInspectorMode(null);
          }
        }
        if (selectedTemplateCustomer && selectedIds.has(selectedTemplateCustomer._id)) {
          setSelectedTemplateCustomer(null);
        }
        setSelectedIds(new Set());
      }
      setIsBulkMoreOpen(false);
      showNotice(res?.message || 'Contacts updated', 'success');
      await Promise.all([fetchContacts(), fetchTags(), fetchSummary()]);
    } catch (err: unknown) {
      showNotice(getErrorText(err, 'Bulk action failed'), 'error');
    } finally {
      setIsBulkWorking(false);
    }
  };

  const runBulkEnrollWorkflow = async () => {
    if (!tenant || selectedIds.size === 0 || !selectedWorkflowId) return;
    setIsBulkWorking(true);
    try {
      const res = await apiClient<{ message?: string; enrolledCount?: number }>(
        `/api/workflows/${selectedWorkflowId}/enroll`,
        {
          method: 'POST',
          body: JSON.stringify({ customerIds: selectedIdsArray }),
        }
      );
      const count = res?.enrolledCount || selectedIds.size;
      setIsBulkMoreOpen(false);
      showNotice(
        res?.message || `Enrolled ${count} contact(s) into workflow`,
        'success'
      );
      emitWorkspaceAction('contacts_enrolled_workflow', {
        workflowId: selectedWorkflowId,
        count,
      });
    } catch (err: unknown) {
      showNotice(
        getErrorText(err, 'Could not launch workflow on selection'),
        'error'
      );
    } finally {
      setIsBulkWorking(false);
    }
  };

  const handleExportCsv = async () => {
    if (!tenant) return;
    try {
      const params = new URLSearchParams();
      params.set('tenantId', tenant.id);
      if (selectedTags.length > 0) {
        params.set('tags', selectedTags.join(','));
        params.set('tagMatch', tagMatch);
      }
      if (sessionWindow !== 'all') params.set('sessionWindow', sessionWindow);
      if (slaBreachedOnly) params.set('slaBreachedOnly', 'true');
      if (inactiveDays.trim() && Number(inactiveDays) > 0) {
        params.set('inactiveDays', String(parseInt(inactiveDays, 10)));
      }
      if (optOutMode !== 'all') params.set('optOutMode', optOutMode);
      if (selectedStatus !== 'all') params.set('status', selectedStatus);
      if (selectedLeadStage !== 'all') params.set('leadStage', selectedLeadStage);
      if (selectedSourceChannel !== 'all') params.set('sourceChannel', selectedSourceChannel);
      if (leadAssignmentEnabled && selectedOwner !== 'all') {
        params.set('assignedTo', selectedOwner);
      }
      if (activeDateWindow) {
        params.set('dateFrom', activeDateWindow.startIso);
        params.set('dateTo', activeDateWindow.endIso);
      }
      if (effectiveDynamicRules) {
        params.set('dynamicRules', JSON.stringify(effectiveDynamicRules));
      }
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());

      const res = await apiClient<string | { csvContent?: string }>(
        `/api/customers/export/csv?${params.toString()}`
      );
      const csvText = typeof res === 'string' ? res : res?.csvContent || '';
      const blob = new Blob([csvText || 'Phone,Name,Email,Status,Labels,OptOut\n'], {
        type: 'text/csv',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `whatsapp_contacts_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      showNotice('Contacts CSV downloaded', 'success');
    } catch (err: unknown) {
      showNotice(getErrorText(err, 'Failed to export CSV'), 'error');
    }
  };

  const handleLaunchBroadcast = () => {
    const parsedInactiveDays =
      inactiveDays.trim() && Number(inactiveDays) > 0
        ? parseInt(inactiveDays, 10)
        : undefined;
    const isFilteredLaunch = selectedIds.size === 0;

    onLaunchCampaign({
      customerIds: selectedIds.size > 0 ? selectedIdsArray : undefined,
      tags: isFilteredLaunch && selectedTags.length > 0 ? selectedTags : undefined,
      tagMatch: isFilteredLaunch && selectedTags.length > 0 ? tagMatch : undefined,
      inactiveDays: isFilteredLaunch ? parsedInactiveDays : undefined,
      sessionWindow:
        isFilteredLaunch && sessionWindow !== 'all' ? sessionWindow : undefined,
      status:
        isFilteredLaunch && selectedStatus !== 'all' ? selectedStatus : undefined,
      optOutMode:
        isFilteredLaunch && optOutMode !== 'all' ? optOutMode : undefined,
      slaBreachedOnly: isFilteredLaunch && slaBreachedOnly ? true : undefined,
      assignedTo:
        isFilteredLaunch && leadAssignmentEnabled && selectedOwner !== 'all'
          ? selectedOwner
          : undefined,
      leadStage:
        isFilteredLaunch && selectedLeadStage !== 'all'
          ? selectedLeadStage
          : undefined,
      sourceChannel:
        isFilteredLaunch && selectedSourceChannel !== 'all'
          ? selectedSourceChannel
          : undefined,
      dateFrom: isFilteredLaunch ? activeDateWindow?.startIso : undefined,
      dateTo: isFilteredLaunch ? activeDateWindow?.endIso : undefined,
      search:
        isFilteredLaunch && debouncedSearch.trim()
          ? debouncedSearch.trim()
          : undefined,
      dynamicRules: isFilteredLaunch ? effectiveDynamicRules : undefined,
      count: selectedIds.size > 0 ? selectedIds.size : totalCount,
    });
  };

  const handleTagRenamed = (oldName: string, newName: string) => {
    setSelectedTags((prev) =>
      prev.includes(oldName)
        ? Array.from(new Set(prev.map((t) => (t === oldName ? newName : t))))
        : prev
    );
    setInspectedContact((prev) => {
      if (!prev) return prev;
      const tags = extractTags(prev.tags);
      if (!tags.includes(oldName)) return prev;
      return {
        ...prev,
        tags: Array.from(new Set(tags.map((t) => (t === oldName ? newName : t)))),
      };
    });
  };

  const handleTagDeleted = (deletedName: string) => {
    setSelectedTags((prev) => prev.filter((t) => t !== deletedName));
    setInspectedContact((prev) => {
      if (!prev) return prev;
      const tags = extractTags(prev.tags);
      if (!tags.includes(deletedName)) return prev;
      return {
        ...prev,
        tags: tags.filter((t) => t !== deletedName),
      };
    });
  };

  const atlasContactItems = useMemo<SalonAtlasItem[]>(
    () =>
      contacts.map((cust, index) => {
        const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
        const tags = extractTags(cust.tags);
        const domainGroup = cust.optOut
          ? 'Opted Out'
          : cust.slaBreached
          ? 'SLA Breached'
          : open24h
          ? '24h Active'
          : 'Template Only';
        const statusBadgeClass = cust.optOut
          ? getOptOutBentoClass()
          : cust.slaBreached
          ? getSlaBreachedBentoClass()
          : open24h
          ? getWindowBentoClass(true)
          : getWindowBentoClass(false);
        const isSelected =
          (inspectedContact?._id === cust._id &&
            (inspectorMode === 'detail' || inspectorMode === 'edit')) ||
          selectedTemplateCustomer?._id === cust._id;

        return {
          id: cust._id,
          index,
          title: cust.name || 'Unnamed Contact',
          subtitle:
            (cust.phone ? formatSalonPhone(cust.phone, '') || cust.phone : '') ||
            (cust.whatsappUsername ? `@${cust.whatsappUsername}` : cust.bsuid || '—'),
          metric: formatChatStatusLabel(cust.chatStatus),
          statusLabel: domainGroup,
          statusBadgeClass,
          secondaryBadge: tags[0] || formatLeadStageLabel(cust.leadStage),
          secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
          statusTone: cust.optOut
            ? 'rose'
            : cust.slaBreached
            ? 'amber'
            : open24h
            ? 'teal'
            : 'neutral',
          domainGroup,
          dateValue: cust.lastInteraction || cust.lastMessageReceivedAt,
          isSelected,
        };
      }),
    [contacts, inspectedContact?._id, inspectorMode, selectedTemplateCustomer?._id]
  );

  const inspectorPanelKey = (() => {
    if (inspectorMode === 'detail' && inspectedContact) {
      return `detail-${inspectedContact._id}`;
    }
    if (inspectorMode === 'edit' && inspectedContact) {
      return `edit-${inspectedContact._id}`;
    }
    if (inspectorMode === 'add') return 'add-contact';
    if (inspectorMode === 'import') return 'import-csv';
    if (inspectorMode === 'labels') return 'manage-labels';
    if (inspectorMode === 'attributes') return 'manage-attributes';
    if (inspectorMode === 'duplicates') return 'merge-duplicates';
    return null;
  })();

  const inspectorAriaLabel = (() => {
    switch (inspectorMode) {
      case 'detail':
        return 'Contact Details';
      case 'edit':
        return 'Edit Contact';
      case 'add':
        return 'Add Contact';
      case 'import':
        return 'Import CSV';
      case 'labels':
        return 'Manage Labels';
      case 'attributes':
        return 'Custom Attributes';
      case 'duplicates':
        return 'Merge Duplicates';
      default:
        return 'Contact Inspector';
    }
  })();

  const renderInspectorContent = () => {
    if (inspectorMode === 'detail' && inspectedContact) {
      return (
        <ContactDetailDrawerBody
          key={`detail-${inspectedContact._id}`}
          contact={inspectedContact}
          tenant={tenant}
          teamAgents={teamAgents}
          canExportDossier={isAdmin || canExportCsv}
          onClose={closeInspector}
          onOpenChat={onOpenChat}
          onOpenTemplate={(cust) => handleOpenTemplateInspector(cust)}
          onContactUpdated={(updated, message) => {
            setInspectedContact(updated);
            setContacts((prev) =>
              prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c))
            );
            showNotice(message, 'success');
            void fetchContacts();
            void fetchSummary();
          }}
          onNotice={showNotice}
          onError={(msg) => showNotice(msg, 'error')}
        />
      );
    }

    if (inspectorMode === 'edit' && inspectedContact) {
      return (
        <ContactEditDrawerBody
          key={`edit-${inspectedContact._id}`}
          contact={inspectedContact}
          tenant={tenant}
          availableTags={availableTags}
          teamAgents={teamAgents}
          leadAssignmentEnabled={leadAssignmentEnabled}
          onBack={() => setInspectorMode('detail')}
          onClose={closeInspector}
          onSaved={(updated, message) => {
            setInspectedContact(updated);
            setContacts((prev) =>
              prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c))
            );
            setInspectorMode('detail');
            showNotice(message, 'success');
            void fetchContacts();
            void fetchTags();
            void fetchSummary();
          }}
        />
      );
    }

    if (inspectorMode === 'add') {
      return (
        <AddContactDrawerBody
          tenant={tenant}
          availableTags={availableTags}
          onClose={closeInspector}
          onSuccess={(msg) => {
            showNotice(msg, 'success');
            void fetchContacts();
            void fetchTags();
            void fetchSummary();
            emitWorkspaceAction('contacts_imported');
          }}
        />
      );
    }

    if (inspectorMode === 'import') {
      return (
        <ImportCsvDrawerBody
          tenant={tenant}
          onClose={closeInspector}
          onSuccess={(msg) => {
            showNotice(msg, 'success');
            void fetchContacts();
            void fetchTags();
            void fetchSummary();
            emitWorkspaceAction('contacts_imported');
          }}
        />
      );
    }

    if (inspectorMode === 'labels') {
      return (
        <ManageLabelsDrawerBody
          tenant={tenant}
          tags={availableTags}
          onClose={closeInspector}
          onRefresh={() => {
            void fetchTags();
            void fetchSummary();
            void fetchContacts();
          }}
          onTagRenamed={handleTagRenamed}
          onTagDeleted={handleTagDeleted}
          onNotice={showNotice}
        />
      );
    }

    if (inspectorMode === 'attributes') {
      return (
        <ManageAttributesDrawerBody
          tenant={tenant}
          onClose={closeInspector}
          onRefresh={() => {
            void fetchCustomAttributes();
            void fetchContacts();
          }}
          onNotice={showNotice}
        />
      );
    }

    if (inspectorMode === 'duplicates') {
      return (
        <MergeDuplicatesDrawerBody
          tenant={tenant}
          onClose={closeInspector}
          onMerged={() => {
            void fetchContacts();
            void fetchTags();
            void fetchSummary();
          }}
          onNotice={showNotice}
        />
      );
    }

    return null;
  };

  const subscriptionSummary =
    optOutMode === 'active_only'
      ? 'Subscribed'
      : optOutMode === 'opted_out'
      ? 'Opted Out'
      : undefined;

  const statusSummary =
    selectedStatus !== 'all' ? formatChatStatusLabel(selectedStatus) : undefined;

  const leadStageSummary =
    selectedLeadStage !== 'all' ? formatLeadStageLabel(selectedLeadStage) : undefined;

  const sourceChannelSummary =
    selectedSourceChannel !== 'all'
      ? formatSourceChannelLabel(selectedSourceChannel)
      : undefined;

  const sortDirectionForSection = SORT_OPTIONS.find((opt) => opt.value === sortBy)?.direction ?? null;

  const activeReachableCount = Math.max(0, summary.total - summary.optedOut);
  const taggedPct =
    summary.total > 0 ? Math.round((summary.tagged / summary.total) * 100) : 0;
  const optedOutPct =
    summary.total > 0 ? Math.round((summary.optedOut / summary.total) * 100) : 0;

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="contacts-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden scrollbar-none salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
      >
        <SalonNoticeToast notice={notice} onDismiss={dismissNotice} />

        {/* Classic Non-Sticky Top Action Header */}
        <header className="px-3 sm:px-6 py-2.5 bg-transparent flex flex-row items-start sm:items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0 flex-1 py-0.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {verticalProfile.contactNoun} Directory
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              Segment WhatsApp contacts, manage labels, inspect 24h windows, and launch targeted broadcasts
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={toggleKpiWidgets}
              aria-pressed={showKpiWidgets}
              data-tahoe-tooltip={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
              aria-label={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                showKpiWidgets
                  ? 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  : 'salon-tahoe-control-pill ring-1 ring-slate-900/12 dark:ring-white/20 text-slate-900 dark:text-white'
              }`}
            >
              <LayoutGrid
                className={`w-3.5 h-3.5 shrink-0 ${
                  showKpiWidgets
                    ? 'text-slate-600 dark:text-zinc-300'
                    : 'text-teal-600 dark:text-teal-400'
                }`}
              />
              <span className="hidden sm:inline whitespace-nowrap">
                {showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
              </span>
              {showKpiWidgets ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace Wrapper */}
        <div className="px-3 sm:px-5 pt-2 sm:pt-2.5 pb-24 lg:pb-4 lg:overflow-hidden flex-1 min-h-0 flex flex-col">
          {/* Collapsible 4-Card KPI Strip */}
          <SalonKpiStrip visible={showKpiWidgets} columns={4}>
            <SalonKpiCard
              label="Total Contacts"
              value={summary.total.toLocaleString('en-IN')}
              tone="blue"
              badge={`${activeReachableCount.toLocaleString('en-IN')} reachable`}
              subtext={`${summary.tagged.toLocaleString('en-IN')} tagged · ${summary.unlabeled.toLocaleString('en-IN')} unlabeled`}
              tooltip={`Total contacts: ${summary.total.toLocaleString('en-IN')} · Reachable: ${activeReachableCount.toLocaleString('en-IN')} · Opted out: ${summary.optedOut.toLocaleString('en-IN')}`}
              bottomVisual={
                summary.total > 0 ? (
                  <MicroProportionalTrack
                    segments={[
                      {
                        pct: Math.round((summary.tagged / summary.total) * 100),
                        tone: 'teal',
                        label: 'Tagged',
                      },
                      {
                        pct: Math.round((summary.unlabeled / summary.total) * 100),
                        tone: 'sky',
                        label: 'Unlabeled',
                      },
                      {
                        pct: Math.round((summary.optedOut / summary.total) * 100),
                        tone: 'coral',
                        label: 'Opted Out',
                      },
                    ]}
                  />
                ) : undefined
              }
              onClick={() => {
                setKpiTaggedOnly(false);
                setSlaBreachedOnly(false);
                setOptOutMode('all');
                setSelectedStatus('all');
                setSelectedTags([]);
                setPage(1);
              }}
              isActive={false}
            />

            <SalonKpiCard
              label="Tagged / Segmented"
              value={summary.tagged.toLocaleString('en-IN')}
              tone="teal"
              badge={`${summary.unlabeled.toLocaleString('en-IN')} unlabeled`}
              subtext={`${taggedPct}% segmented · Tap to filter`}
              tooltip={`Tagged contacts: ${summary.tagged.toLocaleString('en-IN')} · Unlabeled active contacts: ${summary.unlabeled.toLocaleString('en-IN')}`}
              microVisual={<MicroGradientRing pct={taggedPct} tone="teal" />}
              onClick={() => {
                setPage(1);
                if (kpiTaggedOnly) {
                  setKpiTaggedOnly(false);
                  setOptOutMode('all');
                } else {
                  setKpiTaggedOnly(true);
                  setOptOutMode('active_only');
                  setSlaBreachedOnly(false);
                  setSelectedStatus('all');
                  setSelectedTags([]);
                }
              }}
              isActive={kpiTaggedOnly}
            />

            <SalonKpiCard
              label="Awaiting & SLA"
              value={summary.awaiting.toLocaleString('en-IN')}
              tone={summary.slaBreached > 0 ? 'coral' : 'amber'}
              badge={`${summary.slaBreached.toLocaleString('en-IN')} SLA breached`}
              subtext={
                summary.slaBreached > 0
                  ? `${summary.slaBreached.toLocaleString('en-IN')} overdue · Tap to triage`
                  : 'Awaiting customer or agent reply'
              }
              tooltip={`Awaiting reply or SLA breached: ${summary.awaiting.toLocaleString('en-IN')} · SLA breached: ${summary.slaBreached.toLocaleString('en-IN')}`}
              microVisual={
                <MicroCapsuleBars
                  tone={summary.slaBreached > 0 ? 'coral' : 'amber'}
                  labels={['Awaiting', 'SLA Breached', 'Reachable']}
                  values={[
                    Math.max(1, summary.awaiting),
                    Math.max(0, summary.slaBreached),
                    Math.max(1, activeReachableCount),
                  ]}
                />
              }
              onClick={() => {
                setPage(1);
                setKpiTaggedOnly(false);
                if (summary.slaBreached > 0) {
                  const next = !slaBreachedOnly;
                  setSlaBreachedOnly(next);
                  setSelectedStatus('all');
                  setOptOutMode(next ? 'active_only' : 'all');
                } else {
                  const next = selectedStatus !== 'awaiting_reply';
                  setSlaBreachedOnly(false);
                  setSelectedStatus(next ? 'awaiting_reply' : 'all');
                  setOptOutMode(next ? 'active_only' : 'all');
                }
              }}
              isActive={slaBreachedOnly || selectedStatus === 'awaiting_reply'}
            />

            <SalonKpiCard
              label="Opted Out"
              value={summary.optedOut.toLocaleString('en-IN')}
              tone={summary.optedOut > 0 ? 'coral' : 'neutral'}
              badge={`${optedOutPct}% DND`}
              subtext="STOP / Do-Not-Disturb contacts"
              tooltip={`Opted out contacts: ${summary.optedOut.toLocaleString('en-IN')} (${optedOutPct}% of directory)`}
              microVisual={
                <MicroStepDots
                  filled={
                    summary.total > 0
                      ? Math.min(
                          5,
                          Math.max(
                            summary.optedOut > 0 ? 1 : 0,
                            Math.round((summary.optedOut / summary.total) * 5)
                          )
                        )
                      : 0
                  }
                  total={5}
                  tone={summary.optedOut > 0 ? 'coral' : 'neutral'}
                />
              }
              onClick={() => {
                setPage(1);
                setKpiTaggedOnly(false);
                setSlaBreachedOnly(false);
                setSelectedStatus('all');
                setOptOutMode((prev) => (prev === 'opted_out' ? 'all' : 'opted_out'));
              }}
              isActive={optOutMode === 'opted_out'}
            />
          </SalonKpiStrip>

          {/* Tri-Pane Split Workspace */}
          <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
            {/* 1. Adaptive Left Filter Drawer */}
            <SalonAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              ariaLabel="Audience Filters"
            >
              <div className="flex flex-col h-full min-h-0 overflow-hidden">
                {/* Drawer Header */}
                <div className="p-3 pb-2 shrink-0">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <h2 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                      Filters
                    </h2>
                    <div className="flex items-center gap-1 shrink-0">
                      {hasAnyActiveFilter && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                      {filterController.mode !== 'overlay' && (
                        <button
                          type="button"
                          onClick={handleCloseFilterDrawer}
                          aria-label="Close Filters Sidebar"
                          data-tahoe-tooltip="Close Filters"
                          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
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
                </div>

                {/* Scrollable Disclosure Sections */}
                <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                  {/* Atlas Grouping Pills (visible when Atlas Zoom View is active) */}
                  <SalonAtlasFilterSection
                    layoutId="contacts-atlas"
                    domainLabel="Segment"
                    hasDateValues
                    isVisible={viewMode === 'atlas'}
                  />

                  {/* #1 Labels (Open by default) */}
                  <SalonFilterDisclosureSection
                    title="Labels"
                    isOpen={isLabelsSectionOpen}
                    onToggle={() => setIsLabelsSectionOpen((prev) => !prev)}
                    summary={
                      !isLabelsSectionOpen && selectedTags.length > 0
                        ? selectedTags.length === 1
                          ? selectedTags[0]
                          : `${selectedTags.length} selected`
                        : undefined
                    }
                    headerAction={
                      selectedTags.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPage(1);
                            setTagMatch((m) => (m === 'any' ? 'all' : 'any'));
                          }}
                          data-tahoe-tooltip={
                            tagMatch === 'any'
                              ? 'Matching any selected label'
                              : 'Matching all selected labels'
                          }
                          className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold bg-white/80 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/12 text-teal-700 dark:text-teal-300 cursor-pointer"
                        >
                          {tagMatch === 'any' ? 'Any' : 'All'}
                        </button>
                      ) : undefined
                    }
                  >
                    {availableTags.length === 0 ? (
                      <p className="px-2.5 py-1.5 text-xs text-slate-400 dark:text-zinc-500">
                        No labels yet
                      </p>
                    ) : (
                      <div className="space-y-0.5">
                        {(showAllLabels ? availableTags : availableTags.slice(0, 6)).map((tag) => {
                          const active = selectedTags.includes(tag.name);
                          return (
                            <button
                              key={tag.name}
                              type="button"
                              onClick={() => toggleTagFilter(tag.name)}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {active && <Check className="w-3 h-3 shrink-0" />}
                                <span className="truncate">{tag.name}</span>
                              </span>
                              {tag.count !== undefined && (
                                <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                                  {tag.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        {availableTags.length > 6 && (
                          <button
                            type="button"
                            onClick={() => setShowAllLabels((prev) => !prev)}
                            className="w-full px-2.5 py-1 text-left text-[11.5px] font-semibold text-[#0f766e] dark:text-teal-300 hover:underline cursor-pointer"
                          >
                            {showAllLabels
                              ? 'Show fewer labels'
                              : `Show all ${availableTags.length} labels`}
                          </button>
                        )}
                      </div>
                    )}
                  </SalonFilterDisclosureSection>

                  {/* #2 Sort (Open by default, bidirectionally synced with Table headers) */}
                  <SalonFilterSortSection<SortOption>
                    isOpen={isSortSectionOpen}
                    onToggle={() => setIsSortSectionOpen((prev) => !prev)}
                    options={SORT_OPTIONS}
                    activeValue={sortBy}
                    activeDirection={sortDirectionForSection}
                    defaultValue="recent"
                    onSelect={(nextSort) => {
                      setPage(1);
                      setSortBy(nextSort);
                    }}
                  />

                  {/* #3 Date & Financial Year */}
                  <SalonDateFilterSection
                    state={dateFilter}
                    onChange={(next) => {
                      setPage(1);
                      setDateFilter(next);
                    }}
                    isOpen={isDateSectionOpen}
                    onToggle={() => setIsDateSectionOpen((prev) => !prev)}
                    ariaLabelPrefix="contact activity"
                  />

                  {/* #4 Subscription */}
                  <SalonFilterDisclosureSection
                    title="Subscription"
                    isOpen={isSubscriptionSectionOpen}
                    onToggle={() => setIsSubscriptionSectionOpen((prev) => !prev)}
                    summary={!isSubscriptionSectionOpen ? subscriptionSummary : undefined}
                  >
                    <div className="px-1 py-1">
                      <SalonSelect
                        aria-label="Subscription Status"
                        hoverHighlightTone="default"
                        value={optOutMode}
                        onValueChange={(val) => {
                          setPage(1);
                          setOptOutMode(val as 'active_only' | 'all' | 'opted_out');
                        }}
                        className={FILTER_INPUT_CLASS}
                      >
                        <option value="all">All Contacts</option>
                        <option value="active_only">Active Subscribers Only</option>
                        <option value="opted_out">Opted Out / DND Only</option>
                      </SalonSelect>
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #5 Conversation Status */}
                  <SalonFilterDisclosureSection
                    title="Conversation Status"
                    isOpen={isStatusSectionOpen}
                    onToggle={() => setIsStatusSectionOpen((prev) => !prev)}
                    summary={!isStatusSectionOpen ? statusSummary : undefined}
                  >
                    <div className="px-1 py-1">
                      <SalonSelect
                        aria-label="Conversation Status"
                        hoverHighlightTone="default"
                        value={selectedStatus}
                        onValueChange={(val) => {
                          setPage(1);
                          setSelectedStatus(val);
                        }}
                        className={FILTER_INPUT_CLASS}
                      >
                        <option value="all">All Statuses</option>
                        <option value="open">Open</option>
                        <option value="awaiting_reply">Awaiting Customer Reply</option>
                        <option value="resolved">Resolved</option>
                        <option value="expired">Expired</option>
                      </SalonSelect>
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #6 Lead Stage */}
                  <SalonFilterDisclosureSection
                    title="Lead Stage"
                    isOpen={isLeadStageSectionOpen}
                    onToggle={() => setIsLeadStageSectionOpen((prev) => !prev)}
                    summary={!isLeadStageSectionOpen ? leadStageSummary : undefined}
                  >
                    <div className="px-1 py-1">
                      <SalonSelect
                        aria-label="Lead Stage"
                        hoverHighlightTone="default"
                        value={selectedLeadStage}
                        onValueChange={(val) => {
                          setPage(1);
                          setSelectedLeadStage(val);
                        }}
                        className={FILTER_INPUT_CLASS}
                      >
                        <option value="all">All Stages</option>
                        {availableLeadStages.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #7 Source Channel */}
                  <SalonFilterDisclosureSection
                    title="Source Channel"
                    isOpen={isSourceChannelSectionOpen}
                    onToggle={() => setIsSourceChannelSectionOpen((prev) => !prev)}
                    summary={!isSourceChannelSectionOpen ? sourceChannelSummary : undefined}
                  >
                    <div className="px-1 py-1">
                      <SalonSelect
                        aria-label="Source Channel"
                        hoverHighlightTone="default"
                        value={selectedSourceChannel}
                        onValueChange={(val) => {
                          setPage(1);
                          setSelectedSourceChannel(val);
                        }}
                        className={FILTER_INPUT_CLASS}
                      >
                        <option value="all">All Channels</option>
                        {availableSourceChannels.map((ch) => (
                          <option key={ch.value} value={ch.value}>
                            {ch.label}
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #8 Inactive Recall */}
                  <SalonFilterDisclosureSection
                    title="Inactive Recall"
                    isOpen={isInactiveSectionOpen}
                    onToggle={() => setIsInactiveSectionOpen((prev) => !prev)}
                    summary={
                      !isInactiveSectionOpen && inactiveDays.trim()
                        ? `${inactiveDays.trim()}d+`
                        : undefined
                    }
                  >
                    <div className="px-1 py-1 space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {INACTIVE_PRESETS.map((preset) => {
                          const active = inactiveDays === preset.value;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setPage(1);
                                setInactiveDays(preset.value);
                              }}
                              className={`px-2 py-1 text-[11.5px] font-medium rounded-lg border transition cursor-pointer tabular-nums ${
                                active
                                  ? 'bg-teal-700 dark:bg-teal-600 border-teal-700 dark:border-teal-600 text-white'
                                  : 'bg-white/75 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="number"
                        min={1}
                        placeholder="Custom days since reply"
                        aria-label="Custom inactive recall days"
                        value={inactiveDays}
                        onChange={(e) => {
                          setPage(1);
                          setInactiveDays(e.target.value);
                        }}
                        className={`${FILTER_INPUT_CLASS} tabular-nums`}
                      />
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #9 SLA Breached */}
                  <SalonFilterDisclosureSection
                    title="SLA Breached"
                    isOpen={isSlaSectionOpen}
                    onToggle={() => setIsSlaSectionOpen((prev) => !prev)}
                    summary={!isSlaSectionOpen && slaBreachedOnly ? 'Active' : undefined}
                  >
                    <div className="px-1 py-1">
                      <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer select-none">
                        <span>Unanswered only</span>
                        <input
                          type="checkbox"
                          checked={slaBreachedOnly}
                          onChange={(e) => {
                            setPage(1);
                            setSlaBreachedOnly(e.target.checked);
                          }}
                          className="accent-teal-700 dark:accent-teal-500 cursor-pointer"
                        />
                      </label>
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #10 Owner (Opt-in when Lead Assignment is enabled) */}
                  {leadAssignmentEnabled && (
                    <SalonFilterDisclosureSection
                      title="Owner"
                      isOpen={isOwnerSectionOpen}
                      onToggle={() => setIsOwnerSectionOpen((prev) => !prev)}
                      summary={
                        !isOwnerSectionOpen && selectedOwner !== 'all'
                          ? selectedOwner === 'me'
                            ? 'Mine'
                            : selectedOwner === 'unassigned'
                            ? 'Unassigned'
                            : teamAgents.find((a) => a.id === selectedOwner)?.name || 'Filtered'
                          : undefined
                      }
                    >
                      <div className="px-1 py-1 space-y-2">
                        <SalonSelect
                          aria-label="Filter contacts by owner"
                          value={selectedOwner}
                          onValueChange={(val) => {
                            setPage(1);
                            setSelectedOwner(val);
                          }}
                          className={FILTER_INPUT_CLASS}
                        >
                          <option value="all">All Owners</option>
                          <option value="me">Assigned to Me</option>
                          <option value="unassigned">Unassigned Only</option>
                          {teamAgents.map((agent) => (
                            <option key={agent.id} value={agent.id}>
                              {agent.name}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                    </SalonFilterDisclosureSection>
                  )}

                  {/* #11 Smart Segment Builder */}
                  {tenant && (
                    <SalonFilterDisclosureSection
                      title="Smart Segment"
                      isOpen={isSegmentSectionOpen}
                      onToggle={() => setIsSegmentSectionOpen((prev) => !prev)}
                      summary={
                        !isSegmentSectionOpen && smartSegment.conditions.length > 0
                          ? `${smartSegment.conditions.length} rules (${smartSegment.logic})`
                          : undefined
                      }
                    >
                      <div className="pt-1">
                        <SmartSegmentBuilder
                          tenantId={tenant.id}
                          value={smartSegment}
                          onChange={(next) => {
                            setPage(1);
                            setSmartSegment(next);
                          }}
                          attributes={customAttributes}
                          compact
                        />
                      </div>
                    </SalonFilterDisclosureSection>
                  )}
                </div>
              </div>
            </SalonAdaptiveFilterDrawer>

            {/* 2. Center Main Column (Upper Toolbar + Compact Bulk Bar + Directory Viewport) */}
            <div className="flex-1 min-w-0 space-y-2.5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-2.5">
              {/* Upper Tahoe Toolbar */}
              {activeVertical === 'salon' && (
                <div className="md:hidden shrink-0 space-y-2">
                  <div data-no-ptr="true" className="w-full overflow-x-auto scrollbar-none pb-0.5">
                    <SalonSegmentedControl<'all' | 'active' | 'expired'>
                      layoutId="contacts-session-window-mobile"
                      ariaLabel="WhatsApp 24h Window"
                      compact={false}
                      equalWidth={false}
                      className="w-fit shrink-0"
                      value={sessionWindow}
                      onChange={(next) => {
                        setPage(1);
                        setSessionWindow(next);
                      }}
                      options={[
                        { value: 'all', label: 'All' },
                        { value: 'active', label: '24h Active' },
                        { value: 'expired', label: 'Expired' },
                      ]}
                    />
                  </div>

                  <SalonToolbarBar workspaceId="contacts-workspace" compact className="!flex-col !items-stretch !gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0 w-full">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {!filterController.isInlineDocked && (
                          <SalonFiltersToggleButton
                            isOpen={filterController.isFilterVisible}
                            compact
                            onClick={filterController.toggleFilters}
                            activeCount={activeSidebarFilterCount}
                          />
                        )}
                        <SalonToolbarOverflowMenu
                          hoverHighlightTone="default"
                          compact={true}
                          viewToggle={{
                            layoutId: 'contacts-view-mode-mobile',
                            ariaLabel: 'View layout',
                            value: viewMode,
                            onChange: (next) => setViewMode(next as ContactViewMode),
                            options: [
                              { value: 'table', label: 'List View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                              { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />, enableAtlasDoubleClick: true },
                            ],
                          }}
                          items={[
                            {
                              id: 'import-csv-mobile',
                              label: 'Import CSV',
                              title: 'Import CSV',
                              icon: <Upload className="w-3.5 h-3.5 shrink-0" />,
                              onClick: () => openPanel('import'),
                              isActive: inspectorMode === 'import',
                              hidden: !canWrite,
                            },
                            {
                              id: 'manage-labels-mobile',
                              label: 'Manage Labels',
                              title: 'Manage Labels',
                              icon: <Tag className="w-3.5 h-3.5 shrink-0" />,
                              onClick: () => openPanel('labels'),
                              isActive: inspectorMode === 'labels',
                            },
                            {
                              id: 'manage-attributes-mobile',
                              label: 'Custom Attributes',
                              title: 'Custom Attributes Schema',
                              icon: <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />,
                              onClick: () => openPanel('attributes'),
                              isActive: inspectorMode === 'attributes',
                              hidden: !isAdmin,
                            },
                            {
                              id: 'merge-duplicates-mobile',
                              label: 'Merge Duplicates',
                              title: 'Detect & Merge Duplicate Contacts',
                              icon: <Users className="w-3.5 h-3.5 shrink-0" />,
                              onClick: () => openPanel('duplicates'),
                              isActive: inspectorMode === 'duplicates',
                              hidden: !isAdmin,
                            },
                            {
                              id: 'export-csv-mobile',
                              label: 'Export CSV',
                              title: 'Export CSV',
                              icon: <Download className="w-3.5 h-3.5 shrink-0" />,
                              onClick: handleExportCsv,
                              hidden: !(isAdmin || canExportCsv),
                            },
                            {
                              id: 'launch-broadcast-mobile',
                              label:
                                selectedIds.size > 0
                                  ? `Launch Broadcast (${selectedIds.size})`
                                  : 'Launch Broadcast',
                              title:
                                selectedIds.size > 0
                                  ? `Launch Broadcast to ${selectedIds.size} selected`
                                  : `Launch Broadcast (Est. ${estimatedCost})`,
                              icon: <Megaphone className="w-3.5 h-3.5 shrink-0" />,
                              onClick: handleLaunchBroadcast,
                              disabled: selectedIds.size === 0 && totalCount === 0,
                            },
                          ]}
                        />
                        {filterController.showToolbarSearch && (
                          <SalonToolbarSearch
                            value={searchInput}
                            onChange={setSearchInput}
                            placeholder="Search name, phone, email"
                            compact
                            className="min-w-0 max-w-full"
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1 shrink-0 ml-auto">
                        <SalonListPagination
                          totalItems={totalCount}
                          currentPage={safePage}
                          pageSize={dynamicPageSize}
                          onPageChange={setPage}
                          onOpenAtlas={openAtlasView}
                          isAtlasMode={viewMode === 'atlas'}
                        />
                        <RoleGuard allowed={WRITE_ROLES}>
                          <SalonToolbarPrimaryButton
                            icon={<Plus className="w-3.5 h-3.5" />}
                            label="Add Contact"
                            mobileLabel="Add"
                            compact
                            isActive={inspectorMode === 'add'}
                            onClick={() => openPanel('add')}
                            title={inspectorMode === 'add' ? 'Close Add Contact' : 'Add Contact'}
                          />
                        </RoleGuard>
                      </div>
                    </div>
                  </SalonToolbarBar>
                </div>
              )}

              <div className={activeVertical === 'salon' ? 'hidden md:block shrink-0' : 'shrink-0'}>
              <SalonToolbarBar workspaceId="contacts-workspace" className="shrink-0">
                {/* Leading Controls */}
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact={filterController.isToolbarCompact}
                      onClick={filterController.toggleFilters}
                      activeCount={activeSidebarFilterCount}
                    />
                  )}

                  <SalonSegmentedControl<'all' | 'active' | 'expired'>
                    layoutId="contacts-session-window"
                    ariaLabel="WhatsApp 24h Window"
                    compact={filterController.isToolbarCompact || isRightInspectorOpen}
                    equalWidth={false}
                    className="shrink-0"
                    value={sessionWindow}
                    onChange={(next) => {
                      setPage(1);
                      setSessionWindow(next);
                    }}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'active', label: '24h Active' },
                      { value: 'expired', label: 'Expired' },
                    ]}
                  />

                  {filterController.showToolbarSearch && (
                    <SalonToolbarSearch
                      value={searchInput}
                      onChange={setSearchInput}
                      placeholder="Search name, phone, email"
                      compact={filterController.isSearchCompact}
                      className="flex-1 min-w-0 max-w-[300px]"
                    />
                  )}
                </div>

                {/* Trailing Controls */}
                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <SalonListPagination
                    totalItems={totalCount}
                    currentPage={safePage}
                    pageSize={dynamicPageSize}
                    onPageChange={setPage}
                    onOpenAtlas={openAtlasView}
                    isAtlasMode={viewMode === 'atlas'}
                  />

                  <SalonToolbarOverflowMenu
                    hoverHighlightTone="default"
                    compact={true}
                    items={[
                      {
                        id: 'import-csv',
                        label: 'Import CSV',
                        title: 'Import CSV',
                        icon: <Upload className="w-3.5 h-3.5 shrink-0" />,
                        onClick: () => openPanel('import'),
                        isActive: inspectorMode === 'import',
                        hidden: !canWrite,
                      },
                      {
                        id: 'manage-labels',
                        label: 'Manage Labels',
                        title: 'Manage Labels',
                        icon: <Tag className="w-3.5 h-3.5 shrink-0" />,
                        onClick: () => openPanel('labels'),
                        isActive: inspectorMode === 'labels',
                      },
                      {
                        id: 'manage-attributes',
                        label: 'Custom Attributes',
                        title: 'Custom Attributes Schema',
                        icon: <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />,
                        onClick: () => openPanel('attributes'),
                        isActive: inspectorMode === 'attributes',
                        hidden: !isAdmin,
                      },
                      {
                        id: 'merge-duplicates',
                        label: 'Merge Duplicates',
                        title: 'Detect & Merge Duplicate Contacts',
                        icon: <Users className="w-3.5 h-3.5 shrink-0" />,
                        onClick: () => openPanel('duplicates'),
                        isActive: inspectorMode === 'duplicates',
                        hidden: !isAdmin,
                      },
                      {
                        id: 'export-csv',
                        label: 'Export CSV',
                        title: 'Export CSV',
                        icon: <Download className="w-3.5 h-3.5 shrink-0" />,
                        onClick: handleExportCsv,
                        hidden: !(isAdmin || canExportCsv),
                      },
                      {
                        id: 'launch-broadcast',
                        label:
                          selectedIds.size > 0
                            ? `Launch Broadcast (${selectedIds.size})`
                            : 'Launch Broadcast',
                        title:
                          selectedIds.size > 0
                            ? `Launch Broadcast to ${selectedIds.size} selected`
                            : `Launch Broadcast (Est. ${estimatedCost})`,
                        icon: <Megaphone className="w-3.5 h-3.5 shrink-0" />,
                        onClick: handleLaunchBroadcast,
                        disabled: selectedIds.size === 0 && totalCount === 0,
                      },
                    ]}
                  />

                  <SalonSegmentedControl
                    layoutId="contacts-view-mode"
                    ariaLabel="View layout"
                    compact={false}
                    equalWidth={false}
                    className="w-fit self-start shrink-0"
                    buttonClassName="w-7 px-0"
                    value={viewMode === 'atlas' ? 'grid' : viewMode}
                    onChange={(next) => {
                      if (next === 'grid' && viewMode === 'atlas') return;
                      setViewMode(next as ContactViewMode);
                    }}
                    options={[
                      {
                        value: 'table',
                        label: <List className="w-3.5 h-3.5 shrink-0" />,
                        ariaLabel: 'Table View',
                        title: 'Table View',
                      },
                      {
                        value: 'grid',
                        label:
                          viewMode === 'atlas' ? (
                            <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                          ),
                        ariaLabel: 'Grid View',
                        title:
                          viewMode === 'atlas'
                            ? 'Atlas Zoom View (Double-click for Card Grid)'
                            : 'Grid View (Double-click for Atlas Zoom)',
                        onDoubleClick: () =>
                          viewMode === 'atlas' ? setViewMode('grid') : openAtlasView(),
                      },
                    ]}
                  />

                    <RoleGuard allowed={WRITE_ROLES}>
                    <SalonToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="Add Contact"
                      mobileLabel="Add"
                      compact={filterController.isToolbarCompact || isRightInspectorOpen}
                      isActive={inspectorMode === 'add'}
                      onClick={() => openPanel('add')}
                      title={inspectorMode === 'add' ? 'Close Add Contact' : 'Add Contact'}
                    />
                  </RoleGuard>
                </div>
              </SalonToolbarBar>
              </div>

              {/* Single-Row Contextual Bulk Actions Bar */}
              <AnimatePresence initial={false}>
                {selectedIds.size > 0 && (
                  <motion.div
                    key="contacts-bulk-bar"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="px-2.5 py-2 rounded-2xl salon-tahoe-toolbar flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 shrink-0 min-w-0 overflow-x-auto scrollbar-none"
                  >
                    <div className="flex flex-nowrap items-center gap-2 shrink-0">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        {selectedIds.size} selected
                      </span>
                      <button
                        type="button"
                        onClick={clearSelection}
                        className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={handleLaunchBroadcast}
                        data-tahoe-tooltip={`Estimated cost: ${estimatedCost}`}
                        className="tahoe-touch-target min-h-[36px] lg:min-h-0 h-8 lg:h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <Megaphone className="w-3 h-3 shrink-0" />
                        <span>Broadcast</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0 max-w-full">
                      <RoleGuard allowed={WRITE_ROLES}>
                        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
                          <input
                            type="text"
                            placeholder="Label name"
                            aria-label="Bulk label name"
                            value={bulkAddTagInput}
                            onChange={(e) => setBulkAddTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && bulkAddTagInput.trim()) {
                                e.preventDefault();
                                void runBulkLabels('add');
                              }
                            }}
                            className="w-28 sm:w-32 h-9 lg:h-7 px-2.5 text-base lg:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30"
                          />
                          <button
                            type="button"
                            disabled={isBulkWorking || !bulkAddTagInput.trim()}
                            onClick={() => void runBulkLabels('add')}
                            className="tahoe-touch-target min-h-[36px] lg:min-h-0 h-9 lg:h-7 px-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white transition cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
                          >
                            Add Label
                          </button>
                        </div>
                      </RoleGuard>

                      {(canWrite || isAdmin) && (
                        <button
                          ref={setBulkMoreBtnEl}
                          type="button"
                          aria-label="More bulk actions"
                          aria-haspopup="menu"
                          aria-expanded={isBulkMoreOpen}
                          data-tahoe-tooltip="More bulk actions"
                          onClick={() => setIsBulkMoreOpen((prev) => !prev)}
                          className={`tahoe-touch-target min-h-[36px] lg:min-h-0 h-9 lg:h-7 w-9 lg:w-7 rounded-lg border inline-flex items-center justify-center transition cursor-pointer shrink-0 ${
                            isBulkMoreOpen
                              ? 'bg-[#eef1f6] dark:bg-white/[0.15] border-slate-300/95 dark:border-white/25 text-slate-900 dark:text-white'
                              : 'border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200'
                          }`}
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Main Contacts Table / Grid / Atlas Viewport */}
              <div
                ref={contactsCanvasRef}
                data-salon-scroll-canvas="true"
                className={`flex-1 min-w-0 lg:min-h-0 pb-1 @container ${
                  viewMode === 'table' && contacts.length > 0
                    ? 'md:flex md:flex-col md:overflow-hidden'
                    : `lg:overflow-y-auto overscroll-contain scrollbar-none${
                        viewMode !== 'table' && contacts.length > 0
                          ? ' salon-grid-shadow-canvas'
                          : ''
                      }`
                }`}
              >
                {isLoading && contacts.length === 0 ? (
                  <div className="p-8 rounded-2xl salon-tahoe-table-shell text-center space-y-2">
                    <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                      Loading contacts
                    </div>
                  </div>
                ) : loadError && contacts.length === 0 ? (
                  <div className="p-8 rounded-2xl salon-tahoe-table-shell text-center space-y-3">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Could not load contacts
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">{loadError}</p>
                    <button
                      type="button"
                      onClick={() => void fetchContacts()}
                      className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : contacts.length === 0 ? (
                  <div className="p-8 rounded-2xl salon-tahoe-table-shell text-center space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {hasAnyActiveFilter
                          ? 'No contacts match your filters'
                          : 'No contacts in directory yet'}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {hasAnyActiveFilter
                          ? 'Try clearing search or filter criteria to broaden results'
                          : 'Add your first contact manually or import a CSV list'}
                      </p>
                    </div>
                    <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                      {hasAnyActiveFilter ? (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="h-8 px-3.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      ) : (
                        <RoleGuard allowed={WRITE_ROLES}>
                          <button
                            type="button"
                            onClick={() => openPanel('add')}
                            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            Add First Contact
                          </button>
                          <button
                            type="button"
                            onClick={() => openPanel('import')}
                            className="h-8 px-3.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                          >
                            Import CSV
                          </button>
                        </RoleGuard>
                      )}
                    </div>
                  </div>
                ) : viewMode === 'atlas' ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                      <button
                        type="button"
                        onClick={toggleSelectAllVisible}
                        className="inline-flex items-center gap-2 cursor-pointer font-semibold py-0.5 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition"
                      >
                        {allVisibleSelected ? (
                          <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {selectedIds.size > 0
                            ? `${selectedIds.size} selected`
                            : `Select all (${contacts.length})`}
                        </span>
                      </button>
                    </div>
                    <SalonSemanticAtlas
                      layoutId="contacts-atlas"
                      domainLabel="Segment"
                      gridPageSize={savedGridPageSize}
                      items={atlasContactItems}
                      onSelectItem={(item) => {
                        const target = contacts[item.index];
                        const computedPage = Math.max(
                          1,
                          Math.floor(item.index / Math.max(1, savedGridPageSize)) + 1
                        );
                        setPage(computedPage);
                        setViewMode('grid');
                        triggerContactPulse(item.id);
                        if (target) {
                          setSelectedTemplateCustomer(null);
                          setInspectedContact(target);
                          setInspectorMode('detail');
                        }
                      }}
                      onFocusGroup={(groupKey) => {
                        setPage(1);
                        if (groupKey === 'Opted Out') {
                          setOptOutMode('opted_out');
                          setSessionWindow('all');
                          setSlaBreachedOnly(false);
                        } else if (groupKey === 'SLA Breached') {
                          setSlaBreachedOnly(true);
                          setOptOutMode('all');
                          setSessionWindow('all');
                        } else if (groupKey === '24h Active') {
                          setSessionWindow('active');
                          setOptOutMode('all');
                          setSlaBreachedOnly(false);
                        } else if (groupKey === 'Template Only') {
                          setSessionWindow('expired');
                          setOptOutMode('all');
                          setSlaBreachedOnly(false);
                        }
                        setViewMode('grid');
                      }}
                      onExitAtlas={() => setViewMode('grid')}
                    />
                  </div>
                ) : viewMode === 'table' ? (
                  /* ── LIST / TABLE VIEW (Sortable Desktop Table + Zero-Overflow Mobile Cards) ── */
                  <div className="@container h-fit max-h-full flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 md:overflow-y-auto overscroll-contain scrollbar-none">
                      <table
                        data-tahoe-grid-table="true"
                        className="w-full text-xs border-collapse"
                      >
                        <thead className="sticky top-0 z-10 backdrop-blur-sm">
                          <tr className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                            <th className="w-12 py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              <button
                                type="button"
                                onClick={toggleSelectAllVisible}
                                aria-label={
                                  allVisibleSelected
                                    ? 'Deselect all visible contacts'
                                    : 'Select all visible contacts'
                                }
                                data-tahoe-tooltip={
                                  allVisibleSelected ? 'Deselect page' : 'Select page'
                                }
                                className="relative w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer after:content-[''] after:absolute after:-inset-1.5"
                              >
                                {allVisibleSelected ? (
                                  <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>
                            </th>
                            <th className="py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                              <SalonSortableHeader
                                label="Contact"
                                active={sortBy === 'name_asc' || sortBy === 'name_desc'}
                                direction={
                                  sortBy === 'name_asc'
                                    ? 'asc'
                                    : sortBy === 'name_desc'
                                    ? 'desc'
                                    : null
                                }
                                onClick={() => {
                                  setPage(1);
                                  setSortBy((prev) =>
                                    prev === 'name_asc' ? 'name_desc' : 'name_asc'
                                  );
                                }}
                                title="Sort by contact name"
                              />
                            </th>
                            <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                              Phone
                            </th>
                            <th className="hidden @[780px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                              Labels
                            </th>
                            {leadAssignmentEnabled && (
                              <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                                Owner
                              </th>
                            )}
                            <th className="hidden @[560px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                              24h Window
                            </th>
                            <th className="hidden @[900px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                              <SalonSortableHeader
                                label="Last Active"
                                active={sortBy === 'recent' || sortBy === 'oldest'}
                                direction={
                                  sortBy === 'recent'
                                    ? 'desc'
                                    : sortBy === 'oldest'
                                    ? 'asc'
                                    : null
                                }
                                onClick={() => {
                                  setPage(1);
                                  setSortBy((prev) =>
                                    prev === 'recent' ? 'oldest' : 'recent'
                                  );
                                }}
                                title="Sort by last activity"
                              />
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Actions
                            </th>
                          </tr>
                        </thead>

                        <tbody className={isLoading ? 'opacity-60 transition-opacity' : ''}>
                          {contacts.map((cust) => {
                            const checked = selectedIds.has(cust._id);
                            const isInspected =
                              (inspectedContact?._id === cust._id &&
                                (inspectorMode === 'detail' || inspectorMode === 'edit')) ||
                              selectedTemplateCustomer?._id === cust._id;
                            const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
                            const tags = extractTags(cust.tags);
                            const labelsText =
                              tags.length === 0
                                ? 'None'
                                : `${tags.slice(0, 4).join(', ')}${
                                    tags.length > 4 ? ` +${tags.length - 4}` : ''
                                  }`;
                            const lastActiveLabel = formatContactDate(cust.lastInteraction);

                            return (
                              <tr
                                key={cust._id}
                                data-salon-selected={isInspected ? 'true' : undefined}
                                onClick={() => handleInspectContact(cust)}
                                className={`cursor-pointer ${
                                  isInspected
                                    ? 'salon-row-selected'
                                    : checked
                                    ? 'bg-slate-900/[0.045] dark:bg-white/[0.06]'
                                    : ''
                                }`}
                              >
                                {/* Selection Checkbox */}
                                <td
                                  className="w-12 py-2.5 px-3 text-center align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => toggleRowSelection(cust._id)}
                                    aria-label={`Select ${cust.name || cust.phone}`}
                                    className="relative w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-teal-700 dark:text-zinc-500 dark:hover:text-teal-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer after:content-[''] after:absolute after:-inset-1.5"
                                  >
                                    {checked ? (
                                      <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                </td>

                                {/* Primary Contact Cell */}
                                <td className="py-2.5 px-2.5 @[920px]:px-3 text-left align-middle">
                                  <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                          {cust.name || 'Unnamed Contact'}
                                        </span>
                                        <span className={getChatStatusBentoClass(cust.chatStatus)}>
                                          {formatChatStatusLabel(cust.chatStatus)}
                                        </span>
                                        {cust.optOut && (
                                          <span className={getOptOutBentoClass()}>Opted Out</span>
                                        )}
                                        {cust.slaBreached && (
                                          <span className={getSlaBreachedBentoClass()}>
                                            SLA Breached
                                          </span>
                                        )}
                                      </div>

                                      {cust.email && (
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 min-w-0">
                                          <SalonEmailInline
                                            email={cust.email}
                                            className="max-w-full"
                                          />
                                        </div>
                                      )}

                                      {/* Responsive Labeled Merges */}
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 @[640px]:hidden">
                                        {renderContactIdentifier(cust)}
                                      </div>

                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-words mt-0.5 @[780px]:hidden">
                                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                          Labels:
                                        </span>{' '}
                                        {labelsText}
                                      </div>

                                      <div className="text-[11px] mt-0.5 @[560px]:hidden">
                                        <span className={getWindowBentoClass(open24h)}>
                                          {open24h ? '24h Active' : 'Template Only'}
                                        </span>
                                      </div>

                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 @[900px]:hidden">
                                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                          Last Active:
                                        </span>{' '}
                                        {lastActiveLabel}
                                      </div>

                                      {leadAssignmentEnabled && (
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words mt-0.5 @[840px]:hidden">
                                          <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                            Owner:
                                          </span>{' '}
                                      {resolveAssigneeObject(cust.assignedTo, teamAgents)?.name ||
                                        'Unassigned'}
                                    </div>
                                  )}
                                  </div>
                                </td>

                                {/* Phone */}
                                <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle text-slate-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                                  <div className="inline-flex justify-center">
                                    {renderContactIdentifier(cust)}
                                  </div>
                                </td>

                                {/* Labels */}
                                <td className="hidden @[780px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                                  {tags.length === 0 ? (
                                    <span className="text-slate-400 dark:text-zinc-500">None</span>
                                  ) : (
                                    <span className="break-words leading-snug">{labelsText}</span>
                                  )}
                                </td>

                                {/* Owner */}
                                {leadAssignmentEnabled && (
                                  <td className="hidden @[840px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle">
                                    {cust.assignedTo ? (
                                      <span className="text-xs font-medium text-slate-700 dark:text-zinc-200 whitespace-normal break-words leading-snug">
                                        {resolveAssigneeObject(cust.assignedTo, teamAgents)?.name ||
                                          'Assigned'}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400 dark:text-zinc-500">
                                        Unassigned
                                      </span>
                                    )}
                                  </td>
                                )}

                                {/* 24h Window */}
                                <td className="hidden @[560px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                                  <span className={getWindowBentoClass(open24h)}>
                                    {open24h ? '24h Active' : 'Template Only'}
                                  </span>
                                </td>

                                {/* Last Active */}
                                <td className="hidden @[900px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                  {lastActiveLabel}
                                </td>

                                {/* Single-Row Actions */}
                                <td
                                  className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                    <SalonViewActionButton
                                      isSelected={isInspected}
                                      onClick={() => handleInspectContact(cust)}
                                      label={`View dossier for ${cust.name || cust.phone}`}
                                      tooltip="View dossier"
                                      variant="boxed"
                                    />

                                    <button
                                      type="button"
                                      onClick={() => onOpenChat(cust)}
                                      data-tahoe-tooltip={`Open chat with ${
                                        cust.name || cust.phone
                                      }`}
                                      className="tahoe-touch-target h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/90 dark:bg-white/[0.05] hover:bg-sky-50/85 hover:border-sky-300/85 dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 text-slate-700 dark:text-zinc-200 hover:text-sky-700 dark:hover:text-sky-300 text-[11.5px] font-medium inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                                      <span className="hidden @[480px]:inline">Chat</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleOpenTemplateInspector(cust)}
                                      data-tahoe-tooltip="Send approved Meta template"
                                      className="h-7 px-2 rounded-lg border border-teal-700/20 dark:border-teal-400/25 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 shadow-2xs transition cursor-pointer"
                                    >
                                      <Send className="w-3 h-3 shrink-0" />
                                      <span className="hidden @[520px]:inline">Template</span>
                                    </button>

                                    {canWrite && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedTemplateCustomer(null);
                                          setInspectedContact(cust);
                                          setInspectorMode('edit');
                                        }}
                                        aria-label={`Edit ${cust.name || cust.phone}`}
                                        data-tahoe-tooltip="Edit Contact"
                                        className={getSalonTableIconBtnClass('sky')}
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}

                                    {isAdmin && (
                                      <button
                                        type="button"
                                        disabled={isDeletingGridContact}
                                        onClick={(e) =>
                                          setGridDeleteTarget({
                                            contact: cust,
                                            anchorEl: e.currentTarget,
                                          })
                                        }
                                        aria-label={`Delete ${cust.name || cust.phone}`}
                                        data-tahoe-tooltip="Delete Contact"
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

                    {/* Salon Phone Compact Single-Row List View (< md) */}
                    {activeVertical === 'salon' && (
                      <>
                        <div className="md:hidden px-3 pt-2 pb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                          <button
                            type="button"
                            onClick={toggleSelectAllVisible}
                            className="inline-flex items-center gap-2 cursor-pointer font-semibold py-1 text-slate-600 dark:text-zinc-300"
                          >
                            {allVisibleSelected ? (
                              <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {selectedIds.size > 0
                                ? `${selectedIds.size} selected`
                                : `Select all (${contacts.length})`}
                            </span>
                          </button>
                          <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">Tap row to inspect</span>
                        </div>
                        <SalonMobileListContainer className={isLoading ? 'opacity-60 transition-opacity' : ''}>
                          {contacts.map((cust) => {
                            const checked = selectedIds.has(cust._id);
                            const isSelected =
                              (inspectedContact?._id === cust._id &&
                                (inspectorMode === 'detail' || inspectorMode === 'edit')) ||
                              selectedTemplateCustomer?._id === cust._id;
                            const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
                            const tags = extractTags(cust.tags);
                            const subParts = [
                              cust.phone || (cust.whatsappUsername ? `@${cust.whatsappUsername}` : cust.bsuid || '—'),
                              tags.length > 0 ? tags.slice(0, 2).join(', ') : null,
                              formatContactDate(cust.lastInteraction),
                            ].filter(Boolean);
                            return (
                              <SalonMobileListRow
                                key={`mob_list_${cust._id}`}
                                isSelected={isSelected}
                                onClick={() => handleInspectContact(cust)}
                                leading={
                                  <button
                                    type="button"
                                    onClick={() => toggleRowSelection(cust._id)}
                                    aria-label={`Select ${cust.name || cust.phone}`}
                                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-teal-700 dark:text-zinc-500 dark:hover:text-teal-400 cursor-pointer"
                                  >
                                    {checked ? (
                                      <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                }
                                title={cust.name || 'Unnamed Contact'}
                                titleBadge={
                                  cust.slaBreached ? (
                                    <span className={getSlaBreachedBentoClass()}>SLA</span>
                                  ) : undefined
                                }
                                subtitle={subParts.join(' · ')}
                                statusPill={
                                  <span className={getWindowBentoClass(open24h)}>
                                    {open24h ? '24h' : 'Template'}
                                  </span>
                                }
                                actions={[
                                  {
                                    id: 'view',
                                    label: 'View Dossier',
                                    icon: <Eye className="w-3.5 h-3.5" />,
                                    onClick: () => handleInspectContact(cust),
                                  },
                                  {
                                    id: 'chat',
                                    label: 'Open Chat',
                                    icon: <MessageSquare className="w-3.5 h-3.5" />,
                                    onClick: () => onOpenChat(cust),
                                    tone: 'primary',
                                  },
                                  {
                                    id: 'template',
                                    label: 'Send Template',
                                    icon: <Send className="w-3.5 h-3.5" />,
                                    onClick: () => handleOpenTemplateInspector(cust),
                                  },
                                  {
                                    id: 'edit',
                                    label: 'Edit Contact',
                                    icon: <Pencil className="w-3.5 h-3.5" />,
                                    hidden: !canWrite,
                                    onClick: () => {
                                      setSelectedTemplateCustomer(null);
                                      setInspectedContact(cust);
                                      setInspectorMode('edit');
                                    },
                                  },
                                  {
                                    id: 'delete',
                                    label: 'Delete Contact',
                                    icon: <Trash2 className="w-3.5 h-3.5" />,
                                    tone: 'danger',
                                    hidden: !isAdmin,
                                    onClick: () => {
                                      const rowBtn = document.querySelector(`[data-salon-selected="true"]`) as HTMLButtonElement | null;
                                      setGridDeleteTarget({
                                        contact: cust,
                                        anchorEl: rowBtn || (document.body as unknown as HTMLButtonElement),
                                      });
                                    },
                                  },
                                ]}
                              />
                            );
                          })}
                        </SalonMobileListContainer>
                      </>
                    )}

                    {/* Mobile / Tablet Responsive Cards */}
                    <div className={`${activeVertical === 'salon' ? 'hidden md:block' : ''} lg:hidden`}>
                    <div className="px-2 pt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                      <button
                        type="button"
                        onClick={toggleSelectAllVisible}
                        className="inline-flex items-center gap-2 cursor-pointer font-semibold py-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition"
                      >
                        {allVisibleSelected ? (
                          <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {selectedIds.size > 0
                            ? `${selectedIds.size} selected`
                            : `Select all (${contacts.length})`}
                        </span>
                      </button>
                    </div>
                    <div
                      className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2 ${
                        isLoading ? 'opacity-60 transition-opacity' : ''
                      }`}
                    >
                      {contacts.map((cust) => {
                        const checked = selectedIds.has(cust._id);
                        const isSelected =
                          (inspectedContact?._id === cust._id &&
                            (inspectorMode === 'detail' || inspectorMode === 'edit')) ||
                          selectedTemplateCustomer?._id === cust._id;
                        const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
                        const tags = extractTags(cust.tags);

                        return (
                          <div
                            key={cust._id}
                            role="button"
                            tabIndex={0}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => handleInspectContact(cust)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleInspectContact(cust);
                              }
                            }}
                            className={`p-3 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2.5 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                              isSelected
                                ? 'salon-card-selected'
                                : checked
                                ? 'border-slate-400/75 dark:border-white/30 bg-slate-900/[0.035] dark:bg-white/[0.06]'
                                : ''
                            }`}
                          >
                            <div className="space-y-2 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleRowSelection(cust._id);
                                    }}
                                    aria-label={`Select ${cust.name || cust.phone}`}
                                    className="relative w-7 h-7 -ml-1 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-teal-700 dark:text-zinc-500 dark:hover:text-teal-400 shrink-0 cursor-pointer after:content-[''] after:absolute after:-inset-1.5"
                                  >
                                    {checked ? (
                                      <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                  <div className="min-w-0">
                                    <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                      {cust.name || 'Unnamed Contact'}
                                    </h3>
                                    <div className="text-[11px] text-slate-600 dark:text-zinc-300 mt-0.5">
                                      {renderContactIdentifier(cust)}
                                    </div>
                                  </div>
                                </div>
                                <span className={getWindowBentoClass(open24h)}>
                                  {open24h ? '24h Active' : 'Template Only'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                <span className={getChatStatusBentoClass(cust.chatStatus)}>
                                  {formatChatStatusLabel(cust.chatStatus)}
                                </span>
                                {cust.optOut && (
                                  <span className={getOptOutBentoClass()}>Opted Out</span>
                                )}
                                {cust.slaBreached && (
                                  <span className={getSlaBreachedBentoClass()}>SLA Breached</span>
                                )}
                              </div>

                              {cust.email && (
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 min-w-0">
                                  <SalonEmailInline email={cust.email} className="max-w-full" />
                                </div>
                              )}

                              {tags.length > 0 && (
                                <div className="px-2 py-1 rounded-lg salon-tahoe-inset-well text-[11px] text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                                  {tags.join(', ')}
                                </div>
                              )}

                              {leadAssignmentEnabled && (
                                <div className="text-[11px] text-slate-600 dark:text-zinc-300 flex items-center gap-1 whitespace-normal break-words">
                                  <UserCheck className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span>
                                    {resolveAssigneeObject(cust.assignedTo, teamAgents)?.name ||
                                      'Unassigned'}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div
                              className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                                {formatContactDate(cust.lastInteraction)}
                              </span>
                              <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                                <SalonViewActionButton
                                  isSelected={isSelected}
                                  onClick={() => handleInspectContact(cust)}
                                  label={`View dossier for ${cust.name || cust.phone}`}
                                  tooltip="View dossier"
                                  variant="boxed"
                                />
                                <button
                                  type="button"
                                  onClick={() => onOpenChat(cust)}
                                  className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/90 dark:bg-white/[0.05] hover:bg-sky-50/85 hover:border-sky-300/85 dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 text-slate-700 dark:text-zinc-200 hover:text-sky-700 dark:hover:text-sky-300 text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                                >
                                  <MessageSquare className="w-3 h-3 shrink-0" />
                                  <span>Chat</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenTemplateInspector(cust)}
                                  className="h-7 px-2 rounded-lg border border-teal-700/20 dark:border-teal-400/25 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                                >
                                  <Send className="w-3 h-3 shrink-0" />
                                  <span>Template</span>
                                </button>
                                {canWrite && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedTemplateCustomer(null);
                                      setInspectedContact(cust);
                                      setInspectorMode('edit');
                                    }}
                                    aria-label={`Edit ${cust.name || cust.phone}`}
                                    data-tahoe-tooltip="Edit Contact"
                                    className={getSalonTableIconBtnClass('sky')}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {isAdmin && (
                                  <button
                                    type="button"
                                    disabled={isDeletingGridContact}
                                    onClick={(e) =>
                                      setGridDeleteTarget({
                                        contact: cust,
                                        anchorEl: e.currentTarget,
                                      })
                                    }
                                    aria-label={`Delete ${cust.name || cust.phone}`}
                                    data-tahoe-tooltip="Delete Contact"
                                    className={getSalonTableIconBtnClass('rose')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    </div>
                  </div>
                ) : (
                  /* ── GRID VIEW ── */
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                      <button
                        type="button"
                        onClick={toggleSelectAllVisible}
                        className="inline-flex items-center gap-2 cursor-pointer font-semibold py-0.5 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition"
                      >
                        {allVisibleSelected ? (
                          <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {selectedIds.size > 0
                            ? `${selectedIds.size} selected`
                            : `Select page (${contacts.length})`}
                        </span>
                      </button>
                    </div>
                    <SalonZoomCanvas modeKey="contacts-grid">
                      <div
                        className={`${SALON_STANDARD_GRID_COLS_CLASS} ${
                          isLoading ? 'opacity-60 transition-opacity' : ''
                        }`}
                      >
                      {contacts.map((cust) => {
                        const checked = selectedIds.has(cust._id);
                        const isSelected =
                          (inspectedContact?._id === cust._id &&
                            (inspectorMode === 'detail' || inspectorMode === 'edit')) ||
                          selectedTemplateCustomer?._id === cust._id;
                        const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
                        const tags = extractTags(cust.tags);

                        return (
                          <div
                            key={cust._id}
                            role="button"
                            tabIndex={0}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => handleInspectContact(cust)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleInspectContact(cust);
                              }
                            }}
                            className={`rounded-2xl p-3 salon-tahoe-grid-card flex flex-col gap-2 min-w-0 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                              isSelected
                                ? 'salon-card-selected'
                                : checked
                                ? 'border-slate-400/75 dark:border-white/30 bg-slate-900/[0.035] dark:bg-white/[0.06]'
                                : ''
                            } ${
                              highlightedContactId === cust._id
                                ? 'salon-atlas-target-ring'
                                : ''
                            }`}
                          >
                            {/* Card Header: Checkbox + Name + Window Pill + Status Badges */}
                            <div className="pb-2 border-b border-slate-200/70 dark:border-white/[0.08] space-y-1.5 min-w-0">
                              <div className="flex items-start justify-between gap-2 min-w-0">
                                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleRowSelection(cust._id);
                                    }}
                                    aria-label={`Select ${cust.name || cust.phone}`}
                                    className="relative w-6 h-6 -ml-0.5 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-teal-700 dark:text-zinc-500 dark:hover:text-teal-400 shrink-0 cursor-pointer after:content-[''] after:absolute after:-inset-1.5"
                                  >
                                    {checked ? (
                                      <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                  <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug min-w-0 pt-0.5">
                                    {cust.name || 'Unnamed Contact'}
                                  </h3>
                                </div>

                                <span className={`${getWindowBentoClass(open24h)} shrink-0 mt-0.5`}>
                                  {open24h ? '24h Active' : 'Template Only'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={getChatStatusBentoClass(cust.chatStatus)}>
                                  {formatChatStatusLabel(cust.chatStatus)}
                                </span>
                                {cust.optOut && (
                                  <span className={getOptOutBentoClass()}>Opted Out</span>
                                )}
                                {cust.slaBreached && (
                                  <span className={getSlaBreachedBentoClass()}>SLA Breached</span>
                                )}
                              </div>
                            </div>

                            {/* Body Details: Phone, Email, Labels, Owner (if enabled), Last Active */}
                            <div className={activeVertical === 'salon' ? 'grid grid-cols-2 gap-x-2.5 gap-y-1 md:block md:space-y-1.5 min-w-0 flex-1' : 'space-y-1.5 min-w-0 flex-1'}>
                              <div className="text-xs text-slate-800 dark:text-zinc-100 font-medium tabular-nums min-w-0 truncate">
                                {renderContactIdentifier(cust)}
                              </div>

                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap md:hidden truncate text-right">
                                {formatContactDate(cust.lastInteraction)}
                              </div>

                              {cust.email && (
                                <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 min-w-0 col-span-2 md:col-span-1">
                                  <SalonEmailInline email={cust.email} className="max-w-full" />
                                </div>
                              )}

                              {tags.length > 0 && (
                                <div className="text-[11.5px] text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-snug col-span-2 md:col-span-1">
                                  <span className="font-medium text-slate-500 dark:text-zinc-400">
                                    Labels:{' '}
                                  </span>
                                  {tags.join(', ')}
                                </div>
                              )}

                              {leadAssignmentEnabled && (
                                <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 whitespace-normal break-words leading-snug col-span-2 md:col-span-1">
                                  <UserCheck className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                                  <span className="font-medium text-slate-500 dark:text-zinc-400">
                                    Owner:
                                  </span>
                                  <span>
                                    {resolveAssigneeObject(cust.assignedTo, teamAgents)?.name ||
                                      'Unassigned'}
                                  </span>
                                </div>
                              )}

                              <div className="hidden md:block text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal leading-snug">
                                <span className="font-medium">Last Active: </span>
                                {formatContactDate(cust.lastInteraction)}
                              </div>
                            </div>

                            {/* Pinned Bottom Footer: Aligned Curved-Corner Text Buttons */}
                            <div
                              className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.08]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-1.5 w-full">
                                <button
                                  type="button"
                                  onClick={() => onOpenChat(cust)}
                                  aria-label={`Chat with ${cust.name || cust.phone}`}
                                  data-tahoe-tooltip="Open Chat"
                                  className="flex-1 min-w-0 h-7 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 dark:hover:text-sky-300 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer"
                                >
                                  <span>Chat</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenTemplateInspector(cust)}
                                  aria-label={`Send template to ${cust.name || cust.phone}`}
                                  data-tahoe-tooltip="Send Template"
                                  className="flex-1 min-w-0 h-7 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:bg-teal-50/85 hover:border-teal-300/85 hover:text-teal-700 dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 dark:hover:text-teal-300 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer"
                                >
                                  <span>Template</span>
                                </button>
                                {canWrite && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedTemplateCustomer(null);
                                      setInspectedContact(cust);
                                      setInspectorMode('edit');
                                    }}
                                    aria-label={`Edit ${cust.name || cust.phone}`}
                                    data-tahoe-tooltip="Edit Contact"
                                    className="flex-1 min-w-0 h-7 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:bg-slate-100/90 hover:border-slate-300 dark:hover:bg-white/[0.11] text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer"
                                  >
                                    <span>Edit</span>
                                  </button>
                                )}
                                {isAdmin && (
                                  <button
                                    type="button"
                                    disabled={isDeletingGridContact}
                                    onClick={(e) =>
                                      setGridDeleteTarget({
                                        contact: cust,
                                        anchorEl: e.currentTarget,
                                      })
                                    }
                                    aria-label={`Delete ${cust.name || cust.phone}`}
                                    data-tahoe-tooltip="Delete Contact"
                                    className="flex-1 min-w-0 h-7 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-rose-600 dark:text-rose-400 hover:bg-rose-50/90 hover:border-rose-300/85 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-45"
                                  >
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    </SalonZoomCanvas>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Adaptive Right Split Inspector (Unified Slate across Details, Forms, Edit, Import, Labels, Attributes, Duplicates) */}
            <SalonSplitInspector
              isOpen={inspectorMode !== null}
              panelKey={inspectorPanelKey}
              onClose={closeInspector}
              ariaLabel={inspectorAriaLabel}
              surface="slate"
              size="standard"
              workspaceId="contacts-workspace"
            >
              {renderInspectorContent()}
            </SalonSplitInspector>

            {/* 4. Dispatch Template Inside Split Inspector */}
            <DispatchTemplateModal
              presentation="inspector"
              workspaceId="contacts-workspace"
              isOpen={Boolean(selectedTemplateCustomer)}
              tenant={tenant}
              templates={approvedTemplates}
              defaultTemplate={approvedTemplates[0] || null}
              activeCustomer={selectedTemplateCustomer}
              onClose={() => setSelectedTemplateCustomer(null)}
              onSuccess={() => {
                if (selectedTemplateCustomer) {
                  showNotice(
                    `Template dispatched to ${
                      selectedTemplateCustomer.name || selectedTemplateCustomer.phone
                    }`,
                    'success'
                  );
                }
                void fetchContacts();
                void fetchSummary();
                window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
              }}
            />
          </div>
        </div>

        {/* Bulk Overflow Actions Menu Popover */}
        <TahoeAnchoredPopover
          open={isBulkMoreOpen}
          onClose={() => setIsBulkMoreOpen(false)}
          anchorEl={bulkMoreBtnEl}
          preferredPlacement="bottom-end"
          width={268}
          mobileMode="sheet"
          showArrow={false}
          ariaLabel="Bulk contact actions"
          className="p-2 space-y-1.5"
        >
          <div className="px-2 py-0.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
            <span>Bulk Operations</span>
            <span className="inline-flex items-center gap-0.5 tabular-nums text-slate-700 dark:text-zinc-200">
              <IndianRupee className="w-2.5 h-2.5 shrink-0" />
              <span>{estimatedCost.replace(/^₹/, '')}</span>
            </span>
          </div>

          <RoleGuard allowed={WRITE_ROLES}>
            <div className="p-1.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] space-y-1.5">
              <input
                type="text"
                placeholder="Label to remove"
                aria-label="Bulk remove label name"
                value={bulkRemoveTagInput}
                onChange={(e) => setBulkRemoveTagInput(e.target.value)}
                className="w-full h-9 lg:h-7 px-2.5 text-base lg:text-xs rounded-lg bg-white dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={isBulkWorking || !bulkRemoveTagInput.trim()}
                onClick={() => void runBulkLabels('remove')}
                className="w-full h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 transition cursor-pointer disabled:opacity-45 text-left"
              >
                Remove Label
              </button>
            </div>

            <button
              type="button"
              disabled={isBulkWorking}
              onClick={() =>
                void runBulkAction('set_status', { chatStatus: 'resolved' })
              }
              className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 transition cursor-pointer disabled:opacity-45 text-left"
            >
              <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>Mark Resolved</span>
            </button>

            {leadAssignmentEnabled && (
              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => {
                  setIsBulkMoreOpen(false);
                  setIsBulkAssignOpen(true);
                }}
                className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 transition cursor-pointer disabled:opacity-45 text-left"
              >
                <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Assign Owner</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBulkWorking}
              onClick={() => void runBulkAction('set_opt_out', { optOut: true })}
              className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 transition cursor-pointer disabled:opacity-45 text-left"
            >
              <Ban className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Opt-Out</span>
            </button>

            <button
              type="button"
              disabled={isBulkWorking}
              onClick={() => void runBulkAction('set_opt_out', { optOut: false })}
              className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 transition cursor-pointer disabled:opacity-45 text-left"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>Re-Subscribe</span>
            </button>

            {availableWorkflows.length > 0 && (
              <div className="p-1.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] space-y-1.5">
                <SalonSelect
                  hoverHighlightTone="default"
                  value={selectedWorkflowId}
                  onValueChange={setSelectedWorkflowId}
                  aria-label="Select workflow"
                  className="w-full min-h-[30px] px-2 py-1 text-xs rounded-lg bg-white dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-800 dark:text-zinc-100"
                >
                  {availableWorkflows.map((wf) => (
                    <option key={wf._id} value={wf._id}>
                      {wf.name}
                    </option>
                  ))}
                </SalonSelect>
                <button
                  type="button"
                  disabled={isBulkWorking || !selectedWorkflowId}
                  onClick={() => void runBulkEnrollWorkflow()}
                  className="w-full h-7 px-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-45"
                >
                  <Play className="w-3 h-3 shrink-0" />
                  <span>Run Workflow</span>
                </button>
              </div>
            )}
          </RoleGuard>

          <RoleGuard allowed={ADMIN_ROLES}>
            <div className="pt-1 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => {
                  setIsBulkMoreOpen(false);
                  setIsBulkDeleteConfirmOpen(true);
                }}
                className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 transition cursor-pointer disabled:opacity-45 text-left"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            </div>
          </RoleGuard>
        </TahoeAnchoredPopover>

        {/* Bulk Assign Owner Popover */}
        {leadAssignmentEnabled && (
          <TahoeAnchoredPopover
            open={isBulkAssignOpen}
            onClose={() => setIsBulkAssignOpen(false)}
            anchorEl={bulkMoreBtnEl}
            preferredPlacement="bottom-end"
            width={240}
            mobileMode="sheet"
            showArrow={false}
            ariaLabel="Bulk assign owner"
            className="p-2 space-y-1"
          >
            <div className="px-2 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
              Assign {selectedIds.size} contact(s)
            </div>
            <button
              type="button"
              disabled={isBulkWorking}
              onClick={() => void runBulkAssign(null)}
              className="w-full min-h-[32px] text-left px-2.5 py-1.5 rounded-lg text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
            >
              Unassign Owner
            </button>
            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {teamAgents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  disabled={isBulkWorking}
                  onClick={() => void runBulkAssign(agent.id)}
                  className="w-full min-h-[32px] text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 whitespace-normal break-words leading-snug cursor-pointer"
                >
                  {agent.name}
                </button>
              ))}
            </div>
          </TahoeAnchoredPopover>
        )}

        {/* Anchored Admin Single Contact Delete Confirmation */}
        <TahoeConfirmPopover
          open={Boolean(gridDeleteTarget)}
          title="Delete Contact"
          description={
            gridDeleteTarget
              ? `Permanently delete "${gridDeleteTarget.contact.name || gridDeleteTarget.contact.phone}"? Linked conversations will be archived.`
              : ''
          }
          confirmLabel="Delete Contact"
          tone="danger"
          accentTheme="teal"
          isBusy={isDeletingGridContact}
          anchorEl={gridDeleteTarget?.anchorEl || null}
          onConfirm={handleConfirmGridDelete}
          onCancel={() => setGridDeleteTarget(null)}
        />

        {/* Anchored Admin Bulk Delete Confirmation */}
        <TahoeConfirmPopover
          open={isBulkDeleteConfirmOpen}
          title={`Delete Selected Contacts (${selectedIds.size})`}
          description="Remove these contacts from your directory? Linked conversations will be archived."
          confirmLabel="Delete Contacts"
          tone="danger"
          accentTheme="teal"
          isBusy={isBulkWorking}
          anchorEl={bulkMoreBtnEl}
          onConfirm={async () => {
            await runBulkAction('delete');
            setIsBulkDeleteConfirmOpen(false);
          }}
          onCancel={() => setIsBulkDeleteConfirmOpen(false)}
        />
      </div>
    </MotionConfig>
  );
};
