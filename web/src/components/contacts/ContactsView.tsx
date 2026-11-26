'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Customer, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';
import styles from './ContactsView.module.css';

const TAB_SPRING = { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.7 };
import {
  Users,
  Search,
  Download,
  Upload,
  UserPlus,
  Megaphone,
  RotateCcw,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Funnel,
  PanelLeftClose,
  X,
  Tag,
  Ban,
  CheckSquare,
  Square,
  Trash2,
  Play,
  Send
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import {
  AddContactModal,
  ImportCsvModal,
  ManageLabelsModal,
  TenantTagSummary
} from './ContactsModals';
import { DispatchTemplateModal } from '../templates/DispatchTemplateModal';

export interface BroadcastTargetPayload {
  customerIds?: string[];
  tags?: string[];
  inactiveDays?: number;
  count?: number;
}

interface ContactsViewProps {
  tenant: Tenant | null;
  onLaunchCampaign: (segmentRules: BroadcastTargetPayload) => void;
  onOpenChat: (customer: Customer) => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  tenant,
  onLaunchCampaign,
  onOpenChat
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);
  useTenantRealtimeEvents(tenant?.id);

  const [availableTags, setAvailableTags] = useState<TenantTagSummary[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMatch, setTagMatch] = useState<'any' | 'all'>('any');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [sessionWindow, setSessionWindow] = useState<'all' | 'active' | 'expired'>('all');
  const [slaBreachedOnly, setSlaBreachedOnly] = useState<boolean>(false);
  const [optOutMode, setOptOutMode] = useState<'active_only' | 'all' | 'opted_out'>('all');
  const [inactiveDays, setInactiveDays] = useState<string>('');

  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [contacts, setContacts] = useState<Customer[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [estimatedCost, setEstimatedCost] = useState<string>('INR 0.00');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState<boolean>(true);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState<string>('');
  const [isBulkWorking, setIsBulkWorking] = useState<boolean>(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<Array<{ _id: string; name: string; enabled: boolean }>>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');

  // Modals
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isLabelsModalOpen, setIsLabelsModalOpen] = useState<boolean>(false);
  const [selectedTemplateCustomer, setSelectedTemplateCustomer] = useState<Customer | null>(null);
  const [approvedTemplates, setApprovedTemplates] = useState<MetaTemplate[]>([]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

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
      const res = await apiClient(`/api/customers/tags?tenantId=${tenant.id}`);
      const raw = res.tags || [];
      setAvailableTags(
        raw.map((t: any) =>
          typeof t === 'string' ? { name: t } : { name: t.name || String(t), count: t.count }
        )
      );
    } catch {
      setAvailableTags([]);
    }
  }, [tenant]);

  const fetchContacts = useCallback(async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient('/api/customers/contacts-query', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          tags: selectedTags,
          tagMatch,
          statuses: selectedStatus === 'all' ? undefined : [selectedStatus],
          sessionWindow: sessionWindow === 'all' ? undefined : sessionWindow,
          slaBreachedOnly,
          optOutMode,
          inactiveDays: inactiveDays ? parseInt(inactiveDays, 10) : undefined,
          search: debouncedSearch || undefined,
          page,
          limit: 100
        })
      });

      setContacts(res.customers || []);
      setTotalCount(res.totalCount || 0);
      setTotalPages(res.totalPages || 1);
      setEstimatedCost(res.estimatedCostFormatted || `INR ${((res.totalCount || 0) * 0.85).toFixed(2)}`);
    } catch (err) {
      console.error('Failed to query contacts:', err);
    } finally {
      setIsLoading(false);
    }
  }, [
    tenant,
    selectedTags,
    tagMatch,
    selectedStatus,
    sessionWindow,
    slaBreachedOnly,
    optOutMode,
    inactiveDays,
    debouncedSearch,
    page
  ]);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  useEffect(() => {
    if (!tenant) return;
    apiClient(`/api/tenants/${tenant.slug}/templates?status=APPROVED`)
      .then((res) => setApprovedTemplates(res.templates || []))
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
    apiClient('/api/workflows')
      .then((res) => {
        const list = Array.isArray(res.workflows) ? res.workflows : [];
        setAvailableWorkflows(list);
        if (list.length > 0) {
          setSelectedWorkflowId((prev) => prev || list[0]._id);
        }
      })
      .catch(() => setAvailableWorkflows([]));
  }, [tenant]);

  const resetFilters = () => {
    setSelectedTags([]);
    setTagMatch('any');
    setSelectedStatus('all');
    setSessionWindow('all');
    setSlaBreachedOnly(false);
    setOptOutMode('active_only');
    setInactiveDays('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
    setSelectedIds([]);
  };

  const toggleTagFilter = (tagName: string) => {
    setPage(1);
    setSelectedTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allVisibleSelected =
    contacts.length > 0 && contacts.every((c) => selectedIds.includes(c._id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(contacts.map((c) => c._id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...contacts.map((c) => c._id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const runBulkLabels = async (action: 'add' | 'remove', explicitTag?: string) => {
    if (!tenant || selectedIds.length === 0) return;
    const rawTags = explicitTag ?? bulkTagInput;
    if (!rawTags.trim()) return;

    setIsBulkWorking(true);
    try {
      const res = await apiClient(`/api/customers/bulk-tags?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerIds: selectedIds,
          action,
          tags: rawTags
        })
      });
      if (!explicitTag) setBulkTagInput('');
      showNotice(res.message || 'Labels updated');
      if (action === 'add') {
        emitWorkspaceAction('contacts_labeled', { count: selectedIds.length, tags: rawTags });
      }
      await Promise.all([fetchContacts(), fetchTags()]);
    } catch (err: any) {
      showNotice(err.message || 'Bulk label operation failed');
    } finally {
      setIsBulkWorking(false);
    }
  };

  const bulkDeleteBtnRef = useRef<HTMLButtonElement>(null);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);

  const runBulkAction = async (
    action: 'set_status' | 'set_opt_out' | 'delete',
    extra?: { chatStatus?: string; optOut?: boolean }
  ) => {
    if (!tenant || selectedIds.length === 0) return;

    setIsBulkWorking(true);
    try {
      const res = await apiClient(`/api/customers/bulk-action?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerIds: selectedIds,
          action,
          ...extra
        })
      });
      if (action === 'delete') setSelectedIds([]);
      showNotice(res.message || 'Contacts updated');
      await Promise.all([fetchContacts(), fetchTags()]);
    } catch (err: any) {
      showNotice(err.message || 'Bulk action failed');
    } finally {
      setIsBulkWorking(false);
    }
  };

  const runBulkEnrollWorkflow = async () => {
    if (!tenant || selectedIds.length === 0 || !selectedWorkflowId) return;
    setIsBulkWorking(true);
    try {
      const res = await apiClient(`/api/workflows/${selectedWorkflowId}/enroll`, {
        method: 'POST',
        body: JSON.stringify({ customerIds: selectedIds })
      });
      showNotice(res.message || `Enrolled ${res.enrolledCount || selectedIds.length} contact(s) into workflow.`);
      emitWorkspaceAction('contacts_enrolled_workflow', {
        workflowId: selectedWorkflowId,
        count: res.enrolledCount || selectedIds.length,
      });
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not launch workflow on selection');
    } finally {
      setIsBulkWorking(false);
    }
  };

  const handleExportCsv = async () => {
    if (!tenant) return;
    try {
      const params = new URLSearchParams();
      params.set('tenantId', tenant.id);
      if (selectedStatus !== 'all') params.set('chatStatus', selectedStatus);
      if (selectedTags.length === 1) params.set('tag', selectedTags[0]);
      if (optOutMode !== 'all') params.set('optOutMode', optOutMode);
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());

      const res = await apiClient<string | { csvContent?: string }>(
        `/api/customers/export/csv?${params.toString()}`
      );
      const csvText = typeof res === 'string' ? res : res?.csvContent || '';
      const blob = new Blob([csvText || 'Phone,Name,Email,Status,Labels,OptOut\n'], {
        type: 'text/csv'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `whatsapp_contacts_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      showNotice('Contacts CSV downloaded');
    } catch (err: any) {
      showNotice(err.message || 'Failed to export CSV');
    }
  };

  const isWindowActive = (lastReceived?: string) => {
    if (!lastReceived) return false;
    return Date.now() - new Date(lastReceived).getTime() < 24 * 60 * 60 * 1000;
  };

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className={`flex-1 flex flex-col m-2 sm:m-3 rounded-[22px] select-none overflow-hidden font-sans ${styles.trayGlassLight} dark:${styles.trayGlassDark}`}
    >
      <TahoeDelegatedTooltips />
      {/* Header Bar */}
      <div className="px-4 sm:px-5 pt-4 pb-3 shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-8 h-8 rounded-[10px] bg-[#008069]/12 dark:bg-emerald-500/15 border border-[#008069]/20 dark:border-emerald-400/20 flex items-center justify-center text-[#008069] dark:text-emerald-400">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-tight">
              {verticalProfile.contactNoun} Directory
            </h1>
            <span className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
              {totalCount.toLocaleString()} contacts
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 sm:flex-initial sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, phone, email"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`w-full pl-8 pr-3 py-2 text-xs rounded-full text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#008069]/30 ${styles.specularPillLight} dark:${styles.specularPillDark}`}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            title={showFilters ? 'Hide audience filters' : 'Show audience filters'}
            className={`${showFilters ? 'flex md:hidden' : 'flex'} items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium cursor-pointer ${styles.stationaryAction} ${
              showFilters
                ? 'bg-[#008069]/12 dark:bg-emerald-500/15 text-[#008069] dark:text-emerald-300 border border-[#008069]/30'
                : `${styles.specularPillLight} dark:${styles.specularPillDark} text-slate-700 dark:text-slate-200 hover:bg-white/95 dark:hover:bg-white/10`
            }`}
          >
            {showFilters ? <X className="w-3.5 h-3.5" /> : <Funnel className="w-3.5 h-3.5" />}
            <span>Filters</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLabelsModalOpen(true)}
            title="Manage contact labels"
            className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/95 dark:hover:bg-white/10 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark} ${styles.stationaryAction}`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Labels</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            title="Add new WhatsApp contact"
            className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/95 dark:hover:bg-white/10 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark} ${styles.stationaryAction}`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Contact</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            title="Import contacts from CSV"
            className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/95 dark:hover:bg-white/10 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark} ${styles.stationaryAction}`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>

          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
            <button
              type="button"
              onClick={handleExportCsv}
              title="Export filtered contacts as CSV"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/95 dark:hover:bg-white/10 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark} ${styles.stationaryAction}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </RoleGuard>

          <button
            type="button"
            onClick={() =>
              onLaunchCampaign({
                customerIds: selectedIds.length > 0 ? selectedIds : undefined,
                tags: selectedIds.length === 0 ? selectedTags : undefined,
                inactiveDays:
                  selectedIds.length === 0 && inactiveDays ? parseInt(inactiveDays, 10) : undefined,
                count: selectedIds.length > 0 ? selectedIds.length : totalCount
              })
            }
            disabled={selectedIds.length === 0 && totalCount === 0}
            title="Launch a targeted WhatsApp broadcast"
            className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#008069] hover:bg-[#006a56] text-white shadow-sm cursor-pointer disabled:opacity-50 ${styles.stationaryAction}`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {selectedIds.length > 0 ? `Broadcast (${selectedIds.length})` : 'Send Broadcast'}
            </span>
          </button>
        </div>
      </div>

      {/* Notice Banner */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TAB_SPRING}
            className="mx-4 sm:mx-5 mb-2.5 px-4 py-2 rounded-full bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 text-xs flex items-center justify-between shadow-md"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Action Toolbar */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={TAB_SPRING}
            className={`mx-4 sm:mx-5 mb-3 p-3 rounded-[18px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${styles.panelGlassLight} dark:${styles.panelGlassDark}`}
          >
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Label name (e.g. vip)"
                  value={bulkTagInput}
                  onChange={(e) => setBulkTagInput(e.target.value)}
                  className="w-40 px-2.5 py-1.5 text-xs rounded-lg bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/15 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
                />
                <button
                  type="button"
                  disabled={isBulkWorking || !bulkTagInput.trim()}
                  onClick={() => runBulkLabels('add')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#008069] text-white hover:bg-[#006a56] disabled:opacity-50 cursor-pointer"
                >
                  Add Label
                </button>
                <button
                  type="button"
                  disabled={isBulkWorking || !bulkTagInput.trim()}
                  onClick={() => runBulkLabels('remove')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Remove Label
                </button>
              </div>

              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => runBulkAction('set_status', { chatStatus: 'resolved' })}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Mark Resolved
              </button>

              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() =>
                  runBulkAction('set_opt_out', { optOut: optOutMode !== 'opted_out' })
                }
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Ban className="w-3 h-3" />
                <span>{optOutMode === 'opted_out' ? 'Re-subscribe' : 'Mark Opt-Out'}</span>
              </button>

              {availableWorkflows.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedWorkflowId}
                    onChange={(e) => setSelectedWorkflowId(e.target.value)}
                    className="max-w-[160px] px-2 py-1.5 text-xs rounded-lg bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/15 text-slate-800 dark:text-slate-100 outline-none"
                    aria-label="Select workflow"
                  >
                    {availableWorkflows.map((wf) => (
                      <option key={wf._id} value={wf._id}>
                        {wf.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isBulkWorking || !selectedWorkflowId}
                    onClick={runBulkEnrollWorkflow}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#008069] hover:bg-[#006a56] text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3 h-3" />
                    <span>Run Workflow</span>
                  </button>
                </div>
              )}

              <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                <button
                  ref={bulkDeleteBtnRef}
                  type="button"
                  disabled={isBulkWorking}
                  onClick={() => setIsBulkDeleteConfirmOpen(true)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </RoleGuard>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden px-4 sm:px-5 pb-4 gap-4">
        {/* Universal Filters Panel */}
        {showFilters && (
          <aside className={`w-full md:w-72 rounded-[20px] p-4 flex flex-col md:h-full md:overflow-y-auto shrink-0 space-y-5 ${styles.panelGlassLight} dark:${styles.panelGlassDark} ${styles.scrollViewport}`}>
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-slate-900 dark:text-white">
                Audience Filters
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={resetFilters}
                  title="Reset all audience filters"
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilters(false)}
                  title="Close Filters Sidebar"
                  aria-label="Close Filters Sidebar"
                  className="hidden md:inline-flex w-7 h-7 rounded-xl items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 24h Window */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                WhatsApp 24h Window
              </label>
              <div className={`grid grid-cols-3 gap-1 p-1 rounded-[13px] ${styles.segmentedTrackLight} dark:${styles.segmentedTrackDark}`}>
                {[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: '24h Open' },
                  { id: 'expired', label: 'Template' }
                ].map((opt) => {
                  const isActive = sessionWindow === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPage(1);
                        setSessionWindow(opt.id as 'all' | 'active' | 'expired');
                      }}
                      className={`relative py-1.5 text-xs font-medium rounded-[10px] transition-colors cursor-pointer ${
                        isActive
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="contacts-window-segment"
                          transition={TAB_SPRING}
                          className={`absolute inset-0 rounded-[10px] ${styles.activeSegmentLight} dark:${styles.activeSegmentDark}`}
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Opt-out compliance */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                Subscription Status
              </label>
              <select
                value={optOutMode}
                onChange={(e) => {
                  setPage(1);
                  setOptOutMode(e.target.value as 'active_only' | 'all' | 'opted_out');
                }}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
              >
                <option value="active_only">Active Subscribers Only</option>
                <option value="all">All Contacts</option>
                <option value="opted_out">Opted Out / DND Only</option>
              </select>
            </div>

            {/* Conversation Status */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                Conversation Status
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setPage(1);
                  setSelectedStatus(e.target.value);
                }}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="awaiting_reply">Awaiting Customer Reply</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            {/* Inactive Recall Days */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                Inactive Recall (Days Since Reply)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  { label: 'Any', val: '' },
                  { label: '7d+', val: '7' },
                  { label: '30d+', val: '30' },
                  { label: '90d+', val: '90' },
                  { label: '180d+', val: '180' }
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setInactiveDays(p.val);
                    }}
                    className={`px-2.5 py-1 text-xs rounded-lg border transition cursor-pointer ${inactiveDays === p.val
                      ? 'bg-[#008069] border-[#008069] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                placeholder="Custom days"
                value={inactiveDays}
                onChange={(e) => {
                  setPage(1);
                  setInactiveDays(e.target.value);
                }}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
              />
            </div>

            {/* Unanswered SLA toggle */}
            <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <span>Unanswered (SLA Breached)</span>
              <input
                type="checkbox"
                checked={slaBreachedOnly}
                onChange={(e) => {
                  setPage(1);
                  setSlaBreachedOnly(e.target.checked);
                }}
                className="accent-[#008069]"
              />
            </label>

            {/* Labels */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Contact Labels
                </label>
                {selectedTags.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTagMatch((m) => (m === 'any' ? 'all' : 'any'))}
                    className="text-[11px] font-medium text-[#008069] cursor-pointer"
                  >
                    {tagMatch === 'any' ? 'Match Any' : 'Match All'}
                  </button>
                )}
              </div>

              {availableTags.length === 0 ? (
                <p className="text-xs text-slate-400">No labels yet</p>
              ) : (
                <div className="space-y-1 max-h-44 overflow-y-auto">
                  {availableTags.map((tag) => {
                    const active = selectedTags.includes(tag.name);
                    return (
                      <label
                        key={tag.name}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${active
                          ? 'bg-[#008069] text-white font-medium'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleTagFilter(tag.name)}
                            className="accent-[#008069]"
                          />
                          <span className="truncate">{tag.name}</span>
                        </div>
                        {tag.count !== undefined && (
                          <span className="text-[11px] opacity-75">{tag.count}</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Contacts Directory Table */}
        <div className={`flex-1 flex flex-col min-w-0 rounded-[20px] overflow-hidden ${styles.panelGlassLight} dark:${styles.panelGlassDark}`}>
          <div className="px-5 py-3 flex items-center justify-between gap-4 border-b border-slate-200/70 dark:border-white/10">
            <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              Showing <span className="font-semibold text-slate-900 dark:text-white">{contacts.length}</span> of{' '}
              <span className="font-semibold text-slate-900 dark:text-white">{totalCount.toLocaleString()}</span> contacts
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Est. broadcast fee: <span className="font-semibold text-slate-900 dark:text-white">{estimatedCost}</span>
            </div>
          </div>

          <div className={`flex-1 overflow-auto ${styles.scrollViewport}`}>
            <table className="w-full table-auto text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/85 dark:bg-white/[0.04] text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-white/10 sticky top-0 z-10 font-medium backdrop-blur-md">
                  <th className="py-3 pl-5 pr-2 w-9 border-r border-slate-200/50 dark:border-white/10">
                    <button
                      type="button"
                      onClick={toggleSelectAllVisible}
                      className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      aria-label="Select all visible contacts"
                    >
                      {allVisibleSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#008069]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">Contact</th>
                  <th className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">Phone</th>
                  <th className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">Labels</th>
                  <th className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">24h Window</th>
                  <th className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">Last Active</th>
                  <th className="py-3 pl-3 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Loading contacts
                    </td>
                  </tr>
                ) : contacts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-400">
                      <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <div className="font-medium text-sm text-slate-700 dark:text-slate-200">
                        No contacts match your filters
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Try clearing search or filter criteria, or import a CSV list
                      </p>
                    </td>
                  </tr>
                ) : (
                  contacts.map((cust) => {
                    const checked = selectedIds.includes(cust._id);
                    const open24h = isWindowActive(cust.lastMessageReceivedAt);
                    const initials = (cust.name || 'UC')
                      .split(/\s+/)
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2);
                    return (
                      <tr
                        key={cust._id}
                        className={`transition-colors ${checked
                          ? 'bg-[#008069]/[0.07] dark:bg-emerald-500/[0.12]'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                          }`}
                      >
                        <td className="py-3 pl-5 pr-2 border-r border-slate-200/50 dark:border-white/10">
                          <button
                            type="button"
                            onClick={() => toggleRowSelection(cust._id)}
                            className="text-slate-400 hover:text-[#008069] cursor-pointer"
                            aria-label={`Select ${cust.name}`}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#008069]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        <td className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-[9px] bg-[#008069]/12 dark:bg-emerald-500/15 text-[#008069] dark:text-emerald-400 border border-[#008069]/15 flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white break-words">
                                {cust.name || 'Unnamed Contact'}
                              </div>
                              {cust.email && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">{cust.email}</div>
                              )}
                              {cust.optOut && (
                                <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                                  Opted out
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 tabular-nums border-r border-slate-200/50 dark:border-white/10">
                          {cust.phone}
                        </td>

                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 border-r border-slate-200/50 dark:border-white/10">
                          {!cust.tags || cust.tags.length === 0 ? (
                            <span className="text-slate-400">None</span>
                          ) : (
                            <span className="text-xs break-words">
                              {cust.tags
                                .slice(0, 4)
                                .map((raw) => (typeof raw === 'string' ? raw : (raw as any)?.name || String(raw)))
                                .join(', ')}
                              {cust.tags.length > 4 ? ` +${cust.tags.length - 4}` : ''}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 border-r border-slate-200/50 dark:border-white/10">
                          <span
                            className={
                              open24h
                                ? 'text-[#008069] dark:text-emerald-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {open24h ? '24h Free Window' : 'Template Only'}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-slate-500 dark:text-slate-400 tabular-nums border-r border-slate-200/50 dark:border-white/10">
                          {cust.lastInteraction
                            ? new Date(cust.lastInteraction).toLocaleDateString('en-IN', {
                              dateStyle: 'medium'
                            })
                            : 'Never'}
                        </td>

                        <td className="py-3 pl-3 pr-5 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end flex-wrap">
                            <button
                              type="button"
                              onClick={() => onOpenChat(cust)}
                              title={`Open WhatsApp conversation with ${cust.name || cust.phone}`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#008069] dark:hover:text-emerald-400 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark} ${styles.stationaryAction}`}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Chat</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedTemplateCustomer(cust)}
                              title="Dispatch approved Meta template directly"
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#008069] hover:bg-[#006a56] text-white text-xs font-medium cursor-pointer shadow-xs ${styles.stationaryAction}`}
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Template</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-5 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full disabled:opacity-40 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark}`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full disabled:opacity-40 cursor-pointer ${styles.specularPillLight} dark:${styles.specularPillDark}`}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <AddContactModal
        isOpen={isAddOpen}
        tenant={tenant}
        availableTags={availableTags}
        onClose={() => setIsAddOpen(false)}
        onSuccess={(msg) => {
          showNotice(msg);
          fetchContacts();
          fetchTags();
          emitWorkspaceAction('contacts_imported');
        }}
      />

      <ImportCsvModal
        isOpen={isImportOpen}
        tenant={tenant}
        onClose={() => setIsImportOpen(false)}
        onSuccess={(msg) => {
          showNotice(msg);
          fetchContacts();
          fetchTags();
          emitWorkspaceAction('contacts_imported');
        }}
      />

      <ManageLabelsModal
        isOpen={isLabelsModalOpen}
        tenant={tenant}
        tags={availableTags}
        onClose={() => setIsLabelsModalOpen(false)}
        onRefresh={() => {
          fetchTags();
          fetchContacts();
        }}
        onNotice={showNotice}
      />

      {selectedTemplateCustomer && (
        <DispatchTemplateModal
          tenant={tenant}
          templates={approvedTemplates}
          defaultTemplate={approvedTemplates[0] || null}
          activeCustomer={selectedTemplateCustomer}
          onClose={() => setSelectedTemplateCustomer(null)}
          onSuccess={() => {
            showNotice(`Template dispatched to ${selectedTemplateCustomer.name || selectedTemplateCustomer.phone}`);
            fetchContacts();
            window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
          }}
        />
      )}

      <TahoeConfirmPopover
        open={isBulkDeleteConfirmOpen}
        title={`Delete Selected Contacts (${selectedIds.length})`}
        description="Remove these contacts from your directory? Linked conversations will be archived."
        confirmLabel="Delete Contacts"
        tone="danger"
        accentTheme="emerald"
        isBusy={isBulkWorking}
        anchorEl={bulkDeleteBtnRef.current}
        onConfirm={async () => {
          await runBulkAction('delete');
          setIsBulkDeleteConfirmOpen(false);
        }}
        onCancel={() => setIsBulkDeleteConfirmOpen(false)}
      />
    </div>
  );
};
