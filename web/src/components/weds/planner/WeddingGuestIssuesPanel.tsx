'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingReadOnlyGuard,
} from './WeddingFormControls';
import {
  GUEST_ISSUE_CATEGORIES,
  getIssueCategoryLabel,
  getIssuePriorityTone,
  getIssueStatusLabel,
  getIssueStatusTone,
  getWeddingStatusClass,
  type GuestIssueCategoryValue,
} from './WeddingStatusTheme';
import { useActiveWeddingBundle } from './weddingTopBarShared';
import {
  WEDDING_COMPANION_INNER_WIDTH_CLASS,
  getWeddingCompanionDrawerMotion,
  useWeddingDesktopViewport,
} from './WeddingSplitInspector';
import styles from '@/components/layout/TahoeShell.module.css';

export interface WeddingGuestIssueItem {
  _id: string;
  weddingId: string;
  householdId?: string | null;
  roomId?: string | null;
  pickupBatchId?: string | null;
  category: GuestIssueCategoryValue;
  priority: 'normal' | 'urgent';
  title: string;
  notes?: string;
  status: 'open' | 'in_progress' | 'resolved';
  loggedByRole?: 'planner' | 'host';
  loggedByName?: string;
  assignedToName?: string;
  resolvedNote?: string;
  resolvedAt?: string | null;
  side: 'bride' | 'groom' | 'both';
  createdAt?: string;
  updatedAt?: string;
}

export interface WeddingGuestIssuesPanelProps {
  isOpen: boolean;
  onClose: () => void;
  weddingId?: string | null;
  households?: Array<{ _id: string; householdName?: string }>;
  rooms?: Array<{ _id: string; roomNumber?: string; hotelName?: string }>;
  initialHouseholdId?: string | null;
  householdFilterId?: string | null;
  familyFilterName?: string | null;
  initialRoomId?: string | null;
  initialPickupBatchId?: string | null;
  initialNote?: string | null;
  highlightedIssueId?: string | null;
  onHighlightConsumed?: () => void;
  openCreateForm?: boolean;
  onCreateFormConsumed?: () => void;
  isReadOnly?: boolean;
  onCountChange?: (openCount: number) => void;
  onClearContext?: () => void;
  /** Which docked right-hand split panel is open (`none` | `pipo` | `whatsapp`) so floating Issues sits flush left of it without 3-column crush */
  dockedRightPanel?: 'none' | 'pipo' | 'whatsapp';
  isDarkMode?: boolean;
}

const ISSUE_CATEGORY_DROPDOWN_LABELS: Record<GuestIssueCategoryValue, string> = {
  room_housekeeping: 'Room & Stay',
  airport_delay: 'Pickup & Travel',
  dietary_meal: 'Dietary & Meal',
  elder_medical: 'Elder & Medical',
  rsvp_pass: 'RSVP & Pass',
  other: 'General / Other',
};

