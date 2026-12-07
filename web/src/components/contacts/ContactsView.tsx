'use client';

import React, {
  useCallback,
  useEffect,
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
  Download,
  LayoutGrid,
  List,
  ListChecks,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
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
  ImportCsvDrawerBody,
  isContactWindowActive,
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
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';

const WRITE_ROLES = ['SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'];
const ADMIN_ROLES = ['TENANT_ADMIN', 'SUPER_ADMIN'];

type ContactViewMode = 'table' | 'grid';
type InspectorMode = 'detail' | 'edit' | 'add' | 'import' | 'labels' | 'attributes' | 'duplicates' | null;
type SortOption = 'recent' | 'oldest' | 'name_asc' | 'name_desc';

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

interface ContactsQueryResponse {
  customers?: Customer[];
  totalCount?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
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
  inactiveDays?: number;
  count?: number;
}

export interface ContactsViewProps {
  tenant: Tenant | null;
  onLaunchCampaign: (segmentRules: BroadcastTargetPayload) => void;
  onOpenChat: (customer: Customer) => void;
  isDarkMode?: boolean;
  onNavigateTab?: (tab: TabType) => void;
}

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'recent', label: 'Recent Activity' },
  { value: 'oldest', label: 'Oldest Activity' },
  { value: 'name_asc', label: 'Name (A–Z)' },
  { value: 'name_desc', label: 'Name (Z–A)' },
];

const INACTIVE_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Any', value: '' },
  { label: '7d+', value: '7' },
  { label: '30d+', value: '30' },
  { label: '90d+', value: '90' },
  { label: '180d+', value: '180' },
];

const FILTER_INPUT_CLASS =
  'w-full min-h-[34px] px-2.5 py-1.5 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors';

