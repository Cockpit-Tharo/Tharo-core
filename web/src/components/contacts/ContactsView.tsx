'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Customer, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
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
  SlidersHorizontal,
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

  const runBulkAction = async (
    action: 'set_status' | 'set_opt_out' | 'delete',
    extra?: { chatStatus?: string; optOut?: boolean }
  ) => {
    if (!tenant || selectedIds.length === 0) return;
    if (
      action === 'delete' &&
      !confirm(`Delete ${selectedIds.length} selected contact(s)? Conversations will be archived.`)
    ) {
      return;
    }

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
    <div className="flex-1 flex flex-col h-full bg-transparent select-none overflow-hidden font-sans">
      {/* Header Bar */}
      <div className="px-4 sm:px-6 pt-4 pb-3 shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-base font-semibold text-slate-900 dark:text-white">
            WhatsApp Contacts
          </h1>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {totalCount.toLocaleString()} total
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 sm:flex-initial sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, phone, email"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{showFilters ? 'Hide Filters' : 'Filters'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLabelsModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Labels</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Contact</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>

          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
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
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#008069] hover:bg-[#006a56] text-white transition cursor-pointer disabled:opacity-50"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>
              {selectedIds.length > 0 ? `Broadcast (${selectedIds.length})` : 'Send Broadcast'}
            </span>
          </button>
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div className="mx-4 sm:mx-6 mb-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Bulk Action Toolbar */}
      {selectedIds.length > 0 && (
        <div className="mx-4 sm:mx-6 mb-3 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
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
                className="w-40 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none"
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
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
              >
                Remove Label
              </button>
            </div>

            <button
              type="button"
              disabled={isBulkWorking}
              onClick={() => runBulkAction('set_status', { chatStatus: 'resolved' })}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Mark Resolved
            </button>

            <button
              type="button"
              disabled={isBulkWorking}
              onClick={() =>
                runBulkAction('set_opt_out', { optOut: optOutMode !== 'opted_out' })
              }
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Ban className="w-3 h-3" />
              <span>{optOutMode === 'opted_out' ? 'Re-subscribe' : 'Mark Opt-Out'}</span>
            </button>

            {availableWorkflows.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  value={selectedWorkflowId}
                  onChange={(e) => setSelectedWorkflowId(e.target.value)}
                  className="max-w-[160px] px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 outline-none"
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
                type="button"
                disabled={isBulkWorking}
                onClick={() => runBulkAction('delete')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </RoleGuard>
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden px-4 sm:px-6 pb-4 gap-5">
        {/* Universal Filters Panel */}
        {showFilters && (
          <aside className="w-full md:w-72 bg-white dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col md:h-full md:overflow-y-auto shrink-0 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Audience Filters
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* 24h Window */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                WhatsApp 24h Window
              </label>
              <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: '24h Open' },
                  { id: 'expired', label: 'Template' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setSessionWindow(opt.id as 'all' | 'active' | 'expired');
                    }}
                    className={`py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${sessionWindow === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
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
        <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3 flex items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Showing <span className="font-semibold text-slate-900 dark:text-white">{contacts.length}</span> of{' '}
              <span className="font-semibold text-slate-900 dark:text-white">{totalCount.toLocaleString()}</span> contacts
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Est. broadcast fee: <span className="font-semibold text-slate-900 dark:text-white">{estimatedCost}</span>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full min-w-[680px] text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/90 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 sticky top-0 z-10 font-medium">
                  <th className="py-3 pl-5 pr-2 w-9">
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
                  <th className="py-3 px-3">Contact</th>
                  <th className="py-3 px-3">Phone</th>
                  <th className="py-3 px-3">Labels</th>
                  <th className="py-3 px-3">24h Window</th>
                  <th className="py-3 px-3">Last Active</th>
                  <th className="py-3 pl-3 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                    return (
                      <tr
                        key={cust._id}
                        className={`transition ${checked
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                          }`}
                      >
                        <td className="py-3 pl-5 pr-2">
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

                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {cust.name || 'Unnamed Contact'}
                          </div>
                          {cust.email && (
                            <div className="text-[11px] text-slate-400">{cust.email}</div>
                          )}
                          {cust.optOut && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                              Opted out
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {cust.phone}
                        </td>

                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          {!cust.tags || cust.tags.length === 0 ? (
                            <span className="text-slate-400">None</span>
                          ) : (
                            <span className="text-xs">
                              {cust.tags
                                .slice(0, 4)
                                .map((raw) => (typeof raw === 'string' ? raw : (raw as any)?.name || String(raw)))
                                .join(', ')}
                              {cust.tags.length > 4 ? ` +${cust.tags.length - 4}` : ''}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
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

                        <td className="py-3 px-3 text-slate-500 dark:text-slate-400 tabular-nums">
                          {cust.lastInteraction
                            ? new Date(cust.lastInteraction).toLocaleDateString('en-IN', {
                              dateStyle: 'medium'
                            })
                            : 'Never'}
                        </td>

                        <td className="py-3 pl-3 pr-5 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => onOpenChat(cust)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#008069] hover:text-[#008069] transition cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Chat</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedTemplateCustomer(cust)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#008069]/10 hover:bg-[#008069]/20 text-[#008069] dark:text-emerald-400 text-xs font-medium transition cursor-pointer"
                              title="Dispatch approved Meta template directly"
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
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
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
    </div>
  );
};