export function WeddingGuestIssuesPanel({
  isOpen,
  onClose,
  weddingId,
  households = [],
  rooms = [],
  initialHouseholdId = null,
  householdFilterId = null,
  familyFilterName = null,
  initialRoomId = null,
  initialPickupBatchId = null,
  initialNote = null,
  highlightedIssueId = null,
  onHighlightConsumed,
  openCreateForm = false,
  onCreateFormConsumed,
  isReadOnly = false,
  onCountChange,
  onClearContext,
  dockedRightPanel = 'none',
  isDarkMode = false,
}: WeddingGuestIssuesPanelProps) {
  const {
    subscribeToWeddingSse,
    households: bundleHouseholds = [],
    rooms: bundleRooms = [],
  } = useActiveWeddingBundle({ skipCoreData: true });
  const effectiveHouseholds = households.length > 0 ? households : bundleHouseholds;
  const effectiveRooms = rooms.length > 0 ? rooms : bundleRooms;
  const [issues, setIssues] = useState<WeddingGuestIssueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters: compact All | Open | Urgent tabs + Category dropdown + family deep-link
  const [viewTab, setViewTab] = useState<'all' | 'open' | 'urgent'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GuestIssueCategoryValue>('all');
  const [eventFamilyName, setEventFamilyName] = useState<string | null>(null);
  const [eventPrefill, setEventPrefill] = useState<{
    householdId?: string | null;
    roomId?: string | null;
    initialNote?: string | null;
    side?: 'bride' | 'groom' | 'both' | null;
    category?: GuestIssueCategoryValue | null;
  } | null>(null);
  const [contextDismissed, setContextDismissed] = useState(false);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<GuestIssueCategoryValue>('room_housekeeping');
  const [formPriority, setFormPriority] = useState<'normal' | 'urgent'>('normal');
  const [formSide, setFormSide] = useState<'bride' | 'groom' | 'both'>('both');
  const [formNotes, setFormNotes] = useState('');
  const [formAssignedTo, setFormAssignedTo] = useState('');
  const [formHouseholdId, setFormHouseholdId] = useState<string>(initialHouseholdId || '');
  const [formRoomId, setFormRoomId] = useState<string>(initialRoomId || '');
  const [formPickupBatchId, setFormPickupBatchId] = useState<string>(initialPickupBatchId || '');

  // Resolve note inline prompt
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolvedNoteDraft, setResolvedNoteDraft] = useState('');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [pulsingIssueId, setPulsingIssueId] = useState<string | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const isDesktop = useWeddingDesktopViewport();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const presentationMode: 'docked' | 'floating' | 'sheet' = !isDesktop
    ? 'sheet'
    : dockedRightPanel !== 'none'
      ? 'floating'
      : 'docked';

  // Auto-dismiss any floating Add/Edit/View drawer so floating Issues never stacks atop it beside Pipo/WhatsApp
  useEffect(() => {
    if (!isOpen || presentationMode !== 'floating' || typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('tharo:wedding-close-floating-inspectors'));
  }, [isOpen, presentationMode]);

  const loadIssues = useCallback(async () => {
    if (!weddingId) {
      setIssues([]);
      onCountChange?.(0);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await weddingApiFetch<{ issues?: WeddingGuestIssueItem[] }>(
        `/planner/weddings/${encodeURIComponent(weddingId)}/issues`
      );
      const list = Array.isArray(res?.issues) ? res.issues : [];
      setIssues(list);
      onCountChange?.(list.filter((i) => i.status !== 'resolved').length);
    } catch (err: any) {
      setError(err?.message || 'Could not load guest issues.');
    } finally {
      setLoading(false);
    }
  }, [weddingId, onCountChange]);

  useEffect(() => {
    if (!isOpen || !weddingId) return;
    void loadIssues();
  }, [isOpen, weddingId, loadIssues]);

  // Capture rich deep-link & pre-fill payload from `tharo:wedding-open-issues`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenIssuesEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        householdId?: string | null;
        familyName?: string | null;
        roomId?: string | null;
        initialNote?: string | null;
        side?: 'bride' | 'groom' | 'both' | null;
        category?: GuestIssueCategoryValue | null;
        openCreateForm?: boolean;
      }>)?.detail;
      setContextDismissed(false);
      setEventFamilyName(detail?.familyName ? String(detail.familyName) : null);
      if (detail?.openCreateForm) {
        const validCat =
          detail.category && GUEST_ISSUE_CATEGORIES.some((c) => c.value === detail.category)
            ? detail.category
            : null;
        setEventPrefill({
          householdId: detail.householdId || null,
          roomId: detail.roomId || null,
          initialNote: detail.initialNote || null,
          side:
            detail.side === 'bride' || detail.side === 'groom' || detail.side === 'both'
              ? detail.side
              : null,
          category: validCat,
        });
      } else {
        setEventPrefill(null);
      }
    };
    window.addEventListener('tharo:wedding-open-issues', onOpenIssuesEvent);
    return () => window.removeEventListener('tharo:wedding-open-issues', onOpenIssuesEvent);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setContextDismissed(false);
      setEventPrefill(null);
      return;
    }
    setContextDismissed(false);
  }, [isOpen, initialHouseholdId, householdFilterId, initialRoomId, initialPickupBatchId]);

  useEffect(() => {
    if (!isOpen || !highlightedIssueId) return;
    setViewTab('all');
    setCategoryFilter('all');
    setPulsingIssueId(String(highlightedIssueId));
    const timer = window.setTimeout(() => {
      const el = cardRefs.current.get(String(highlightedIssueId));
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        onHighlightConsumed?.();
      }
    }, 180);
    const clearTimer = window.setTimeout(() => {
      setPulsingIssueId((prev) => (prev === String(highlightedIssueId) ? null : prev));
    }, 3200);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [isOpen, highlightedIssueId, issues, loading, onHighlightConsumed]);

  const activeHouseholdFilterId = contextDismissed ? null : householdFilterId ?? initialHouseholdId ?? null;
  const activeRoomFilterId = contextDismissed ? null : initialRoomId ?? null;
  const activePickupFilterId = contextDismissed ? null : initialPickupBatchId ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setFormHouseholdId(activeHouseholdFilterId || '');
    setFormRoomId(activeRoomFilterId || '');
    setFormPickupBatchId(activePickupFilterId || '');
  }, [isOpen, activeHouseholdFilterId, activeRoomFilterId, activePickupFilterId]);

  useEffect(() => {
    if (!isOpen || !openCreateForm || isReadOnly) return;
    setEditingId(null);
    setFormTitle('');
    setFormPriority('normal');
    setFormAssignedTo('');
    const prefillHh = eventPrefill?.householdId || activeHouseholdFilterId || '';
    const prefillRoom = eventPrefill?.roomId || activeRoomFilterId || '';
    const prefillNote = eventPrefill?.initialNote || initialNote || '';
    const prefillSide = eventPrefill?.side || 'both';
    const prefillCat: GuestIssueCategoryValue =
      eventPrefill?.category ||
      (prefillRoom ? 'room_housekeeping' : 'other');
    setFormHouseholdId(prefillHh);
    setFormRoomId(prefillRoom);
    setFormPickupBatchId(activePickupFilterId || '');
    setFormNotes(prefillNote);
    setFormSide(prefillSide);
    setFormCategory(prefillCat);
    setShowForm(true);
    setEventPrefill(null);
    onCreateFormConsumed?.();
  }, [
    isOpen,
    openCreateForm,
    isReadOnly,
    eventPrefill,
    activeHouseholdFilterId,
    activeRoomFilterId,
    activePickupFilterId,
    initialNote,
    onCreateFormConsumed,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const unsub = subscribeToWeddingSse((eventName) => {
      if (eventName === 'issue.created' || eventName === 'issue.updated') {
        void loadIssues();
      }
    });
    const onExternalIssuesUpdated = (ev: Event) => {
      const source = (ev as CustomEvent<{ source?: string }>)?.detail?.source;
      if (source === 'panel') return;
      void loadIssues();
    };
    window.addEventListener('tharo:wedding-issues-updated', onExternalIssuesUpdated);
    return () => {
      unsub();
      window.removeEventListener('tharo:wedding-issues-updated', onExternalIssuesUpdated);
    };
  }, [isOpen, subscribeToWeddingSse, loadIssues]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget) {
          e.stopPropagation();
          setDeleteTarget(null);
          return;
        }
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen, onClose, deleteTarget]);

  const contextScopedIssues = useMemo(() => {
    return issues.filter((item) => {
      if (activeHouseholdFilterId && String(item.householdId || '') !== String(activeHouseholdFilterId)) return false;
      if (activeRoomFilterId && String(item.roomId || '') !== String(activeRoomFilterId)) return false;
      if (activePickupFilterId && String(item.pickupBatchId || '') !== String(activePickupFilterId)) return false;
      return true;
    });
  }, [issues, activeHouseholdFilterId, activeRoomFilterId, activePickupFilterId]);

  const categoryOpenCounts = useMemo(() => {
    const counts: Record<GuestIssueCategoryValue, number> = {
      room_housekeeping: 0,
      airport_delay: 0,
      dietary_meal: 0,
      elder_medical: 0,
      rsvp_pass: 0,
      other: 0,
    };
    for (const item of contextScopedIssues) {
      if (item.status === 'resolved') continue;
      const cat = GUEST_ISSUE_CATEGORIES.some((c) => c.value === item.category)
        ? item.category
        : 'other';
      counts[cat] += 1;
    }
    return counts;
  }, [contextScopedIssues]);

  const scopedOpenCount = useMemo(
    () => contextScopedIssues.filter((i) => i.status !== 'resolved').length,
    [contextScopedIssues]
  );

  const scopedUrgentCount = useMemo(
    () => contextScopedIssues.filter((i) => i.status !== 'resolved' && i.priority === 'urgent').length,
    [contextScopedIssues]
  );

  const filteredIssues = useMemo(() => {
    return contextScopedIssues.filter((item) => {
      if (viewTab === 'open' && item.status === 'resolved') return false;
      if (viewTab === 'urgent' && !(item.priority === 'urgent' && item.status !== 'resolved')) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [contextScopedIssues, viewTab, categoryFilter]);

  const householdNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of effectiveHouseholds) {
      if (h?._id) map.set(String(h._id), String(h.householdName || 'Family'));
    }
    return map;
  }, [effectiveHouseholds]);

  const roomLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of effectiveRooms) {
      if (r?._id) {
        map.set(
          String(r._id),
          [r.hotelName, r.roomNumber ? `Room ${r.roomNumber}` : ''].filter(Boolean).join(' · ')
        );
      }
    }
    return map;
  }, [effectiveRooms]);

  const handleClearFamilyOrContextFilter = useCallback(() => {
    setContextDismissed(true);
    setEventFamilyName(null);
    setEventPrefill(null);
    onClearContext?.();
  }, [onClearContext]);

  const resetForm = () => {
    setEditingId(null);
    setFormTitle('');
    setFormCategory('room_housekeeping');
    setFormPriority('normal');
    setFormSide('both');
    setFormNotes('');
    setFormAssignedTo('');
    setFormHouseholdId(initialHouseholdId || '');
    setFormRoomId(initialRoomId || '');
    setFormPickupBatchId(initialPickupBatchId || '');
  };

  const openEditForm = (item: WeddingGuestIssueItem) => {
    setEditingId(String(item._id));
    setFormTitle(item.title || '');
    setFormCategory(item.category || 'other');
    setFormPriority(item.priority || 'normal');
    setFormSide(item.side || 'both');
    setFormNotes(item.notes || '');
    setFormAssignedTo(item.assignedToName || '');
    setFormHouseholdId(item.householdId ? String(item.householdId) : '');
    setFormRoomId(item.roomId ? String(item.roomId) : '');
    setFormPickupBatchId(item.pickupBatchId ? String(item.pickupBatchId) : '');
    setShowForm(true);
  };

  const handleSaveIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !weddingId) return;
    if (!formTitle.trim()) {
      setError('Enter a short issue title before saving.');
      return;
    }
    setBusyKey(editingId || 'create');
    setError(null);
    setNotice(null);
    try {
      if (editingId) {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(weddingId)}/issues/${encodeURIComponent(editingId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title: formTitle.trim(),
              priority: formPriority,
              notes: formNotes.trim(),
              assignedToName: formAssignedTo.trim(),
              side: formSide,
            }),
          }
        );
        setNotice('Issue updated.');
      } else {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/issues`, {
          method: 'POST',
          body: JSON.stringify({
            title: formTitle.trim(),
            category: formCategory,
            priority: formPriority,
            side: formSide,
            notes: formNotes.trim() || undefined,
            assignedToName: formAssignedTo.trim() || undefined,
            householdId: formHouseholdId || undefined,
            roomId: formRoomId || undefined,
            pickupBatchId: formPickupBatchId || undefined,
          }),
        });
        setNotice('Issue logged.');
      }
      resetForm();
      setShowForm(false);
      await loadIssues();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-issues-updated', { detail: { source: 'panel' } })
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to save issue.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleStatusChange = async (
    issue: WeddingGuestIssueItem,
    nextStatus: 'open' | 'in_progress' | 'resolved',
    resolvedNote?: string
  ) => {
    if (isReadOnly || !weddingId) return;
    setBusyKey(`status-${issue._id}`);
    setError(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/issues/${encodeURIComponent(issue._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            ...(nextStatus === 'resolved' && resolvedNote !== undefined
              ? { resolvedNote: resolvedNote.trim() }
              : {}),
          }),
        }
      );
      setResolvingId(null);
      setResolvedNoteDraft('');
      setNotice(`Marked as ${getIssueStatusLabel(nextStatus)}.`);
      await loadIssues();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-issues-updated', { detail: { source: 'panel' } })
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to update issue status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (isReadOnly || !deleteTarget || !weddingId) return;
    setBusyKey(`del-${deleteTarget.id}`);
    setError(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/issues/${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' }
      );
      setDeleteTarget(null);
      setNotice('Issue deleted.');
      await loadIssues();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-issues-updated', { detail: { source: 'panel' } })
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to delete issue.');
    } finally {
      setBusyKey(null);
    }
  };

  const openCount = issues.filter((i) => i.status !== 'resolved').length;
  const scopedLabel = activeHouseholdFilterId
    ? familyFilterName ||
      eventFamilyName ||
      householdNameMap.get(String(activeHouseholdFilterId)) ||
      'Selected Family'
    : activeRoomFilterId
    ? roomLabelMap.get(String(activeRoomFilterId)) || 'Selected Room'
    : null;

  const drawerMotion = getWeddingCompanionDrawerMotion(isDesktop);

  const panelBody = (
    <>
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 bg-white/70 dark:bg-[#14151a]/85">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#ff746c] shrink-0" />
              <span>Guest Issues</span>
              {weddingId && (
                <span className={`${getWeddingStatusClass('amber')} tabular-nums`}>
                  {openCount} Open
                </span>
              )}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
              {!weddingId
                ? 'Select a wedding to track live requests'
                : 'Track room, travel, dietary, and medical requests live'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {weddingId && (
              <button
                type="button"
                onClick={() => void loadIssues()}
                aria-label="Refresh issues"
                className="tahoe-touch-target w-8 h-8 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Guest Issues"
              data-tahoe-tooltip="Close"
              className="tahoe-touch-target w-8 h-8 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!weddingId ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-xs rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#17181b] p-6 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-[#ff746c] mx-auto" />
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                No Active Wedding Selected
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                Open a wedding to view and log guest issues.
              </p>
            </div>
          </div>
        ) : (
        <>

        {/* Filter Bar: All | Open | Urgent + Category Dropdown + Dismissible Family Filter Chip + Log CTA */}
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 space-y-2.5 shrink-0 bg-white/60 dark:bg-[#131316]/60">
          {scopedLabel && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-teal-500/10 dark:bg-teal-500/15 border border-teal-600/25 dark:border-teal-400/25 px-2.5 py-1.5 text-[11.5px] text-teal-900 dark:text-teal-200">
              <span className="truncate font-medium">
                Filtered: <strong className="font-semibold">{scopedLabel}</strong>
              </span>
              <button
                type="button"
                onClick={handleClearFamilyOrContextFilter}
                aria-label="Clear family filter"
                data-tahoe-tooltip="Show all wedding issues"
                className="tahoe-touch-target relative w-5 h-5 rounded-md hover:bg-teal-600/15 dark:hover:bg-teal-400/20 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 items-stretch">
            <SalonSelect
              aria-label="Filter issues by status"
              value={viewTab}
              onChange={(e) => setViewTab(e.target.value as 'all' | 'open' | 'urgent')}
              className="w-full min-w-0 flex items-center justify-between gap-1.5 min-h-[36px] rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 py-1.5 text-base md:text-[11.5px] font-medium text-slate-900 dark:text-white"
            >
              <option value="all">All Status ({contextScopedIssues.length})</option>
              <option value="open">Open ({scopedOpenCount})</option>
              <option value="urgent">Urgent ({scopedUrgentCount})</option>
            </SalonSelect>
            <SalonSelect
              aria-label="Filter issues by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | GuestIssueCategoryValue)}
              className="w-full min-w-0 flex items-center justify-between gap-1.5 min-h-[36px] rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 py-1.5 text-base md:text-[11.5px] font-medium text-slate-900 dark:text-white"
            >
              <option value="all">All Categories ({scopedOpenCount})</option>
              {GUEST_ISSUE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {ISSUE_CATEGORY_DROPDOWN_LABELS[c.value]} ({categoryOpenCounts[c.value]})
                </option>
              ))}
            </SalonSelect>
          </div>

          <WeddingReadOnlyGuard isReadOnly={isReadOnly}>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                if (showForm && !editingId) {
                  setShowForm(false);
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="tahoe-touch-target w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showForm && !editingId ? 'Close Form' : 'Log Issue'}</span>
            </button>
          </WeddingReadOnlyGuard>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 [scrollbar-width:thin]">
          {showForm && !isReadOnly && (
            <form
              onSubmit={handleSaveIssue}
              className="rounded-2xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 p-3.5 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {editingId ? 'Edit Issue' : 'Log Guest Issue'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setShowForm(false);
                  }}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Title</span>
                <input
                  required
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Extra pillow needed in Room 204"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Category</span>
                  <SalonSelect
                    disabled={Boolean(editingId)}
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as GuestIssueCategoryValue)}
                    className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                  >
                    {GUEST_ISSUE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </SalonSelect>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Priority</span>
                  <SalonSelect
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as 'normal' | 'urgent')}
                    className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                  </SalonSelect>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Side</span>
                  <SalonSelect
                    value={formSide}
                    onChange={(e) => setFormSide(e.target.value as 'bride' | 'groom' | 'both')}
                    className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="both">Both Sides</option>
                    <option value="bride">Bride Side</option>
                    <option value="groom">Groom Side</option>
                  </SalonSelect>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Assigned Owner</span>
                  <input
                    type="text"
                    value={formAssignedTo}
                    onChange={(e) => setFormAssignedTo(e.target.value)}
                    placeholder="e.g. Front Desk"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              {!editingId && (effectiveHouseholds.length > 0 || effectiveRooms.length > 0) && (
                <div className="grid grid-cols-2 gap-2">
                  {effectiveHouseholds.length > 0 && (
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Family (Optional)
                      </span>
                      <SalonSelect
                        value={formHouseholdId}
                        onChange={(e) => setFormHouseholdId(e.target.value)}
                        className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">None</option>
                        {effectiveHouseholds.map((h) => (
                          <option key={String(h._id)} value={String(h._id)}>
                            {h.householdName || 'Family'}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                  )}
                  {effectiveRooms.length > 0 && (
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Room (Optional)
                      </span>
                      <SalonSelect
                        value={formRoomId}
                        onChange={(e) => setFormRoomId(e.target.value)}
                        className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">None</option>
                        {effectiveRooms.map((r) => (
                          <option key={String(r._id)} value={String(r._id)}>
                            {[r.hotelName, r.roomNumber].filter(Boolean).join(' · ')}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                  )}
                </div>
              )}
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Notes</span>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional context for hospitality team"
                  className={WEDDING_SLATE_TEXTAREA_CLASS}
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={Boolean(busyKey)}
                  className="tahoe-touch-target h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyKey === 'create' || busyKey === editingId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : null}
                  <span>{editingId ? 'Save Changes' : 'Log Issue'}</span>
                </button>
              </div>
            </form>
          )}

          {loading && issues.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
              <span>Loading guest issues</span>
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#17181b] p-6 text-center space-y-1">
              <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                No matching issues
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                Everything looks clear here. Log a request anytime to track follow-up.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredIssues.map((issue) => {
                const hhLabel = issue.householdId ? householdNameMap.get(String(issue.householdId)) : null;
                const roomLabel = issue.roomId ? roomLabelMap.get(String(issue.roomId)) : null;
                const isHighlighted = pulsingIssueId === String(issue._id);
                return (
                  <div
                    key={issue._id}
                    ref={(node) => {
                      if (node) cardRefs.current.set(String(issue._id), node);
                      else cardRefs.current.delete(String(issue._id));
                    }}
                    data-issue-id={String(issue._id)}
                    className={`rounded-2xl bg-slate-50 dark:bg-[#17181b] border p-3 space-y-2 text-xs transition-all duration-300 ${
                      isHighlighted
                        ? 'border-amber-500 ring-2 ring-amber-500/35 shadow-[0_0_0_4px_rgba(245,158,11,0.12)]'
                        : 'border-slate-200/80 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={getWeddingStatusClass(getIssueStatusTone(issue.status))}>
                            {getIssueStatusLabel(issue.status)}
                          </span>
                          {issue.priority === 'urgent' && (
                            <span className={getWeddingStatusClass(getIssuePriorityTone('urgent'))}>
                              Urgent
                            </span>
                          )}
                          <span className={getWeddingStatusClass('neutral')}>
                            {getIssueCategoryLabel(issue.category)}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                          {issue.title}
                        </div>
                      </div>

                      {!isReadOnly && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(issue)}
                            aria-label={`Edit ${issue.title}`}
                            className="tahoe-touch-target w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              setDeleteTarget({
                                id: String(issue._id),
                                title: issue.title,
                                anchorEl: e.currentTarget,
                              })
                            }
                            aria-label={`Delete ${issue.title}`}
                            className="tahoe-touch-target w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/35 flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {issue.notes && (
                      <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed whitespace-normal break-words">
                        {issue.notes}
                      </p>
                    )}

                    {(hhLabel || roomLabel || issue.assignedToName) && (
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                        {hhLabel && <span>Family: {hhLabel}</span>}
                        {roomLabel && <span>{roomLabel}</span>}
                        {issue.assignedToName && <span>Owner: {issue.assignedToName}</span>}
                      </div>
                    )}

                    {issue.resolvedNote && issue.status === 'resolved' && (
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                        Resolution: {issue.resolvedNote}
                      </div>
                    )}

                    {!isReadOnly && (
                      <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                        {resolvingId === issue._id ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={resolvedNoteDraft}
                              onChange={(e) => setResolvedNoteDraft(e.target.value)}
                              placeholder="Optional resolution note"
                              className={`${WEDDING_SLATE_INPUT_CLASS} h-8`}
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setResolvingId(null);
                                  setResolvedNoteDraft('');
                                }}
                                className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `status-${issue._id}`}
                                onClick={() => void handleStatusChange(issue, 'resolved', resolvedNoteDraft)}
                                className="h-7 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Confirm Resolved
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {issue.status === 'open' && (
                              <button
                                type="button"
                                disabled={busyKey === `status-${issue._id}`}
                                onClick={() => void handleStatusChange(issue, 'in_progress')}
                                className="tahoe-touch-target h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-teal-800 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <PlayCircle className="w-3 h-3" />
                                <span>Start Progress</span>
                              </button>
                            )}
                            {issue.status !== 'resolved' ? (
                              <button
                                type="button"
                                disabled={busyKey === `status-${issue._id}`}
                                onClick={() => {
                                  setResolvingId(issue._id);
                                  setResolvedNoteDraft('');
                                }}
                                className="tahoe-touch-target h-7 px-2.5 rounded-lg bg-emerald-600/14 hover:bg-emerald-600/22 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Mark Resolved</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyKey === `status-${issue._id}`}
                                onClick={() => void handleStatusChange(issue, 'open')}
                                className="tahoe-touch-target h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </>
        )}
    </>
  );

  const floatingPortalTarget =
    isMounted && typeof document !== 'undefined'
      ? document.getElementById('tharo-bento-viewport') || document.body
      : null;

  return (
    <>
      {presentationMode === 'floating' ? (
        floatingPortalTarget &&
        createPortal(
          <MotionConfig reducedMotion="user">
            <AnimatePresence>
              {isOpen && (
                <motion.aside
                  key="wedding-floating-guest-issues"
                  aria-label="Guest Issues & Requests"
                  data-testid="guest-issues-drawer"
                  data-tahoe-tooltip-scope="true"
                  data-docked-panel={dockedRightPanel}
                  data-presentation-mode="floating"
                  data-tharo-workspace="true"
                  data-salon-mint-selects="true"
                  initial={{ opacity: 0, x: 20, scale: 0.99 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 16, scale: 0.99 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className={`${isDarkMode ? 'dark' : ''} hidden lg:flex flex-col absolute top-3 bottom-3 right-3 z-[45] w-[360px] xl:w-[388px] max-w-[calc(100%-1.5rem)] rounded-2xl salon-tahoe-drawer-glass-floating overflow-hidden text-slate-900 dark:text-zinc-100`}
                >
                  {panelBody}
                </motion.aside>
              )}
            </AnimatePresence>
          </MotionConfig>,
          floatingPortalTarget
        )
      ) : (
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {isOpen && (
              <motion.aside
                key="wedding-docked-guest-issues"
                aria-label="Guest Issues & Requests"
                data-testid="guest-issues-drawer"
                data-tahoe-tooltip-scope="true"
                data-docked-panel={dockedRightPanel}
                data-presentation-mode={presentationMode}
                data-tharo-workspace="true"
                data-salon-mint-selects="true"
                initial={drawerMotion.initial}
                animate={drawerMotion.animate}
                exit={drawerMotion.exit}
                transition={drawerMotion.transition}
                className={`${drawerMotion.asideClass} ${
                  isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight
                }`}
              >
                <div className={`${WEDDING_COMPANION_INNER_WIDTH_CLASS} h-full flex flex-col shrink-0 overflow-hidden`}>
                  {panelBody}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </MotionConfig>
      )}

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        anchorEl={deleteTarget?.anchorEl || null}
        title="Delete Issue?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently.` : undefined}
        confirmLabel="Delete"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
      <WeddingNoticeToast
        notice={error ? { message: error, tone: 'error' } : notice}
        onDismiss={() => {
          setError(null);
          setNotice(null);
        }}
      />
    </>
  );
}