const subscribeUserRole = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
};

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

  // Filter & Sort State
  const [availableTags, setAvailableTags] = useState<TenantTagSummary[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMatch, setTagMatch] = useState<'any' | 'all'>('any');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [sessionWindow, setSessionWindow] = useState<'all' | 'active' | 'expired'>('all');
  const [slaBreachedOnly, setSlaBreachedOnly] = useState<boolean>(false);
  const [optOutMode, setOptOutMode] = useState<'active_only' | 'all' | 'opted_out'>('all');
  const [inactiveDays, setInactiveDays] = useState<string>('');
  const [selectedOwner, setSelectedOwner] = useState<string>('all');
  const [teamAgents, setTeamAgents] = useState<TeamAgentOption[]>([]);
  const [customAttributes, setCustomAttributes] = useState<CustomAttributeDefinition[]>([]);
  const [smartSegment, setSmartSegment] = useState<SmartSegmentRuleSet>({ logic: 'AND', conditions: [] });
  const [isSegmentSectionOpen, setIsSegmentSectionOpen] = useState<boolean>(false);
  const leadAssignmentEnabled = Boolean(tenant?.settings?.leadAssignmentEnabled);

  // Left Filter Disclosure Sections (#1 Labels & Sort open by default; secondary collapsed)
  const [isLabelsSectionOpen, setIsLabelsSectionOpen] = useState<boolean>(true);
  const [showAllLabels, setShowAllLabels] = useState<boolean>(false);
  const [isSortSectionOpen, setIsSortSectionOpen] = useState<boolean>(true);
  const [isSubscriptionSectionOpen, setIsSubscriptionSectionOpen] = useState<boolean>(false);
  const [isStatusSectionOpen, setIsStatusSectionOpen] = useState<boolean>(false);
  const [isInactiveSectionOpen, setIsInactiveSectionOpen] = useState<boolean>(false);
  const [isSlaSectionOpen, setIsSlaSectionOpen] = useState<boolean>(false);
  const [isOwnerSectionOpen, setIsOwnerSectionOpen] = useState<boolean>(false);

  // Search, View & Pagination State
  const [viewMode, setViewMode] = useState<ContactViewMode>('table');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  // Directory Data State
  const [contacts, setContacts] = useState<Customer[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [estimatedCost, setEstimatedCost] = useState<string>('INR 0.00');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkTagInput, setBulkTagInput] = useState<string>('');
  const [isBulkWorking, setIsBulkWorking] = useState<boolean>(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<WorkflowSummary[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');
  const [bulkDeleteBtnEl, setBulkDeleteBtnEl] = useState<HTMLButtonElement | null>(null);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState<boolean>(false);
  const [bulkAssignBtnEl, setBulkAssignBtnEl] = useState<HTMLButtonElement | null>(null);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState<boolean>(false);

  // Unified Right Split Inspector State
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>(null);
  const [inspectedContact, setInspectedContact] = useState<Customer | null>(null);

  // Dispatch Template Modal
  const [selectedTemplateCustomer, setSelectedTemplateCustomer] = useState<Customer | null>(null);
  const [approvedTemplates, setApprovedTemplates] = useState<MetaTemplate[]>([]);

  const fetchSeqRef = useRef(0);

  const isRightInspectorOpen = inspectorMode !== null;

  const filterController = useSalonFilterController(
    'tharo_contacts_filter_rail',
    true,
    isRightInspectorOpen,
    'contacts-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen,
    hasKpiRow: false,
    extraTopOffset: selectedIds.size > 0 ? 54 : 0,
    tableRowHeight: 62,
    gridCardHeight: 204,
    maxGridCols: 3,
  });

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

  const fetchContacts = useCallback(async () => {
    if (!tenant) return;
    const seq = ++fetchSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const parsedInactiveDays =
        inactiveDays.trim() && Number(inactiveDays) > 0
          ? parseInt(inactiveDays, 10)
          : undefined;

      const res = await apiClient<ContactsQueryResponse>('/api/customers/contacts-query', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          tags: selectedTags,
          tagMatch,
          statuses: selectedStatus === 'all' ? undefined : [selectedStatus],
          sessionWindow: sessionWindow === 'all' ? undefined : sessionWindow,
          slaBreachedOnly,
          optOutMode,
          ...(leadAssignmentEnabled && selectedOwner !== 'all'
            ? { assignedTo: selectedOwner }
            : {}),
          inactiveDays: parsedInactiveDays,
          search: debouncedSearch || undefined,
          ...(smartSegment.conditions.length > 0 ? { dynamicRules: smartSegment } : {}),
          sort: sortBy,
          page,
          limit: dynamicPageSize,
        }),
      });

      if (seq !== fetchSeqRef.current) return;

      const list = Array.isArray(res?.customers) ? res.customers : [];
      const nextTotal = res?.totalCount || 0;
      const nextTotalPages = Math.max(1, res?.totalPages || Math.ceil(nextTotal / dynamicPageSize));

      if (page > nextTotalPages) {
        setPage(nextTotalPages);
      }

      setContacts(list);
      setTotalCount(nextTotal);
      setEstimatedCost(
        res?.estimatedCostFormatted || `INR ${(nextTotal * 0.85).toFixed(2)}`
      );
      setInspectedContact((prev) =>
        prev ? list.find((c) => c._id === prev._id) || prev : null
      );
    } catch (err: unknown) {
      if (seq !== fetchSeqRef.current) return;
      const msg = getErrorText(err, 'Could not load contacts');
      setLoadError(msg);
      showNotice(msg, 'error');
    } finally {
      if (seq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    tenant,
    selectedTags,
    tagMatch,
    selectedStatus,
    sessionWindow,
    slaBreachedOnly,
    optOutMode,
    leadAssignmentEnabled,
    selectedOwner,
    inactiveDays,
    debouncedSearch,
    smartSegment,
    sortBy,
    page,
    dynamicPageSize,
    showNotice,
  ]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchTags();
    }, 0);
    return () => window.clearTimeout(id);
  }, [fetchTags]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchContacts();
    }, 0);
    return () => window.clearTimeout(id);
  }, [fetchContacts]);

  useEffect(() => {
    if (!tenant) return;
    apiClient<TemplatesListResponse>(`/api/tenants/${tenant.slug}/templates?status=APPROVED`)
      .then((res) => setApprovedTemplates(res?.templates || []))
      .catch(() => setApprovedTemplates([]));

    const handleMetadataSync = () => {
      fetchTags();
      fetchContacts();
    };
    window.addEventListener('tharo:metadata_updated', handleMetadataSync);
    window.addEventListener('tharo:vertical_changed', handleMetadataSync);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleMetadataSync);
      window.removeEventListener('tharo:vertical_changed', handleMetadataSync);
    };
  }, [tenant, fetchTags, fetchContacts]);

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
    (optOutMode !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (inactiveDays.trim() !== '' ? 1 : 0) +
    (slaBreachedOnly ? 1 : 0) +
    (leadAssignmentEnabled && selectedOwner !== 'all' ? 1 : 0);

  const hasAnyActiveFilter =
    activeSidebarFilterCount > 0 ||
    sessionWindow !== 'all' ||
    searchInput.trim() !== '';

  const resetFilters = () => {
    setSelectedTags([]);
    setTagMatch('any');
    setSortBy('recent');
    setSelectedStatus('all');
    setSessionWindow('all');
    setSlaBreachedOnly(false);
    setOptOutMode('all');
    setSelectedOwner('all');
    setInactiveDays('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
    setSelectedIds(new Set());
  };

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
      await fetchContacts();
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
    setSelectedTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const allVisibleSelected =
    contacts.length > 0 && contacts.every((c) => selectedIds.has(c._id));

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        contacts.forEach((c) => next.delete(c._id));
      } else {
        contacts.forEach((c) => next.add(c._id));
      }
      return next;
    });
  };

  const selectedIdsArray = Array.from(selectedIds);

  const closeInspector = useCallback(() => {
    setInspectorMode(null);
  }, []);

  const handleInspectContact = (cust: Customer) => {
    if (inspectorMode === 'detail' && inspectedContact?._id === cust._id) {
      closeInspector();
      return;
    }
    setInspectedContact(cust);
    setInspectorMode('detail');
  };

  const openPanel = (mode: Exclude<InspectorMode, 'detail' | 'edit'>) => {
    if (inspectorMode === mode) {
      closeInspector();
      return;
    }
    setInspectorMode(mode);
  };

  const runBulkLabels = async (action: 'add' | 'remove', explicitTag?: string) => {
    if (!tenant || selectedIds.size === 0) return;
    const rawTags = explicitTag ?? bulkTagInput;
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
      if (!explicitTag) setBulkTagInput('');
      showNotice(res?.message || 'Labels updated', 'success');
      if (action === 'add') {
        emitWorkspaceAction('contacts_labeled', {
          count: selectedIds.size,
          tags: rawTags,
        });
      }
      await Promise.all([fetchContacts(), fetchTags()]);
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
        setSelectedIds(new Set());
      }
      showNotice(res?.message || 'Contacts updated', 'success');
      await Promise.all([fetchContacts(), fetchTags()]);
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
    onLaunchCampaign({
      customerIds: selectedIds.size > 0 ? selectedIdsArray : undefined,
      tags: selectedIds.size === 0 ? selectedTags : undefined,
      inactiveDays:
        selectedIds.size === 0 && inactiveDays.trim() && Number(inactiveDays) > 0
          ? parseInt(inactiveDays, 10)
          : undefined,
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
          contact={inspectedContact}
          tenant={tenant}
          onClose={closeInspector}
          onEdit={() => setInspectorMode('edit')}
          onOpenChat={onOpenChat}
          onOpenTemplate={(cust) => setSelectedTemplateCustomer(cust)}
          onContactUpdated={(updated, message) => {
            setInspectedContact(updated);
            setContacts((prev) =>
              prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c))
            );
            showNotice(message, 'success');
            fetchContacts();
          }}
          onContactDeleted={(deletedId, message) => {
            setInspectedContact(null);
            setInspectorMode(null);
            setSelectedIds((prev) => {
              const next = new Set(prev);
              next.delete(deletedId);
              return next;
            });
            showNotice(message, 'success');
            fetchContacts();
            fetchTags();
          }}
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
          onBack={() => setInspectorMode('detail')}
          onClose={closeInspector}
          onSaved={(updated, message) => {
            setInspectedContact(updated);
            setContacts((prev) =>
              prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c))
            );
            setInspectorMode('detail');
            showNotice(message, 'success');
            fetchContacts();
            fetchTags();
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
            fetchContacts();
            fetchTags();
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
            fetchContacts();
            fetchTags();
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
            fetchTags();
            fetchContacts();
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
            fetchContacts();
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
            fetchContacts();
            fetchTags();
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

  const sortSummary = SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label;

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="contacts-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
      >
        <SalonNoticeToast notice={notice} onDismiss={dismissNotice} />

        {/* Classic Non-Sticky Top Action Header */}
        <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0 flex-1 py-0.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {verticalProfile.contactNoun} Directory
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              Segment WhatsApp contacts, manage labels, inspect 24h windows, and launch targeted broadcasts
            </p>
          </div>
        </header>

        {/* Tri-Pane Split Workspace */}
        <div className="px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 lg:overflow-hidden flex-1 min-h-0 flex flex-col">
          <div className="relative flex items-start lg:items-stretch flex-1 min-h-0 lg:overflow-hidden min-w-0">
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
                            {showAllLabels ? 'Show fewer labels' : `Show all ${availableTags.length} labels`}
                          </button>
                        )}
                      </div>
                    )}
                  </SalonFilterDisclosureSection>

                  {/* #2 Sort (Open by default) */}
                  <SalonFilterDisclosureSection
                    title="Sort"
                    isOpen={isSortSectionOpen}
                    onToggle={() => setIsSortSectionOpen((prev) => !prev)}
                    summary={!isSortSectionOpen ? sortSummary : undefined}
                  >
                    <div className="space-y-0.5">
                      {SORT_OPTIONS.map((opt) => {
                        const active = sortBy === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setPage(1);
                              setSortBy(opt.value);
                            }}
                            className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                              active
                                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            {active && <Check className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #3 Subscription (Collapsed by default) */}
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
                        onChange={(e) => {
                          setPage(1);
                          setOptOutMode(e.target.value as 'active_only' | 'all' | 'opted_out');
                        }}
                        className={FILTER_INPUT_CLASS}
                      >
                        <option value="all">All Contacts</option>
                        <option value="active_only">Active Subscribers Only</option>
                        <option value="opted_out">Opted Out / DND Only</option>
                      </SalonSelect>
                    </div>
                  </SalonFilterDisclosureSection>

                  {/* #4 Conversation Status (Collapsed by default) */}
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
                        onChange={(e) => {
                          setPage(1);
                          setSelectedStatus(e.target.value);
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

                  {/* #5 Inactive Recall (Collapsed by default) */}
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

                  {/* #6 SLA Breached (Collapsed by default) */}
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

                  {/* #7 Owner (Opt-in when Lead Assignment is enabled) */}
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

                  {/* #8 Smart Segment Builder */}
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
                          onChange={setSmartSegment}
                          attributes={customAttributes}
                          compact
                        />
                      </div>
                    </SalonFilterDisclosureSection>
                  )}
                </div>
              </div>
            </SalonAdaptiveFilterDrawer>

            {/* 2. Center Main Column (Upper Toolbar + Bulk Bar + Directory Viewport) */}
            <div className="flex-1 min-w-0 space-y-2.5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-2.5">
              {/* Upper Tahoe Toolbar */}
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

                  <SalonToolbarSearch
                    value={searchInput}
                    onChange={setSearchInput}
                    placeholder="Search name, phone, email"
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[300px]"
                  />
                </div>

                {/* Trailing Controls */}
                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <SalonListPagination
                    totalItems={totalCount}
                    currentPage={page}
                    pageSize={dynamicPageSize}
                    onPageChange={setPage}
                    isAtlasMode={false}
                  />

                  <SalonToolbarOverflowMenu
                    hoverHighlightTone="default"
                    compact={
                      filterController.isToolbarCompact || isRightInspectorOpen
                        ? true
                        : undefined
                    }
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
                        hidden: !isAdmin,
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
                    viewToggle={{
                      layoutId: 'contacts-view-mode',
                      ariaLabel: 'View layout',
                      value: viewMode,
                      onChange: (next) => setViewMode(next as ContactViewMode),
                      options: [
                        {
                          value: 'table',
                          label: 'Table View',
                          title: 'Table View',
                          icon: <List className="w-3.5 h-3.5 shrink-0" />,
                        },
                        {
                          value: 'grid',
                          label: 'Grid View',
                          title: 'Grid View',
                          icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
                        },
                      ],
                    }}
                  />

                  <RoleGuard allowed={WRITE_ROLES}>
                    {inspectorMode !== 'add' && (
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="Add Contact"
                        mobileLabel="Add"
                        compact={filterController.isToolbarCompact || isRightInspectorOpen}
                        onClick={() => openPanel('add')}
                        title="Add Contact"
                      />
                    )}
                  </RoleGuard>
                </div>
              </SalonToolbarBar>

              {/* Contextual Bulk Actions Bar */}
              <AnimatePresence initial={false}>
                {selectedIds.size > 0 && (
                  <motion.div
                    key="contacts-bulk-bar"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="p-2.5 rounded-2xl salon-tahoe-toolbar flex flex-wrap items-center justify-between gap-2.5 shrink-0"
                  >
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {selectedIds.size} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set())}
                        className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={handleLaunchBroadcast}
                        className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Megaphone className="w-3 h-3 shrink-0" />
                        <span>Broadcast</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <RoleGuard allowed={WRITE_ROLES}>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Label name"
                            aria-label="Bulk label name"
                            value={bulkTagInput}
                            onChange={(e) => setBulkTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && bulkTagInput.trim()) {
                                e.preventDefault();
                                runBulkLabels('add');
                              }
                            }}
                            className="w-32 sm:w-36 h-8 px-2.5 text-xs rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30"
                          />
                          <button
                            type="button"
                            disabled={isBulkWorking || !bulkTagInput.trim()}
                            onClick={() => runBulkLabels('add')}
                            className="h-8 px-2.5 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white transition cursor-pointer disabled:opacity-45"
                          >
                            Add Label
                          </button>
                          <button
                            type="button"
                            disabled={isBulkWorking || !bulkTagInput.trim()}
                            onClick={() => runBulkLabels('remove')}
                            className="h-8 px-2.5 text-xs font-medium rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 transition cursor-pointer disabled:opacity-45"
                          >
                            Remove Label
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isBulkWorking}
                          onClick={() =>
                            runBulkAction('set_status', { chatStatus: 'resolved' })
                          }
                          className="h-8 px-2.5 text-xs font-medium rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 transition cursor-pointer disabled:opacity-45"
                        >
                          Mark Resolved
                        </button>

                        {leadAssignmentEnabled && (
                          <>
                            <button
                              ref={setBulkAssignBtnEl}
                              type="button"
                              disabled={isBulkWorking}
                              onClick={() => setIsBulkAssignOpen((prev) => !prev)}
                              className="h-8 px-2.5 text-xs font-medium rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                            >
                              <UserCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Assign Owner</span>
                            </button>

                            <TahoeAnchoredPopover
                              open={isBulkAssignOpen}
                              onClose={() => setIsBulkAssignOpen(false)}
                              anchorEl={bulkAssignBtnEl}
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
                                onClick={() => runBulkAssign(null)}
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
                                    onClick={() => runBulkAssign(agent.id)}
                                    className="w-full min-h-[32px] text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 whitespace-normal break-words leading-snug cursor-pointer"
                                  >
                                    {agent.name}
                                  </button>
                                ))}
                              </div>
                            </TahoeAnchoredPopover>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isBulkWorking}
                          onClick={() => runBulkAction('set_opt_out', { optOut: true })}
                          className="h-8 px-2.5 text-xs font-medium rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                        >
                          <Ban className="w-3 h-3 shrink-0" />
                          <span>Opt-Out</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBulkWorking}
                          onClick={() => runBulkAction('set_opt_out', { optOut: false })}
                          className="h-8 px-2.5 text-xs font-medium rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                        >
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>Re-Subscribe</span>
                        </button>

                        {availableWorkflows.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <SalonSelect
                              hoverHighlightTone="default"
                              value={selectedWorkflowId}
                              onChange={(e) => setSelectedWorkflowId(e.target.value)}
                              aria-label="Select workflow"
                              className="max-w-[172px] min-h-[32px] px-2.5 py-1 text-xs rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-800 dark:text-zinc-100"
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
                              onClick={runBulkEnrollWorkflow}
                              className="h-8 px-2.5 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                            >
                              <Play className="w-3 h-3 shrink-0" />
                              <span>Run Workflow</span>
                            </button>
                          </div>
                        )}
                      </RoleGuard>

                      <RoleGuard allowed={ADMIN_ROLES}>
                        <button
                          ref={setBulkDeleteBtnEl}
                          type="button"
                          disabled={isBulkWorking}
                          onClick={() => setIsBulkDeleteConfirmOpen(true)}
                          className="h-8 px-2.5 text-xs font-semibold rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Delete</span>
                        </button>
                      </RoleGuard>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Main Contacts Table / Grid Viewport */}
              <div
                className={`flex-1 min-w-0 lg:min-h-0 pb-1 @container ${
                  viewMode === 'table' && contacts.length > 0 && !isLoading
                    ? 'lg:flex lg:flex-col lg:overflow-hidden'
                    : 'lg:overflow-y-auto overscroll-contain scrollbar-none'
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
                      onClick={fetchContacts}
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
                ) : viewMode === 'table' ? (
                  /* ── TABLE VIEW ── */
                  <div className="@container h-fit max-h-full flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table
                        data-tahoe-grid-table="true"
                        className="w-full text-xs border-collapse"
                      >
                        <thead className="sticky top-0 z-10 backdrop-blur-sm">
                          <tr className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                            <th className="w-11 py-2.5 px-2 text-center align-middle whitespace-nowrap">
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
                            <th className="py-2.5 px-3 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                              Contact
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
                              Last Active
                            </th>
                            <th className="py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap">
                              Actions
                            </th>
                          </tr>
                        </thead>

                        <tbody className={isLoading ? 'opacity-60 transition-opacity' : ''}>
                          {contacts.map((cust) => {
                            const checked = selectedIds.has(cust._id);
                            const isInspected =
                              inspectedContact?._id === cust._id &&
                              (inspectorMode === 'detail' || inspectorMode === 'edit');
                            const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
                            const tags = extractTags(cust.tags);
                            const labelsText =
                              tags.length === 0
                                ? 'None'
                                : `${tags.slice(0, 4).join(', ')}${
                                    tags.length > 4 ? ` +${tags.length - 4}` : ''
                                  }`;
                            const lastActiveLabel = formatContactDate(cust.lastInteraction);
                            const initials = (cust.name || 'UC')
                              .split(/\s+/)
                              .map((part) => part[0] || '')
                              .join('')
                              .toUpperCase()
                              .slice(0, 2);

                            return (
                              <tr
                                key={cust._id}
                                onClick={() => handleInspectContact(cust)}
                                className={`cursor-pointer transition-colors ${
                                  isInspected
                                    ? 'bg-teal-50/75 dark:bg-teal-950/30'
                                    : checked
                                    ? 'bg-slate-900/[0.045] dark:bg-white/[0.06]'
                                    : 'hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]'
                                }`}
                              >
                                {/* Selection Checkbox */}
                                <td
                                  className="py-2.5 px-2 text-center align-middle"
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

                                {/* Primary Contact Cell (Left-aligned with @container labeled merges) */}
                                <td className="py-2.5 px-3 @[920px]:px-4 text-left align-middle">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-teal-700 dark:text-teal-300 flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5">
                                      {initials}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        <span className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                          {cust.name || 'Unnamed Contact'}
                                        </span>
                                        {cust.optOut && (
                                          <span className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                                            Opted Out
                                          </span>
                                        )}
                                        {cust.slaBreached && (
                                          <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-400">
                                            SLA
                                          </span>
                                        )}
                                      </div>

                                      {cust.email && (
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all leading-snug">
                                          {cust.email}
                                        </div>
                                      )}

                                      {/* Responsive Labeled Column Merges (Zero Horizontal Overflow) */}
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums break-words mt-0.5 @[640px]:hidden">
                                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                          Phone:
                                        </span>{' '}
                                        {cust.phone}
                                      </div>

                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-words mt-0.5 @[780px]:hidden">
                                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                          Labels:
                                        </span>{' '}
                                        {labelsText}
                                      </div>

                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 @[560px]:hidden">
                                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                          Window:
                                        </span>{' '}
                                        <span
                                          className={
                                            open24h
                                              ? 'text-teal-700 dark:text-teal-400 font-medium'
                                              : ''
                                          }
                                        >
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
                                  </div>
                                </td>

                                {/* Phone */}
                                <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle text-slate-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                                  {cust.phone}
                                </td>

                                {/* Labels */}
                                <td className="hidden @[780px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                                  {tags.length === 0 ? (
                                    <span className="text-slate-400 dark:text-zinc-500">None</span>
                                  ) : (
                                    <span className="break-words leading-snug">{labelsText}</span>
                                  )}
                                </td>

                                {/* Owner (Opt-in when Lead Assignment is active) */}
                                {leadAssignmentEnabled && (
                                  <td className="hidden @[840px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle">
                                    {cust.assignedTo ? (
                                      <span className="text-xs font-medium text-slate-700 dark:text-zinc-200 whitespace-normal break-words leading-snug">
                                        {resolveAssigneeObject(cust.assignedTo, teamAgents)?.name || 'Assigned'}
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
                                  <span
                                    className={
                                      open24h
                                        ? 'text-teal-700 dark:text-teal-400 font-semibold'
                                        : 'text-slate-500 dark:text-zinc-400 font-medium'
                                    }
                                  >
                                    {open24h ? '24h Active' : 'Template Only'}
                                  </span>
                                </td>

                                {/* Last Active */}
                                <td className="hidden @[900px]:table-cell py-2.5 px-2.5 @[920px]:px-3 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                  {lastActiveLabel}
                                </td>

                                {/* Single-Row Actions */}
                                <td
                                  className="py-2.5 px-2.5 @[920px]:px-3 text-center align-middle whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-nowrap items-center justify-center gap-1.5 whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => handleInspectContact(cust)}
                                      aria-label={`Inspect ${cust.name || cust.phone}`}
                                      data-tahoe-tooltip="Inspect & Edit"
                                      className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center transition cursor-pointer ${
                                        isInspected
                                          ? 'border-teal-600/40 dark:border-teal-400/40 bg-teal-600/10 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300'
                                          : 'border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      <ListChecks className="w-3.5 h-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => onOpenChat(cust)}
                                      data-tahoe-tooltip={`Open chat with ${
                                        cust.name || cust.phone
                                      }`}
                                      className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white text-[11.5px] font-medium inline-flex items-center gap-1 transition cursor-pointer"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                                      <span className="hidden @[480px]:inline">Chat</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setSelectedTemplateCustomer(cust)}
                                      data-tahoe-tooltip="Send approved Meta template"
                                      className="h-7 px-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 shadow-2xs transition cursor-pointer"
                                    >
                                      <Send className="w-3 h-3 shrink-0" />
                                      <span className="hidden @[520px]:inline">Template</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  /* ── GRID VIEW ── */
                  <div
                    className={`grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3 ${
                      isLoading ? 'opacity-60 transition-opacity' : ''
                    }`}
                  >
                    {contacts.map((cust) => {
                      const checked = selectedIds.has(cust._id);
                      const isInspected =
                        inspectedContact?._id === cust._id &&
                        (inspectorMode === 'detail' || inspectorMode === 'edit');
                      const open24h = isContactWindowActive(cust.lastMessageReceivedAt);
                      const tags = extractTags(cust.tags);
                      const initials = (cust.name || 'UC')
                        .split(/\s+/)
                        .map((part) => part[0] || '')
                        .join('')
                        .toUpperCase()
                        .slice(0, 2);

                      return (
                        <div
                          key={cust._id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleInspectContact(cust)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleInspectContact(cust);
                            }
                          }}
                          className={`rounded-2xl p-4 salon-tahoe-grid-card flex flex-col gap-3 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                            isInspected
                              ? 'ring-1 ring-slate-900/25 dark:ring-white/30 border-slate-400/80 dark:border-white/30'
                              : checked
                              ? 'ring-1 ring-teal-700/35 dark:ring-teal-400/35'
                              : ''
                          }`}
                        >
                          {/* Card Top Row */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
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
                              <div className="w-7 h-7 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-teal-700 dark:text-teal-300 flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5">
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                  {cust.name || 'Unnamed Contact'}
                                </h3>
                                <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 whitespace-normal break-words">
                                  {cust.phone}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`text-[11px] shrink-0 ${
                                open24h
                                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                                  : 'text-slate-500 dark:text-zinc-400 font-medium'
                              }`}
                            >
                              {open24h ? '24h Active' : 'Template'}
                            </span>
                          </div>

                          {/* Secondary Metadata */}
                          <div className="space-y-2">
                            {(cust.email || cust.optOut || cust.slaBreached) && (
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-slate-500 dark:text-zinc-400">
                                {cust.email && (
                                  <span className="break-all">{cust.email}</span>
                                )}
                                {cust.optOut && (
                                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                    Opted Out
                                  </span>
                                )}
                                {cust.slaBreached && (
                                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                    SLA Breached
                                  </span>
                                )}
                              </div>
                            )}

                            {tags.length > 0 && (
                              <div className="px-2.5 py-1.5 rounded-xl salon-tahoe-inset-well text-[11.5px] text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                                <span className="font-medium text-slate-500 dark:text-zinc-400">
                                  Labels:{' '}
                                </span>
                                {tags.join(', ')}
                              </div>
                            )}

                            {leadAssignmentEnabled && (
                              <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 whitespace-normal break-words leading-snug">
                                <UserCheck className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                                <span className="font-medium text-slate-500 dark:text-zinc-400">
                                  Owner:
                                </span>
                                <span>
                                  {resolveAssigneeObject(cust.assignedTo, teamAgents)?.name || 'Unassigned'}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Pinned Bottom Footer */}
                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words">
                              {formatContactDate(cust.lastInteraction)}
                            </span>

                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleInspectContact(cust)}
                                aria-label={`Inspect ${cust.name || cust.phone}`}
                                data-tahoe-tooltip="Inspect & Edit"
                                className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenChat(cust)}
                                aria-label={`Chat with ${cust.name || cust.phone}`}
                                data-tahoe-tooltip="Open Chat"
                                className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedTemplateCustomer(cust)}
                                aria-label={`Send template to ${cust.name || cust.phone}`}
                                data-tahoe-tooltip="Send Template"
                                className="h-7 px-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                              >
                                <Send className="w-3 h-3 shrink-0" />
                                <span>Template</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Adaptive Right Split Inspector (Slate for Details, Glass for Forms/Edit/Import/Labels) */}
            <SalonSplitInspector
              isOpen={isRightInspectorOpen}
              panelKey={inspectorPanelKey}
              onClose={closeInspector}
              ariaLabel={inspectorAriaLabel}
              surface={inspectorMode === 'detail' ? 'slate' : 'glass'}
              size="standard"
              workspaceId="contacts-workspace"
            >
              {renderInspectorContent()}
            </SalonSplitInspector>
          </div>
        </div>

        {/* Preserved Dispatch Template Modal */}
        {selectedTemplateCustomer && (
          <DispatchTemplateModal
            tenant={tenant}
            templates={approvedTemplates}
            defaultTemplate={approvedTemplates[0] || null}
            activeCustomer={selectedTemplateCustomer}
            onClose={() => setSelectedTemplateCustomer(null)}
            onSuccess={() => {
              showNotice(
                `Template dispatched to ${
                  selectedTemplateCustomer.name || selectedTemplateCustomer.phone
                }`,
                'success'
              );
              fetchContacts();
              window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
            }}
          />
        )}

        {/* Anchored Admin Bulk Delete Confirmation */}
        <TahoeConfirmPopover
          open={isBulkDeleteConfirmOpen}
          title={`Delete Selected Contacts (${selectedIds.size})`}
          description="Remove these contacts from your directory? Linked conversations will be archived."
          confirmLabel="Delete Contacts"
          tone="danger"
          accentTheme="teal"
          isBusy={isBulkWorking}
          anchorEl={bulkDeleteBtnEl}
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
