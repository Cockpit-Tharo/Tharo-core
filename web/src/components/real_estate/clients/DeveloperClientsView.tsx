'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Upload,
  Download,
  Plus,
  Send,
  Users,
  Tag,
  PhoneCall,
  Phone,
  MessageSquare,
  ChevronRight,
  ChevronLeft,
  Loader2,
  X,
  RotateCcw,
  Trash2,
  AlertTriangle,
  UserPlus,
  ShieldCheck
} from 'lucide-react';
import { apiClient, getAuthToken } from '@/lib/api';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { Customer, Tenant } from '@/types';
import {
  DeveloperClientsSummary,
  DeveloperStaffMember,
  RealEstateLead
} from '@/types/realEstate';
import {
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  CLEAN_SURFACE_CLASS,
  CLIENT_SOURCES,
  CLIENT_STAGES,
  FIELD_LABEL_CLASS,
  PRESET_SEGMENTS,
  formatSentimentLabel,
  formatShortDateTime,
  getRatingToneClass,
  getSentimentToneClass,
  getStageToneClass
} from './clientHelpers';
import { DatabaseBulkImportModal } from './DatabaseBulkImportModal';
import { BatchModalMode, BatchPromoteAssignModal } from './BatchPromoteAssignModal';
import { CallWorkflowModal } from './CallWorkflowModal';
import { ClientLeadDossierDrawer } from './ClientLeadDossierDrawer';
import { FloatingCallBar } from './FloatingCallBar';
import { CallQueueRunner } from './CallQueueRunner';
import { QuickConvertDealModal, QuickSiteVisitModal } from './QuickHandoffModals';
import { SalesTeamPulseView } from './SalesTeamPulseView';
import { DeveloperRegistrationModal } from './DeveloperRegistrationModal';

