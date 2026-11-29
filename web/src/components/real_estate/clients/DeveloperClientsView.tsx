'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  AlertCircle,
  Clock,
  Columns3,
  Database,
  Download,
  ListChecks,
  Loader2,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Table as TableIcon,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiClient, getAuthToken } from '@/lib/api';
import type { WorkspaceId } from '@/hooks/useAdaptiveWorkspaceLayout';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { Customer, Tenant } from '@/types';
import {
  DeveloperClientsSummary,
  DeveloperStaffMember,
  RealEstateLead,
} from '@/types/realEstate';
import {
  BrokerAdaptiveFilterDrawer,
  BrokerFiltersToggleButton,
  BrokerListPagination,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  useBrokerFilterController,
  useSalonDynamicPageSize,
} from '../broker/BrokerFilterPrimitives';
import {
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_CONTENT_SURFACE,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from '../broker/BrokerTahoePrimitives';
import {
  BrokerClientsWorkspace,
  type BrokerClientsSectionKey,
} from '../broker/BrokerClientsWorkspace';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast,
} from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import { BatchModalMode, BatchPromoteAssignModal } from './BatchPromoteAssignModal';
import { CallQueueRunner } from './CallQueueRunner';
import { CallWorkflowModal } from './CallWorkflowModal';
import { ClientAddPagedPanel, type NewClientFormState } from './ClientAddPagedPanel';
import { ClientLeadDossierPanel } from './ClientLeadDossierDrawer';
import { ClientsFilterPanel } from './ClientsFilterPanel';
import { DatabaseBulkImportModal } from './DatabaseBulkImportModal';
import { DeveloperRegistrationModal } from './DeveloperRegistrationModal';
import { FloatingCallBar } from './FloatingCallBar';
import { QuickConvertDealModal, QuickSiteVisitModal } from './QuickHandoffModals';
import { SalesPulseRange, SalesTeamPulseView } from './SalesTeamPulseView';
import {
  CLIENT_STAGES,
  PRESET_SEGMENTS,
  formatSentimentLabel,
  formatShortDateTime,
  getRatingToneClass,
  getSentimentToneClass,
  getStageToneClass,
} from './clientHelpers';

