'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './WeddingPlannerDarkSurfaces.css';
import {
  Check,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Loader2,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  openFunctionGroupsManager,
  readWeddingFunctionGroupsClient,
} from '@/weds/lib/functionGroups';
import { formatOriginLabel } from '../shared/consumerHelpers';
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
  SalonFiltersToggleButton,
  SalonListPagination,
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
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { getWeddingStatusClass } from './WeddingStatusTheme';
import { pluralize, WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

interface WeddingContactsViewProps {
  activeWedding: any | null;
  showKpiWidgets?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => Promise<void> | void;
  onPromotedToWedding?: () => Promise<void> | void;
  onNavigateHouseholds?: () => void;
}

type ContactDrawerMode = 'import' | 'promote' | 'add' | 'view' | 'edit' | null;

export function WeddingContactsView({
  activeWedding,
  headerWidgetSlot,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onPromotedToWedding,
  onNavigateHouseholds: _onNavigateHouseholds,
}: WeddingContactsViewProps) {
  const [allContacts, setAllContacts] = useState<any[]>([]);
  const [sourceFiles, setSourceFiles] = useState<string[]>([]);
  const [familyTags, setFamilyTags] = useState<string[]>([]);
  const [customTagsList, setCustomTagsList] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('table');
  const rowExpand = useWeddingRowExpandState();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpromoted' | 'promoted'>('all');
  const [sideFilter, setSideFilter] = useState<'all' | 'bride' | 'groom' | 'both'>('all');
  const [originFilter, setOriginFilter] = useState<'all' | 'local' | 'outstation' | 'nri'>('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [subTagFilter, setSubTagFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'az' | 'newest'>('az');
  const [statusOpen, setStatusOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState(true);
  const [originOpen, setOriginOpen] = useState(true);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [subTagOpen, setSubTagOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);
  const [highlightedContactId, triggerContactPulse] = useSalonAtlasReturnPulse();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerMode, setDrawerMode] = useState<ContactDrawerMode>(null);
  const [inspectingContact, setInspectingContact] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; anchorEl: HTMLElement | null } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Import staging state (.vcf / Google CSV / Excel)
  const [stagedImport, setStagedImport] = useState<any | null>(null);
  const [importDefaultSide, setImportDefaultSide] = useState<'bride' | 'groom' | 'both'>('bride');
  const [importDefaultOrigin, setImportDefaultOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const [importFamilyTag, setImportFamilyTag] = useState('');

  // Phase 8.4: Optional AI Fuzzy Contact Cleaner preview state (opt-in before commit)
  const [aiCleanModalOpen, setAiCleanModalOpen] = useState(false);
  const [aiCleanPreview, setAiCleanPreview] = useState<any | null>(null);
  const [aiSelectedIds, setAiSelectedIds] = useState<string[]>([]);
  const [aiCleanWeddingId, setAiCleanWeddingId] = useState<string>('');
  const [aiCleanBusy, setAiCleanBusy] = useState(false);
  const [aiCleanError, setAiCleanError] = useState<string | null>(null);
  const [confirmApplyAiAnchor, setConfirmApplyAiAnchor] = useState<HTMLElement | null>(null);
  const editDirtyRef = useRef(false);
  const [confirmDiscardEdit, setConfirmDiscardEdit] = useState<{
    anchorEl: HTMLElement | null;
    onContinue: () => void;
  } | null>(null);

  // Promote drawer state
  const [promoteFunctionGroupId, setPromoteFunctionGroupId] = useState('');
  const [promoteSideOverride, setPromoteSideOverride] = useState<string>('');
  const [promoteOriginOverride, setPromoteOriginOverride] = useState<string>('');
  const [groupSharedPhones, setGroupSharedPhones] = useState(true);

  // Manual Add Contact state
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addSide, setAddSide] = useState<'bride' | 'groom' | 'both'>('bride');
  const [addOrigin, setAddOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const [addTag, setAddTag] = useState('');
  const [addCustomTags, setAddCustomTags] = useState('');

  // Edit Contact state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editSide, setEditSide] = useState<'bride' | 'groom' | 'both'>('bride');
  const [editOrigin, setEditOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const [editFamilyTag, setEditFamilyTag] = useState('');
  const [editCustomTags, setEditCustomTags] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);

  const activeWeddingId = activeWedding?._id ? String(activeWedding._id) : '';

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (activeWeddingId) {
        qs.set('weddingId', activeWeddingId);
      }
      const res = await weddingApiFetch(`/planner/contacts?${qs.toString()}`);
      setAllContacts(Array.isArray(res?.contacts) ? res.contacts : []);
      setSourceFiles(Array.isArray(res?.sourceFiles) ? res.sourceFiles : []);
      setFamilyTags(Array.isArray(res?.familyTags) ? res.familyTags : []);
      setCustomTagsList(Array.isArray(res?.customTags) ? res.customTags : []);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to load Agency Contacts.');
    } finally {
      setLoading(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, sideFilter, originFilter, sourceFilter, tagFilter, subTagFilter, sortBy]);

  const isAlreadyInActiveWedding = useCallback(
    (c: any) => Boolean(activeWeddingId && (c.linkedWeddingIds || []).map(String).includes(activeWeddingId)),
    [activeWeddingId]
  );

  const contacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = allContacts.filter((c) => {
      if (statusFilter === 'promoted' && !isAlreadyInActiveWedding(c)) return false;
      if (statusFilter === 'unpromoted' && isAlreadyInActiveWedding(c)) return false;
      if (sideFilter !== 'all' && String(c.defaultSide || 'bride') !== sideFilter) return false;
      if (originFilter !== 'all' && String(c.defaultOrigin || 'outstation') !== originFilter) return false;
      if (sourceFilter !== 'all' && String(c.sourceFile || '') !== sourceFilter) return false;
      if (tagFilter !== 'all' && String(c.familyTag || '') !== tagFilter) return false;
      if (subTagFilter !== 'all' && !(c.customTags || []).includes(subTagFilter)) return false;
      if (!q) return true;
      return (
        String(c.fullName || '').toLowerCase().includes(q) ||
        String(c.phoneE164 || '').toLowerCase().includes(q) ||
        String(c.familyTag || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q) ||
        (c.customTags || []).some((t: string) => String(t || '').toLowerCase().includes(q))
      );
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') {
        const ta = new Date(a?.createdAt || 0).getTime();
        const tb = new Date(b?.createdAt || 0).getTime();
        return tb - ta;
      }
      return String(a?.fullName || '').localeCompare(String(b?.fullName || ''));
    });
  }, [
    allContacts,
    statusFilter,
    sideFilter,
    originFilter,
    sourceFilter,
    tagFilter,
    subTagFilter,
    search,
    sortBy,
    isAlreadyInActiveWedding,
  ]);

  const filterController = useWeddingFilterController(
    'tharo_wedding_contacts_filters_open',
    true,
    drawerMode !== null,
    'wedding-os-workspace'
  );
  const contactsToolbar = useWeddingToolbarLayout(filterController, 940);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-contacts',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: false,
    tableRowHeight: 54,
    gridCardHeight: 196,
    mobileCardHeight: 162,
    maxGridCols: 3,
    workspaceId: 'wedding-os-workspace',
    containerRef: listContainerRef,
  });

  const { pagedItems, safePage } = useMemo(
    () => paginateSalonItems(contacts, currentPage, pageSize),
    [contacts, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: contacts,
    getItemId: (c: any) => String(c._id),
    activeId: drawerMode === 'view' || drawerMode === 'edit' ? inspectingContact?._id ? String(inspectingContact._id) : null : null,
    pageSize,
    currentPage: safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    drawerMode === 'view' || drawerMode === 'edit' ? inspectingContact?._id ? String(inspectingContact._id) : null : null,
    (drawerMode === 'view' || drawerMode === 'edit') && viewMode !== 'atlas'
  );

  const readyCount = useMemo(
    () => allContacts.filter((c) => !isAlreadyInActiveWedding(c)).length,
    [allContacts, isAlreadyInActiveWedding]
  );
  const invitedCount = Math.max(0, allContacts.length - readyCount);
  const filteredReadyCount = useMemo(
    () => contacts.filter((c) => !isAlreadyInActiveWedding(c)).length,
    [contacts, isAlreadyInActiveWedding]
  );

  const resetAllContactFilters = () => {
    setStatusFilter('all');
    setSideFilter('all');
    setOriginFilter('all');
    setSourceFilter('all');
    setTagFilter('all');
    setSubTagFilter('all');
    setSortBy('az');
    setSearch('');
    setCurrentPage(1);
  };

  const atlasContactItems = useMemo(
    () =>
      contacts.map((c: any, index) => {
        const linked = isAlreadyInActiveWedding(c);
        const sideLabel = String(c.defaultSide || 'bride').replace(/\b\w/g, (ch) => ch.toUpperCase());
        const isViewing =
          (drawerMode === 'view' || drawerMode === 'edit') &&
          String(inspectingContact?._id || '') === String(c._id);
        return {
          id: String(c._id),
          index,
          title: c.fullName,
          subtitle: `${c.phoneE164}${c.familyTag ? ` · ${c.familyTag}` : ''}`,
          metric: `${sideLabel} · ${formatOriginLabel(c.defaultOrigin)}`,
          statusLabel: linked ? 'In Wedding' : 'Not Added',
          statusBadgeClass: getWeddingStatusClass(linked ? 'emerald' : 'neutral'),
          secondaryBadge: c.sourceFile || undefined,
          domainGroup: sideLabel,
          isSelected: isViewing,
        };
      }),
    [contacts, isAlreadyInActiveWedding, drawerMode, inspectingContact]
  );

  const requestDiscardIfEditingDirty = (onContinue: () => void, anchorEl: HTMLElement | null = null) => {
    if (drawerMode === 'edit' && editDirtyRef.current) {
      setConfirmDiscardEdit({ anchorEl, onContinue });
      return;
    }
    editDirtyRef.current = false;
    onContinue();
  };

  const openViewContact = (contact: any) => {
    requestDiscardIfEditingDirty(() => {
      setInspectingContact(contact);
      setDrawerMode('view');
    });
  };

  const openEditContact = (contact: any) => {
    editDirtyRef.current = false;
    setInspectingContact(contact);
    setEditName(contact.fullName || '');
    setEditPhone(contact.phoneE164 || '');
    setEditEmail(contact.email || '');
    setEditSide(contact.defaultSide || 'bride');
    setEditOrigin(contact.defaultOrigin || 'outstation');
    setEditFamilyTag(contact.familyTag || '');
    setEditCustomTags(
      Array.isArray(contact.customTags) ? contact.customTags.join(', ') : ''
    );
    setEditNotes(contact.notes || '');
    setDrawerMode('edit');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllReady = () => {
    const readyIds = contacts.filter((c) => !isAlreadyInActiveWedding(c)).map((c) => String(c._id));
    setSelectedIds(readyIds);
  };

  const handleStageFile = async (file: File) => {
    setBusy(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (activeWeddingId) form.append('weddingId', activeWeddingId);
      form.append('defaultSide', importDefaultSide);
      form.append('defaultOrigin', importDefaultOrigin);
      if (importFamilyTag.trim()) form.append('defaultFamilyTag', importFamilyTag.trim());
      const res = await weddingApiFetch('/planner/contacts/import/stage', {
        method: 'POST',
        body: form,
      });
      setStagedImport(res);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to parse contact file.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!stagedImport?.rows) return;
    const validRows = stagedImport.rows.filter((r: any) => r.valid && r.phoneE164);
    if (validRows.length === 0) {
      setNotice('No valid mobile numbers found in this file.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/contacts/import/commit', {
        method: 'POST',
        body: JSON.stringify({
          sourceFile: stagedImport.sourceFile,
          sourceType: stagedImport.sourceType,
          isDemo: Boolean(activeWedding?.isDemo),
          rows: validRows,
        }),
      });
      setNotice(
        `Saved ${res.created || 0} new contacts (${res.updated || 0} updated) from ${stagedImport.sourceFile}. Select contacts below to promote into Households.`
      );
      setStagedImport(null);
      setDrawerMode(null);
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Failed to save contacts.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunAiCleanPreview = async () => {
    if (isReadOnly || !stagedImport?.rows || stagedImport.rows.length === 0) return;
    setAiCleanBusy(true);
    setAiCleanError(null);
    setNotice(null);
    try {
      let targetWid = activeWeddingId;
      if (!targetWid) {
        const wedsRes = await weddingApiFetch('/planner/weddings').catch(() => ({ weddings: [] }));
        targetWid = String(wedsRes?.weddings?.[0]?._id || '');
      }
      if (!targetWid) {
        const msg = 'Create or select a wedding first before running AI Contact Cleaner.';
        setAiCleanError(msg);
        setNotice(msg);
        return;
      }
      const preview = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(targetWid)}/contacts/ai-clean-preview`,
        {
          method: 'POST',
          body: JSON.stringify({ rows: stagedImport.rows }),
        }
      );
      setAiCleanWeddingId(targetWid);
      setAiCleanPreview(preview);
      setAiSelectedIds(
        Array.isArray(preview?.suggestions)
          ? preview.suggestions.map((s: any) => String(s.id))
          : []
      );
      setAiCleanModalOpen(true);
    } catch (err: any) {
      const msg =
        err?.status === 503 || err?.code === 'GEMINI_API_KEY_MISSING'
          ? 'AI Contact Cleaner is not configured on this server (missing Gemini API key). You can still save contacts directly without AI cleanup.'
          : err?.message || 'Unable to analyze contacts right now.';
      setAiCleanError(msg);
      setNotice(msg);
    } finally {
      setAiCleanBusy(false);
    }
  };

  const handleApplyAiClean = async () => {
    if (isReadOnly || !aiCleanPreview?.previewSessionId || !aiCleanWeddingId || !stagedImport?.rows) return;
    if (aiSelectedIds.length === 0) {
      setConfirmApplyAiAnchor(null);
      setAiCleanModalOpen(false);
      return;
    }
    setAiCleanBusy(true);
    try {
      const applied = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(aiCleanWeddingId)}/contacts/ai-clean-apply`,
        {
          method: 'POST',
          body: JSON.stringify({
            previewSessionId: aiCleanPreview.previewSessionId,
            selectedSuggestionIds: aiSelectedIds,
            rows: stagedImport.rows,
          }),
        }
      );
      setStagedImport((prev: any) =>
        prev
          ? {
              ...prev,
              rows: applied.rows,
              ...(applied.stats || {}),
            }
          : prev
      );
      setConfirmApplyAiAnchor(null);
      setAiCleanModalOpen(false);
      setAiCleanPreview(null);
      setNotice(
        `Applied ${applied.appliedCount || 0} selected cleanup fix(es). Review and save to Phonebook.`
      );
    } catch (err: any) {
      setNotice(err?.message || 'Failed to apply selected contact cleanup fixes.');
    } finally {
      setAiCleanBusy(false);
    }
  };

  const handlePromoteSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWeddingId) {
      setNotice('Select an active wedding on Dashboard first before promoting contacts.');
      return;
    }
    if (selectedIds.length === 0) {
      setNotice('Select at least one contact to promote.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(activeWeddingId)}/contacts/promote`,
        {
          method: 'POST',
          body: JSON.stringify({
            contactIds: selectedIds,
            functionGroupId: promoteFunctionGroupId || undefined,
            sideOverride: promoteSideOverride || undefined,
            originOverride: promoteOriginOverride || undefined,
            groupSharedPhones,
          }),
        }
      );
      setNotice(
        `Promoted into ${activeWedding.title}: ${res.createdHouseholds || 0} new households (${res.createdMembers || 0} guests, ${res.mergedIntoExisting || 0} merged).`
      );
      setSelectedIds([]);
      setDrawerMode(null);
      await Promise.all([loadContacts(), onPromotedToWedding ? onPromotedToWedding() : Promise.resolve()]);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to promote contacts into Households.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSingleContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim() || !addPhone.trim()) {
      setNotice('Enter contact full name and mobile number.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const customTags = Array.from(
        new Set(
          addCustomTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        )
      );
      await weddingApiFetch('/planner/contacts', {
        method: 'POST',
        body: JSON.stringify({
          fullName: addName.trim(),
          phone: addPhone.trim(),
          email: addEmail.trim() || undefined,
          defaultSide: addSide,
          defaultOrigin: addOrigin,
          familyTag: addTag.trim() || undefined,
          customTags,
          isDemo: Boolean(activeWedding?.isDemo),
        }),
      });
      setAddName('');
      setAddPhone('');
      setAddEmail('');
      setAddTag('');
      setAddCustomTags('');
      setDrawerMode(null);
      setNotice('Contact saved to Agency Phonebook.');
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to add contact.');
    } finally {
      setBusy(false);
    }
  };

  const handleEditContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingContact?._id || !editName.trim() || !editPhone.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const customTags = Array.from(
        new Set(
          editCustomTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        )
      );
      const res = await weddingApiFetch(
        `/planner/contacts/${encodeURIComponent(String(inspectingContact._id))}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: editName.trim(),
            phoneE164: editPhone.trim(),
            email: editEmail.trim(),
            defaultSide: editSide,
            defaultOrigin: editOrigin,
            familyTag: editFamilyTag.trim(),
            customTags,
            notes: editNotes.trim(),
          }),
        }
      );
      if (res?.contact) setInspectingContact(res.contact);
      editDirtyRef.current = false;
      setDrawerMode('view');
      setNotice(`Updated "${editName.trim()}".`);
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update contact.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await weddingApiFetch(`/planner/contacts/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      if (inspectingContact && String(inspectingContact._id) === deleteTarget.id) {
        setInspectingContact(null);
        setDrawerMode(null);
      }
      setDeleteTarget(null);
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to delete contact.');
    } finally {
      setBusy(false);
    }
  };

  const editContactBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'edit-c-name',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Full Name</span>
          <input
            type="text"
            required
            value={editName}
            onChange={(e) => {
              editDirtyRef.current = true;
              setEditName(e.target.value);
            }}
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'edit-c-phone',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">WhatsApp Mobile</span>
          <input
            type="tel"
            required
            value={editPhone}
            onChange={(e) => {
              editDirtyRef.current = true;
              setEditPhone(e.target.value);
            }}
            placeholder="+91 98201 11222"
            className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
          />
        </label>
      ),
    },
    {
      id: 'edit-c-side-origin',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Family Side</span>
            <SalonSelect
              value={editSide}
              onChange={(e) => {
                editDirtyRef.current = true;
                setEditSide(e.target.value as any);
              }}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="bride">Bride Side</option>
              <option value="groom">Groom Side</option>
              <option value="both">Both</option>
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Guest Geography</span>
            <SalonSelect
              value={editOrigin}
              onChange={(e) => {
                editDirtyRef.current = true;
                setEditOrigin(e.target.value as any);
              }}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="local">Native</option>
              <option value="outstation">Domestic</option>
              <option value="nri">NRI</option>
            </SalonSelect>
          </label>
        </div>
      ),
    },
    {
      id: 'edit-c-tag',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Family Tag</span>
          <input
            type="text"
            value={editFamilyTag}
            onChange={(e) => {
              editDirtyRef.current = true;
              setEditFamilyTag(e.target.value);
            }}
            placeholder="e.g. Mama Side, Jaipur Office"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'edit-c-subtags',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
            Sub-Tags (comma-separated)
          </span>
          <input
            type="text"
            value={editCustomTags}
            onChange={(e) => {
              editDirtyRef.current = true;
              setEditCustomTags(e.target.value);
            }}
            placeholder="e.g. Priority Flight, Haldi Dance"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'edit-c-email',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Email</span>
          <input
            type="email"
            value={editEmail}
            onChange={(e) => {
              editDirtyRef.current = true;
              setEditEmail(e.target.value);
            }}
            placeholder="guest@example.com"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'edit-c-notes',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Notes</span>
          <input
            type="text"
            value={editNotes}
            onChange={(e) => {
              editDirtyRef.current = true;
              setEditNotes(e.target.value);
            }}
            placeholder="Relationship or hospitality note"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
  ];

  const promoteBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'promote-banner',
      content: (
        <div className="rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 text-xs text-slate-700 dark:text-zinc-200">
          Promoting <strong className="tabular-nums">{selectedIds.length}</strong> contacts into{' '}
          <strong>{activeWedding?.title || 'Active Wedding'}</strong>.
        </div>
      ),
    },
    {
      id: 'promote-tier',
      content: (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              Assign Function Group (Ceremonies &amp; Seat Cap)
            </span>
            <button
              type="button"
              onClick={() => openFunctionGroupsManager()}
              className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
            >
              Manage groups ↗
            </button>
          </div>
          <SalonSelect
            aria-label="Function Group"
            value={promoteFunctionGroupId}
            onChange={(e) => setPromoteFunctionGroupId(e.target.value)}
            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
          >
            <option value="">All Ceremonies (Default Sahparivar)</option>
            {readWeddingFunctionGroupsClient(activeWedding).map((g) => (
              <option key={g.groupId} value={g.groupId}>
                {g.label}
              </option>
            ))}
          </SalonSelect>
        </div>
      ),
    },
    {
      id: 'promote-overrides',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              Side Override
            </span>
            <SalonSelect
              aria-label="Side Override"
              value={promoteSideOverride}
              onChange={(e) => setPromoteSideOverride(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="">Keep Contact Default</option>
              <option value="bride">Bride Side</option>
              <option value="groom">Groom Side</option>
              <option value="both">Both Families</option>
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              Guest Geography
            </span>
            <SalonSelect
              aria-label="Guest Geography Override"
              value={promoteOriginOverride}
              onChange={(e) => setPromoteOriginOverride(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="">Keep Contact Default</option>
              <option value="local">Native</option>
              <option value="outstation">Domestic</option>
              <option value="nri">NRI</option>
            </SalonSelect>
          </label>
        </div>
      ),
    },
    {
      id: 'promote-group-phones',
      content: (
        <WeddingTahoeToggle
          compact
          checked={groupSharedPhones}
          onChange={setGroupSharedPhones}
          label="Group shared mobile numbers into 1 Household"
          description="Recommended for Indian families sharing one parent's WhatsApp number"
        />
      ),
    },
  ];

  const addContactBlocks: WeddingPagedFormBlock[] = [
    {
      id: 'add-c-name',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Full Name</span>
          <input
            type="text"
            required
            value={addName}
            onChange={(e) => setAddName(e.target.value)}
            placeholder="e.g. Rajesh Verma"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'add-c-phone',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">WhatsApp Mobile</span>
          <input
            type="tel"
            required
            value={addPhone}
            onChange={(e) => setAddPhone(e.target.value)}
            placeholder="+91 98201 11222"
            className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
          />
        </label>
      ),
    },
    {
      id: 'add-c-side-origin',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Family Side</span>
            <SalonSelect
              value={addSide}
              onChange={(e) => setAddSide(e.target.value as any)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="bride">Bride Side</option>
              <option value="groom">Groom Side</option>
              <option value="both">Both</option>
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Guest Geography</span>
            <SalonSelect
              value={addOrigin}
              onChange={(e) => setAddOrigin(e.target.value as any)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="local">Native</option>
              <option value="outstation">Domestic</option>
              <option value="nri">NRI</option>
            </SalonSelect>
          </label>
        </div>
      ),
    },
    {
      id: 'add-c-tag',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Family Tag (Optional)</span>
          <input
            type="text"
            value={addTag}
            onChange={(e) => setAddTag(e.target.value)}
            placeholder="e.g. Mama Side, Jaipur Office, College Friends"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'add-c-subtags',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
            Sub-Tags (Optional, comma-separated)
          </span>
          <input
            type="text"
            value={addCustomTags}
            onChange={(e) => setAddCustomTags(e.target.value)}
            placeholder="e.g. NRI Desk, Sangeet Lead"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'add-c-email',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Email (Optional)</span>
          <input
            type="email"
            value={addEmail}
            onChange={(e) => setAddEmail(e.target.value)}
            placeholder="guest@example.com"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
  ];

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (sideFilter !== 'all' ? 1 : 0) +
    (originFilter !== 'all' ? 1 : 0) +
    (sourceFilter !== 'all' ? 1 : 0) +
    (tagFilter !== 'all' ? 1 : 0) +
    (subTagFilter !== 'all' ? 1 : 0);

  const pageReadyIds = pagedItems.filter((c) => !isAlreadyInActiveWedding(c)).map((c) => String(c._id));
  const allPageReadySelected =
    pageReadyIds.length > 0 && pageReadyIds.every((id) => selectedIds.includes(id));

  return (
    <div data-wedding-surface="true" className="flex-1 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
      <WeddingHeaderSummaryWidget
        sectionKey="contacts"
        portalTarget={headerWidgetSlot}
        title={activeWedding?.isDemo ? 'Demo Phonebook' : 'Phonebook'}
        total={allContacts.length}
        subtitle={
          sourceFiles.length > 0
            ? `${sourceFiles.length} imported ${pluralize(sourceFiles.length, 'list')}`
            : 'E.164 directory'
        }
        isAllActive={statusFilter === 'all'}
        onResetFilter={() => {
          setStatusFilter('all');
          setCurrentPage(1);
        }}
        segments={[
          {
            id: 'unpromoted',
            label: 'Not Added',
            count: readyCount,
            tone: 'amber',
            isActive: statusFilter === 'unpromoted',
            onSelect: () => {
              setStatusFilter((prev) => (prev === 'unpromoted' ? 'all' : 'unpromoted'));
              setCurrentPage(1);
            },
          },
          {
            id: 'promoted',
            label: 'In Wedding',
            count: invitedCount,
            tone: 'teal',
            isActive: statusFilter === 'promoted',
            onSelect: () => {
              setStatusFilter((prev) => (prev === 'promoted' ? 'all' : 'promoted'));
              setCurrentPage(1);
            },
          },
        ]}
      />

      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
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
                {(activeFilterCount > 0 || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={resetAllContactFilters}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                    aria-label="Hide contacts filters"
                    data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters' : 'Close Filters'}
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
                layoutId="wedding-contacts-atlas"
                domainLabel="Side"
                hasDateValues={false}
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="Wedding Status"
                isOpen={statusOpen}
                onToggle={() => setStatusOpen((v) => !v)}
                summary={statusFilter === 'all' ? 'All' : statusFilter === 'unpromoted' ? 'Not Added' : 'In Wedding'}
              >
                <div className="space-y-1">
                  {[
                    { value: 'all', label: 'All Contacts', count: allContacts.length },
                    { value: 'unpromoted', label: 'Ready to Promote', count: readyCount },
                    { value: 'promoted', label: 'Already in Wedding', count: invitedCount },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStatusFilter(opt.value as any)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        statusFilter === opt.value
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                    </button>
                  ))}
                </div>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Guest Side"
                isOpen={sideOpen}
                onToggle={() => setSideOpen((v) => !v)}
                summary={
                  sideFilter === 'all'
                    ? 'All'
                    : sideFilter === 'bride'
                    ? 'Bride Side'
                    : sideFilter === 'groom'
                    ? 'Groom Side'
                    : 'Both'
                }
              >
                <div className="space-y-1">
                  {[
                    { value: 'all', label: 'All Sides' },
                    { value: 'bride', label: 'Bride Side' },
                    { value: 'groom', label: 'Groom Side' },
                    { value: 'both', label: 'Both / Mutual' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSideFilter(opt.value as any)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        sideFilter === opt.value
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
                title="Guest Geography"
                isOpen={originOpen}
                onToggle={() => setOriginOpen((v) => !v)}
                summary={
                  originFilter === 'all'
                    ? 'All'
                    : originFilter === 'nri'
                    ? 'NRI'
                    : originFilter === 'local'
                    ? 'Native'
                    : 'Domestic'
                }
              >
                <div className="space-y-1">
                  {[
                    { value: 'all', label: 'All Geographies' },
                    { value: 'local', label: 'Native' },
                    { value: 'outstation', label: 'Domestic' },
                    { value: 'nri', label: 'NRI' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setOriginFilter(opt.value as any)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        originFilter === opt.value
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
                title="Source File"
                isOpen={sourceOpen}
                onToggle={() => setSourceOpen((v) => !v)}
                summary={sourceFilter === 'all' ? 'All' : sourceFilter}
              >
                <SalonSelect
                  aria-label="Filter by Source File"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="all">All Imported Lists</option>
                  {sourceFiles.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Family Tag"
                isOpen={tagOpen}
                onToggle={() => setTagOpen((v) => !v)}
                summary={tagFilter === 'all' ? 'All' : tagFilter}
              >
                <SalonSelect
                  aria-label="Filter by Family Tag"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="all">All Family Tags</option>
                  {familyTags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              {customTagsList.length > 0 && (
                <SalonFilterDisclosureSection
                  title="Sub-Tags"
                  isOpen={subTagOpen}
                  onToggle={() => setSubTagOpen((v) => !v)}
                  summary={subTagFilter === 'all' ? 'All' : subTagFilter}
                >
                  <SalonSelect
                    aria-label="Filter by Sub-Tag"
                    value={subTagFilter}
                    onChange={(e) => setSubTagFilter(e.target.value)}
                    className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                  >
                    <option value="all">All Sub-Tags</option>
                    {customTagsList.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </SalonSelect>
                </SalonFilterDisclosureSection>
              )}

              <SalonFilterDisclosureSection
                title="Sort By"
                isOpen={sortOpen}
                onToggle={() => setSortOpen((v) => !v)}
                summary={sortBy === 'az' ? 'Name A–Z' : 'Recently Imported'}
              >
                <SalonSelect
                  aria-label="Sort contacts"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'az' | 'newest')}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="az">Name (A → Z)</option>
                  <option value="newest">Recently Imported</option>
                </SalonSelect>
              </SalonFilterDisclosureSection>
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar
            workspaceId="wedding-os-workspace"
            compact={contactsToolbar.isCompact}
            nowrap={contactsToolbar.useSingleRow}
            onWidthChange={contactsToolbar.setToolbarWidth}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={contactsToolbar.isCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFilterCount}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search contacts, phone, or tag"
                compact={contactsToolbar.isCompact}
                className="flex-1 min-w-0 max-w-[320px]"
              />
              {!isReadOnly && selectedIds.length === 0 && filteredReadyCount > 0 && (
                <WeddingToolbarActionButton
                  icon={<Check className="w-3.5 h-3.5 shrink-0" />}
                  label="Select Ready"
                  badgeCount={filteredReadyCount}
                  compact
                  tone="default"
                  onClick={selectAllReady}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonListPagination
                totalItems={contacts.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarIconButton
                icon={
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      loading || isRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                }
                label="Refresh contacts"
                title="Refresh contacts"
                onClick={async () => {
                  await Promise.all([
                    loadContacts(),
                    Promise.resolve(onRefresh ? onRefresh() : undefined),
                  ]);
                }}
              />
              {!isReadOnly && (
                <WeddingToolbarActionButton
                  icon={<Upload className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />}
                  label="Import"
                  tooltip="Import .vcf / CSV / Excel"
                  testId="contacts-import-btn"
                  compact
                  isActive={drawerMode === 'import'}
                  onClick={() => {
                    setStagedImport(null);
                    setDrawerMode('import');
                  }}
                />
              )}
              <SalonToolbarOverflowMenu
                compact={contactsToolbar.isOverflowCompact}
                viewToggle={{
                  layoutId: 'wedding-contacts-view',
                  ariaLabel: 'Contacts layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[]}
              />
              {!isReadOnly && (
                <SalonToolbarPrimaryButton
                  label="Add Contact"
                  mobileLabel="Add"
                  compact={contactsToolbar.isCompact}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerMode('add')}
                />
              )}
            </div>
          </SalonToolbarBar>

          {!isReadOnly && selectedIds.length > 0 && (
            <div
              data-testid="contacts-selection-action-bar"
              className="flex flex-wrap items-center justify-start gap-2 shrink-0"
            >
              <WeddingToolbarActionButton
                icon={<X className="w-3.5 h-3.5 shrink-0" />}
                label="Clear"
                badgeCount={selectedIds.length}
                compact={false}
                tone="tealSoft"
                onClick={() => setSelectedIds([])}
              />
              {activeWedding && (
                <WeddingToolbarActionButton
                  icon={<Send className="w-3.5 h-3.5 shrink-0" />}
                  label="Promote to Wedding"
                  badgeCount={selectedIds.length}
                  compact={false}
                  tone="primary"
                  onClick={() => setDrawerMode('promote')}
                />
              )}
            </div>
          )}

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              contacts.length > 0 && viewMode === 'table'
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    contacts.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {loading ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-8 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                <span>Loading Agency Contacts</span>
              </div>
            ) : allContacts.length === 0 ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-8 text-center space-y-3 max-w-xl mx-auto mt-4">
                <div className="w-11 h-11 rounded-2xl bg-teal-500/12 text-teal-700 dark:text-teal-300 inline-flex items-center justify-center mx-auto">
                  <Users className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Import Family Phonebooks Without Cluttering Guest Lists
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Upload iPhone/Android .vcf exports, Google Contacts CSVs, or Excel sheets. We normalize numbers, group shared-phone family members cleanly, and let you promote selected contacts into any wedding in 1 click.
                  </p>
                </div>
                {!isReadOnly && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStagedImport(null);
                        setDrawerMode('import');
                      }}
                      className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import .vcf / Google CSV / Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerMode('add')}
                      className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Single Contact</span>
                    </button>
                  </div>
                )}
              </div>
            ) : contacts.length === 0 ? (
              <SalonEmptyState
                icon={<Users className="w-5 h-5" />}
                title="No contacts match current filters"
                hint="Try clearing search or resetting Side, Origin, Source File, or Family Tag filters."
                secondaryLabel="Reset Filters"
                onSecondaryAction={resetAllContactFilters}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-contacts-atlas"
                domainLabel="Side"
                gridPageSize={pageSize}
                items={atlasContactItems}
                onSelectItem={(item, targetPage) => {
                  const target = contacts[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerContactPulse(item.id);
                  if (target) openViewContact(target);
                }}
                onFocusGroup={(groupKey) => {
                  const low = groupKey.toLowerCase();
                  if (low === 'bride' || low === 'groom' || low === 'both') {
                    setSideFilter(low as any);
                  }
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
                          <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                            <th className="w-11 py-2.5 px-2 text-center">
                              {!isReadOnly && pageReadyIds.length > 0 ? (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={allPageReadySelected}
                                  aria-label="Select all ready contacts on page"
                                  data-tahoe-tooltip="Select all ready on page"
                                  onClick={() => {
                                    if (allPageReadySelected) {
                                      setSelectedIds((prev) => prev.filter((id) => !pageReadyIds.includes(id)));
                                    } else {
                                      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageReadyIds])));
                                    }
                                  }}
                                  className={`tahoe-touch-target w-4.5 h-4.5 rounded-md border inline-flex items-center justify-center cursor-pointer transition ${
                                    allPageReadySelected
                                      ? 'bg-teal-700 border-teal-700 text-white'
                                      : 'bg-white dark:bg-[#17181b] border-slate-300 dark:border-white/20'
                                  }`}
                                >
                                  {allPageReadySelected && <Check className="w-3 h-3" />}
                                </button>
                              ) : (
                                <span>Sel</span>
                              )}
                            </th>
                            <th className="py-2.5 px-3 text-left">Contact Name</th>
                            <th className="w-[144px] py-2.5 px-2 text-center hidden @[560px]:table-cell">Mobile (E.164)</th>
                            <th className="w-[15%] py-2.5 px-2 text-center hidden @[720px]:table-cell">Side / Origin</th>
                            <th className="w-[15%] py-2.5 px-2 text-center hidden @[880px]:table-cell">Tag / Source</th>
                            <th className="w-[120px] py-2.5 px-2 text-center">Wedding Status</th>
                            <th className="w-[116px] py-2.5 px-2 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedItems.map((c) => {
                            const cid = String(c._id);
                            const checked = selectedIds.includes(cid);
                            const linked = isAlreadyInActiveWedding(c);
                            const isViewing =
                              (drawerMode === 'view' || drawerMode === 'edit') &&
                              String(inspectingContact?._id || '') === cid;
                            const isExpanded = rowExpand.isRowExpanded(cid);
                            const canExpand = rowExpand.canRowExpand(cid);
                            const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                            const tagSourceContent =
                              c.familyTag ||
                              c.sourceType === 'household_sync' ||
                              (Array.isArray(c.customTags) && c.customTags.length > 0) ||
                              c.sourceFile ? (
                                <span className="inline-flex flex-wrap items-center gap-1 align-middle">
                                  {c.familyTag && <span>{c.familyTag}</span>}
                                  {c.sourceType === 'household_sync' && (
                                    <span className={`${getWeddingStatusClass('teal')} !px-1.5 !py-0 !text-[9.5px]`}>
                                      Synced
                                    </span>
                                  )}
                                  {Array.isArray(c.customTags) &&
                                    c.customTags.map((t: string) => (
                                      <span
                                        key={t}
                                        className={`${getWeddingStatusClass('teal')} !px-1.5 !py-0 !text-[9.5px]`}
                                      >
                                        {t}
                                      </span>
                                    ))}
                                  {c.sourceFile && (
                                    <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 break-all">
                                      {c.sourceFile}
                                    </span>
                                  )}
                                </span>
                              ) : null;
                            return (
                              <tr
                                key={cid}
                                data-salon-selected={isViewing ? 'true' : undefined}
                                onClick={() => openViewContact(c)}
                                className={`cursor-pointer ${
                                  isViewing ? 'salon-row-selected' : ''
                                } ${highlightedContactId === cid ? 'salon-atlas-target-ring' : ''}`}
                              >
                                <td className={`py-2.5 px-3 text-center ${tdAlign}`} onClick={(e) => e.stopPropagation()}>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      role="checkbox"
                                      aria-checked={checked}
                                      aria-label={`Select ${c.fullName}`}
                                      onClick={() => toggleSelect(cid)}
                                      className={`tahoe-touch-target w-4.5 h-4.5 rounded-md border inline-flex items-center justify-center cursor-pointer transition ${
                                        checked
                                          ? 'bg-teal-700 border-teal-700 text-white'
                                          : 'bg-white dark:bg-[#17181b] border-slate-300 dark:border-white/20'
                                      }`}
                                    >
                                      {checked && <Check className="w-3 h-3" />}
                                    </button>
                                  )}
                                </td>
                                <td className={`py-2.5 px-3 text-left ${tdAlign} min-w-0`}>
                                  <WeddingExpandableCell
                                    rowKey={cid}
                                    expanded={isExpanded}
                                    onCanExpandChange={rowExpand.reportCanExpand}
                                  >
                                    <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                      {c.fullName}
                                    </div>
                                    {c.email && (
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all">{c.email}</div>
                                    )}
                                    <WeddingFoldedColumnBlock
                                      className="mt-1"
                                      entries={[
                                        {
                                          columnLabel: 'Mobile (E.164)',
                                          visibleWhenClass: '@[560px]:hidden',
                                          className: 'font-mono tabular-nums break-all',
                                          content: c.phoneE164 || null,
                                        },
                                        {
                                          columnLabel: 'Side / Origin',
                                          visibleWhenClass: '@[720px]:hidden',
                                          className: 'capitalize text-slate-500 dark:text-zinc-400',
                                          content: (
                                            <WeddingMetaPipeRow
                                              as="span"
                                              segments={[
                                                c.defaultSide || 'bride',
                                                formatOriginLabel(c.defaultOrigin),
                                              ]}
                                            />
                                          ),
                                        },
                                        {
                                          columnLabel: 'Tag / Source',
                                          visibleWhenClass: '@[880px]:hidden',
                                          content: tagSourceContent,
                                        },
                                      ]}
                                    />
                                  </WeddingExpandableCell>
                                </td>
                                <td className={`py-2.5 px-2 text-center ${tdAlign} hidden @[560px]:table-cell font-mono tabular-nums text-slate-700 dark:text-zinc-200 whitespace-normal break-all`}>
                                  {c.phoneE164}
                                </td>
                                <td className={`py-2.5 px-2 text-center ${tdAlign} hidden @[720px]:table-cell capitalize text-slate-700 dark:text-zinc-300 whitespace-normal break-words`}>
                                  <WeddingMetaPipeRow
                                    as="span"
                                    className="text-center"
                                    segments={[c.defaultSide || 'bride', formatOriginLabel(c.defaultOrigin)]}
                                  />
                                </td>
                                <td className={`py-2.5 px-2 text-center ${tdAlign} hidden @[880px]:table-cell`}>
                                  <div className="text-slate-700 dark:text-zinc-300">
                                    {c.familyTag || '—'}
                                    {c.sourceType === 'household_sync' && (
                                      <span className={`${getWeddingStatusClass('teal')} ml-1.5 !px-1.5 !py-0 !text-[9.5px]`}>
                                        Synced
                                      </span>
                                    )}
                                  </div>
                                  {Array.isArray(c.customTags) && c.customTags.length > 0 && (
                                    <div className="flex flex-wrap justify-center gap-1 mt-0.5">
                                      {c.customTags.slice(0, 2).map((t: string) => (
                                        <span
                                          key={t}
                                          className={`${getWeddingStatusClass('teal')} !px-1.5 !py-0 !text-[9.5px]`}
                                        >
                                          {t}
                                        </span>
                                      ))}
                                      {c.customTags.length > 2 && (
                                        <span className={`${getWeddingStatusClass('neutral')} !px-1.5 !py-0 !text-[9.5px] tabular-nums`}>
                                          +{c.customTags.length - 2}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  {c.sourceFile && (
                                    <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 whitespace-normal break-all mx-auto">
                                      {c.sourceFile}
                                    </div>
                                  )}
                                </td>
                                <td className={`py-2.5 px-2 text-center ${tdAlign} overflow-hidden`}>
                                  <span className={getWeddingStatusClass(linked ? 'emerald' : 'neutral')}>
                                    {linked ? 'In Wedding' : 'Not Added'}
                                  </span>
                                </td>
                                <td className={`py-2.5 px-2 text-center ${tdAlign}`}>
                                  <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                                    <WeddingRowExpandButton
                                      expanded={isExpanded}
                                      canExpand={canExpand}
                                      onToggle={() => rowExpand.toggleRowExpand(cid)}
                                      rowLabel={c.fullName}
                                    />
                                    <SalonViewActionButton
                                      onClick={() => openViewContact(c)}
                                      isSelected={isViewing}
                                      tooltip="View contact"
                                      label={`View ${c.fullName}`}
                                    />
                                    {!isReadOnly && (
                                      <button
                                        type="button"
                                        aria-label={`Delete ${c.fullName}`}
                                        data-tahoe-tooltip="Delete contact"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteTarget({ id: cid, name: c.fullName, anchorEl: e.currentTarget });
                                        }}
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
                  </div>
                )}

                <SalonZoomCanvas modeKey="wedding-contacts-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {pagedItems.map((c) => {
                      const cid = String(c._id);
                      const checked = selectedIds.includes(cid);
                      const linked = isAlreadyInActiveWedding(c);
                      const isViewing =
                        (drawerMode === 'view' || drawerMode === 'edit') &&
                        String(inspectingContact?._id || '') === cid;
                      return (
                        <article
                          key={cid}
                          data-salon-selected={isViewing ? 'true' : undefined}
                          onClick={() => openViewContact(c)}
                          className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-2.5 cursor-pointer ${
                            isViewing ? 'salon-card-selected' : ''
                          } ${highlightedContactId === cid ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                {!isReadOnly && (
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    aria-label={`Select ${c.fullName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleSelect(cid);
                                    }}
                                    className={`tahoe-touch-target mt-0.5 w-4.5 h-4.5 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition ${
                                      checked
                                        ? 'bg-teal-700 border-teal-700 text-white'
                                        : 'bg-white dark:bg-[#17181b] border-slate-300 dark:border-white/20'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3" />}
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {c.fullName}
                                  </h3>
                                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                                    {c.phoneE164}
                                  </p>
                                </div>
                              </div>
                              <span className={`${getWeddingStatusClass(linked ? 'emerald' : 'neutral')} shrink-0`}>
                                {linked ? 'In Wedding' : 'Not Added'}
                              </span>
                            </div>
                            <p className="text-[11px] capitalize text-slate-600 dark:text-zinc-300">
                              {c.defaultSide || 'bride'} side · {formatOriginLabel(c.defaultOrigin)}
                              {c.familyTag ? ` · ${c.familyTag}` : ''}
                            </p>
                            {Array.isArray(c.customTags) && c.customTags.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {c.customTags.slice(0, 3).map((tag: string) => (
                                  <span
                                    key={tag}
                                    className={`${getWeddingStatusClass('teal')} !px-1.5 !py-0 !text-[10px]`}
                                  >
                                    {tag}
                                  </span>
                                ))}
                                {c.customTags.length > 3 && (
                                  <span className={`${getWeddingStatusClass('neutral')} !px-1.5 !py-0 !text-[10px] tabular-nums`}>
                                    +{c.customTags.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 truncate">
                              {c.sourceFile || 'Agency Contact'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <SalonViewActionButton
                                onClick={() => openViewContact(c)}
                                isSelected={isViewing}
                                tooltip="View contact"
                                label={`View ${c.fullName}`}
                              />
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  aria-label={`Delete ${c.fullName}`}
                                  data-tahoe-tooltip="Delete contact"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget({ id: cid, name: c.fullName, anchorEl: e.currentTarget });
                                  }}
                                  className={getSalonTableIconBtnClass('rose')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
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

        {/* Right Split Inspector: View / Edit / Import / Promote / Add */}
        <WeddingSplitInspector
          isOpen={drawerMode !== null}
          onClose={() => requestDiscardIfEditingDirty(() => setDrawerMode(null))}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Contacts Inspector"
          panelKey={drawerMode === 'view' || drawerMode === 'edit' ? `${drawerMode}-${inspectingContact?._id}` : drawerMode || 'closed'}
        >
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-4 pt-4 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                  {drawerMode === 'import'
                    ? 'Import Phonebook (.vcf / CSV / Excel)'
                    : drawerMode === 'promote'
                    ? 'Promote to Active Wedding'
                    : drawerMode === 'view'
                    ? inspectingContact?.fullName || 'Contact Details'
                    : drawerMode === 'edit'
                    ? 'Edit Agency Contact'
                    : 'Add Agency Contact'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {drawerMode === 'import'
                    ? 'iPhone, Android vCard, Google Contacts CSV, or Excel'
                    : drawerMode === 'promote'
                    ? activeWedding?.title || 'Wedding Households'
                    : drawerMode === 'view' || drawerMode === 'edit'
                    ? inspectingContact?.phoneE164 || 'Agency Phonebook'
                    : 'Reusable across all weddings in your agency'}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {drawerMode === 'view' && inspectingContact && !isReadOnly && (
                  <div ref={actionsMenuWrapRef}>
                    <SalonDrawerActionsMenu
                      ariaLabel="Contact actions"
                      actions={[
                        {
                          id: 'edit-contact',
                          label: 'Edit Contact',
                          icon: <Pencil className="w-3.5 h-3.5" />,
                          onSelect: () => openEditContact(inspectingContact),
                        },
                        ...(!isAlreadyInActiveWedding(inspectingContact) && activeWedding
                          ? [
                              {
                                id: 'promote-contact',
                                label: 'Promote to Wedding',
                                icon: <Send className="w-3.5 h-3.5" />,
                                onSelect: () => {
                                  setSelectedIds([String(inspectingContact._id)]);
                                  setDrawerMode('promote');
                                },
                              },
                            ]
                          : []),
                        {
                          id: 'delete-contact',
                          label: 'Delete Contact',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          onSelect: () =>
                            setDeleteTarget({
                              id: String(inspectingContact._id),
                              name: inspectingContact.fullName,
                              anchorEl: actionsMenuWrapRef.current,
                            }),
                        },
                      ]}
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) =>
                    requestDiscardIfEditingDirty(() => setDrawerMode(null), e.currentTarget)
                  }
                  aria-label="Close contacts drawer"
                  data-tahoe-tooltip="Close"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

          {drawerMode === 'view' && inspectingContact && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-4 space-y-3">
                <SalonInspectorOverviewCard title="Contact Overview" className="dark:!bg-[#17181b]">
                  <SalonInspectorKvRow label="Full Name" emphasis value={inspectingContact.fullName} />
                  <SalonInspectorKvRow label="WhatsApp Phone" tabular value={inspectingContact.phoneE164} />
                  <SalonInspectorKvRow
                    label="Default Side"
                    value={<span className="capitalize">{inspectingContact.defaultSide || 'bride'}</span>}
                  />
                  <SalonInspectorKvRow
                    label="Guest Geography"
                    value={<span>{formatOriginLabel(inspectingContact.defaultOrigin)}</span>}
                  />
                  <SalonInspectorKvRow label="Family Tag" value={inspectingContact.familyTag || '—'} />
                  <SalonInspectorKvRow
                    label="Sub-Tags"
                    value={
                      Array.isArray(inspectingContact.customTags) && inspectingContact.customTags.length > 0 ? (
                        <div className="flex flex-wrap justify-end gap-1">
                          {inspectingContact.customTags.map((tag: string) => (
                            <span
                              key={tag}
                              className={`${getWeddingStatusClass('teal')} !px-1.5 !py-0 !text-[10.5px]`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        '—'
                      )
                    }
                  />
                  <SalonInspectorKvRow label="Email" value={inspectingContact.email || '—'} />
                  <SalonInspectorKvRow label="Source List" value={inspectingContact.sourceFile || 'Manual'} />
                  <SalonInspectorKvRow
                    label="Wedding Status"
                    value={
                      isAlreadyInActiveWedding(inspectingContact) ? (
                        <span className="text-teal-700 dark:text-teal-300 font-semibold">Already in Wedding</span>
                      ) : (
                        'Ready to Promote'
                      )
                    }
                  />
                  {inspectingContact.notes && <SalonInspectorKvRow label="Notes" value={inspectingContact.notes} />}
                </SalonInspectorOverviewCard>
              </div>
              {!isReadOnly && (
                <div className="shrink-0 px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditContact(inspectingContact)}
                    className="flex-1 h-9 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Contact</span>
                  </button>
                  {!isAlreadyInActiveWedding(inspectingContact) && activeWedding && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIds([String(inspectingContact._id)]);
                        setDrawerMode('promote');
                      }}
                      className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Promote</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {drawerMode === 'edit' && inspectingContact && (
            <WeddingPagedForm
              resetKey={`edit-contact-${inspectingContact._id}`}
              blocks={editContactBlocks}
              onSubmit={handleEditContact}
              onCancel={() => requestDiscardIfEditingDirty(() => setDrawerMode('view'))}
              cancelLabel="Back"
              submitLabel={busy ? 'Saving' : 'Save Changes'}
              isSubmitting={busy}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          )}

          {drawerMode === 'import' && (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Default Side</span>
                  <SalonSelect
                    value={importDefaultSide}
                    onChange={(e) => setImportDefaultSide(e.target.value as any)}
                    className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                  >
                    <option value="bride">Bride Side</option>
                    <option value="groom">Groom Side</option>
                    <option value="both">Both</option>
                  </SalonSelect>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Default Geography</span>
                  <SalonSelect
                    value={importDefaultOrigin}
                    onChange={(e) => setImportDefaultOrigin(e.target.value as any)}
                    className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                  >
                    <option value="local">Native</option>
                    <option value="outstation">Domestic</option>
                    <option value="nri">NRI</option>
                  </SalonSelect>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                  Family Group Tag (Optional)
                </span>
                <input
                  type="text"
                  value={importFamilyTag}
                  onChange={(e) => setImportFamilyTag(e.target.value)}
                  placeholder="e.g. Mama Side, Mumbai Friends"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>

              <label className="block rounded-2xl border-2 border-dashed border-slate-300/90 dark:border-white/15 bg-white/75 dark:bg-[#17181b] p-5 text-center cursor-pointer hover:border-teal-500 transition">
                <FileSpreadsheet className="w-6 h-6 text-teal-600 dark:text-teal-400 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Choose `.vcf`, `.csv`, or `.xlsx` File
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Auto-detects iPhone/Android vCards &amp; Google Contacts headers
                </p>
                <input
                  type="file"
                  accept=".vcf,.vcard,.csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleStageFile(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>

              {busy && (
                <div className="flex items-center justify-center gap-2 py-2 text-xs text-slate-500 dark:text-zinc-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                  <span>Parsing &amp; deduplicating contacts</span>
                </div>
              )}

              {stagedImport && (
                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                    <span className="truncate">{stagedImport.sourceFile}</span>
                    <span className="text-teal-700 dark:text-teal-300 tabular-nums shrink-0">
                      {stagedImport.validRows}/{stagedImport.totalRows} valid
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                    <div>Est. Households: <strong>{stagedImport.uniqueHouseholdsEstimate}</strong></div>
                    <div>Shared-Phone Groups: <strong>{stagedImport.sharedPhoneGroups}</strong></div>
                    <div>Existing Duplicates: <strong>{stagedImport.duplicateInContactsCount}</strong></div>
                    <div>Invalid Numbers: <strong>{stagedImport.invalidRows}</strong></div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={isReadOnly || busy || aiCleanBusy || (stagedImport.rows || []).length === 0}
                      onClick={() => void handleRunAiCleanPreview()}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-slate-50 dark:bg-[#14151a] hover:bg-slate-100 dark:hover:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {aiCleanBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      )}
                      <span>{aiCleanBusy ? 'Analyzing Contacts' : 'AI Clean & Group Families'}</span>
                    </button>
                    {aiCleanError && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] dark:bg-amber-500/[0.12] px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200 leading-snug">
                        {aiCleanError}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={isReadOnly || busy || stagedImport.validRows === 0}
                      onClick={() => void handleCommitImport()}
                      className="w-full min-h-[44px] sm:min-h-[36px] rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Save {stagedImport.validRows} {pluralize(stagedImport.validRows, 'Contact')} to Phonebook
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {drawerMode === 'promote' && (
            <WeddingPagedForm
              resetKey={`promote-${selectedIds.length}`}
              blocks={promoteBlocks}
              onSubmit={handlePromoteSelected}
              onCancel={() => setDrawerMode(null)}
              submitLabel={
                busy
                  ? 'Promoting'
                  : `Promote ${selectedIds.length} ${pluralize(selectedIds.length, 'Contact')}`
              }
              isSubmitting={busy}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          )}

          {drawerMode === 'add' && (
            <WeddingPagedForm
              resetKey={`add-contact-${drawerMode}`}
              blocks={addContactBlocks}
              onSubmit={handleAddSingleContact}
              onCancel={() => setDrawerMode(null)}
              submitLabel={busy ? 'Saving' : 'Save Contact'}
              isSubmitting={busy}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          )}
          </div>
        </WeddingSplitInspector>
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name || 'Contact'}?`}
        description="Removes this contact from your Agency Phonebook. Existing wedding Households are not affected."
        confirmLabel="Delete Contact"
        tone="danger"
        isBusy={busy}
        anchorEl={deleteTarget?.anchorEl}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <TahoeConfirmPopover
        open={Boolean(confirmDiscardEdit)}
        title="Discard Unsaved Contact Changes?"
        description="You have unsaved edits on this contact. Discard them and close the editor?"
        confirmLabel="Discard Changes"
        tone="danger"
        anchorEl={confirmDiscardEdit?.anchorEl}
        onConfirm={() => {
          const next = confirmDiscardEdit?.onContinue;
          editDirtyRef.current = false;
          setConfirmDiscardEdit(null);
          if (next) next();
        }}
        onCancel={() => setConfirmDiscardEdit(null)}
      />

      <TahoeConfirmPopover
        open={Boolean(confirmApplyAiAnchor)}
        title="Apply Selected Cleanup Fixes?"
        description={`Applies ${aiSelectedIds.length} AI cleanup suggestion(s) to your staged import list before saving to the Phonebook.`}
        confirmLabel={`Apply ${aiSelectedIds.length} Fix(es)`}
        tone="primary"
        isBusy={aiCleanBusy}
        anchorEl={confirmApplyAiAnchor}
        onConfirm={() => void handleApplyAiClean()}
        onCancel={() => setConfirmApplyAiAnchor(null)}
      />

      {aiCleanModalOpen && aiCleanPreview && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-label="AI Contact Cleaner and Family Grouping Review"
        >
          <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/[0.12] shadow-2xl">
            <div className="px-4 py-3.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>AI Clean &amp; Family Grouping Review</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {aiCleanPreview.summary?.duplicatesCount || 0} duplicate(s) ·{' '}
                  {aiCleanPreview.summary?.familyGroupsCount || 0} family group(s) ·{' '}
                  {aiCleanPreview.summary?.phoneFixesCount || 0} phone fix(es) — nothing changes until applied.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiCleanModalOpen(false)}
                aria-label="Close AI cleaner review"
                className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {(aiCleanPreview.suggestions || []).length === 0 ? (
                <div className="rounded-2xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-6 text-center space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    No cleanup suggestions needed
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    All staged phone numbers, names, and family groupings already look clean.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-zinc-300 tabular-nums">
                      Selected {aiSelectedIds.length} of {(aiCleanPreview.suggestions || []).length} suggestion(s)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAiSelectedIds(
                            (aiCleanPreview.suggestions || []).map((s: any) => String(s.id))
                          )
                        }
                        className="min-h-[44px] sm:min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-white/12 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiSelectedIds([])}
                        className="min-h-[44px] sm:min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-white/12 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {(['duplicate_merge', 'family_group', 'phone_fix'] as const).map((cat) => {
                    const items = (aiCleanPreview.suggestions || []).filter(
                      (s: any) => s.category === cat
                    );
                    if (items.length === 0) return null;
                    const catHeading =
                      cat === 'duplicate_merge'
                        ? 'Duplicates to Merge'
                        : cat === 'family_group'
                        ? 'Smart Indian Family Groups'
                        : 'Phone Normalization Fixes';
                    return (
                      <section key={cat} className="space-y-2">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                          {catHeading} ({items.length})
                        </h4>
                        <div className="space-y-1.5">
                          {items.map((sug: any) => {
                            const checked = aiSelectedIds.includes(String(sug.id));
                            return (
                              <button
                                key={sug.id}
                                type="button"
                                onClick={() =>
                                  setAiSelectedIds((prev) =>
                                    prev.includes(String(sug.id))
                                      ? prev.filter((id) => id !== String(sug.id))
                                      : [...prev, String(sug.id)]
                                  )
                                }
                                aria-pressed={checked}
                                className={`w-full min-h-[44px] text-left rounded-xl p-3 border flex items-start gap-3 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-emerald-50/70 dark:bg-[#17181b] border-teal-600/50 dark:border-[#80ef80]/50'
                                    : 'bg-slate-50/80 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    checked
                                      ? 'bg-teal-700 border-teal-700 text-white dark:bg-[#80ef80] dark:border-[#80ef80] dark:text-slate-950'
                                      : 'border-slate-400 dark:border-zinc-500 bg-white dark:bg-[#14151a]'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" />}
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-900 dark:text-white break-words">
                                      {sug.title}
                                    </span>
                                    <span className={`${getWeddingStatusClass('neutral')} tabular-nums shrink-0`}>
                                      {Math.round(Number(sug.confidence || 0.9) * 100)}% match
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-snug break-words">
                                    {sug.description}
                                  </p>
                                  {sug.suggestedSide && (
                                    <span className={`${getWeddingStatusClass('teal')} capitalize`}>
                                      Side hint: {sug.suggestedSide}
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#17181b] flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAiCleanModalOpen(false)}
                className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white dark:bg-[#14151a] text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isReadOnly || aiCleanBusy || aiSelectedIds.length === 0}
                onClick={(e) => setConfirmApplyAiAnchor(e.currentTarget)}
                className="min-h-[44px] sm:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                {aiCleanBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Apply Selected Fixes ({aiSelectedIds.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