interface DeveloperClientsViewProps {
  tenant?: Tenant | null;
  vertical?: 'developer_os' | 'broker_os';
  isDarkMode?: boolean;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

const SESSION_STATE_KEY = 'tharo_dev_clients_state_v1';
const PAGE_LIMIT = 50;

function readInitialSessionState(vertical: 'developer_os' | 'broker_os'): {
  section: 'database' | 'lead' | 'pulse';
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
    section: 'lead' as const,
    viewMode: 'table' as const,
    deskScope: null as 'my' | 'team' | null,
    segmentFilter: 'all',
    batchFilter: 'all',
    stageFilter: 'all',
    assignedFilter: 'all',
    callModeFilter: 'all',
    ratingFilter: 'all'
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = sessionStorage.getItem(`${SESSION_STATE_KEY}_${vertical}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      section:
        parsed.section === 'database'
          ? 'database'
          : parsed.section === 'pulse'
          ? 'pulse'
          : 'lead',
      viewMode: parsed.viewMode === 'pipeline' ? 'pipeline' : 'table',
      deskScope:
        parsed.deskScope === 'my' ? 'my' : parsed.deskScope === 'team' ? 'team' : null,
      segmentFilter: typeof parsed.segmentFilter === 'string' ? parsed.segmentFilter : 'all',
      batchFilter: typeof parsed.batchFilter === 'string' ? parsed.batchFilter : 'all',
      stageFilter: typeof parsed.stageFilter === 'string' ? parsed.stageFilter : 'all',
      assignedFilter: typeof parsed.assignedFilter === 'string' ? parsed.assignedFilter : 'all',
      callModeFilter: typeof parsed.callModeFilter === 'string' ? parsed.callModeFilter : 'all',
      ratingFilter: typeof parsed.ratingFilter === 'string' ? parsed.ratingFilter : 'all'
    };
  } catch {
    return defaults;
  }
}

export const DeveloperClientsView: React.FC<DeveloperClientsViewProps> = ({
  tenant,
  vertical = 'developer_os',
  onSelectCustomer,
  onNavigateToChats
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const isCpOs = vertical === 'broker_os';

  // Connect live SSE stream for call:completed, message:new, customer:updated, clients:updated
  useTenantRealtimeEvents(tenant?.id);

  const initialState = useMemo(() => readInitialSessionState(vertical), [vertical]);

  // Workspace Section: Database vs Leads vs Sales Pulse
  const [section, setSection] = useState<'database' | 'lead' | 'pulse'>(initialState.section);
  const [viewMode, setViewMode] = useState<'table' | 'pipeline'>(initialState.viewMode);
  const [deskScope, setDeskScope] = useState<'my' | 'team'>(initialState.deskScope || 'team');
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
    totalPages: 1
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
    batches: []
  });
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);

  // Filters + 250ms debounced search
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState<'all' | 'not_in_leads' | 'in_leads'>('all');
  const [contactStatusFilter, setContactStatusFilter] = useState<'all' | 'in_contacts' | 'not_in_contacts'>('all');
  const [segmentFilter, setSegmentFilter] = useState(initialState.segmentFilter);
  const [batchFilter, setBatchFilter] = useState(initialState.batchFilter);
  const [stageFilter, setStageFilter] = useState(initialState.stageFilter);
  const [assignedFilter, setAssignedFilter] = useState(initialState.assignedFilter);
  const [callModeFilter, setCallModeFilter] = useState(initialState.callModeFilter);
  const [ratingFilter, setRatingFilter] = useState(initialState.ratingFilter);
  const [page, setPage] = useState(1);

  // Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals & Drawers
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [batchModalState, setBatchModalState] = useState<{ open: boolean; mode: BatchModalMode }>({
    open: false,
    mode: 'promote'
  });
  const [confirmBatchAction, setConfirmBatchAction] = useState<'demote' | 'delete' | null>(null);
  const [isRunningBatchAction, setIsRunningBatchAction] = useState(false);
  const [addingContactIds, setAddingContactIds] = useState<Record<string, boolean>>({});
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
  const [dossierLead, setDossierLead] = useState<RealEstateLead | null>(null);
  const [nowTs, setNowTs] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setNowTs(Date.now()), 0);
    return () => clearTimeout(t);
  }, [records]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [duplicateConflict, setDuplicateConflict] = useState<RealEstateLead | null>(null);
  const [newContact, setNewContact] = useState({
    name: '',
    phone: '',
    email: '',
    interestedProject: '',
    budgetMin: '40000000',
    budgetMax: '90000000',
    currency: 'INR' as 'INR' | 'AED',
    country: 'IN' as 'IN' | 'AE' | 'GLOBAL',
    source: 'Walk-in',
    assignedAgentName: '',
    autoAssignRoundRobin: false,
    addToContacts: true,
    segmentsText: '',
    notes: ''
  });
  const [isCreating, setIsCreating] = useState(false);

  // Debounce search input cleanly (250ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Persist section & filters across tab navigation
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
          ratingFilter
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
    ratingFilter
  ]);

  const hasSavedDeskScope = Boolean(initialState.deskScope);
  useEffect(() => {
    let active = true;
    apiClient('/api/agents/me')
      .then((res) => {
        if (!active || !res?.user) return;
        const u = res.user as { _id?: string; name?: string; displayName?: string; email?: string; role?: string };
        const role = String(u.role || 'TENANT_ADMIN');
        setCurrentUser({
          id: String(u._id || ''),
          name: String(u.displayName || u.name || u.email || 'Sales Advisor'),
          email: String(u.email || ''),
          role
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
        headers: { 'x-active-vertical': vertical }
      });
      if (Array.isArray(res?.staff)) {
        setStaffList(res.staff);
      }
    } catch {
      setStaffList([]);
    }
  }, [vertical]);

  const loadClients = useCallback(async () => {
    if (section === 'pulse') return;
    setIsRefreshing(true);
    try {
      const params = new URLSearchParams({
        vertical,
        recordType: section,
        page: String(page),
        limit: String(PAGE_LIMIT)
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
        if (deskScope === 'team' && assignedFilter !== 'all') params.set('assignedAgent', assignedFilter);
        if (callModeFilter !== 'all') params.set('callMode', callModeFilter);
        if (ratingFilter !== 'all') params.set('rating', ratingFilter);
      }

      const res = await apiClient(`/api/real-estate/leads?${params.toString()}`, {
        headers: { 'x-active-vertical': vertical }
      });
      setRecords(Array.isArray(res?.leads) ? res.leads : []);
      if (res?.pagination) {
        setPagination(res.pagination);
      }
      if (res?.summary) {
        setSummary(res.summary);
      }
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
    showToast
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

  const handleSwitchSection = (nextSection: 'database' | 'lead' | 'pulse') => {
    setSection(nextSection);
    setSelectedIds([]);
    setPage(1);
  };

  useEffect(() => {
    const onUpdated = () => {
      void loadClients();
    };
    window.addEventListener('tharo:metadata_updated', onUpdated);
    return () => window.removeEventListener('tharo:metadata_updated', onUpdated);
  }, [loadClients]);

  const allSegmentOptions = useMemo(() => {
    const set = new Set<string>(PRESET_SEGMENTS);
    summary.segments.forEach((s) => set.add(s.name));
    return Array.from(set);
  }, [summary.segments]);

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
        recordType: section
      });
      if (onlySelected && selectedIds.length > 0) {
        params.set('ids', selectedIds.join(','));
      } else {
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (section === 'database' && leadStatusFilter !== 'all') params.set('leadStatus', leadStatusFilter);
        if (segmentFilter !== 'all') params.set('segment', segmentFilter);
        if (batchFilter !== 'all') params.set('batchName', batchFilter);
        if (section === 'lead' && stageFilter !== 'all') params.set('stage', stageFilter);
        if (section === 'lead' && assignedFilter !== 'all') params.set('assignedAgent', assignedFilter);
      }

      const token = await getAuthToken();
      const response = await fetch(`/api/real-estate/leads/export?${params.toString()}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-active-vertical': vertical
        }
      });
      if (!response.ok) {
        throw new Error('Export request failed.');
      }
      const csvBlob = await response.blob();
      const url = URL.createObjectURL(csvBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${isCpOs ? 'channel-partner' : 'developer'}-clients-${section}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${onlySelected ? selectedIds.length : pagination.total || records.length} record(s) to CSV.`);
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Failed to export CSV.'), 'error');
    }
  };

  // Optimistic inline staff assign with automatic rollback on failure
  const handleInlineAssign = async (lead: RealEstateLead, staffName: string) => {
    const previousLead = lead;
    const member = staffList.find((s) => s.name === staffName);
    const optimisticLead: RealEstateLead = {
      ...lead,
      assignedAgentName: staffName || undefined,
      assignedAgentId: member && !member.id.startsWith('roster:') ? member.id : ''
    };
    setRecords((prev) => prev.map((r) => (r._id === lead._id ? optimisticLead : r)));

    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}`, {
        method: 'PUT',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          assignedAgentName: staffName,
          assignedAgentId: member && !member.id.startsWith('roster:') ? member.id : ''
        })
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

  // Optimistic inline stage change with rollback
  const handleInlineStage = async (lead: RealEstateLead, nextStage: RealEstateLead['stage']) => {
    const previousLead = lead;
    setRecords((prev) =>
      prev.map((r) => (r._id === lead._id ? { ...r, stage: nextStage } : r))
    );
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}`, {
        method: 'PUT',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({ stage: nextStage })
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
        headers: { 'x-active-vertical': vertical }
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
        body: JSON.stringify({ vertical, ids })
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
    if (!confirmBatchAction || selectedIds.length === 0) return;
    setIsRunningBatchAction(true);
    try {
      if (confirmBatchAction === 'demote') {
        const res = await apiClient('/api/real-estate/leads/batch-demote', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({ vertical, ids: selectedIds })
        });
        showToast(`Moved ${res.movedCount || selectedIds.length} lead(s) back to Database.`);
      } else {
        const res = await apiClient('/api/real-estate/leads/batch-delete', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({ vertical, ids: selectedIds })
        });
        showToast(
          `Deleted ${res.deletedCount || selectedIds.length} record(s) from Database${
            res.deletedContactsCount ? ` and ${res.deletedContactsCount} from Contacts` : ''
          }.`
        );
      }
      setSelectedIds([]);
      setConfirmBatchAction(null);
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

      const token = await getAuthToken();
      const rawRes = await fetch('/api/real-estate/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-active-vertical': vertical,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          vertical,
          recordType: section,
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
            section === 'lead' && !newContact.autoAssignRoundRobin
              ? newContact.assignedAgentName || undefined
              : undefined,
          assignedAgentId:
            section === 'lead' &&
            !newContact.autoAssignRoundRobin &&
            staffMember &&
            !staffMember.id.startsWith('roster:')
              ? staffMember.id
              : undefined,
          autoAssignRoundRobin: section === 'lead' && newContact.autoAssignRoundRobin,
          addToContacts: section === 'lead' ? true : newContact.addToContacts,
          duplicateStrategy,
          segments,
          notes: newContact.notes.trim() || undefined
        })
      });

      const body = await rawRes.json().catch(() => ({}));
      if (rawRes.status === 409 && body?.code === 'DUPLICATE_CLIENT' && body?.existingLead) {
        setDuplicateConflict(body.existingLead as RealEstateLead);
        return;
      }
      if (!rawRes.ok) {
        throw new Error(body?.error || 'Failed to save contact.');
      }

      setAddModalOpen(false);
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
        notes: ''
      });
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      void loadClients();
      showToast(
        body?.merged
          ? 'Updated existing client record and synced with Chats.'
          : section === 'database'
          ? 'Added contact to Database.'
          : 'Lead created and synced to Chats.'
      );
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Failed to save contact.'), 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    leadStatusFilter !== 'all' ||
    contactStatusFilter !== 'all' ||
    segmentFilter !== 'all' ||
    batchFilter !== 'all' ||
    stageFilter !== 'all' ||
    assignedFilter !== 'all' ||
    callModeFilter !== 'all' ||
    ratingFilter !== 'all';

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

  return (
    <div className="flex-1 flex flex-col min-h-0 p-5 md:p-7 space-y-5 max-w-[1440px] w-full mx-auto">
      <ReToastBanner toast={toast} onClose={clearToast} />

      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-100">Clients</h1>
            {isRefreshing && hasLoadedOnce && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            {isCpOs
              ? 'Universal client Database synced with Contacts and Chats; track 15m calling TAT, register buyers with developers and manage follow-up calls'
              : 'Universal client Database synced with Contacts and Chats; batch route to Leads without leaving Database, assign staff and track calls'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className={CLEAN_BTN_SECONDARY}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Import</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(false)}
            className={CLEAN_BTN_SECONDARY}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDuplicateConflict(null);
              setAddModalOpen(true);
            }}
            className={CLEAN_BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{section === 'database' ? 'Add to Database' : 'Add Lead'}</span>
          </button>
        </div>
      </div>

      {/* Section Switcher + Interactive KPI Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] self-start">
          <button
            type="button"
            onClick={() => handleSwitchSection('database')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'database'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222229] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Database ({summary.databaseCount})
          </button>
          <button
            type="button"
            onClick={() => handleSwitchSection('lead')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'lead'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222229] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Leads ({summary.leadsCount})
          </button>
          <button
            type="button"
            onClick={() => handleSwitchSection('pulse')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'pulse'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222229] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Sales Pulse
          </button>
        </div>

        {section !== 'pulse' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 lg:max-w-3xl">
          {section === 'database' ? (
            <>
              <button
                type="button"
                onClick={resetAllFilters}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  leadStatusFilter === 'all'
                    ? 'border-slate-300 dark:border-white/[0.2]'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Universal Database</div>
                <div className="text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                  {summary.databaseCount}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeadStatusFilter((prev) => (prev === 'not_in_leads' ? 'all' : 'not_in_leads'));
                  setPage(1);
                }}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  leadStatusFilter === 'not_in_leads'
                    ? 'border-amber-500/80 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Not in Leads Yet</div>
                <div className="text-base font-semibold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                  {summary.notInLeadsCount ?? Math.max(0, summary.databaseCount - summary.leadsCount)}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeadStatusFilter((prev) => (prev === 'in_leads' ? 'all' : 'in_leads'));
                  setPage(1);
                }}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  leadStatusFilter === 'in_leads'
                    ? 'border-emerald-500/80 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">In Active Leads</div>
                <div className="text-base font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {summary.leadsCount}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContactStatusFilter((prev) =>
                    prev === 'not_in_contacts' ? 'all' : 'not_in_contacts'
                  );
                  setPage(1);
                }}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  contactStatusFilter === 'not_in_contacts'
                    ? 'border-sky-500/80 bg-sky-50/40 dark:bg-sky-950/20'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Not in Contacts</div>
                <div className="text-base font-semibold text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">
                  {summary.notInContactsCount ?? 0}
                </div>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={resetAllFilters}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  !hasActiveFilters
                    ? 'border-slate-300 dark:border-white/[0.2]'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Active Leads</div>
                <div className="text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                  {summary.leadsCount}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssignedFilter((prev) => (prev === 'unassigned' ? 'all' : 'unassigned'));
                  setPage(1);
                }}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  assignedFilter === 'unassigned'
                    ? 'border-amber-500/80 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Unassigned</div>
                <div className="text-base font-semibold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                  {summary.unassignedLeadsCount}
                </div>
              </button>
              <button
                type="button"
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
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  callModeFilter === (isCpOs ? 'tat_breached' : 'twilio')
                    ? 'border-emerald-500/80 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {isCpOs ? '15m TAT Breached' : 'Twilio Transcribed'}
                </div>
                <div
                  className={`text-base font-semibold tabular-nums mt-0.5 ${
                    isCpOs
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isCpOs ? summary.tatBreachedCount ?? 0 : summary.twilioCalledCount}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCallModeFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'));
                  setPage(1);
                }}
                className={`${CLEAN_SURFACE_CLASS} px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  callModeFilter === 'overdue'
                    ? 'border-rose-500/80 bg-rose-50/40 dark:bg-rose-950/20'
                    : 'hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Overdue Follow-Ups</div>
                <div className="text-base font-semibold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  {summary.overdueFollowUpsCount ?? 0}
                </div>
              </button>
            </>
          )}
        </div>
        )}
      </div>

      {section === 'pulse' ? (
        <SalesTeamPulseView
          vertical={vertical}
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
          onStartCallQueue={() => setCallQueueState({ open: true, selectedIds: [] })}
          onNotify={showToast}
        />
      ) : (
        <>
      {/* Filter & Segmentation Bar */}
      <div className={`${CLEAN_SURFACE_CLASS} p-3 flex flex-wrap items-center gap-2.5`}>
        <div className="relative flex-1 min-w-[210px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by client name, phone, project, batch or call summary..."
            className={`${CLEAN_INPUT_CLASS} pl-8`}
          />
        </div>

        <select
          value={segmentFilter}
          onChange={(e) => {
            setSegmentFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by segment"
          className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
        >
          <option value="all">All Segments</option>
          {allSegmentOptions.map((seg) => (
            <option key={seg} value={seg}>
              {seg}
            </option>
          ))}
        </select>

        <select
          value={batchFilter}
          onChange={(e) => {
            setBatchFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by batch"
          className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
        >
          <option value="all">All Batches</option>
          {summary.batches.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        {section === 'database' && (
          <>
            <select
              value={leadStatusFilter}
              onChange={(e) => {
                setLeadStatusFilter(e.target.value as 'all' | 'not_in_leads' | 'in_leads');
                setPage(1);
              }}
              aria-label="Filter by lead status"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
            >
              <option value="all">All Universal Contacts</option>
              <option value="not_in_leads">Not in Leads Yet</option>
              <option value="in_leads">Already in Leads</option>
            </select>

            <select
              value={contactStatusFilter}
              onChange={(e) => {
                setContactStatusFilter(
                  e.target.value as 'all' | 'in_contacts' | 'not_in_contacts'
                );
                setPage(1);
              }}
              aria-label="Filter by Contacts presence"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
            >
              <option value="all">All Contacts Status</option>
              <option value="in_contacts">In Contacts</option>
              <option value="not_in_contacts">Not in Contacts</option>
            </select>
          </>
        )}

        {section === 'lead' && (
          <>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/[0.1] p-0.5 bg-slate-50 dark:bg-[#0d0e11]">
              <button
                type="button"
                onClick={() => {
                  setDeskScope('my');
                  setAssignedFilter('all');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  deskScope === 'my'
                    ? 'bg-white dark:bg-[#222229] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                My Desk
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeskScope('team');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  deskScope === 'team'
                    ? 'bg-white dark:bg-[#222229] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                All Team
              </button>
            </div>

            {deskScope === 'team' && (
              <select
                value={assignedFilter}
                onChange={(e) => {
                  setAssignedFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by assigned staff"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
              >
                <option value="all">All Staff</option>
                <option value="unassigned">Unassigned Only</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={stageFilter}
              onChange={(e) => {
                setStageFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by stage"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
            >
              <option value="all">All Stages</option>
              {CLIENT_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={callModeFilter}
              onChange={(e) => {
                setCallModeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by call mode"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
            >
              <option value="all">All Call States</option>
              <option value="overdue">Overdue Follow-Up</option>
              <option value="tat_breached">15m TAT Breached</option>
              <option value="twilio">Twilio Transcribed</option>
              <option value="manual">Manual Called</option>
              <option value="called">Any Call Logged</option>
              <option value="uncalled">Not Called Yet</option>
            </select>

            <select
              value={ratingFilter}
              onChange={(e) => {
                setRatingFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by rating"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-zinc-200 outline-none"
            >
              <option value="all">All Ratings</option>
              <option value="Hot">Hot</option>
              <option value="Warm">Warm</option>
              <option value="Cold">Cold</option>
            </select>

            <button
              type="button"
              onClick={() => setCallQueueState({ open: true, selectedIds: [] })}
              className={CLEAN_BTN_PRIMARY}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Start Call Queue</span>
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/[0.1] p-0.5 bg-slate-50 dark:bg-[#0d0e11]">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-[#222229] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pipeline')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  viewMode === 'pipeline'
                    ? 'bg-white dark:bg-[#222229] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                Pipeline
              </button>
            </div>
          </>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white px-2 py-1.5 cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      {/* Multi-Select Batch Action Toolbar */}
      {selectedIds.length > 0 && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="font-semibold text-emerald-900 dark:text-emerald-200">
            {selectedIds.length} client(s) selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {section === 'database' ? (
              <>
                <button
                  type="button"
                  onClick={() => setBatchModalState({ open: true, mode: 'promote' })}
                  className={CLEAN_BTN_PRIMARY}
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
                    className={CLEAN_BTN_SECONDARY}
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
                  onClick={() => setCallQueueState({ open: true, selectedIds: [...selectedIds] })}
                  className={CLEAN_BTN_PRIMARY}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call Selected ({selectedIds.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBatchModalState({ open: true, mode: 'assign' })}
                  className={CLEAN_BTN_SECONDARY}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Assign Staff</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBatchAction('demote')}
                  className={CLEAN_BTN_SECONDARY}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Remove from Leads</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setBatchModalState({ open: true, mode: 'segment' })}
              className={CLEAN_BTN_SECONDARY}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Update Segments</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv(true)}
              className={CLEAN_BTN_SECONDARY}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Selected</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmBatchAction('delete')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 bg-white dark:bg-[#1a1a20] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 cursor-pointer"
              aria-label="Clear selection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content (Never blanks out while refreshing after first load) */}
      {!hasLoadedOnce && isRefreshing ? (
        <div className={`${CLEAN_SURFACE_CLASS} p-14 flex items-center justify-center gap-2 text-xs text-slate-500`}>
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Loading clients...</span>
        </div>
      ) : records.length === 0 ? (
        <div className={`${CLEAN_SURFACE_CLASS} p-12 text-center space-y-3`}>
          <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            {section === 'database'
              ? 'No Database prospects match these filters'
              : 'No Leads match these filters'}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
            {section === 'database'
              ? 'Import a CSV spreadsheet of contacts to segment and batch promote them into Leads.'
              : 'Promote contacts from your Database tab or add a new lead directly.'}
          </p>
          <div className="flex justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <button type="button" onClick={resetAllFilters} className={CLEAN_BTN_SECONDARY}>
                Clear Filters
              </button>
            )}
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className={CLEAN_BTN_SECONDARY}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Bulk Import CSV</span>
            </button>
            {section === 'lead' && summary.databaseCount > 0 && (
              <button
                type="button"
                onClick={() => handleSwitchSection('database')}
                className={CLEAN_BTN_PRIMARY}
              >
                <span>Open Database ({summary.databaseCount})</span>
              </button>
            )}
          </div>
        </div>
      ) : section === 'database' ? (
        /* SECTION 1: DATABASE TABLE */
        <div className={`${CLEAN_SURFACE_CLASS} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-9">
                    <input
                      type="checkbox"
                      checked={records.length > 0 && selectedIds.length === records.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all database contacts"
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </th>
                  <th className="px-3 py-3 font-semibold">Contact</th>
                  <th className="px-3 py-3 font-semibold">Lead Status</th>
                  <th className="px-3 py-3 font-semibold">Project &amp; Budget</th>
                  <th className="px-3 py-3 font-semibold">Batch &amp; Source</th>
                  <th className="px-3 py-3 font-semibold">Segments</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {records.map((row) => {
                  const checked = selectedIds.includes(row._id);
                  const isAlreadyLead = row.recordType !== 'database';
                  return (
                    <tr
                      key={row._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="pl-4 pr-2 py-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRowSelect(row._id)}
                          aria-label={`Select ${row.name}`}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                      </td>
                      <td
                        className="px-3 py-3 cursor-pointer"
                        onClick={() => setDossierLead(row)}
                      >
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-emerald-700 dark:hover:text-emerald-400">
                          {row.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {row.phone}
                          {row.email ? ` · ${row.email}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="space-y-0.5">
                          {isAlreadyLead ? (
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              In Leads · {row.stage}
                            </div>
                          ) : (
                            <div className="text-slate-500 dark:text-zinc-400 font-medium">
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
                      <td className="px-3 py-3">
                        <div className="text-slate-800 dark:text-zinc-200 font-medium">
                          {row.interestedProject || row.preferredType || 'General Inquiry'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {row.budgetMax > 0
                            ? `${formatCompactMoney(row.budgetMin, row.currency)} - ${formatCompactMoney(
                                row.budgetMax,
                                row.currency
                              )}`
                            : 'Budget pending'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-slate-800 dark:text-zinc-200">
                          {row.batchName || 'Contacts Sync'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {row.source} · {row.country}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-zinc-300 max-w-[200px]">
                        {row.segments && row.segments.length > 0 ? (
                          <span>{row.segments.join(', ')}</span>
                        ) : (
                          <span className="text-slate-400">Unsegmented</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!row.inContacts && (
                            <button
                              type="button"
                              disabled={Boolean(addingContactIds[row._id])}
                              onClick={() => void handleAddToContacts([row._id])}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {addingContactIds[row._id] ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <UserPlus className="w-3 h-3" />
                              )}
                              <span>Add to Contacts</span>
                            </button>
                          )}
                          {isAlreadyLead ? (
                            <button
                              type="button"
                              onClick={() => setDossierLead(row)}
                              className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[11px] font-semibold cursor-pointer"
                            >
                              In Leads · View
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedIds([row._id]);
                                setBatchModalState({ open: true, mode: 'promote' });
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Send to Leads
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenInChats(row)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/[0.05] cursor-pointer"
                            title="Open in Chats"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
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
      ) : viewMode === 'pipeline' ? (
        /* SECTION 2A: LEADS PIPELINE BOARD */
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {CLIENT_STAGES.filter((s) => s !== 'Lost').map((stageName) => {
            const stageLeads = records.filter((r) => r.stage === stageName);
            return (
              <div
                key={stageName}
                className={`${CLEAN_SURFACE_CLASS} p-3 flex flex-col gap-2.5 min-h-[260px]`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-white/[0.06] text-xs">
                  <span className={`font-semibold ${getStageToneClass(stageName)}`}>{stageName}</span>
                  <span className="text-slate-400 tabular-nums">{stageLeads.length}</span>
                </div>
                <div className="space-y-2">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead._id}
                      onClick={() => setDossierLead(lead)}
                      className="p-3 rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-white/[0.02] hover:border-emerald-500/60 transition-colors cursor-pointer space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {lead.name}
                        </span>
                        <span className={`text-[11px] font-medium ${getRatingToneClass(lead.rating)}`}>
                          {lead.rating || 'Warm'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {lead.phone} · {lead.interestedProject || lead.preferredType}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                        Staff: {lead.assignedAgentName || 'Unassigned'}
                      </div>
                      {lead.lastCallSummary && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-2">
                          {lead.lastCallMode === 'twilio' ? 'Twilio' : 'Manual'}: {lead.lastCallSummary}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* SECTION 2B: LEADS ELABORATE TABLE */
        <div className={`${CLEAN_SURFACE_CLASS} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-9">
                    <input
                      type="checkbox"
                      checked={records.length > 0 && selectedIds.length === records.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all leads"
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </th>
                  <th className="px-3 py-3 font-semibold">Client</th>
                  <th className="px-3 py-3 font-semibold">Stage &amp; Budget</th>
                  <th className="px-3 py-3 font-semibold">Assigned Staff</th>
                  <th className="px-3 py-3 font-semibold">Segments</th>
                  <th className="px-3 py-3 font-semibold">Call Intelligence &amp; Summary</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {records.map((lead) => {
                  const checked = selectedIds.includes(lead._id);
                  return (
                    <tr
                      key={lead._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors align-top"
                    >
                      <td className="pl-4 pr-2 py-3.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRowSelect(lead._id)}
                          aria-label={`Select ${lead.name}`}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                      </td>

                      <td
                        className="px-3 py-3.5 cursor-pointer"
                        onClick={() => setDossierLead(lead)}
                      >
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-emerald-700 dark:hover:text-emerald-400">
                          {lead.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {lead.phone}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {lead.interestedProject || lead.source}
                        </div>
                        {lead.nextFollowUpAt &&
                          lead.stage !== 'Booked' &&
                          lead.stage !== 'Lost' &&
                          nowTs > 0 &&
                          new Date(lead.nextFollowUpAt).getTime() < nowTs && (
                            <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                              Overdue follow-up · {formatShortDateTime(lead.nextFollowUpAt)}
                            </div>
                          )}
                        {isCpOs &&
                          Number(lead.callCount || 0) === 0 &&
                          lead.stage !== 'Booked' &&
                          lead.stage !== 'Lost' &&
                          nowTs > 0 &&
                          new Date(lead.createdAt).getTime() < nowTs - 15 * 60000 && (
                            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 mt-0.5">
                              15m TAT breached · uncalled
                            </div>
                          )}
                        {isCpOs &&
                          lead.developerRegistrations &&
                          lead.developerRegistrations.length > 0 && (() => {
                            const latestReg =
                              lead.developerRegistrations[lead.developerRegistrations.length - 1];
                            const expTs = new Date(latestReg.expiresAt).getTime();
                            const dLeft = nowTs > 0 ? Math.ceil((expTs - nowTs) / 86400000) : latestReg.validityDays;
                            return (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                                Tagged: {latestReg.developerName} ({latestReg.status} ·{' '}
                                {dLeft < 0 ? 'Expired' : `${dLeft}d left`})
                              </div>
                            );
                          })()}
                      </td>

                      <td className="px-3 py-3.5 space-y-1">
                        <select
                          value={lead.stage}
                          onChange={(e) =>
                            handleInlineStage(lead, e.target.value as RealEstateLead['stage'])
                          }
                          aria-label={`Change stage for ${lead.name}`}
                          className={`px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs font-semibold outline-none ${getStageToneClass(
                            lead.stage
                          )}`}
                        >
                          {CLIENT_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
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

                      <td className="px-3 py-3.5">
                        <select
                          value={lead.assignedAgentName || ''}
                          onChange={(e) => handleInlineAssign(lead, e.target.value)}
                          aria-label={`Assign staff to ${lead.name}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-800 dark:text-zinc-200 outline-none max-w-[160px]"
                        >
                          <option value="">Unassigned</option>
                          {staffList.map((s) => (
                            <option key={s.id} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td
                        className="px-3 py-3.5 max-w-[190px] cursor-pointer"
                        onClick={() => setDossierLead(lead)}
                      >
                        {lead.segments && lead.segments.length > 0 ? (
                          <div className="text-slate-700 dark:text-zinc-300 leading-relaxed">
                            {lead.segments.join(', ')}
                          </div>
                        ) : (
                          <span className="text-slate-400">Add segment</span>
                        )}
                      </td>

                      <td
                        className="px-3 py-3.5 max-w-[300px] cursor-pointer"
                        onClick={() => setDossierLead(lead)}
                      >
                        {lead.callCount && lead.callCount > 0 ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                              <span
                                className={
                                  lead.lastCallMode === 'twilio'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-sky-700 dark:text-sky-400'
                                }
                              >
                                {lead.lastCallMode === 'twilio'
                                  ? 'Twilio Transcribed'
                                  : 'Manual Call'}
                              </span>
                              <span className="text-slate-400">· {lead.callCount} call(s)</span>
                              {lead.lastCallSentiment && (
                                <span className={getSentimentToneClass(lead.lastCallSentiment)}>
                                  · {formatSentimentLabel(lead.lastCallSentiment)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-300 line-clamp-2">
                              {lead.lastCallSummary || lead.lastCallOutcome || 'Call recorded'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No calls logged</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFloatingCallState({ mode: 'twilio', lead })
                            }
                            title="Twilio Call (Auto-Transcribe)"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFloatingCallState({ mode: 'manual', lead })
                            }
                            title="Manual Call & Summary"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenInChats(lead)}
                            title="Open in Chats"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          {isCpOs && (
                            <button
                              type="button"
                              onClick={() => setRegisterLead(lead)}
                              title="Register Buyer with Developer"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDossierLead(lead)}
                            title="Open Full Dossier"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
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
      )}

      {/* Server-Side Pagination Footer */}
      {pagination.total > 0 && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 px-1">
          <div className="tabular-nums">
            Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
          </div>
          {pagination.totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  setSelectedIds([]);
                }}
                className={CLEAN_BTN_SECONDARY}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <span className="tabular-nums font-medium text-slate-700 dark:text-zinc-300">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => {
                  setPage((p) => Math.min(pagination.totalPages, p + 1));
                  setSelectedIds([]);
                }}
                className={CLEAN_BTN_SECONDARY}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* Modals & Dossier Drawer */}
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

      <ClientLeadDossierDrawer
        lead={dossierLead}
        vertical={vertical}
        staffList={staffList}
        onClose={() => setDossierLead(null)}
        onLeadUpdated={(updated) => {
          setDossierLead(updated);
          setRecords((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
        }}
        onOpenCallModal={(lead, mode) => setFloatingCallState({ mode, lead })}
        onOpenQuickSiteVisit={(lead) => setQuickVisitLead(lead)}
        onOpenQuickDeal={(lead) => setQuickDealLead(lead)}
        onOpenDeveloperRegister={(lead) => setRegisterLead(lead)}
        onOpenChats={handleOpenInChats}
        onNotify={showToast}
      />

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
        onOpenChats={handleOpenInChats}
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

      {/* Safe Confirmation Modal for Batch Demote or Batch Delete */}
      <ReModal
        open={confirmBatchAction !== null}
        onClose={() => setConfirmBatchAction(null)}
        title={
          confirmBatchAction === 'delete'
            ? `Delete ${selectedIds.length} Client Record(s)`
            : `Remove ${selectedIds.length} Client(s) from Active Leads`
        }
        subtitle={
          confirmBatchAction === 'delete'
            ? 'This permanently removes the selected client(s) from Universal Database and deletes them from Contacts'
            : 'Removes these clients from the active Leads pipeline while keeping them safely in your Universal Database and Contacts'
        }
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmBatchAction(null)}
              className={CLEAN_BTN_SECONDARY}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmBatchDemoteOrDelete}
              disabled={isRunningBatchAction}
              className={
                confirmBatchAction === 'delete'
                  ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50'
                  : CLEAN_BTN_PRIMARY
              }
            >
              {isRunningBatchAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {confirmBatchAction === 'delete' ? 'Confirm Delete' : 'Remove from Leads'}
              </span>
            </button>
          </div>
        }
      >
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
          {confirmBatchAction === 'delete'
            ? `Are you sure you want to delete ${selectedIds.length} selected client(s)? Deleting from Database also deletes them from Contacts.`
            : `Selected ${selectedIds.length} client(s) will leave the active Leads tab and remain in your Universal Database and Contacts with their segments and call history intact.`}
        </p>
      </ReModal>

      {/* Add Single Contact / Lead Modal */}
      <ReModal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setDuplicateConflict(null);
        }}
        title={section === 'database' ? 'Add Contact to Database' : 'Add New Lead'}
        subtitle={
          section === 'database'
            ? 'Save a prospect into Database for batch segmentation or promotion later'
            : 'Create an active lead and sync it automatically with Chats'
        }
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setAddModalOpen(false);
                setDuplicateConflict(null);
              }}
              className={CLEAN_BTN_SECONDARY}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleCreateSingle('reject')}
              disabled={isCreating}
              className={CLEAN_BTN_PRIMARY}
            >
              {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{section === 'database' ? 'Save to Database' : 'Create Lead'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          {duplicateConflict && (
            <div className="p-3 rounded-lg border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Duplicate phone detected</div>
                  <div className="text-[11px] mt-0.5">
                    {duplicateConflict.name} ({duplicateConflict.phone}) already exists in{' '}
                    {duplicateConflict.recordType === 'database' ? 'Database' : 'Leads'}.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => handleCreateSingle('merge')}
                  className={CLEAN_BTN_PRIMARY}
                >
                  Merge &amp; Update Existing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const existing = duplicateConflict;
                    setAddModalOpen(false);
                    setDuplicateConflict(null);
                    setDossierLead(existing);
                  }}
                  className={CLEAN_BTN_SECONDARY}
                >
                  Open Existing Client
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FIELD_LABEL_CLASS}>Client Name *</label>
              <input
                type="text"
                value={newContact.name}
                onChange={(e) => setNewContact((p) => ({ ...p, name: e.target.value }))}
                placeholder="Full name"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
            <div>
              <label className={FIELD_LABEL_CLASS}>Phone / WhatsApp *</label>
              <input
                type="text"
                value={newContact.phone}
                onChange={(e) => {
                  setDuplicateConflict(null);
                  setNewContact((p) => ({ ...p, phone: e.target.value }));
                }}
                placeholder="+919820112233"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FIELD_LABEL_CLASS}>Email</label>
              <input
                type="email"
                value={newContact.email}
                onChange={(e) => setNewContact((p) => ({ ...p, email: e.target.value }))}
                placeholder="client@example.com"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
            <div>
              <label className={FIELD_LABEL_CLASS}>Interested Project</label>
              <input
                type="text"
                value={newContact.interestedProject}
                onChange={(e) =>
                  setNewContact((p) => ({ ...p, interestedProject: e.target.value }))
                }
                placeholder="e.g. Skyline Elysium Towers"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={FIELD_LABEL_CLASS}>Budget Min</label>
              <input
                type="number"
                value={newContact.budgetMin}
                onChange={(e) => setNewContact((p) => ({ ...p, budgetMin: e.target.value }))}
                className={CLEAN_INPUT_CLASS}
              />
            </div>
            <div>
              <label className={FIELD_LABEL_CLASS}>Budget Max</label>
              <input
                type="number"
                value={newContact.budgetMax}
                onChange={(e) => setNewContact((p) => ({ ...p, budgetMax: e.target.value }))}
                className={CLEAN_INPUT_CLASS}
              />
            </div>
            <div>
              <label className={FIELD_LABEL_CLASS}>Currency</label>
              <select
                value={newContact.currency}
                onChange={(e) =>
                  setNewContact((p) => ({
                    ...p,
                    currency: e.target.value === 'AED' ? 'AED' : 'INR'
                  }))
                }
                className={CLEAN_INPUT_CLASS}
              >
                <option value="INR">INR</option>
                <option value="AED">AED</option>
              </select>
            </div>
            <div>
              <label className={FIELD_LABEL_CLASS}>Source</label>
              <select
                value={newContact.source}
                onChange={(e) => setNewContact((p) => ({ ...p, source: e.target.value }))}
                className={CLEAN_INPUT_CLASS}
              >
                {CLIENT_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {section === 'database' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newContact.addToContacts}
                onChange={(e) =>
                  setNewContact((p) => ({ ...p, addToContacts: e.target.checked }))
                }
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Also add to Contacts (uncheck to save in Database only)</span>
            </label>
          )}

          {section === 'lead' && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newContact.autoAssignRoundRobin}
                  onChange={(e) =>
                    setNewContact((p) => ({ ...p, autoAssignRoundRobin: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Auto-assign next staff member via persistent Round-Robin</span>
              </label>

              {!newContact.autoAssignRoundRobin && (
                <div>
                  <label className={FIELD_LABEL_CLASS}>Assign Staff</label>
                  <select
                    value={newContact.assignedAgentName}
                    onChange={(e) =>
                      setNewContact((p) => ({ ...p, assignedAgentName: e.target.value }))
                    }
                    className={CLEAN_INPUT_CLASS}
                  >
                    <option value="">Unassigned</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label className={FIELD_LABEL_CLASS}>Segments (Comma separated)</label>
            <input
              type="text"
              value={newContact.segmentsText}
              onChange={(e) => setNewContact((p) => ({ ...p, segmentsText: e.target.value }))}
              placeholder="High Budget, Site Visit Ready"
              className={CLEAN_INPUT_CLASS}
            />
          </div>

          <div>
            <label className={FIELD_LABEL_CLASS}>Notes</label>
            <textarea
              rows={2}
              value={newContact.notes}
              onChange={(e) => setNewContact((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Unit preferences or conversation context..."
              className={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>
      </ReModal>
    </div>
  );
};
