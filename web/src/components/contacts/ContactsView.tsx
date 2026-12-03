'use client';

import React, { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Customer, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { useToolbarCompact } from '@/components/shared/ToolbarCompactContext';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarIconButton,
  SalonToolbarSearch,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { getStoredUserRole } from '../auth/RoleGuard';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';
import {
  Users,
  Download,
  Upload,
  UserPlus,
  Megaphone,
  RotateCcw,
  MessageSquare,
  PanelLeftClose,
  X,
  Tag,
  Ban,
  CheckSquare,
  Square,
  Trash2,
  Play,
  Send,
  RefreshCw,
} from 'lucide-react';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import {
  AddContactPanel,
  ImportCsvPanel,
  ManageLabelsPopover,
  TenantTagSummary,
} from './ContactsModals';
import { DispatchTemplateForm } from '../templates/DispatchTemplateModal';

const TAB_SPRING = { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.7 };
const CONTACTS_PAGE_SIZE = 100;

const subscribeRoleStorage = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', cb);
  return () => window.removeEventListener('storage', cb);
};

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

type ContactsDrawerState =
  | { type: 'add' }
  | { type: 'import' }
  | { type: 'template'; customer: Customer }
  | null;

const AddContactToolbarButton: React.FC<{
  onClick: () => void;
}> = ({ onClick }) => {
  const isCompact = useToolbarCompact();
  return (
    <button
      type="button"
      onClick={onClick}
      data-tahoe-tooltip="Add new WhatsApp contact"
      aria-label="Add Contact"
      className={`h-8 ${
        isCompact ? 'w-8 px-0' : 'px-2.5'
      } rounded-xl border border-slate-200/85 dark:border-white/12 bg-slate-50/85 hover:bg-slate-100 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0`}
    >
      <UserPlus className="w-3.5 h-3.5 shrink-0" />
      {!isCompact && <span className="whitespace-nowrap">Add Contact</span>}
    </button>
  );
};