interface DeveloperClientsViewProps {
  tenant?: Tenant | null;
  vertical?: 'developer_os' | 'broker_os';
  isDarkMode?: boolean;
  showKpiWidgets?: boolean;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

const SESSION_STATE_KEY = 'tharo_dev_clients_state_v1';
const PAGE_LIMIT = 15;

function readInitialSessionState(vertical: 'developer_os' | 'broker_os'): {
  section: BrokerClientsSectionKey;
  viewMode: 'table' | 'pipeline';
  deskScope: 'my' | 'team' | null;
  segmentFilter: string;
  batchFilter: string;
  stageFilter: string;
  assignedFilter: string;
  callModeFilter: string;
  ratingFilter: string;
} {
  const defaults = {
    section: 'lead' as BrokerClientsSectionKey,
    viewMode: 'table' as const,
    deskScope: null as 'my' | 'team' | null,
    segmentFilter: 'all',
    batchFilter: 'all',
    stageFilter: 'all',
    assignedFilter: 'all',
    callModeFilter: 'all',
    ratingFilter: 'all',
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = sessionStorage.getItem(`${SESSION_STATE_KEY}_${vertical}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rawSec = parsed.section;
    const resolvedSection: BrokerClientsSectionKey =
      rawSec === 'database'
        ? 'database'
        : rawSec === 'pulse'
        ? 'pulse'
        : vertical === 'broker_os' &&
          (rawSec === 'requirements' || rawSec === 'cp_tags' || rawSec === 'partners')
        ? rawSec
        : 'lead';
    return {
      section: resolvedSection,
      viewMode: parsed.viewMode === 'pipeline' ? 'pipeline' : 'table',
      deskScope:
        parsed.deskScope === 'my' ? 'my' : parsed.deskScope === 'team' ? 'team' : null,
      segmentFilter: typeof parsed.segmentFilter === 'string' ? parsed.segmentFilter : 'all',
      batchFilter: typeof parsed.batchFilter === 'string' ? parsed.batchFilter : 'all',
      stageFilter: typeof parsed.stageFilter === 'string' ? parsed.stageFilter : 'all',
      assignedFilter: typeof parsed.assignedFilter === 'string' ? parsed.assignedFilter : 'all',
      callModeFilter: typeof parsed.callModeFilter === 'string' ? parsed.callModeFilter : 'all',
      ratingFilter: typeof parsed.ratingFilter === 'string' ? parsed.ratingFilter : 'all',
    };
  } catch {
    return defaults;
  }
}

export const DeveloperClientsView: React.FC<DeveloperClientsViewProps> = ({
  tenant,
  vertical = 'developer_os',
  showKpiWidgets = true,
  onSelectCustomer,
  onNavigateToChats,
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const isCpOs = vertical === 'broker_os';
  const workspaceId: WorkspaceId = isCpOs ? 'broker-os-workspace' : 'developer-os-workspace';

  useTenantRealtimeEvents(tenant?.id);

  const initialState = useMemo(() => readInitialSessionState(vertical), [vertical]);

  // Workspace Section: Database vs Leads vs Channel Partner 2.0 tabs vs Sales Pulse
  const [section, setSection] = useState<BrokerClientsSectionKey>(initialState.section);
  const [viewMode, setViewMode] = useState<'table' | 'pipeline'>(initialState.viewMode);
  const [deskScope, setDeskScope] = useState<'my' | 'team'>(initialState.deskScope || 'team');
  const [pulseRange, setPulseRange] = useState<SalesPulseRange>('30d');
  const [pulseRefreshTick, setPulseRefreshTick] = useState(0);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    email: string;
    role: string;
  } | null>(null);

  // Data + Stale-While-Fetching state
  const [records, setRecords] = useState<RealEstateLead[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [summary, setSummary] = useState<DeveloperClientsSummary>({
    databaseCount: 0,
    notInLeadsCount: 0,
    notInContactsCount: 0,
    leadsCount: 0,
    unassignedLeadsCount: 0,
    twilioCalledCount: 0,
    manualCalledCount: 0,
    segments: [],
    batches: [],
  });
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);

  // Filters + 250ms debounced search
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState<'all' | 'not_in_leads' | 'in_leads'>(
    'all'
  );
  const [contactStatusFilter, setContactStatusFilter] = useState<
    'all' | 'in_contacts' | 'not_in_contacts'
  >('all');
  const [segmentFilter, setSegmentFilter] = useState(initialState.segmentFilter);
  const [batchFilter, setBatchFilter] = useState(initialState.batchFilter);
  const [stageFilter, setStageFilter] = useState(initialState.stageFilter);
  const [assignedFilter, setAssignedFilter] = useState(initialState.assignedFilter);
  const [callModeFilter, setCallModeFilter] = useState(initialState.callModeFilter);
  const [ratingFilter, setRatingFilter] = useState(initialState.ratingFilter);
  const [page, setPage] = useState(1);

  // Selection & anchored batch confirmation
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchConfirmTarget, setBatchConfirmTarget] = useState<{
    action: 'demote' | 'delete';
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isRunningBatchAction, setIsRunningBatchAction] = useState(false);
  const [addingContactIds, setAddingContactIds] = useState<Record<string, boolean>>({});

  // Right Split Inspector (`add` or `dossier`)
  const [rightMode, setRightMode] = useState<'add' | 'dossier' | null>(null);
  const [dossierLead, setDossierLead] = useState<RealEstateLead | null>(null);

  // Auxiliary Action Modals / Bars
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [batchModalState, setBatchModalState] = useState<{ open: boolean; mode: BatchModalMode }>({
    open: false,
    mode: 'promote',
  });
  const [callModalState, setCallModalState] = useState<{
    open: boolean;
    mode: 'twilio' | 'manual';
    lead: RealEstateLead | null;
  }>({ open: false, mode: 'twilio', lead: null });
  const [floatingCallState, setFloatingCallState] = useState<{
    lead: RealEstateLead | null;
    mode: 'twilio' | 'manual';
  }>({ lead: null, mode: 'twilio' });
  const [callQueueState, setCallQueueState] = useState<{
    open: boolean;
    selectedIds: string[];
  }>({ open: false, selectedIds: [] });
  const [quickVisitLead, setQuickVisitLead] = useState<RealEstateLead | null>(null);
  const [quickDealLead, setQuickDealLead] = useState<RealEstateLead | null>(null);
  const [registerLead, setRegisterLead] = useState<RealEstateLead | null>(null);
  const [nowTs, setNowTs] = useState(0);

  const [duplicateConflict, setDuplicateConflict] = useState<RealEstateLead | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newContact, setNewContact] = useState<NewClientFormState>({
    name: '',
    phone: '',
    email: '',
    interestedProject: '',
    budgetMin: '40000000',
    budgetMax: '90000000',
    currency: 'INR',
    country: 'IN',
    source: 'Walk-in',
    assignedAgentName: '',
    autoAssignRoundRobin: false,
    addToContacts: true,
    segmentsText: '',
    notes: '',
  });

  const isRightInspectorOpen =
    section !== 'pulse' &&
    (rightMode === 'add' || (rightMode === 'dossier' && Boolean(dossierLead)));

  const filterController = useBrokerFilterController(
    `tharo_clients_filter_rail_${vertical}`,
    true,
    isRightInspectorOpen,
    workspaceId
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    hasKpiRow: showKpiWidgets,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen,
    tableRowHeight: 62,
  });
  const effectivePageLimit = isCpOs ? dynamicPageSize : PAGE_LIMIT;

  useEffect(() => {
    const t = setTimeout(() => setNowTs(Date.now()), 0);
    return () => clearTimeout(t);
  }, [records]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        `${SESSION_STATE_KEY}_${vertical}`,
        JSON.stringify({
          section,
          viewMode,
          deskScope,
          segmentFilter,
          batchFilter,
          stageFilter,
          assignedFilter,
          callModeFilter,
          ratingFilter,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    vertical,
    section,
    viewMode,
    deskScope,
    segmentFilter,
    batchFilter,
    stageFilter,
    assignedFilter,
    callModeFilter,
    ratingFilter,
  ]);

  const hasSavedDeskScope = Boolean(initialState.deskScope);
  useEffect(() => {
    let active = true;
    apiClient('/api/agents/me')
      .then((res) => {
        if (!active || !res?.user) return;
        const u = res.user as {
          _id?: string;
          name?: string;
          displayName?: string;
          email?: string;
          role?: string;
        };
        const role = String(u.role || 'TENANT_ADMIN');
        setCurrentUser({
          id: String(u._id || ''),
          name: String(u.displayName || u.name || u.email || 'Sales Advisor'),
          email: String(u.email || ''),
          role,
        });
        if (!hasSavedDeskScope && role === 'AGENT') {
          setDeskScope('my');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hasSavedDeskScope]);

  const loadStaff = useCallback(async () => {
    try {
      const res = await apiClient(`/api/real-estate/leads/staff?vertical=${vertical}`, {
        headers: { 'x-active-vertical': vertical },
      });
      if (Array.isArray(res?.staff)) {
        setStaffList(res.staff);
      }
    } catch {
      setStaffList([]);
    }
  }, [vertical]);

  const loadClients = useCallback(async () => {
    if (section !== 'database' && section !== 'lead') return;
    setIsRefreshing(true);
    try {
      const params = new URLSearchParams({
        vertical,
        recordType: section,
        page: String(page),
        limit: String(effectivePageLimit),
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (segmentFilter !== 'all') params.set('segment', segmentFilter);
      if (batchFilter !== 'all') params.set('batchName', batchFilter);
      if (section === 'database' && leadStatusFilter !== 'all') {
        params.set('leadStatus', leadStatusFilter);
      }
      if (contactStatusFilter !== 'all') {
        params.set('contactStatus', contactStatusFilter);
      }
      if (section === 'lead') {
        if (deskScope === 'my') params.set('deskScope', 'my');
        if (stageFilter !== 'all') params.set('stage', stageFilter);
        if (deskScope === 'team' && assignedFilter !== 'all') {
          params.set('assignedAgent', assignedFilter);
        }
        if (callModeFilter !== 'all') params.set('callMode', callModeFilter);
        if (ratingFilter !== 'all') params.set('rating', ratingFilter);
      }

      const res = await apiClient(`/api/real-estate/leads?${params.toString()}`, {
        headers: { 'x-active-vertical': vertical },
      });
      setRecords(Array.isArray(res?.leads) ? res.leads : []);
      if (res?.pagination) setPagination(res.pagination);
      if (res?.summary) setSummary(res.summary);
      setHasLoadedOnce(true);
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Could not load clients.'), 'error');
    } finally {
      setIsRefreshing(false);
    }
  }, [
    vertical,
    section,
    page,
    effectivePageLimit,
    debouncedSearch,
    leadStatusFilter,
    contactStatusFilter,
    segmentFilter,
    batchFilter,
    stageFilter,
    assignedFilter,
    deskScope,
    callModeFilter,
    ratingFilter,
    showToast,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadStaff();
    }, 0);
    return () => clearTimeout(t);
  }, [loadStaff]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadClients();
    }, 0);
    return () => clearTimeout(t);
  }, [loadClients]);

  useEffect(() => {
    const onUpdated = () => {
      void loadClients();
      setPulseRefreshTick((v) => v + 1);
    };
    window.addEventListener('tharo:metadata_updated', onUpdated);
    window.addEventListener('tharo:broker_data_updated', onUpdated);
    window.addEventListener('salon-data-updated', onUpdated);
    return () => {
      window.removeEventListener('tharo:metadata_updated', onUpdated);
      window.removeEventListener('tharo:broker_data_updated', onUpdated);
      window.removeEventListener('salon-data-updated', onUpdated);
    };
  }, [loadClients]);

  const handleSwitchSection = (nextSection: BrokerClientsSectionKey) => {
    setSection(nextSection);
    setSelectedIds([]);
    setPage(1);
    if (nextSection !== 'database' && nextSection !== 'lead') {
      setRightMode(null);
      setDossierLead(null);
    }
  };

  const openDossierInspector = (lead: RealEstateLead) => {
    setDossierLead(lead);
    setRightMode('dossier');
  };

  const openAddInspector = () => {
    setDuplicateConflict(null);
    setDossierLead(null);
    setRightMode('add');
  };

  const closeRightInspector = () => {
    setRightMode(null);
    setDossierLead(null);
  };

  const allSegmentOptions = useMemo(() => {
    const set = new Set<string>(PRESET_SEGMENTS);
    summary.segments.forEach((s) => set.add(s.name));
    return Array.from(set);
  }, [summary.segments]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (segmentFilter !== 'all') count++;
    if (batchFilter !== 'all') count++;
    if (section === 'database') {
      if (leadStatusFilter !== 'all') count++;
      if (contactStatusFilter !== 'all') count++;
    } else if (section === 'lead') {
      if (stageFilter !== 'all') count++;
      if (deskScope === 'team' && assignedFilter !== 'all') count++;
      if (callModeFilter !== 'all') count++;
      if (ratingFilter !== 'all') count++;
    }
    return count;
  }, [
    section,
    segmentFilter,
    batchFilter,
    leadStatusFilter,
    contactStatusFilter,
    stageFilter,
    deskScope,
    assignedFilter,
    callModeFilter,
    ratingFilter,
  ]);

  const hasActiveFilters = Boolean(debouncedSearch) || activeFilterCount > 0;

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setLeadStatusFilter('all');
    setContactStatusFilter('all');
    setSegmentFilter('all');
    setBatchFilter('all');
    setStageFilter('all');
    setAssignedFilter('all');
    setCallModeFilter('all');
    setRatingFilter('all');
    setPage(1);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === records.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(records.map((r) => r._id));
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExportCsv = async (onlySelected = false) => {
    try {
      const params = new URLSearchParams({
        vertical,
        recordType: section === 'database' ? 'database' : 'lead',
      });
      if (onlySelected && selectedIds.length > 0) {
        params.set('ids', selectedIds.join(','));
      } else {
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (section === 'database' && leadStatusFilter !== 'all') {
          params.set('leadStatus', leadStatusFilter);
        }
        if (segmentFilter !== 'all') params.set('segment', segmentFilter);
        if (batchFilter !== 'all') params.set('batchName', batchFilter);
        if (section === 'lead' && stageFilter !== 'all') params.set('stage', stageFilter);
        if (section === 'lead' && assignedFilter !== 'all') {
          params.set('assignedAgent', assignedFilter);
        }
      }

      const token = await getAuthToken();
      const response = await fetch(`/api/real-estate/leads/export?${params.toString()}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-active-vertical': vertical,
        },
      });
      if (!response.ok) throw new Error('Export request failed.');
      const csvBlob = await response.blob();
      const url = URL.createObjectURL(csvBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${
        isCpOs ? 'channel-partner' : 'developer'
      }-clients-${section}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(
        `Exported ${
          onlySelected ? selectedIds.length : pagination.total || records.length
        } record(s) to CSV.`
      );
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Failed to export CSV.'), 'error');
    }
  };

  const handleInlineAssign = async (lead: RealEstateLead, staffName: string) => {
    const previousLead = lead;
    const member = staffList.find((s) => s.name === staffName);
    const optimisticLead: RealEstateLead = {
      ...lead,
      assignedAgentName: staffName || undefined,
      assignedAgentId: member && !member.id.startsWith('roster:') ? member.id : '',
    };
    setRecords((prev) => prev.map((r) => (r._id === lead._id ? optimisticLead : r)));

    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}`, {
        method: 'PUT',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          assignedAgentName: staffName,
          assignedAgentId: member && !member.id.startsWith('roster:') ? member.id : '',
        }),
      });
      if (res?.lead) {
        setRecords((prev) => prev.map((r) => (r._id === lead._id ? res.lead : r)));
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
      showToast(staffName ? `Assigned ${lead.name} to ${staffName}.` : `Unassigned ${lead.name}.`);
    } catch (err: unknown) {
      setRecords((prev) => prev.map((r) => (r._id === lead._id ? previousLead : r)));
      showToast(extractErrorMessage(err, 'Could not assign staff.'), 'error');
    }
  };

  const handleInlineStage = async (lead: RealEstateLead, nextStage: RealEstateLead['stage']) => {
    const previousLead = lead;
    setRecords((prev) => prev.map((r) => (r._id === lead._id ? { ...r, stage: nextStage } : r)));
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}`, {
        method: 'PUT',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({ stage: nextStage }),
      });
      if (res?.lead) {
        setRecords((prev) => prev.map((r) => (r._id === lead._id ? res.lead : r)));
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
      showToast(`Moved ${lead.name} to ${nextStage}.`);
    } catch (err: unknown) {
      setRecords((prev) => prev.map((r) => (r._id === lead._id ? previousLead : r)));
      showToast(extractErrorMessage(err, 'Could not update stage.'), 'error');
    }
  };

  const handleOpenInChats = async (lead: RealEstateLead) => {
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}/sync-chat`, {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
      });
      if (res?.customer) {
        onSelectCustomer?.(res.customer);
        onNavigateToChats?.();
      } else {
        showToast('Contact synced to Chats.', 'info');
      }
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Could not open Chats thread.'), 'error');
    }
  };

  const handleAddToContacts = async (ids: string[]) => {
    if (ids.length === 0) return;
    const busyMap: Record<string, boolean> = {};
    ids.forEach((id) => {
      busyMap[id] = true;
    });
    setAddingContactIds((prev) => ({ ...prev, ...busyMap }));
    try {
      const res = await apiClient('/api/real-estate/leads/batch-add-to-contacts', {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({ vertical, ids }),
      });
      setRecords((prev) =>
        prev.map((r) => (ids.includes(r._id) ? { ...r, inContacts: true } : r))
      );
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      void loadClients();
      showToast(`Added ${res?.addedCount || ids.length} client(s) to Contacts.`);
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Could not add to Contacts.'), 'error');
    } finally {
      setAddingContactIds((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          delete next[id];
        });
        return next;
      });
    }
  };

  const handleConfirmBatchDemoteOrDelete = async () => {
    if (!batchConfirmTarget || selectedIds.length === 0) return;
    setIsRunningBatchAction(true);
    try {
      if (batchConfirmTarget.action === 'demote') {
        const res = await apiClient('/api/real-estate/leads/batch-demote', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({ vertical, ids: selectedIds }),
        });
        showToast(`Moved ${res.movedCount || selectedIds.length} lead(s) back to Database.`);
      } else {
        const res = await apiClient('/api/real-estate/leads/batch-delete', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({ vertical, ids: selectedIds }),
        });
        showToast(
          `Deleted ${res.deletedCount || selectedIds.length} record(s) from Database${
            res.deletedContactsCount ? ` and ${res.deletedContactsCount} from Contacts` : ''
          }.`
        );
      }
      setSelectedIds([]);
      setBatchConfirmTarget(null);
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      void loadClients();
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Batch action failed.'), 'error');
    } finally {
      setIsRunningBatchAction(false);
    }
  };

  const handleCreateSingle = async (duplicateStrategy: 'reject' | 'merge' = 'reject') => {
    if (!newContact.name.trim() || !newContact.phone.trim()) {
      showToast('Name and phone number are required.', 'error');
      return;
    }
    setIsCreating(true);
    setDuplicateConflict(null);
    try {
      const staffMember = staffList.find((s) => s.name === newContact.assignedAgentName);
      const segments = newContact.segmentsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const targetSection = section === 'database' ? 'database' : 'lead';
      const token = await getAuthToken();
      const rawRes = await fetch('/api/real-estate/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-active-vertical': vertical,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          vertical,
          recordType: targetSection,
          name: newContact.name.trim(),
          phone: newContact.phone.trim(),
          email: newContact.email.trim() || undefined,
          interestedProject: newContact.interestedProject.trim() || undefined,
          budgetMin: Number(newContact.budgetMin || 0),
          budgetMax: Number(newContact.budgetMax || 0),
          currency: newContact.currency,
          country: newContact.country,
          source: newContact.source,
          assignedAgentName:
            targetSection === 'lead' && !newContact.autoAssignRoundRobin
              ? newContact.assignedAgentName || undefined
              : undefined,
          assignedAgentId:
            targetSection === 'lead' &&
            !newContact.autoAssignRoundRobin &&
            staffMember &&
            !staffMember.id.startsWith('roster:')
              ? staffMember.id
              : undefined,
          autoAssignRoundRobin: targetSection === 'lead' && newContact.autoAssignRoundRobin,
          addToContacts: targetSection === 'lead' ? true : newContact.addToContacts,
          duplicateStrategy,
          segments,
          notes: newContact.notes.trim() || undefined,
        }),
      });

      const body = await rawRes.json().catch(() => ({}));
      if (rawRes.status === 409 && body?.code === 'DUPLICATE_CLIENT' && body?.existingLead) {
        setDuplicateConflict(body.existingLead as RealEstateLead);
        return;
      }
      if (!rawRes.ok) {
        throw new Error(body?.error || 'Failed to save contact.');
      }

      setRightMode(null);
      setDuplicateConflict(null);
      setNewContact({
        name: '',
        phone: '',
        email: '',
        interestedProject: '',
        budgetMin: '40000000',
        budgetMax: '90000000',
        currency: 'INR',
        country: 'IN',
        source: 'Walk-in',
        assignedAgentName: '',
        autoAssignRoundRobin: false,
        addToContacts: true,
        segmentsText: '',
        notes: '',
      });
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      void loadClients();
      showToast(
        body?.merged
          ? 'Updated existing client record and synced with Chats.'
          : targetSection === 'database'
          ? 'Added contact to Database.'
          : 'Lead created and synced to Chats.'
      );
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Failed to save contact.'), 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const sectionOptions = useMemo<
    Array<{ value: BrokerClientsSectionKey; label: string }>
  >(
    () =>
      isCpOs
        ? [
            { value: 'database', label: 'Database' },
            { value: 'lead', label: 'Leads' },
            { value: 'requirements', label: 'Requirements' },
            { value: 'cp_tags', label: 'CP Tags' },
            { value: 'partners', label: 'Partners' },
            { value: 'pulse', label: 'Pulse' },
          ]
        : [
            { value: 'database', label: 'Database' },
            { value: 'lead', label: 'Leads' },
            { value: 'pulse', label: 'Sales Pulse' },
          ],
    [isCpOs]
  );

  const pulseRangeOptions = useMemo(
    () => [
      { value: 'today' as const, label: 'Today' },
      { value: '7d' as const, label: '7 Days' },
      { value: '30d' as const, label: '30 Days' },
      { value: 'all' as const, label: 'All Time' },
    ],
    []
  );

  const staffOptions = useMemo(
    () => [
      { value: '', label: 'Unassigned' },
      ...staffList.map((s) => ({ value: s.name, label: s.name })),
    ],
    [staffList]
  );

  const stageOptions = useMemo(
    () => CLIENT_STAGES.map((st) => ({ value: st, label: st })),
    []
  );

  const overflowItems = useMemo(
    () => [
      {
        id: 'call-queue',
        label: 'Start Call Queue',
        icon: <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />,
        hidden: section !== 'lead',
        onClick: () => setCallQueueState({ open: true, selectedIds: [] }),
        tooltip: 'Start Call Queue',
      },
      {
        id: 'bulk-import',
        label: 'Bulk Import',
        icon: <Upload className="w-3.5 h-3.5" />,
        hidden: section === 'pulse',
        onClick: () => setImportModalOpen(true),
        tooltip: 'Bulk Import CSV',
      },
      {
        id: 'export-csv',
        label: 'Export CSV',
        icon: <Download className="w-3.5 h-3.5" />,
        hidden: section === 'pulse',
        onClick: () => void handleExportCsv(false),
        tooltip: 'Export CSV',
      },
      {
        id: 'refresh',
        label: 'Refresh',
        icon: <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />,
        onClick: () => {
          if (section === 'pulse') {
            setPulseRefreshTick((t) => t + 1);
          } else {
            void loadClients();
          }
        },
        tooltip: 'Refresh Clients',
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [section, isRefreshing, loadClients]
  );

  const viewToggleConfig = useMemo(
    () =>
      section === 'lead'
        ? {
            value: viewMode,
            layoutId: 'clients-lead-view-mode',
            ariaLabel: 'Leads view mode',
            onChange: (next: string) => setViewMode(next === 'pipeline' ? 'pipeline' : 'table'),
            options: [
              { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5" /> },
              {
                value: 'pipeline',
                label: 'Pipeline View',
                icon: <Columns3 className="w-3.5 h-3.5" />,
              },
            ],
          }
        : undefined,
    [section, viewMode]
  );

  if (
    isCpOs &&
    (section === 'requirements' || section === 'cp_tags' || section === 'partners')
  ) {
    return (
      <>
        <ReToastBanner toast={toast} onClose={clearToast} />
        <BrokerClientsWorkspace
          section={section}
          sectionOptions={sectionOptions}
          onChangeSection={handleSwitchSection}
          showKpiWidgets={showKpiWidgets}
          staffList={staffList}
          onNotify={showToast}
        />
      </>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none">
        <ReToastBanner toast={toast} onClose={clearToast} />

        {/* Collapsible 4-col KPI Strip (Database & Leads) */}
        {section !== 'pulse' && (
          <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
            {section === 'database' ? (
              <>
                <BrokerKpiCard
                  label="Universal Database"
                  value={summary.databaseCount}
                  subtext="Synced across Contacts & Chats"
                  icon={<Database className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                  isActive={false}
                  onClick={resetAllFilters}
                />
                <BrokerKpiCard
                  label="Not in Leads Yet"
                  value={
                    summary.notInLeadsCount ?? Math.max(0, summary.databaseCount - summary.leadsCount)
                  }
                  subtext="Ready to promote"
                  icon={<UserPlus className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
                  isActive={leadStatusFilter === 'not_in_leads'}
                  onClick={() => {
                    setLeadStatusFilter((prev) =>
                      prev === 'not_in_leads' ? 'all' : 'not_in_leads'
                    );
                    setPage(1);
                  }}
                />
                <BrokerKpiCard
                  label="In Active Leads"
                  value={summary.leadsCount}
                  subtext="Active sales pipeline"
                  icon={<Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                  isActive={leadStatusFilter === 'in_leads'}
                  onClick={() => {
                    setLeadStatusFilter((prev) => (prev === 'in_leads' ? 'all' : 'in_leads'));
                    setPage(1);
                  }}
                />
                <BrokerKpiCard
                  label="Not in Contacts"
                  value={summary.notInContactsCount ?? 0}
                  subtext="Retained in database only"
                  icon={<Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
                  isActive={contactStatusFilter === 'not_in_contacts'}
                  onClick={() => {
                    setContactStatusFilter((prev) =>
                      prev === 'not_in_contacts' ? 'all' : 'not_in_contacts'
                    );
                    setPage(1);
                  }}
                />
              </>
            ) : (
              <>
                <BrokerKpiCard
                  label="Active Leads"
                  value={summary.leadsCount}
                  subtext="Click to reset filters"
                  icon={<Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                  isActive={false}
                  onClick={resetAllFilters}
                />
                <BrokerKpiCard
                  label="Unassigned"
                  value={summary.unassignedLeadsCount}
                  subtext="Pending advisor routing"
                  icon={<UserPlus className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
                  isActive={assignedFilter === 'unassigned'}
                  onClick={() => {
                    setDeskScope('team');
                    setAssignedFilter((prev) => (prev === 'unassigned' ? 'all' : 'unassigned'));
                    setPage(1);
                  }}
                />
                <BrokerKpiCard
                  label={isCpOs ? '15m TAT Breached' : 'Twilio Transcribed'}
                  value={isCpOs ? summary.tatBreachedCount ?? 0 : summary.twilioCalledCount}
                  subtext={isCpOs ? 'Needs immediate call' : 'AI call summaries logged'}
                  icon={
                    isCpOs ? (
                      <Clock className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                    ) : (
                      <PhoneCall className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )
                  }
                  isActive={callModeFilter === (isCpOs ? 'tat_breached' : 'twilio')}
                  onClick={() => {
                    setCallModeFilter((prev) =>
                      prev === (isCpOs ? 'tat_breached' : 'twilio')
                        ? 'all'
                        : isCpOs
                        ? 'tat_breached'
                        : 'twilio'
                    );
                    setPage(1);
                  }}
                />
                <BrokerKpiCard
                  label="Overdue Follow-Ups"
                  value={summary.overdueFollowUpsCount ?? 0}
                  subtext="Past scheduled callback"
                  icon={<AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400" />}
                  isActive={callModeFilter === 'overdue'}
                  onClick={() => {
                    setCallModeFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'));
                    setPage(1);
                  }}
                />
              </>
            )}
          </BrokerKpiStrip>
        )}

        {/* Tri-Pane Workspace Row */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          {/* Left Adaptive Filter Drawer */}
          {section !== 'pulse' && (
            <BrokerAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              ariaLabel="Clients Filters"
            >
              <ClientsFilterPanel
                mode={filterController.mode}
                section={section === 'database' ? 'database' : 'lead'}
                isCpOs={isCpOs}
                onCloseDrawer={
                  filterController.mode === 'docked'
                    ? filterController.toggleFilters
                    : filterController.closeOverlay
                }
                leadStatusFilter={leadStatusFilter}
                onLeadStatusChange={(val) => {
                  setLeadStatusFilter(val);
                  setPage(1);
                }}
                contactStatusFilter={contactStatusFilter}
                onContactStatusChange={(val) => {
                  setContactStatusFilter(val);
                  setPage(1);
                }}
                deskScope={deskScope}
                onDeskScopeChange={(val) => {
                  setDeskScope(val);
                  setPage(1);
                }}
                assignedFilter={assignedFilter}
                onAssignedChange={(val) => {
                  setAssignedFilter(val);
                  setPage(1);
                }}
                staffList={staffList}
                stageFilter={stageFilter}
                onStageChange={(val) => {
                  setStageFilter(val);
                  setPage(1);
                }}
                callModeFilter={callModeFilter}
                onCallModeChange={(val) => {
                  setCallModeFilter(val);
                  setPage(1);
                }}
                ratingFilter={ratingFilter}
                onRatingChange={(val) => {
                  setRatingFilter(val);
                  setPage(1);
                }}
                segmentFilter={segmentFilter}
                onSegmentChange={(val) => {
                  setSegmentFilter(val);
                  setPage(1);
                }}
                allSegmentOptions={allSegmentOptions}
                batchFilter={batchFilter}
                onBatchChange={(val) => {
                  setBatchFilter(val);
                  setPage(1);
                }}
                batches={summary.batches}
                activeFilterCount={activeFilterCount}
                onResetAll={resetAllFilters}
              />
            </BrokerAdaptiveFilterDrawer>
          )}

          {/* Center Workspace Column */}
          <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            {/* Unified Upper Concentric Toolbar */}
            <BrokerToolbarBar
              nowrap
              compactThreshold={isCpOs ? 900 : 820}
              workspaceId={workspaceId}
              className="shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                {section !== 'pulse' && !filterController.isInlineDocked && (
                  <BrokerFiltersToggleButton
                    isOpen={filterController.isOverlayOpen}
                    activeCount={activeFilterCount}
                    onClick={filterController.toggleFilters}
                  />
                )}
                <BrokerSegmentedControl
                  layoutId="clients-section-tabs"
                  options={sectionOptions}
                  value={section}
                  onChange={handleSwitchSection}
                  ariaLabel="Clients section"
                  equalWidth={false}
                />
                {section === 'pulse' ? (
                  <BrokerSegmentedControl
                    layoutId="clients-pulse-range"
                    options={pulseRangeOptions}
                    value={pulseRange}
                    onChange={setPulseRange}
                    ariaLabel="Sales Pulse time scope"
                    equalWidth={false}
                  />
                ) : (
                  <BrokerToolbarSearch
                    value={searchInput}
                    onChange={setSearchInput}
                    placeholder="Search name, phone, project or summary"
                    surface="toolbar"
                    compact={filterController.isSearchCompact}
                  />
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {section !== 'pulse' && (
                  <BrokerListPagination
                    page={pagination.page}
                    totalItems={pagination.total}
                    pageSize={pagination.limit || effectivePageLimit}
                    onPageChange={(next) => {
                      setPage(next);
                      setSelectedIds([]);
                    }}
                  />
                )}
                <BrokerToolbarOverflowMenu items={overflowItems} viewToggle={viewToggleConfig} />
                {section === 'pulse' ? (
                  <BrokerToolbarPrimaryButton
                    icon={<PhoneCall className="w-3.5 h-3.5" />}
                    label="Start Call Queue"
                    mobileLabel="Queue"
                    onClick={() => setCallQueueState({ open: true, selectedIds: [] })}
                  />
                ) : (
                  rightMode !== 'add' && (
                    <BrokerToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label={section === 'database' ? 'Add Contact' : 'Add Lead'}
                      mobileLabel="Add"
                      onClick={() => openAddInspector()}
                    />
                  )
                )}
              </div>
            </BrokerToolbarBar>

            {/* Batch Multi-Select Bar */}
            {section !== 'pulse' && selectedIds.length > 0 && (
              <div className="px-3.5 py-2 rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/35 border border-emerald-200/90 dark:border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums">
                  {selectedIds.length} selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {section === 'database' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setBatchModalState({ open: true, mode: 'promote' })}
                        className={CP_PRIMARY_BTN}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send to Leads &amp; Assign</span>
                      </button>
                      {records.some((r) => selectedIds.includes(r._id) && !r.inContacts) && (
                        <button
                          type="button"
                          onClick={() => {
                            const missingIds = selectedIds.filter(
                              (id) => !records.find((r) => r._id === id)?.inContacts
                            );
                            void handleAddToContacts(missingIds);
                          }}
                          className={CP_SECONDARY_BTN}
                        >
                          <UserPlus className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Add to Contacts</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setCallQueueState({ open: true, selectedIds: [...selectedIds] })
                        }
                        className={CP_PRIMARY_BTN}
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Call ({selectedIds.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchModalState({ open: true, mode: 'assign' })}
                        className={CP_SECONDARY_BTN}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Assign Staff</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) =>
                          setBatchConfirmTarget({ action: 'demote', anchorEl: e.currentTarget })
                        }
                        className={CP_SECONDARY_BTN}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Demote</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setBatchModalState({ open: true, mode: 'segment' })}
                    className={CP_SECONDARY_BTN}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>Segments</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportCsv(true)}
                    className={CP_SECONDARY_BTN}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      setBatchConfirmTarget({ action: 'delete', anchorEl: e.currentTarget })
                    }
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-rose-300/90 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 bg-white dark:bg-[#1a1a20] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    aria-label="Clear selection"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Main Content Area */}
            {section === 'pulse' ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain @container pr-0.5">
                <SalesTeamPulseView
                  vertical={vertical}
                  range={pulseRange}
                  refreshTick={pulseRefreshTick}
                  showKpiWidgets={showKpiWidgets}
                  onDrillToRep={(repName) => {
                    setDeskScope('team');
                    setAssignedFilter(repName);
                    setSection('lead');
                    setPage(1);
                  }}
                  onDrillToBatch={(bName) => {
                    setBatchFilter(bName);
                    setSection('lead');
                    setPage(1);
                  }}
                  onStartCall={(lead) => setFloatingCallState({ lead, mode: 'twilio' })}
                  onNotify={showToast}
                />
              </div>
            ) : (
              <div
                className={`${CP_CONTENT_SURFACE} flex-1 min-h-0 flex flex-col overflow-hidden`}
              >
                {!hasLoadedOnce && isRefreshing ? (
                  <div className="flex-1 flex items-center justify-center p-12 gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span>Loading clients</span>
                  </div>
                ) : records.length === 0 ? (
                  <div className="p-6 flex-1 flex flex-col items-center justify-center gap-3">
                    <ReEmptyState
                      icon={<Users className="w-5 h-5" />}
                      title={
                        section === 'database'
                          ? 'No Database prospects match these filters'
                          : 'No Leads match these filters'
                      }
                      description={
                        section === 'database'
                          ? 'Import a CSV spreadsheet of contacts to segment and batch promote into Leads.'
                          : 'Promote contacts from Database or add a new lead directly.'
                      }
                    />
                    <div className="flex flex-wrap justify-center gap-2">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className={CP_SECONDARY_BTN}
                        >
                          Clear Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setImportModalOpen(true)}
                        className={CP_SECONDARY_BTN}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Bulk Import CSV</span>
                      </button>
                      {section === 'lead' && summary.databaseCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSwitchSection('database')}
                          className={CP_PRIMARY_BTN}
                        >
                          <span>Open Database ({summary.databaseCount})</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : section === 'database' ? (
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                    <table data-tahoe-grid-table="true" className="w-full text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#191a20]/95 backdrop-blur-sm text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        <tr>
                          <th className="w-10 px-2.5 py-2.5 text-center align-middle">
                            <input
                              type="checkbox"
                              checked={records.length > 0 && selectedIds.length === records.length}
                              onChange={toggleSelectAll}
                              aria-label="Select all database contacts"
                              className="rounded border-slate-300 text-emerald-600 focus:ring-0"
                            />
                          </th>
                          <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Contact
                          </th>
                          <th className="hidden @[540px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Lead Status
                          </th>
                          <th className="hidden @[680px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Project &amp; Budget
                          </th>
                          <th className="hidden @[820px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Batch &amp; Source
                          </th>
                          <th className="hidden @[940px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Segments
                          </th>
                          <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((row) => {
                          const checked = selectedIds.includes(row._id);
                          const isAlreadyLead = row.recordType !== 'database';
                          const isSelectedDossier =
                            rightMode === 'dossier' && dossierLead?._id === row._id;

                          return (
                            <tr
                              key={row._id}
                              className={`transition-colors ${
                                isSelectedDossier
                                  ? 'bg-emerald-500/8'
                                  : 'hover:bg-slate-50/75 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td className="px-2.5 py-3 text-center align-middle">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleRowSelect(row._id)}
                                  aria-label={`Select ${row.name}`}
                                  className="rounded border-slate-300 text-emerald-600 focus:ring-0"
                                />
                              </td>
                              <td
                                className="px-3 py-3 text-left align-middle cursor-pointer"
                                onClick={() => openDossierInspector(row)}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-emerald-700 dark:hover:text-emerald-400 whitespace-normal break-words leading-snug">
                                  {row.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words">
                                  {row.phone}
                                  {row.email ? ` · ${row.email}` : ''}
                                </div>
                                <div className="@[940px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  <span className="@[540px]:hidden">
                                    Status: {isAlreadyLead ? `In Leads (${row.stage})` : 'Database Only'}
                                  </span>
                                  <span className="@[680px]:hidden">
                                    Project: {row.interestedProject || row.preferredType || 'General'}
                                  </span>
                                  <span className="@[820px]:hidden">
                                    Batch: {row.batchName || 'Contacts Sync'}
                                  </span>
                                  <span>
                                    Segments:{' '}
                                    {row.segments && row.segments.length > 0
                                      ? row.segments.join(', ')
                                      : 'Unsegmented'}
                                  </span>
                                </div>
                              </td>
                              <td className="hidden @[540px]:table-cell px-3 py-3 text-center align-middle">
                                <div className="space-y-0.5">
                                  {isAlreadyLead ? (
                                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      In Leads · {row.stage}
                                    </div>
                                  ) : (
                                    <div className="text-slate-600 dark:text-zinc-400 font-medium">
                                      Database Only
                                    </div>
                                  )}
                                  <div className="text-[11px]">
                                    {row.inContacts ? (
                                      <span className="text-slate-500 dark:text-zinc-400">
                                        In Contacts
                                        {isAlreadyLead && row.assignedAgentName
                                          ? ` · ${row.assignedAgentName}`
                                          : ''}
                                      </span>
                                    ) : (
                                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                                        Not in Contacts
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="hidden @[680px]:table-cell px-3 py-3 text-center align-middle">
                                <div className="text-slate-800 dark:text-zinc-200 font-medium whitespace-normal break-words">
                                  {row.interestedProject || row.preferredType || 'General Inquiry'}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {row.budgetMax > 0
                                    ? `${formatCompactMoney(
                                        row.budgetMin,
                                        row.currency
                                      )} - ${formatCompactMoney(row.budgetMax, row.currency)}`
                                    : 'Budget pending'}
                                </div>
                              </td>
                              <td className="hidden @[820px]:table-cell px-3 py-3 text-center align-middle">
                                <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                  {row.batchName || 'Contacts Sync'}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {row.source} · {row.country}
                                </div>
                              </td>
                              <td className="hidden @[940px]:table-cell px-3 py-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                                <div className="max-h-14 overflow-y-auto overscroll-contain scrollbar-none whitespace-normal break-words leading-snug">
                                  {row.segments && row.segments.length > 0 ? (
                                    row.segments.join(', ')
                                  ) : (
                                    <span className="text-slate-400">Unsegmented</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                  {!row.inContacts && (
                                    <button
                                      type="button"
                                      disabled={Boolean(addingContactIds[row._id])}
                                      onClick={() => void handleAddToContacts([row._id])}
                                      data-tahoe-tooltip="Add to Contacts"
                                      aria-label="Add to Contacts"
                                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center border border-sky-300/80 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer disabled:opacity-50"
                                    >
                                      {addingContactIds[row._id] ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <UserPlus className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                  {!isAlreadyLead && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedIds([row._id]);
                                        setBatchModalState({ open: true, mode: 'promote' });
                                      }}
                                      data-tahoe-tooltip="Send to Leads"
                                      aria-label="Send to Leads"
                                      className="h-7 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      To Leads
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenInChats(row)}
                                    data-tahoe-tooltip="Open in Chats"
                                    aria-label="Open in Chats"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openDossierInspector(row)}
                                    data-tahoe-tooltip="Open Client Dossier"
                                    aria-label="Inspect client"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 dark:bg-white/[0.06] dark:hover:bg-teal-500/15 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 cursor-pointer"
                                  >
                                    <ListChecks className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : viewMode === 'pipeline' ? (
                  <div className="flex-1 min-h-0 p-3.5 sm:p-4 overflow-y-auto overscroll-contain">
                    <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[880px]:grid-cols-3 @[1180px]:grid-cols-4 gap-3">
                      {CLIENT_STAGES.filter((s) => s !== 'Lost').map((stageName) => {
                        const stageLeads = records.filter((r) => r.stage === stageName);
                        return (
                          <div
                            key={stageName}
                            className="p-3 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] flex flex-col gap-2 min-h-[240px]"
                          >
                            <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-white/[0.06] text-xs">
                              <span className={`font-bold ${getStageToneClass(stageName)}`}>
                                {stageName}
                              </span>
                              <span className="text-slate-500 dark:text-zinc-400 font-semibold tabular-nums">
                                {stageLeads.length}
                              </span>
                            </div>
                            <div className="space-y-2">
                              {stageLeads.map((lead) => (
                                <div
                                  key={lead._id}
                                  onClick={() => openDossierInspector(lead)}
                                  className="p-2.5 rounded-xl border border-slate-200/85 dark:border-white/[0.08] bg-white dark:bg-[#14151a] hover:border-teal-600/40 transition-colors cursor-pointer space-y-1 text-xs shadow-2xs"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                      {lead.name}
                                    </span>
                                    <span
                                      className={`text-[10.5px] font-semibold shrink-0 ${getRatingToneClass(
                                        lead.rating
                                      )}`}
                                    >
                                      {lead.rating || 'Warm'}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words">
                                    {lead.phone} · {lead.interestedProject || lead.preferredType}
                                  </div>
                                  <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                                    Advisor: {lead.assignedAgentName || 'Unassigned'}
                                  </div>
                                  {lead.lastCallSummary && (
                                    <div className="max-h-14 overflow-y-auto scrollbar-none text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                      {lead.lastCallMode === 'twilio' ? 'Twilio' : 'Manual'}:{' '}
                                      {lead.lastCallSummary}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                    <table data-tahoe-grid-table="true" className="w-full text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#191a20]/95 backdrop-blur-sm text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        <tr>
                          <th className="w-10 px-2.5 py-2.5 text-center align-middle">
                            <input
                              type="checkbox"
                              checked={records.length > 0 && selectedIds.length === records.length}
                              onChange={toggleSelectAll}
                              aria-label="Select all leads"
                              className="rounded border-slate-300 text-emerald-600 focus:ring-0"
                            />
                          </th>
                          <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Client
                          </th>
                          <th className="hidden @[560px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Stage &amp; Budget
                          </th>
                          <th className="hidden @[680px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Advisor
                          </th>
                          <th className="hidden @[800px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Segments
                          </th>
                          <th className="hidden @[940px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Call Intelligence
                          </th>
                          <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((lead) => {
                          const checked = selectedIds.includes(lead._id);
                          const isSelectedDossier =
                            rightMode === 'dossier' && dossierLead?._id === lead._id;

                          return (
                            <tr
                              key={lead._id}
                              className={`transition-colors ${
                                isSelectedDossier
                                  ? 'bg-emerald-500/8'
                                  : 'hover:bg-slate-50/75 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td className="px-2.5 py-3 text-center align-middle">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleRowSelect(lead._id)}
                                  aria-label={`Select ${lead.name}`}
                                  className="rounded border-slate-300 text-emerald-600 focus:ring-0"
                                />
                              </td>
                              <td
                                className="px-3 py-3 text-left align-middle cursor-pointer"
                                onClick={() => openDossierInspector(lead)}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-emerald-700 dark:hover:text-emerald-400 whitespace-normal break-words leading-snug">
                                  {lead.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {lead.phone}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                  {lead.interestedProject || lead.source}
                                </div>
                                {lead.nextFollowUpAt &&
                                  lead.stage !== 'Booked' &&
                                  lead.stage !== 'Lost' &&
                                  nowTs > 0 &&
                                  new Date(lead.nextFollowUpAt).getTime() < nowTs && (
                                    <div className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                                      Overdue · {formatShortDateTime(lead.nextFollowUpAt)}
                                    </div>
                                  )}
                                {isCpOs &&
                                  Number(lead.callCount || 0) === 0 &&
                                  lead.stage !== 'Booked' &&
                                  lead.stage !== 'Lost' &&
                                  nowTs > 0 &&
                                  new Date(lead.createdAt).getTime() < nowTs - 15 * 60000 && (
                                    <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                                      15m TAT breached · uncalled
                                    </div>
                                  )}
                                {isCpOs &&
                                  lead.developerRegistrations &&
                                  lead.developerRegistrations.length > 0 &&
                                  (() => {
                                    const latestReg =
                                      lead.developerRegistrations[
                                        lead.developerRegistrations.length - 1
                                      ];
                                    const expTs = new Date(latestReg.expiresAt).getTime();
                                    const dLeft =
                                      nowTs > 0
                                        ? Math.ceil((expTs - nowTs) / 86400000)
                                        : latestReg.validityDays;
                                    return (
                                      <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 mt-0.5 whitespace-normal break-words">
                                        Tag: {latestReg.developerName} ({latestReg.status} ·{' '}
                                        {dLeft < 0 ? 'Expired' : `${dLeft}d left`})
                                      </div>
                                    );
                                  })()}
                                <div className="@[940px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  <span className="@[560px]:hidden">Stage: {lead.stage}</span>
                                  <span className="@[680px]:hidden">
                                    Advisor: {lead.assignedAgentName || 'Unassigned'}
                                  </span>
                                  <span className="@[800px]:hidden">
                                    Segments:{' '}
                                    {lead.segments && lead.segments.length > 0
                                      ? lead.segments.join(', ')
                                      : 'None'}
                                  </span>
                                  <span>Calls: {lead.callCount || 0}</span>
                                </div>
                              </td>
                              <td className="hidden @[560px]:table-cell px-3 py-3 text-center align-middle space-y-1">
                                <div className="max-w-[148px] mx-auto">
                                  <ReSelect
                                    value={lead.stage}
                                    onChange={(val) =>
                                      void handleInlineStage(
                                        lead,
                                        val as RealEstateLead['stage']
                                      )
                                    }
                                    options={stageOptions}
                                    ariaLabel={`Stage for ${lead.name}`}
                                    triggerClassName={`h-7 py-1 text-[11px] font-semibold ${getStageToneClass(
                                      lead.stage
                                    )}`}
                                  />
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                  {lead.budgetMax > 0
                                    ? formatCompactMoney(lead.budgetMax, lead.currency)
                                    : 'Budget pending'}
                                  {' · '}
                                  <span className={getRatingToneClass(lead.rating)}>
                                    {lead.rating || 'Warm'} ({lead.score})
                                  </span>
                                </div>
                              </td>
                              <td className="hidden @[680px]:table-cell px-3 py-3 text-center align-middle">
                                <div className="max-w-[148px] mx-auto">
                                  <ReSelect
                                    value={lead.assignedAgentName || ''}
                                    onChange={(val) => void handleInlineAssign(lead, val)}
                                    options={staffOptions}
                                    ariaLabel={`Advisor for ${lead.name}`}
                                    triggerClassName="h-7 py-1 text-[11px]"
                                  />
                                </div>
                              </td>
                              <td
                                className="hidden @[800px]:table-cell px-3 py-3 text-center align-middle cursor-pointer"
                                onClick={() => openDossierInspector(lead)}
                              >
                                <div className="max-h-14 overflow-y-auto overscroll-contain scrollbar-none whitespace-normal break-words leading-snug text-slate-700 dark:text-zinc-300">
                                  {lead.segments && lead.segments.length > 0 ? (
                                    lead.segments.join(', ')
                                  ) : (
                                    <span className="text-slate-400">Add segment</span>
                                  )}
                                </div>
                              </td>
                              <td
                                className="hidden @[940px]:table-cell px-3 py-3 text-center align-middle cursor-pointer"
                                onClick={() => openDossierInspector(lead)}
                              >
                                {lead.callCount && lead.callCount > 0 ? (
                                  <div className="space-y-0.5 text-left">
                                    <div className="flex items-center gap-1 text-[11px] font-semibold flex-wrap">
                                      <span
                                        className={
                                          lead.lastCallMode === 'twilio'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-sky-700 dark:text-sky-400'
                                        }
                                      >
                                        {lead.lastCallMode === 'twilio' ? 'Twilio' : 'Manual'}
                                      </span>
                                      <span className="text-slate-400 tabular-nums">
                                        · {lead.callCount}
                                      </span>
                                      {lead.lastCallSentiment && (
                                        <span className={getSentimentToneClass(lead.lastCallSentiment)}>
                                          · {formatSentimentLabel(lead.lastCallSentiment)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="max-h-14 overflow-y-auto overscroll-contain scrollbar-none text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                                      {lead.lastCallSummary ||
                                        lead.lastCallOutcome ||
                                        'Call recorded'}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">No calls</span>
                                )}
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFloatingCallState({ mode: 'twilio', lead })
                                    }
                                    data-tahoe-tooltip="Twilio Call (Auto-Transcribe)"
                                    aria-label="Twilio Call"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center border border-slate-200/80 dark:border-white/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                                  >
                                    <PhoneCall className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFloatingCallState({ mode: 'manual', lead })
                                    }
                                    data-tahoe-tooltip="Manual Call & Summary"
                                    aria-label="Manual Call"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center border border-slate-200/80 dark:border-white/10 text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenInChats(lead)}
                                    data-tahoe-tooltip="Open in Chats"
                                    aria-label="Open in Chats"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </button>
                                  {isCpOs && (
                                    <button
                                      type="button"
                                      onClick={() => setRegisterLead(lead)}
                                      data-tahoe-tooltip="Register Buyer with Developer"
                                      aria-label="Register Buyer"
                                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center border border-slate-200/80 dark:border-white/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openDossierInspector(lead)}
                                    data-tahoe-tooltip="Open Client Dossier"
                                    aria-label="Open Client Dossier"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 dark:bg-white/[0.06] dark:hover:bg-teal-500/15 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 cursor-pointer"
                                  >
                                    <ListChecks className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Split Inspector (`Add Contact / Lead` & `Client 360 Dossier`) */}
          <BrokerSplitInspector
            isOpen={isRightInspectorOpen}
            panelKey={
              rightMode === 'add'
                ? `client-add-${section}`
                : dossierLead
                ? `client-dossier-${dossierLead._id}`
                : null
            }
            onClose={closeRightInspector}
            ariaLabel={rightMode === 'add' ? 'Add Client Form' : 'Client Dossier Inspector'}
            size={rightMode === 'dossier' ? 'wide' : 'standard'}
            surface="slate"
            workspaceId={workspaceId}
          >
            {rightMode === 'add' ? (
              <ClientAddPagedPanel
                section={section === 'database' ? 'database' : 'lead'}
                form={newContact}
                setForm={setNewContact}
                staffList={staffList}
                duplicateConflict={duplicateConflict}
                onClearDuplicate={() => setDuplicateConflict(null)}
                isSubmitting={isCreating}
                onSubmit={handleCreateSingle}
                onOpenExisting={(existing) => {
                  setDuplicateConflict(null);
                  openDossierInspector(existing);
                }}
                onClose={closeRightInspector}
              />
            ) : dossierLead ? (
              <ClientLeadDossierPanel
                lead={dossierLead}
                vertical={vertical}
                staffList={staffList}
                onClose={closeRightInspector}
                onLeadUpdated={(updated) => {
                  setDossierLead((prev) =>
                    prev && prev._id === updated._id
                      ? {
                          ...updated,
                          inContacts:
                            typeof updated.inContacts === 'boolean'
                              ? updated.inContacts
                              : prev.inContacts,
                        }
                      : updated
                  );
                  setRecords((prev) =>
                    prev.map((r) =>
                      r._id === updated._id
                        ? {
                            ...updated,
                            inContacts:
                              typeof updated.inContacts === 'boolean'
                                ? updated.inContacts
                                : r.inContacts,
                          }
                        : r
                    )
                  );
                }}
                onOpenCallModal={(lead, mode) => setFloatingCallState({ mode, lead })}
                onOpenQuickSiteVisit={(lead) => setQuickVisitLead(lead)}
                onOpenQuickDeal={(lead) => setQuickDealLead(lead)}
                onOpenDeveloperRegister={(lead) => setRegisterLead(lead)}
                onOpenChats={(lead) => void handleOpenInChats(lead)}
                onNotify={showToast}
              />
            ) : null}
          </BrokerSplitInspector>
        </div>

        {/* Modals & Anchored Confirmations */}
        <DatabaseBulkImportModal
          open={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          vertical={vertical}
          defaultRecordType={section === 'database' ? 'database' : 'lead'}
          onImported={(res) => {
            void loadClients();
            showToast(
              `Imported ${res.importedCount} contact(s) into "${res.batchName}" (${
                res.recordType === 'database' ? 'Database' : 'Leads'
              }).`
            );
          }}
        />

        <BatchPromoteAssignModal
          open={batchModalState.open}
          mode={batchModalState.mode}
          vertical={vertical}
          selectedIds={selectedIds}
          staffList={staffList}
          onClose={() => setBatchModalState((prev) => ({ ...prev, open: false }))}
          onCompleted={(msg) => {
            setSelectedIds([]);
            void loadClients();
            showToast(msg);
          }}
        />

        {callModalState.lead && (
          <CallWorkflowModal
            open={callModalState.open}
            initialMode={callModalState.mode}
            leadId={callModalState.lead._id}
            customerId={callModalState.lead.customerId}
            phone={callModalState.lead.phone}
            contactName={callModalState.lead.name}
            project={callModalState.lead.interestedProject}
            agentName={callModalState.lead.assignedAgentName}
            onClose={() => setCallModalState((prev) => ({ ...prev, open: false }))}
            onCallSaved={() => {
              void loadClients();
            }}
          />
        )}

        <FloatingCallBar
          lead={floatingCallState.lead}
          vertical={vertical}
          initialMode={floatingCallState.mode}
          currentUserName={currentUser?.name}
          onClose={() => setFloatingCallState((prev) => ({ ...prev, lead: null }))}
          onExpandFullModal={(lead, mode) => {
            setFloatingCallState((prev) => ({ ...prev, lead: null }));
            setCallModalState({ open: true, mode, lead });
          }}
          onCallLogged={() => {
            void loadClients();
          }}
          onNotify={showToast}
        />

        <CallQueueRunner
          open={callQueueState.open}
          onClose={() => setCallQueueState({ open: false, selectedIds: [] })}
          vertical={vertical}
          scope={deskScope}
          selectedLeadIds={callQueueState.selectedIds}
          batchFilter={batchFilter}
          segmentFilter={segmentFilter}
          assignedFilter={assignedFilter}
          currentUserName={currentUser?.name}
          onOpenChats={(lead) => void handleOpenInChats(lead)}
          onQueueActivity={() => {
            void loadClients();
          }}
          onNotify={showToast}
        />

        <QuickSiteVisitModal
          open={Boolean(quickVisitLead)}
          lead={quickVisitLead}
          vertical={vertical}
          staffList={staffList}
          onClose={() => setQuickVisitLead(null)}
          onCreated={() => {
            void loadClients();
          }}
          onNotify={showToast}
        />

        <QuickConvertDealModal
          open={Boolean(quickDealLead)}
          lead={quickDealLead}
          vertical={vertical}
          staffList={staffList}
          onClose={() => setQuickDealLead(null)}
          onCreated={() => {
            void loadClients();
          }}
          onNotify={showToast}
        />

        <DeveloperRegistrationModal
          open={Boolean(registerLead)}
          lead={registerLead}
          vertical={vertical}
          defaultPartnerName={currentUser?.name}
          onClose={() => setRegisterLead(null)}
          onRegistered={(updated) => {
            setRecords((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
            if (dossierLead?._id === updated._id) setDossierLead(updated);
            void loadClients();
          }}
          onNotify={showToast}
        />

        <ReConfirmDialog
          open={Boolean(batchConfirmTarget)}
          title={
            batchConfirmTarget?.action === 'delete'
              ? `Delete ${selectedIds.length} Client Record(s)`
              : `Remove ${selectedIds.length} Client(s) from Leads`
          }
          description={
            batchConfirmTarget?.action === 'delete'
              ? 'This permanently removes selected clients from Universal Database and Contacts.'
              : 'Moves selected leads back to Universal Database while keeping call history and Contacts intact.'
          }
          confirmLabel={batchConfirmTarget?.action === 'delete' ? 'Delete Records' : 'Remove Leads'}
          destructive={batchConfirmTarget?.action === 'delete'}
          loading={isRunningBatchAction}
          anchorEl={batchConfirmTarget?.anchorEl || null}
          onConfirm={() => void handleConfirmBatchDemoteOrDelete()}
          onCancel={() => setBatchConfirmTarget(null)}
        />
      </div>
    </MotionConfig>
  );
};