export const ContactsView: React.FC<ContactsViewProps> = ({
  tenant,
  onLaunchCampaign,
  onOpenChat,
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);
  useTenantRealtimeEvents(tenant?.id);

  const userRole = useSyncExternalStore(subscribeRoleStorage, getStoredUserRole, () => null);
  const canAdminExport = userRole === 'TENANT_ADMIN' || userRole === 'SUPER_ADMIN';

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

  const [contacts, setContacts] = useState<Customer[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [estimatedCost, setEstimatedCost] = useState<string>('INR 0.00');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ message: string; tone?: 'error' | 'info' | 'success' } | null>(null);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    window: true,
    status: true,
    recall: false,
    labels: false,
  });

  const toggleFilterSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState<string>('');
  const [isBulkWorking, setIsBulkWorking] = useState<boolean>(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<
    Array<{ _id: string; name: string; enabled: boolean }>
  >([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');

  // Drawers & Popovers
  const [activeDrawer, setActiveDrawer] = useState<ContactsDrawerState>(null);
  const [isLabelsPopoverOpen, setIsLabelsPopoverOpen] = useState<boolean>(false);
  const [labelsAnchorEl, setLabelsAnchorEl] = useState<HTMLElement | null>(null);
  const labelsBtnRef = useRef<HTMLButtonElement>(null);
  const bulkDeleteBtnRef = useRef<HTMLButtonElement>(null);
  const [bulkDeleteAnchorEl, setBulkDeleteAnchorEl] = useState<HTMLElement | null>(null);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);
  const [approvedTemplates, setApprovedTemplates] = useState<MetaTemplate[]>([]);

  const filterController = useSalonFilterController(
    'tharo-contacts-filter-open',
    true,
    Boolean(activeDrawer),
    'contacts-os-workspace'
  );

  const activeFilterCount =
    selectedTags.length +
    (selectedStatus !== 'all' ? 1 : 0) +
    (sessionWindow !== 'all' ? 1 : 0) +
    (slaBreachedOnly ? 1 : 0) +
    (optOutMode !== 'all' ? 1 : 0) +
    (inactiveDays ? 1 : 0);

  const showNotice = (msg: string, tone: 'error' | 'info' | 'success' = 'info') => {
    setNotice({ message: msg, tone });
    setTimeout(() => setNotice(null), 4200);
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
        raw.map((t: unknown) => {
          if (typeof t === 'string') return { name: t };
          const obj = t as { name?: string; count?: number };
          return { name: obj?.name || String(t), count: obj?.count };
        })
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
          limit: CONTACTS_PAGE_SIZE,
        }),
      });

      setContacts(res.customers || []);
      setTotalCount(res.totalCount || 0);
      setEstimatedCost(
        res.estimatedCostFormatted || `INR ${((res.totalCount || 0) * 0.85).toFixed(2)}`
      );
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
    page,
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
    setOptOutMode('all');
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
          tags: rawTags,
        }),
      });
      if (!explicitTag) setBulkTagInput('');
      showNotice(res.message || 'Labels updated');
      if (action === 'add') {
        emitWorkspaceAction('contacts_labeled', { count: selectedIds.length, tags: rawTags });
      }
      await Promise.all([fetchContacts(), fetchTags()]);
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Bulk label operation failed');
    } finally {
      setIsBulkWorking(false);
    }
  };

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
          ...extra,
        }),
      });
      if (action === 'delete') setSelectedIds([]);
      showNotice(res.message || 'Contacts updated');
      await Promise.all([fetchContacts(), fetchTags()]);
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Bulk action failed');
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
        body: JSON.stringify({ customerIds: selectedIds }),
      });
      showNotice(
        res.message || `Enrolled ${res.enrolledCount || selectedIds.length} contact(s) into workflow`
      );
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
        type: 'text/csv',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `whatsapp_contacts_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      showNotice('Contacts CSV downloaded');
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Failed to export CSV');
    }
  };

  const isWindowActive = (lastReceived?: string) => {
    if (!lastReceived) return false;
    return Date.now() - new Date(lastReceived).getTime() < 24 * 60 * 60 * 1000;
  };

  const drawerPanelKey =
    activeDrawer?.type === 'add'
      ? 'add-contact'
      : activeDrawer?.type === 'import'
      ? 'import-csv'
      : activeDrawer?.type === 'template'
      ? `dispatch-${activeDrawer.customer._id}`
      : null;

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans select-none"
    >
      <TahoeDelegatedTooltips />
      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {/* ── UNIFIED TOP ACTION HEADER ── */}
      <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5 min-w-0 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#008069]/12 dark:bg-emerald-500/15 border border-[#008069]/20 dark:border-emerald-400/20 flex items-center justify-center text-[#008069] dark:text-emerald-400 shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {verticalProfile.contactNoun} Directory
            </h1>
            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 leading-tight truncate">
              Segment subscribers, manage tags, and launch WhatsApp outreach
            </p>
          </div>
        </div>

        <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
          Est. broadcast fee:{' '}
          <span className="font-semibold text-slate-900 dark:text-white">{estimatedCost}</span>
        </div>
      </header>

      {/* ── CONTACTS WORKSPACE ROOT ── */}
      <div
        id="contacts-os-workspace"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none">
          <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
            {/* ── LEFT ADAPTIVE FILTER DRAWER ── */}
            <SalonAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              ariaLabel="Audience Filters"
            >
              <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100">
                  Filters
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={resetFilters}
                    title="Reset all audience filters"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                  {filterController.mode === 'docked' && (
                    <button
                      type="button"
                      onClick={filterController.toggleFilters}
                      title="Collapse Filters Rail"
                      aria-label="Collapse Filters Rail"
                      className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {filterController.mode === 'mobile' && (
                    <button
                      type="button"
                      onClick={filterController.closeOverlay}
                      title="Close Filters"
                      aria-label="Close Filters"
                      className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-3.5 space-y-2.5 [color-scheme:light] dark:[color-scheme:dark]">
                <SalonFilterDisclosureSection
                  title="WhatsApp 24h Window"
                  isOpen={Boolean(openSections.window)}
                  onToggle={() => toggleFilterSection('window')}
                  summary={
                    sessionWindow === 'active'
                      ? '24h Open'
                      : sessionWindow === 'expired'
                      ? 'Template'
                      : undefined
                  }
                >
                  <SalonSegmentedControl
                    layoutId="contacts-window-segment"
                    ariaLabel="WhatsApp 24h Window"
                    compact={false}
                    value={sessionWindow}
                    onChange={(val) => {
                      setPage(1);
                      setSessionWindow(val as 'all' | 'active' | 'expired');
                    }}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'active', label: '24h Open' },
                      { value: 'expired', label: 'Template' },
                    ]}
                  />
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Subscription & Status"
                  isOpen={Boolean(openSections.status)}
                  onToggle={() => toggleFilterSection('status')}
                  summary={
                    selectedStatus !== 'all' || optOutMode !== 'all' || slaBreachedOnly
                      ? 'Filtered'
                      : undefined
                  }
                >
                  <div className="space-y-2 pt-1">
                    <div>
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                        Subscription
                      </span>
                      <SalonSelect
                        value={optOutMode}
                        onValueChange={(val) => {
                          setPage(1);
                          setOptOutMode(val as 'active_only' | 'all' | 'opted_out');
                        }}
                        aria-label="Subscription Status"
                        className="w-full h-8 px-2.5 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-100"
                      >
                        <option value="all">All Contacts</option>
                        <option value="active_only">Active Subscribers Only</option>
                        <option value="opted_out">Opted Out / DND Only</option>
                      </SalonSelect>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                        Conversation Status
                      </span>
                      <SalonSelect
                        value={selectedStatus}
                        onValueChange={(val) => {
                          setPage(1);
                          setSelectedStatus(val);
                        }}
                        aria-label="Conversation Status"
                        className="w-full h-8 px-2.5 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-100"
                      >
                        <option value="all">All Statuses</option>
                        <option value="open">Open</option>
                        <option value="awaiting_reply">Awaiting Customer Reply</option>
                        <option value="resolved">Resolved</option>
                      </SalonSelect>
                    </div>

                    <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer">
                      <span>Unanswered (SLA Breached)</span>
                      <input
                        type="checkbox"
                        checked={slaBreachedOnly}
                        onChange={(e) => {
                          setPage(1);
                          setSlaBreachedOnly(e.target.checked);
                        }}
                        className="accent-[#008069] dark:accent-[#00a884]"
                      />
                    </label>
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Inactive Recall"
                  isOpen={Boolean(openSections.recall)}
                  onToggle={() => toggleFilterSection('recall')}
                  summary={inactiveDays ? `${inactiveDays}d+` : undefined}
                >
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'Any', val: '' },
                        { label: '7d+', val: '7' },
                        { label: '30d+', val: '30' },
                        { label: '90d+', val: '90' },
                        { label: '180d+', val: '180' },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => {
                            setPage(1);
                            setInactiveDays(p.val);
                          }}
                          className={`px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer tabular-nums ${
                            inactiveDays === p.val
                              ? 'bg-[#008069] border-[#008069] text-white'
                              : 'bg-white/75 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.1]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      placeholder="Custom days since reply"
                      value={inactiveDays}
                      onChange={(e) => {
                        setPage(1);
                        setInactiveDays(e.target.value);
                      }}
                      className="w-full h-8 px-2.5 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:border-[#008069] tabular-nums"
                    />
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Contact Labels"
                  isOpen={Boolean(openSections.labels)}
                  onToggle={() => toggleFilterSection('labels')}
                  summary={selectedTags.length > 0 ? `${selectedTags.length} active` : undefined}
                  headerAction={
                    selectedTags.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setTagMatch((m) => (m === 'any' ? 'all' : 'any'))}
                        className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {tagMatch === 'any' ? 'Match Any' : 'Match All'}
                      </button>
                    ) : undefined
                  }
                >
                  {availableTags.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-zinc-500 py-1">No labels yet</p>
                  ) : (
                    <div className="space-y-1 max-h-44 overflow-y-auto pt-1">
                      {availableTags.map((tag) => {
                        const active = selectedTags.includes(tag.name);
                        return (
                          <label
                            key={tag.name}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#008069] text-white font-medium'
                                : 'hover:bg-white/75 dark:hover:bg-white/[0.06] text-slate-700 dark:text-zinc-300'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={active}
                                onChange={() => toggleTagFilter(tag.name)}
                                className="accent-[#008069] dark:accent-[#00a884]"
                              />
                              <span className="truncate">{tag.name}</span>
                            </div>
                            {tag.count !== undefined && (
                              <span className="text-[11px] opacity-75 tabular-nums">{tag.count}</span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </SalonFilterDisclosureSection>
              </div>
            </SalonAdaptiveFilterDrawer>

            {/* ── CENTER WORKSPACE COLUMN ── */}
            <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 flex flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
              {/* Concentric p-2 rounded-2xl Upper Toolbar */}
              <SalonToolbarBar workspaceId="contacts-os-workspace">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      activeCount={activeFilterCount}
                      onClick={filterController.toggleFilters}
                    />
                  )}
                  <SalonToolbarSearch
                    value={searchInput}
                    onChange={setSearchInput}
                    placeholder="Search name, phone, email"
                  />
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <SalonListPagination
                    totalItems={totalCount}
                    currentPage={page}
                    pageSize={CONTACTS_PAGE_SIZE}
                    onPageChange={setPage}
                  />

                  <SalonToolbarIconButton
                    buttonRef={labelsBtnRef}
                    icon={<Tag className="w-3.5 h-3.5" />}
                    label="Labels"
                    title="Manage contact labels"
                    isActive={isLabelsPopoverOpen}
                    onClick={() => {
                      setLabelsAnchorEl(labelsBtnRef.current);
                      setIsLabelsPopoverOpen((v) => !v);
                    }}
                  />

                  <SalonToolbarOverflowMenu
                    label="Contact tools"
                    items={[
                      {
                        id: 'import-csv',
                        label: 'Import CSV',
                        title: 'Import contacts from CSV',
                        icon: <Upload className="w-3.5 h-3.5" />,
                        isActive: activeDrawer?.type === 'import',
                        onClick: () =>
                          setActiveDrawer((prev) =>
                            prev?.type === 'import' ? null : { type: 'import' }
                          ),
                      },
                      {
                        id: 'export-csv',
                        label: 'Export CSV',
                        title: 'Export filtered contacts as CSV',
                        icon: <Download className="w-3.5 h-3.5" />,
                        hidden: !canAdminExport,
                        onClick: handleExportCsv,
                      },
                      {
                        id: 'refresh-contacts',
                        label: 'Refresh',
                        title: 'Refresh contact list',
                        icon: <RefreshCw className="w-3.5 h-3.5" />,
                        onClick: () => {
                          fetchTags();
                          fetchContacts();
                        },
                      },
                    ]}
                  />

                  {activeDrawer?.type !== 'add' && (
                    <AddContactToolbarButton
                      onClick={() => setActiveDrawer({ type: 'add' })}
                    />
                  )}

                  <SalonToolbarPrimaryButton
                    icon={<Megaphone className="w-3.5 h-3.5" />}
                    label={
                      selectedIds.length > 0 ? `Broadcast (${selectedIds.length})` : 'Send Broadcast'
                    }
                    mobileLabel={selectedIds.length > 0 ? `${selectedIds.length}` : 'Broadcast'}
                    title="Launch targeted WhatsApp broadcast"
                    disabled={selectedIds.length === 0 && totalCount === 0}
                    className="!bg-[#008069] hover:!bg-[#006a56] dark:!bg-[#008069] dark:hover:!bg-[#008f75]"
                    onClick={() =>
                      onLaunchCampaign({
                        customerIds: selectedIds.length > 0 ? selectedIds : undefined,
                        tags: selectedIds.length === 0 ? selectedTags : undefined,
                        inactiveDays:
                          selectedIds.length === 0 && inactiveDays
                            ? parseInt(inactiveDays, 10)
                            : undefined,
                        count: selectedIds.length > 0 ? selectedIds.length : totalCount,
                      })
                    }
                  />
                </div>
              </SalonToolbarBar>

              {/* Bulk Selection Action Bar */}
              <AnimatePresence>
                {selectedIds.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TAB_SPRING}
                    className="p-2.5 rounded-2xl bg-white/88 dark:bg-[#14151a]/88 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums px-1">
                        {selectedIds.length} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="text-xs text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Label name (e.g. vip)"
                          value={bulkTagInput}
                          onChange={(e) => setBulkTagInput(e.target.value)}
                          className="w-36 h-7 px-2.5 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-white outline-none focus:border-[#008069]"
                        />
                        <button
                          type="button"
                          disabled={isBulkWorking || !bulkTagInput.trim()}
                          onClick={() => runBulkLabels('add')}
                          className="h-7 px-2.5 text-xs font-medium rounded-lg bg-[#008069] text-white hover:bg-[#006a56] disabled:opacity-50 cursor-pointer"
                        >
                          Add Label
                        </button>
                        <button
                          type="button"
                          disabled={isBulkWorking || !bulkTagInput.trim()}
                          onClick={() => runBulkLabels('remove')}
                          className="h-7 px-2.5 text-xs font-medium rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 disabled:opacity-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isBulkWorking}
                        onClick={() => runBulkAction('set_status', { chatStatus: 'resolved' })}
                        className="h-7 px-2.5 text-xs font-medium rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        Resolve
                      </button>

                      <button
                        type="button"
                        disabled={isBulkWorking}
                        onClick={() =>
                          runBulkAction('set_opt_out', { optOut: optOutMode !== 'opted_out' })
                        }
                        className="h-7 px-2.5 text-xs font-medium rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3 h-3" />
                        <span>{optOutMode === 'opted_out' ? 'Re-subscribe' : 'Opt-Out'}</span>
                      </button>

                      {availableWorkflows.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <SalonSelect
                            value={selectedWorkflowId}
                            onValueChange={(next) => setSelectedWorkflowId(next)}
                            aria-label="Select workflow"
                            className="h-7 max-w-[160px] px-2 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 text-slate-800 dark:text-zinc-100"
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
                            className="h-7 px-2.5 text-xs font-medium rounded-lg bg-[#008069] hover:bg-[#006a56] text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Play className="w-3 h-3" />
                            <span>Run</span>
                          </button>
                        </div>
                      )}

                      {canAdminExport && (
                        <button
                          ref={bulkDeleteBtnRef}
                          type="button"
                          disabled={isBulkWorking}
                          onClick={() => {
                            setBulkDeleteAnchorEl(bulkDeleteBtnRef.current);
                            setIsBulkDeleteConfirmOpen(true);
                          }}
                          className="h-7 px-2.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Contacts Table Surface */}
              <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-white/95 dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/10 shadow-2xs overflow-hidden">
                <div className="flex-1 min-h-0 overflow-auto">
                  <table className="w-full table-auto text-xs border-collapse salon-tahoe-table">
                    <thead>
                      <tr className="bg-slate-50/95 dark:bg-[#1a1b22]/95 text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/10 sticky top-0 z-10 font-medium backdrop-blur-md">
                        <th className="py-2.5 pl-4 pr-2 w-10 text-center border-r border-slate-200/50 dark:border-white/10">
                          <button
                            type="button"
                            onClick={toggleSelectAllVisible}
                            className="text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                            aria-label="Select all visible contacts"
                          >
                            {allVisibleSelected ? (
                              <CheckSquare className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/50 dark:border-white/10">
                          Contact
                        </th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/50 dark:border-white/10">
                          Phone
                        </th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/50 dark:border-white/10">
                          Labels
                        </th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/50 dark:border-white/10">
                          24h Window
                        </th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/50 dark:border-white/10">
                          Last Active
                        </th>
                        <th className="py-2.5 pl-3 pr-4 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                      {isLoading ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-12 text-center text-slate-400 dark:text-zinc-500"
                          >
                            Loading contacts
                          </td>
                        </tr>
                      ) : contacts.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-16 text-center text-slate-400 dark:text-zinc-500"
                          >
                            <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            <div className="font-medium text-sm text-slate-700 dark:text-zinc-200">
                              No contacts match your filters
                            </div>
                            <p className="text-xs text-slate-400 dark:text-zinc-500 mt-1">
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
                          const isDrawerCustomer =
                            activeDrawer?.type === 'template' &&
                            activeDrawer.customer._id === cust._id;

                          return (
                            <tr
                              key={cust._id}
                              className={`transition-colors ${
                                isDrawerCustomer
                                  ? 'bg-[#008069]/[0.09] dark:bg-emerald-500/[0.14]'
                                  : checked
                                  ? 'bg-[#008069]/[0.06] dark:bg-emerald-500/[0.1]'
                                  : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td className="py-2.5 pl-4 pr-2 text-center align-middle border-r border-slate-200/50 dark:border-white/10">
                                <button
                                  type="button"
                                  onClick={() => toggleRowSelection(cust._id)}
                                  className="text-slate-400 hover:text-[#008069] dark:hover:text-emerald-400 inline-flex items-center justify-center cursor-pointer"
                                  aria-label={`Select ${cust.name}`}
                                >
                                  {checked ? (
                                    <CheckSquare className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
                                  ) : (
                                    <Square className="w-4 h-4" />
                                  )}
                                </button>
                              </td>

                              <td className="py-2.5 px-3 text-left align-middle border-r border-slate-200/50 dark:border-white/10">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-lg bg-[#008069]/12 dark:bg-emerald-500/15 text-[#008069] dark:text-emerald-400 border border-[#008069]/15 dark:border-emerald-400/20 flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-white break-words">
                                      {cust.name || 'Unnamed Contact'}
                                    </div>
                                    {cust.email && (
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all">
                                        {cust.email}
                                      </div>
                                    )}
                                    {cust.optOut && (
                                      <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                                        Opted out
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300 tabular-nums border-r border-slate-200/50 dark:border-white/10">
                                {cust.phone}
                              </td>

                              <td className="py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300 border-r border-slate-200/50 dark:border-white/10">
                                {!cust.tags || cust.tags.length === 0 ? (
                                  <span className="text-slate-400 dark:text-zinc-500">None</span>
                                ) : (
                                  <span className="text-xs break-words">
                                    {cust.tags
                                      .slice(0, 4)
                                      .map((raw) =>
                                        typeof raw === 'string'
                                          ? raw
                                          : (raw as { name?: string })?.name || String(raw)
                                      )
                                      .join(', ')}
                                    {cust.tags.length > 4 ? ` +${cust.tags.length - 4}` : ''}
                                  </span>
                                )}
                              </td>

                              <td className="py-2.5 px-3 text-center align-middle border-r border-slate-200/50 dark:border-white/10">
                                <span
                                  className={
                                    open24h
                                      ? 'text-[#008069] dark:text-emerald-400 font-medium'
                                      : 'text-slate-500 dark:text-zinc-400'
                                  }
                                >
                                  {open24h ? '24h Free Window' : 'Template Only'}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums border-r border-slate-200/50 dark:border-white/10">
                                {cust.lastInteraction
                                  ? new Date(cust.lastInteraction).toLocaleDateString('en-IN', {
                                      dateStyle: 'medium',
                                    })
                                  : 'Never'}
                              </td>

                              <td className="py-2.5 pl-3 pr-4 text-center align-middle">
                                <div className="inline-flex items-center gap-1.5 justify-center flex-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => onOpenChat(cust)}
                                    title={`Open WhatsApp chat with ${cust.name || cust.phone}`}
                                    data-tahoe-tooltip={`Open chat with ${cust.name || cust.phone}`}
                                    className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 hover:text-[#008069] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-white/[0.1] text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                                    <span>Chat</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setActiveDrawer({ type: 'template', customer: cust })}
                                    title="Dispatch approved Meta template"
                                    data-tahoe-tooltip="Send approved template"
                                    className="h-7 px-2.5 rounded-lg bg-[#008069] hover:bg-[#006a56] text-white text-xs font-medium inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                                  >
                                    <Send className="w-3.5 h-3.5 shrink-0" />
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
              </div>
            </div>

            {/* ── RIGHT SPLIT INSPECTOR (Add Contact / Import CSV / Dispatch Template) ── */}
            <SalonSplitInspector
              workspaceId="contacts-os-workspace"
              surface="slate"
              isOpen={Boolean(activeDrawer)}
              panelKey={drawerPanelKey}
              size={activeDrawer?.type === 'template' ? 'wide' : 'standard'}
              onClose={() => setActiveDrawer(null)}
              ariaLabel="Contact Inspector"
            >
              {activeDrawer?.type === 'add' && (
                <AddContactPanel
                  tenant={tenant}
                  availableTags={availableTags}
                  onClose={() => setActiveDrawer(null)}
                  onSuccess={(msg) => {
                    showNotice(msg);
                    fetchContacts();
                    fetchTags();
                    emitWorkspaceAction('contacts_imported');
                  }}
                />
              )}

              {activeDrawer?.type === 'import' && (
                <ImportCsvPanel
                  tenant={tenant}
                  onClose={() => setActiveDrawer(null)}
                  onSuccess={(msg) => {
                    showNotice(msg);
                    fetchContacts();
                    fetchTags();
                    emitWorkspaceAction('contacts_imported');
                  }}
                />
              )}

              {activeDrawer?.type === 'template' && (
                <DispatchTemplateForm
                  key={activeDrawer.customer._id}
                  variant="drawer"
                  tenant={tenant}
                  templates={approvedTemplates}
                  defaultTemplate={approvedTemplates[0] || null}
                  activeCustomer={activeDrawer.customer}
                  onClose={() => setActiveDrawer(null)}
                  onSuccess={() => {
                    showNotice(
                      `Template sent to ${
                        activeDrawer.customer.name || activeDrawer.customer.phone
                      }`
                    );
                    fetchContacts();
                    window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
                  }}
                />
              )}
            </SalonSplitInspector>
          </div>
        </div>
      </div>

      {/* ── ANCHORED MANAGE LABELS POPOVER ── */}
      <ManageLabelsPopover
        open={isLabelsPopoverOpen}
        anchorEl={labelsAnchorEl}
        tenant={tenant}
        tags={availableTags}
        onClose={() => setIsLabelsPopoverOpen(false)}
        onRefresh={() => {
          fetchTags();
          fetchContacts();
        }}
        onNotice={showNotice}
      />

      {/* ── ANCHORED BULK DELETE CONFIRMATION ── */}
      <TahoeConfirmPopover
        open={isBulkDeleteConfirmOpen}
        title={`Delete ${selectedIds.length} Selected Contacts?`}
        description="Remove these contacts from your directory? Linked conversations will be archived."
        confirmLabel="Delete Contacts"
        tone="danger"
        accentTheme="emerald"
        isBusy={isBulkWorking}
        anchorEl={bulkDeleteAnchorEl}
        onConfirm={async () => {
          await runBulkAction('delete');
          setIsBulkDeleteConfirmOpen(false);
        }}
        onCancel={() => setIsBulkDeleteConfirmOpen(false)}
      />
    </div>
  );
};
