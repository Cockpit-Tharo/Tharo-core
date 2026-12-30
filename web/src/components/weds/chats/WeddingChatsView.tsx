'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileText,
  Filter,
  Info,
  Lock,
  MessageSquare,
  Mic,
  MoreVertical,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Smile,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { WeddingReadOnlyGuard } from '../planner/WeddingFormControls';
import styles from '@/components/chats/ChatsView.module.css';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import {
  paginateSalonItems,
  SalonListPagination,
  useSalonDynamicPageSize,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { copyTextSafe } from '@/weds/lib/routing';
import {
  formatChatClock,
  formatChatDayChip,
  useWeddingChats,
  WeddingChatMessageItem,
  WeddingChatQueueTab,
  WeddingChatThread,
} from './useWeddingChats';
import { WeddingFamilyDrawer } from './WeddingFamilyDrawer';
import { WeddingComposerQuickBar } from './WeddingComposerQuickBar';

export interface WeddingChatsViewProps {
  isDarkMode: boolean;
  isReadOnly?: boolean;
  controlledWeddingSlug?: string | null;
  onWeddingSlugChange?: (slug: string | null) => void;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onNavigateTab: (tab: string) => void;
  onMobileThreadOpenChange?: (isOpen: boolean) => void;
  /** Compact single-pane mode for the right-docked Wedding WhatsApp Split Drawer */
  compactDrawerMode?: boolean;
}

const QUICK_REACTIONS = ['👍', '❤️', '🙏', '😂', '😮', '🎉'];

const HONORIFIC_STOP_WORDS = new Set([
  'shri',
  'smt',
  'shrimati',
  'mr',
  'mrs',
  'ms',
  'miss',
  'dr',
  'dear',
  'family',
  'parivar',
  'parivaar',
  'and',
  'ji',
]);

function getInitials(name: string): string {
  const words = String(name || '')
    .replace(/[&.,/()-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !HONORIFIC_STOP_WORDS.has(w.toLowerCase()));
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  const fallback = String(name || 'G').replace(/[^a-zA-Z0-9]/g, '');
  return (fallback || 'G').slice(0, 2).toUpperCase();
}

/**
 * Isolated Wedding OS WhatsApp Chat Mirror (modeled on Salon OS's calm 3-pane ergonomics):
 * - Zero edits to Salon OS `web/src/components/chats/**`
 * - 2-row Left Sidebar (Search + Filter Popover | 4-pill `All | Unread | Pending | Unlinked`)
 * - Clean `56px` floating header, strict 24h closed-window gate, closed-by-default Family Drawer
 * - Contextual inline RSVP bar rendered ONLY for unreviewed replies from Pending families
 */
export function WeddingChatsView({
  isDarkMode,
  isReadOnly = false,
  controlledWeddingSlug,
  onNavigateWeddingSubTab,
  onMobileThreadOpenChange,
  compactDrawerMode = false,
}: WeddingChatsViewProps) {
  const {
    wedding,
    households,
    ceremonies,
    availableWeddings,
    templates,
    loading,
    threads,
    getThreadMessages,
    sendMessage,
    reactToMessage,
    markThreadRead,
    updateThreadMeta,
    setHouseholdPipoMode,
    applyRsvpStatus,
    linkOrCreateHousehold,
    actOnUnlinkedThread,
    assignThreadToWedding,
    refresh,
  } = useWeddingChats(controlledWeddingSlug);

  const [queueTab, setQueueTab] = useState<WeddingChatQueueTab>('all');
  const [search, setSearch] = useState('');
  const [sideFilter, setSideFilter] = useState('all');
  const [voiceOnly, setVoiceOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false); // Closed by default (Salon OS pattern)
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [replyingTo, setReplyingTo] = useState<WeddingChatMessageItem | null>(null);
  const [reactionMenu, setReactionMenu] = useState<{
    message: WeddingChatMessageItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [msgMenuState, setMsgMenuState] = useState<{
    message: WeddingChatMessageItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [updatingPipoMode, setUpdatingPipoMode] = useState(false);
  const [assignWeddingId, setAssignWeddingId] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const threadListContainerRef = useRef<HTMLDivElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (compactDrawerMode) return;
    onMobileThreadOpenChange?.(mobileOpen);
    return () => {
      onMobileThreadOpenChange?.(false);
    };
  }, [compactDrawerMode, mobileOpen, onMobileThreadOpenChange]);

  const counts = useMemo(() => {
    let allActive = 0;
    let unread = 0;
    let unlinked = 0;
    let resolved = 0;
    for (const t of threads) {
      if (t.resolved) {
        resolved += 1;
      } else {
        allActive += 1;
      }
      if (t.unreadCount > 0 && !t.resolved) unread += 1;
      if (t.isUnlinked) unlinked += 1;
    }
    return { all: allActive, unread, unlinked, resolved };
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (queueTab === 'all' && t.resolved) return false;
      if (queueTab === 'unread' && (t.unreadCount === 0 || t.resolved)) return false;
      if (queueTab === 'unlinked' && !t.isUnlinked) return false;
      if (queueTab === 'resolved' && !t.resolved) return false;
      if (sideFilter !== 'all' && t.side !== sideFilter) return false;
      if (voiceOnly && !t.hasVoiceReply) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.lastSnippet.toLowerCase().includes(q) ||
        t.inviteCode.toLowerCase().includes(q)
      );
    });
  }, [threads, queueTab, sideFilter, voiceOnly, search]);

  useEffect(() => {
    setPage(1);
  }, [queueTab, sideFilter, voiceOnly, search]);

  const effectiveReadOnly = Boolean(isReadOnly || wedding?.myAccess === 'view');

  const { workspaceWidth, isDesktopViewport } = useAdaptiveWorkspaceLayout('wedding-os-workspace', {
    isRightInspectorOpen: drawerOpen,
  });
  const useFloatingDrawerOverlay =
    isDesktopViewport && workspaceWidth > 0 && workspaceWidth < 1240;

  const threadPageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-chats-threads',
    viewMode: 'table',
    isFilterRailDocked: false,
    isRightInspectorOpen: drawerOpen && !useFloatingDrawerOverlay,
    hasKpiRow: false,
    tableRowHeight: 62,
    mobileCardHeight: 62,
    containerRef: threadListContainerRef,
  });

  const { pagedItems: pagedThreads, safePage } = useMemo(
    () => paginateSalonItems(filteredThreads, page, threadPageSize),
    [filteredThreads, page, threadPageSize]
  );

  // Keep a valid desktop selection without auto-opening mobile thread
  useEffect(() => {
    if (!selectedKey && filteredThreads.length > 0) {
      setSelectedKey(filteredThreads[0].key);
    } else if (selectedKey && !threads.some((t) => t.key === selectedKey)) {
      setSelectedKey(filteredThreads[0]?.key || null);
    }
  }, [selectedKey, filteredThreads, threads]);

  const activeThread: WeddingChatThread | null = useMemo(
    () => threads.find((t) => t.key === selectedKey) || null,
    [threads, selectedKey]
  );

  const messages = useMemo(
    () => getThreadMessages(activeThread),
    [activeThread, getThreadMessages]
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.key, messages.length]);

  const showNotice = (msg: string) => {
    setToast(msg);
  };

  const handleSelectThread = (thread: WeddingChatThread) => {
    setSelectedKey(thread.key);
    setMobileOpen(true);
    setMoreOpen(false);
    setReplyingTo(null);
    setReactionMenu(null);
    setMsgMenuState(null);
    setInChatSearchOpen(false);
    setInChatQuery('');
    setAssignWeddingId('');
    // Keep Family Drawer closed by default when switching chats
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setDrawerOpen(false);
    }
  };

  const handleToggleReaction = async (m: WeddingChatMessageItem, emoji: string) => {
    if (effectiveReadOnly) {
      showNotice('View-only access: reactions require edit permission');
      return;
    }
    if (!m.rawId || (m.direction !== 'inbound' && m.direction !== 'outbound')) return;
    const nextEmoji = m.plannerReaction === emoji ? '' : emoji;
    setReactionMenu(null);
    try {
      await reactToMessage(m.direction, m.rawId, nextEmoji);
    } catch (err: any) {
      showNotice(err?.message || 'Could not update reaction');
    }
  };

  const handleToggleHeaderPipoMode = async (nextMode: 'pipo' | 'human') => {
    if (effectiveReadOnly || !activeThread?.householdId || updatingPipoMode) return;
    if ((nextMode === 'human') === (activeThread.pipoChatMode === 'human')) return;
    setUpdatingPipoMode(true);
    try {
      await setHouseholdPipoMode(activeThread.householdId, nextMode);
      showNotice(
        nextMode === 'human'
          ? 'Switched to Human mode (Pipo paused until switched back)'
          : 'Switched to Pipo 24×7 mode'
      );
    } catch (err: any) {
      showNotice(err?.message || 'Could not update Pipo mode');
    } finally {
      setUpdatingPipoMode(false);
    }
  };

  const displayedMessages = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, inChatQuery]);

  const handleExportThread = () => {
    if (!activeThread) return;
    const rows = [
      ['Time', 'Direction', 'Sender', 'Message'],
      ...messages.map((m) => [
        m.createdAt,
        m.direction,
        m.authorName || activeThread.title,
        m.text.replace(/\r?\n/g, ' '),
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeThread.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_chat.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMoreOpen(false);
    showNotice('Chat transcript exported');
  };

  const handleContextualRsvp = async (mode: 'attending' | 'pending' | 'declined') => {
    if (!activeThread || !activeThread.householdId) return;
    setRsvpBusy(true);
    try {
      await applyRsvpStatus(activeThread, mode, activeThread.latestUnreviewedReplyId);
      showNotice(
        mode === 'attending'
          ? `Marked ${activeThread.title} as Confirmed`
          : mode === 'pending'
          ? `Marked ${activeThread.title} as Pending`
          : `Marked ${activeThread.title} as Declined`
      );
    } catch (err: any) {
      showNotice(err?.message || 'Could not apply RSVP');
    } finally {
      setRsvpBusy(false);
    }
  };

  const activeFilterCount = (sideFilter !== 'all' ? 1 : 0) + (voiceOnly ? 1 : 0);
  const waDirectUrl = activeThread
    ? `https://wa.me/${activeThread.phone.replace(/\D/g, '')}`
    : '';

  const venueTimezone = wedding?.venueTimezone || 'Asia/Kolkata';

  // Contextual RSVP bar shown ONLY when an unreviewed inbound reply arrived from a Pending family
  const showContextualRsvpStrip = Boolean(
    activeThread &&
      !activeThread.isUnlinked &&
      activeThread.rsvpStatus === 'pending' &&
      activeThread.hasUnreviewedInboundReply
  );

  // Switch Family Drawer to non-dimming floating overlay on 1024px–1240px workspaces so Column 2 never squishes
  useEffect(() => {
    if (!useFloatingDrawerOverlay || !drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [useFloatingDrawerOverlay, drawerOpen]);

  const familyDrawerBody = activeThread ? (
    <WeddingFamilyDrawer
      thread={activeThread}
      households={households || []}
      isReadOnly={effectiveReadOnly}
      updatingPipoMode={updatingPipoMode}
      onClose={() => setDrawerOpen(false)}
      onApplyRsvp={async (mode) => {
        if (effectiveReadOnly) return;
        await applyRsvpStatus(activeThread, mode, activeThread.latestUnreviewedReplyId);
      }}
      onSaveMeta={async (patch) => {
        if (effectiveReadOnly || !activeThread.householdId) return;
        await updateThreadMeta(activeThread.householdId, patch);
      }}
      onTogglePipoMode={
        activeThread.householdId
          ? async (mode) => {
              await handleToggleHeaderPipoMode(mode);
            }
          : undefined
      }
      onLinkOrCreate={async (payload) => {
        const createdOrLinked = await linkOrCreateHousehold(payload);
        if (createdOrLinked?._id) {
          setSelectedKey(`hh:${String(createdOrLinked._id)}`);
        }
      }}
      onNavigateWeddingSubTab={onNavigateWeddingSubTab}
      onToast={showNotice}
    />
  ) : null;

  return (
    <WeddingReadOnlyGuard
      isReadOnly={effectiveReadOnly}
      className="flex-1 min-w-0 min-h-0 flex h-full overflow-hidden bg-transparent relative"
    >
      <div
        id="wedding-os-workspace"
        data-wedding-chats-workspace="true"
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className="flex-1 min-w-0 min-h-0 flex h-full overflow-hidden bg-transparent relative"
      >
      <TahoeDelegatedTooltips />
      <SalonNoticeToast notice={toast ? { message: toast, tone: 'info' } : null} onDismiss={() => setToast(null)} />

      {/* ── COLUMN 1: CALM 2-ROW LEFT THREAD LIST (Salon OS Parity) ── */}
      <section
        className={`${
          compactDrawerMode
            ? mobileOpen
              ? 'hidden'
              : 'flex w-full'
            : `${mobileOpen ? 'hidden md:flex' : 'flex'} w-full md:w-[276px] xl:w-[308px]`
        } shrink-0 h-full flex-col border-r border-slate-200/80 dark:border-white/[0.08] bg-white/92 dark:bg-[#14151a] overflow-hidden`}
      >
        <div className="p-3 space-y-2 border-b border-slate-200/70 dark:border-white/[0.06] shrink-0">
          {/* Row 1: Monochrome Search Well + Filter Popover + Refresh */}
          <div className="flex items-center gap-1.5">
            <div className="salon-tahoe-search-well flex-1 h-8 rounded-xl px-2.5 flex items-center gap-1.5 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search wedding families"
                className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="tahoe-touch-target relative w-4 h-4 rounded-full bg-slate-900/10 dark:bg-white/15 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>

            <button
              ref={filterBtnRef}
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              data-tahoe-tooltip="Filter by side or voice notes"
              aria-label="Filter threads"
              className={`relative h-8 w-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center shrink-0 cursor-pointer ${
                activeFilterCount > 0 ? 'text-teal-700 dark:text-teal-300' : 'text-slate-600 dark:text-zinc-300'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-teal-700 text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void refresh()}
              data-tahoe-tooltip="Refresh chats"
              aria-label="Refresh chats"
              className="h-8 w-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Row 2: 4-Pill Pure Messaging Queue Control (matches Salon OS & WhatsApp) */}
          <SalonSegmentedControl<WeddingChatQueueTab>
            layoutId="wedding-chats-queue-segment"
            ariaLabel="Wedding chat queues"
            compact={false}
            equalWidth
            className="w-full [@media(pointer:coarse)]:!h-[40px]"
            buttonClassName="px-0.5 text-[10.5px] sm:text-[11px] whitespace-nowrap"
            value={queueTab}
            onChange={(val) => setQueueTab(val)}
            options={[
              { value: 'all', label: `All (${counts.all})` },
              { value: 'unread', label: counts.unread > 0 ? `Unread (${counts.unread})` : 'Unread' },
              { value: 'unlinked', label: counts.unlinked > 0 ? `Unlisted (${counts.unlinked})` : 'Unlisted' },
              { value: 'resolved', label: counts.resolved > 0 ? `Done (${counts.resolved})` : 'Done' },
            ]}
          />
        </div>

        {/* Ultra-Light Filter Popover: ONLY Family Side + Voice Notes Toggle */}
        <WeddingAnchoredPopover
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          anchorEl={filterBtnRef.current}
          preferredPlacement="bottom-end"
          width={248}
          ariaLabel="Filter wedding threads"
        >
          <div className="p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">Filter Chats</span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSideFilter('all');
                    setVoiceOnly(false);
                  }}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                Family Side
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: 'all', label: 'All' },
                  { value: 'bride', label: 'Bride' },
                  { value: 'groom', label: 'Groom' },
                  { value: 'both', label: 'Common' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSideFilter(opt.value)}
                    className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      sideFilter === opt.value
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#24262e]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={voiceOnly}
              onClick={() => setVoiceOnly((v) => !v)}
              className="w-full pt-2 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-zinc-100">
                <Mic className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Voice Notes Only</span>
              </span>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition-colors inline-flex items-center ${
                  voiceOnly
                    ? 'bg-teal-600 justify-end'
                    : 'bg-slate-300/90 dark:bg-white/15 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
              </span>
            </button>
          </div>
        </WeddingAnchoredPopover>

        {/* Thread List */}
        <div
          ref={threadListContainerRef}
          className={`flex-1 min-h-0 overflow-y-auto p-2 space-y-1 scrollbar-none ${
            filteredThreads.length > threadPageSize ? 'pb-2' : 'pb-24 lg:pb-2'
          }`}
        >
          {pagedThreads.length === 0 ? (
            <div className="p-6 text-center space-y-1.5">
              <MessageSquare className="w-7 h-7 text-slate-300 dark:text-zinc-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                No matching wedding threads
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Try clearing search or switching queues.
              </p>
            </div>
          ) : (
            pagedThreads.map((t) => {
              const selected = activeThread?.key === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleSelectThread(t)}
                  className={`w-full text-left px-2.5 py-2.5 rounded-2xl transition flex items-start gap-2.5 cursor-pointer ${
                    selected
                      ? 'bg-teal-500/12 dark:bg-teal-500/18 ring-1 ring-teal-500/25'
                      : 'hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${
                      t.isUnlinked
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        : 'bg-teal-600/12 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    {t.isUnlinked ? 'UN' : getInitials(t.title)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                        {t.title}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums shrink-0">
                        {formatChatClock(t.lastActivityAt, venueTimezone)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 mt-0.5">
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate inline-flex items-center gap-1 min-w-0">
                        {t.hasVoiceReply && <Mic className="w-3 h-3 text-teal-600 shrink-0" />}
                        <span className="truncate">{t.lastSnippet}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {!t.isUnlinked && t.pipoChatMode === 'human' && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[9.5px] font-semibold">
                            Human
                          </span>
                        )}
                        {t.needsWeddingTag && (
                          <span className="px-1.5 py-0.5 rounded-md bg-teal-500/15 text-teal-800 dark:text-teal-300 text-[9.5px] font-semibold">
                            Tag
                          </span>
                        )}
                        {t.isUnlinked ? (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[9.5px] font-semibold">
                            Unlisted
                          </span>
                        ) : t.unreadCount > 0 ? (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#008069] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                            {t.unreadCount}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Subtle Footer Pagination */}
        {filteredThreads.length > threadPageSize && (
          <div className="px-3 pt-1.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-1.5 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between shrink-0 bg-white/95 dark:bg-[#14151a]">
            <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
              {wedding?.title || 'Wedding Inbox'}
            </span>
            <SalonListPagination
              totalItems={filteredThreads.length}
              currentPage={safePage}
              pageSize={threadPageSize}
              onPageChange={setPage}
              compact
            />
          </div>
        )}
      </section>

      {/* ── COLUMN 2: CONVERSATION CANVAS (Authentic WhatsApp Wallpaper + Floating 56px Header) ── */}
      <section
        className={`${
          compactDrawerMode
            ? mobileOpen
              ? 'flex'
              : 'hidden'
            : mobileOpen
            ? 'flex'
            : 'hidden md:flex'
        } @container flex-1 min-w-0 h-full flex-col relative overflow-hidden ${
          isDarkMode ? styles.chatCanvasSalonDark : styles.chatCanvasSalonLight
        }`}
      >
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-teal-600 dark:text-teal-400">
              <MessageSquare className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Select a family conversation
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-xs">
              View synced WhatsApp invites, reply within the 24-hour window, or send approved wedding templates.
            </p>
          </div>
        ) : (
          <>
            {/* Floating 56px Specular Header */}
            <header className="h-[56px] shrink-0 px-3 sm:px-4 bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 z-10">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Back to chat list"
                  className={`${compactDrawerMode ? 'inline-flex' : 'md:hidden inline-flex'} w-8 h-8 rounded-full hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-slate-700 dark:text-zinc-200 items-center justify-center shrink-0 cursor-pointer`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="min-w-[120px] flex-1 flex items-center gap-2.5 text-left cursor-pointer group focus:outline-none"
                >
                  <div className="w-9 h-9 rounded-full bg-teal-600/12 text-teal-800 dark:text-teal-200 flex items-center justify-center text-xs font-semibold shrink-0">
                    {activeThread.isUnlinked ? 'UN' : getInitials(activeThread.title)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate group-hover:underline">
                        {activeThread.title}
                      </h2>
                      {activeThread.needsWeddingTag && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                          Needs Wedding Tag
                        </span>
                      )}
                      {activeThread.resolved && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                          Resolved
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
                      {activeThread.phone}
                      {!activeThread.isUnlinked
                        ? ` · ${activeThread.memberCount} member${activeThread.memberCount === 1 ? '' : 's'} · ${
                            activeThread.rsvpStatus === 'confirmed' || activeThread.rsvpStatus === 'partial'
                              ? 'Confirmed'
                              : activeThread.rsvpStatus === 'declined'
                              ? 'Declined'
                              : 'Pending'
                          }${activeThread.inviteCode ? ` · ${activeThread.inviteCode}` : ''}`
                        : ' · Unlisted number — tap to link or add'}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen((v) => !v);
                    if (inChatSearchOpen) setInChatQuery('');
                  }}
                  data-tahoe-tooltip="Search in conversation"
                  aria-label="Search in conversation"
                  className={`w-8 h-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center cursor-pointer ${
                    inChatSearchOpen
                      ? 'ring-1 ring-teal-600/40 text-teal-700 dark:text-teal-300'
                      : 'text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                {activeThread.phone && (
                  <a
                    href={`tel:${activeThread.phone}`}
                    data-tahoe-tooltip="Call family"
                    aria-label="Call family"
                    className="hidden @[420px]:inline-flex w-8 h-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 items-center justify-center"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}

                {(activeThread.householdId || activeThread.isUnlinked) && (
                  <button
                    type="button"
                    disabled={effectiveReadOnly}
                    data-wedding-mutating="true"
                    onClick={() => {
                      if (effectiveReadOnly) return;
                      if (activeThread.isUnlinked) {
                        const action = activeThread.resolved ? 'reopen' : 'resolve';
                        void actOnUnlinkedThread(activeThread.phone, action).then(() =>
                          showNotice(
                            action === 'reopen'
                              ? 'Unlisted thread reopened'
                              : 'Unlisted thread marked resolved'
                          )
                        );
                        return;
                      }
                      void updateThreadMeta(activeThread.householdId!, {
                        resolved: !activeThread.resolved,
                      }).then(() =>
                        showNotice(activeThread.resolved ? 'Thread reopened' : 'Thread marked resolved')
                      );
                    }}
                    data-tahoe-tooltip={activeThread.resolved ? 'Reopen thread' : 'Mark resolved'}
                    aria-label={activeThread.resolved ? 'Reopen thread' : 'Mark resolved'}
                    className={`hidden @[480px]:inline-flex h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold items-center gap-1 cursor-pointer disabled:opacity-45 ${
                      activeThread.resolved
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden @[620px]:inline">
                      {activeThread.resolved ? 'Reopen' : 'Resolve'}
                    </span>
                  </button>
                )}

                {!activeThread.isUnlinked && activeThread.householdId && (
                  <div
                    role="group"
                    aria-label="Reply handling mode"
                    data-tahoe-tooltip={
                      activeThread.pipoChatMode === 'human'
                        ? 'Human mode active — Pipo is paused until switched back manually'
                        : 'Pipo 24×7 AI auto-replies are active'
                    }
                    className={`inline-flex items-center p-0.5 rounded-full border shrink-0 ${
                      isDarkMode
                        ? 'bg-[#17181b]/95 border-white/10'
                        : 'bg-white/85 border-slate-200/80 shadow-2xs'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={updatingPipoMode || effectiveReadOnly}
                      data-wedding-mutating="true"
                      onClick={() => void handleToggleHeaderPipoMode('pipo')}
                      aria-pressed={activeThread.pipoChatMode !== 'human'}
                      aria-label="Switch to Pipo 24x7 AI mode"
                      className={`relative px-1.5 @[560px]:px-2.5 py-1 rounded-full text-[10.5px] @[560px]:text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-y-1.5 after:inset-x-0 sm:after:hidden ${
                        activeThread.pipoChatMode !== 'human'
                          ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950 shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <Bot className="w-3 h-3 shrink-0" />
                      <span className="hidden @[560px]:inline">Pipo 24×7</span>
                      <span className="@[560px]:hidden">AI</span>
                    </button>
                    <button
                      type="button"
                      disabled={updatingPipoMode || effectiveReadOnly}
                      data-wedding-mutating="true"
                      onClick={() => void handleToggleHeaderPipoMode('human')}
                      aria-pressed={activeThread.pipoChatMode === 'human'}
                      aria-label="Switch to Human mode"
                      className={`relative px-1.5 @[560px]:px-2.5 py-1 rounded-full text-[10.5px] @[560px]:text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-y-1.5 after:inset-x-0 sm:after:hidden ${
                        activeThread.pipoChatMode === 'human'
                          ? 'bg-amber-500/20 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200 border border-amber-400/40'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <User className="w-3 h-3 shrink-0" />
                      <span className="hidden @[420px]:inline">Human</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setDrawerOpen((v) => !v)}
                  data-tahoe-tooltip={drawerOpen ? 'Hide family details' : 'Family details & RSVP'}
                  aria-label="Toggle family details"
                  aria-pressed={drawerOpen}
                  className={`w-8 h-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center cursor-pointer ${
                    drawerOpen
                      ? 'ring-1 ring-teal-600/40 text-teal-700 dark:text-teal-300'
                      : 'text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  <Info className="w-3.5 h-3.5" />
                </button>

                <button
                  ref={moreBtnRef}
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-label="More chat options"
                  className="w-8 h-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>

                <WeddingAnchoredPopover
                  open={moreOpen}
                  onClose={() => setMoreOpen(false)}
                  anchorEl={moreBtnRef.current}
                  preferredPlacement="bottom-end"
                  width={215}
                  ariaLabel="Chat actions"
                >
                  <div className="p-1.5 space-y-0.5">
                    {activeThread.phone && (
                      <a
                        href={`tel:${activeThread.phone}`}
                        onClick={() => setMoreOpen(false)}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 @[420px]:hidden"
                      >
                        <span>Call Family</span>
                        <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      </a>
                    )}
                    {(activeThread.householdId || activeThread.isUnlinked) && (
                      <button
                        type="button"
                        disabled={effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => {
                          setMoreOpen(false);
                          if (effectiveReadOnly) return;
                          if (activeThread.isUnlinked) {
                            const action = activeThread.resolved ? 'reopen' : 'resolve';
                            void actOnUnlinkedThread(activeThread.phone, action).then(() =>
                              showNotice(
                                action === 'reopen'
                                  ? 'Unlisted thread reopened'
                                  : 'Unlisted thread marked resolved'
                              )
                            );
                            return;
                          }
                          void updateThreadMeta(activeThread.householdId!, {
                            resolved: !activeThread.resolved,
                          }).then(() =>
                            showNotice(activeThread.resolved ? 'Thread reopened' : 'Thread marked resolved')
                          );
                        }}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 @[480px]:hidden"
                      >
                        <span>{activeThread.resolved ? 'Reopen Thread' : 'Mark Resolved'}</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        setDrawerOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>Family &amp; Contact Info</span>
                      <Info className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    </button>
                    {(activeThread.householdId || activeThread.isUnlinked) && activeThread.unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          if (activeThread.isUnlinked) {
                            void actOnUnlinkedThread(activeThread.phone, 'mark_read').then(() =>
                              showNotice('Marked unlisted replies as read')
                            );
                            return;
                          }
                          void markThreadRead(activeThread.householdId!).then(() =>
                            showNotice('Marked replies as read')
                          );
                        }}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span>Mark Replies Read</span>
                        <CheckCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleExportThread}
                      className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>Export Transcript CSV</span>
                      <Download className="w-3.5 h-3.5 opacity-60" />
                    </button>
                  </div>
                </WeddingAnchoredPopover>
              </div>
            </header>

            {activeThread.needsWeddingTag && (availableWeddings || []).length >= 1 && (
              <div className="relative z-10 shrink-0 px-3 sm:px-4 py-2 bg-amber-50/95 dark:bg-amber-950/40 border-b border-amber-300/70 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-amber-950 dark:text-amber-100">
                  Shared sender matched multiple weddings — assign this conversation to a wedding:
                </span>
                <div className="flex items-center gap-1.5 min-w-0">
                  <SalonSelect
                    aria-label="Assign target wedding"
                    value={assignWeddingId}
                    onChange={(e) => setAssignWeddingId(e.target.value)}
                    disabled={effectiveReadOnly}
                    className="h-8 rounded-lg bg-white dark:bg-[#17181b] border border-amber-300/80 dark:border-white/15 px-2 text-base md:text-xs min-w-[160px]"
                  >
                    <option value="">Choose wedding</option>
                    {availableWeddings.map((w: any) => (
                      <option key={String(w._id)} value={String(w._id)}>
                        {w.title}
                      </option>
                    ))}
                  </SalonSelect>
                  <button
                    type="button"
                    data-wedding-mutating="true"
                    disabled={effectiveReadOnly || assignBusy || !assignWeddingId || !activeThread.phone}
                    onClick={async () => {
                      if (effectiveReadOnly || !assignWeddingId || !activeThread.phone) return;
                      setAssignBusy(true);
                      try {
                        await assignThreadToWedding(activeThread.phone, assignWeddingId);
                        setAssignWeddingId('');
                        showNotice('Thread assigned to selected wedding');
                      } catch (err: any) {
                        showNotice(err?.message || 'Unable to assign wedding');
                      } finally {
                        setAssignBusy(false);
                      }
                    }}
                    className="h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {assignBusy ? 'Assigning' : 'Assign'}
                  </button>
                </div>
              </div>
            )}

            {inChatSearchOpen && (
              <div className="relative z-10 shrink-0 px-3 sm:px-5 py-2 bg-white/92 dark:bg-[#14151a]/92 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center gap-2">
                <div className="salon-tahoe-search-well flex-1 h-8 rounded-xl px-2.5 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={inChatQuery}
                    onChange={(e) => setInChatQuery(e.target.value)}
                    placeholder="Find messages in this chat"
                    className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                  {inChatQuery && (
                    <span className="text-[10.5px] font-semibold text-slate-500 tabular-nums">
                      {displayedMessages.length} found
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen(false);
                    setInChatQuery('');
                  }}
                  aria-label="Close search"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Message Feed */}
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 space-y-2.5 scrollbar-none">
              <div className="flex justify-center">
                <span className="px-3 py-1 rounded-full bg-white/85 dark:bg-[#17181b]/90 border border-slate-200/75 dark:border-white/[0.08] text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 shadow-2xs">
                  {wedding?.title || 'Wedding Celebration'} · Guest Thread
                </span>
              </div>

              {displayedMessages.length === 0 ? (
                <div className="pt-8 text-center">
                  <span className="inline-block px-3.5 py-2 rounded-2xl bg-white/85 dark:bg-[#17181b]/90 border border-slate-200/75 dark:border-white/[0.08] text-xs text-slate-500 dark:text-zinc-400">
                    {inChatQuery.trim()
                      ? 'No messages match that search.'
                      : `No messages exchanged with ${activeThread.title} yet.`}
                  </span>
                </div>
              ) : (
                displayedMessages.map((m, idx) => {
                  const prevDay = idx > 0 ? formatChatDayChip(displayedMessages[idx - 1].createdAt, venueTimezone) : '';
                  const currDay = formatChatDayChip(m.createdAt, venueTimezone);
                  const showDay = currDay !== prevDay;
                  const reactionOpenHere = reactionMenu?.message.id === m.id;

                  return (
                    <React.Fragment key={m.id}>
                      {showDay && (
                        <div className="flex justify-center pt-1">
                          <span className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-black/40 text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                            {currDay}
                          </span>
                        </div>
                      )}

                      {m.direction === 'internal' ? (
                        <div className="flex justify-center">
                          <div className="max-w-md w-full rounded-2xl bg-amber-50/95 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-500/30 px-3.5 py-2 text-xs text-amber-950 dark:text-amber-100 shadow-2xs">
                            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-amber-800 dark:text-amber-300 mb-0.5">
                              <span className="inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                Private Note · {m.authorName || 'Planner'}
                              </span>
                              <span className="tabular-nums">{formatChatClock(m.createdAt, venueTimezone)}</span>
                            </div>
                            <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                          </div>
                        </div>
                      ) : m.direction === 'inbound' ? (
                        <div className={`group flex items-center justify-start gap-1.5 ${m.plannerReaction ? 'mb-2.5' : ''}`}>
                          <div className="relative max-w-[82%] sm:max-w-[70%] rounded-2xl rounded-tl-md bg-white dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] px-3.5 py-2 shadow-2xs space-y-1.5">
                            {/* WhatsApp-style top-right hover/touch chevron menu */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionMenu(null);
                                setMsgMenuState({ message: m, anchorEl: e.currentTarget });
                              }}
                              aria-label="Message actions"
                              className="tahoe-touch-target opacity-0 [@media(pointer:coarse)]:opacity-90 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 dark:bg-[#17181b] text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>

                            {m.replyType === 'audio' ? (
                              <div className="space-y-1.5 pr-4">
                                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                                  <span className="w-7 h-7 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                                    <Mic className="w-3.5 h-3.5" />
                                  </span>
                                  <span>Voice Note (Zero-Download Protected)</span>
                                </div>
                                {m.whatsappOpenLink && (
                                  <a
                                    href={m.whatsappOpenLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tahoe-touch-target relative inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-[#008069] hover:bg-[#006b57] text-white text-[11px] font-semibold transition"
                                  >
                                    <span>Listen in WhatsApp</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1.5 pr-4">
                                <p className="text-[12.5px] text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed">
                                  {m.text}
                                </p>
                                {m.ocrSummary?.status === 'auto_applied' && (
                                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-emerald-500/12 border border-emerald-500/25 px-2 py-1 text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-200 leading-snug">
                                    {m.ocrSummary.classification === 'id_doc' ? (
                                      <ShieldCheck className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <Sparkles className="w-3 h-3 shrink-0" />
                                    )}
                                    <span>
                                      {m.ocrSummary.classification === 'id_doc' ? 'Masked ID Saved' : 'Auto-Filled'}
                                      {m.ocrSummary.summaryText ? ` · ${m.ocrSummary.summaryText}` : ''}
                                    </span>
                                  </div>
                                )}
                                {m.ocrSummary?.status === 'needs_review' && (
                                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-amber-500/12 border border-amber-500/30 px-2 py-1 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200 leading-snug">
                                    <FileText className="w-3 h-3 shrink-0" />
                                    <span>
                                      Needs Review
                                      {m.ocrSummary.summaryText ? ` · ${m.ocrSummary.summaryText}` : ''}
                                      {' — Review in Households / Pickups'}
                                    </span>
                                  </div>
                                )}
                                {m.ocrSummary?.status === 'failed' && (
                                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-rose-500/12 border border-rose-500/25 px-2 py-1 text-[10.5px] font-semibold text-rose-800 dark:text-rose-200 leading-snug">
                                    <FileText className="w-3 h-3 shrink-0" />
                                    <span>Scan Failed — Enter Manually</span>
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="flex items-center justify-end gap-1.5 text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums">
                              <span>{formatChatClock(m.createdAt, venueTimezone)}</span>
                            </div>

                            {m.plannerReaction && (
                              <button
                                type="button"
                                onClick={() => void handleToggleReaction(m, m.plannerReaction!)}
                                title="Click to remove reaction"
                                className="tahoe-touch-target absolute -bottom-3 left-2.5 h-5 px-1.5 rounded-full bg-white dark:bg-[#17181b] border border-slate-200/90 dark:border-white/15 shadow-xs text-[11px] leading-none inline-flex items-center justify-center cursor-pointer"
                              >
                                {m.plannerReaction}
                              </button>
                            )}
                          </div>

                          {/* Floating WhatsApp Quick-React Button beside bubble */}
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              disabled={effectiveReadOnly}
                              data-wedding-mutating="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMsgMenuState(null);
                                const anchor = e.currentTarget;
                                setReactionMenu((prev) =>
                                  prev?.message.id === m.id ? null : { message: m, anchorEl: anchor }
                                );
                              }}
                              aria-label="React to message"
                              className={`tahoe-touch-target relative w-7 h-7 rounded-full bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center shadow-2xs cursor-pointer transition-opacity disabled:opacity-40 ${
                                reactionMenu?.message.id === m.id
                                  ? 'opacity-100'
                                  : 'opacity-0 [@media(pointer:coarse)]:opacity-85 group-hover:opacity-100 focus:opacity-100'
                              }`}
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={`group flex items-center justify-end gap-1.5 ${m.plannerReaction ? 'mb-2.5' : ''}`}>
                          {/* Floating WhatsApp Quick-React Button left of outbound bubble */}
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              disabled={effectiveReadOnly}
                              data-wedding-mutating="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMsgMenuState(null);
                                const anchor = e.currentTarget;
                                setReactionMenu((prev) =>
                                  prev?.message.id === m.id ? null : { message: m, anchorEl: anchor }
                                );
                              }}
                              aria-label="React to message"
                              className={`tahoe-touch-target relative w-7 h-7 rounded-full bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center shadow-2xs cursor-pointer transition-opacity disabled:opacity-40 ${
                                reactionMenu?.message.id === m.id
                                  ? 'opacity-100'
                                  : 'opacity-0 [@media(pointer:coarse)]:opacity-85 group-hover:opacity-100 focus:opacity-100'
                              }`}
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="relative max-w-[82%] sm:max-w-[70%] rounded-2xl rounded-tr-md bg-[#dcf8c6] dark:bg-[#0d4d42] border border-emerald-600/15 dark:border-teal-400/20 px-3.5 py-2 shadow-2xs space-y-1">
                            {/* WhatsApp-style top-right hover/touch chevron menu */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionMenu(null);
                                setMsgMenuState({ message: m, anchorEl: e.currentTarget });
                              }}
                              aria-label="Message actions"
                              className="tahoe-touch-target opacity-0 [@media(pointer:coarse)]:opacity-90 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute top-1 right-1 w-6 h-6 rounded-full bg-[#dcf8c6]/95 dark:bg-[#0d4d42]/95 text-slate-600 dark:text-teal-100 hover:text-slate-950 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>

                            {m.quotedText && (
                              <div className="rounded-lg bg-black/[0.06] dark:bg-black/25 border-l-2 border-teal-700 dark:border-teal-300 px-2 py-1 text-[11px] space-y-0.5">
                                <p className="font-semibold text-teal-900 dark:text-teal-200 truncate">
                                  {m.quotedSender || 'Quoted message'}
                                </p>
                                <p className="text-slate-700 dark:text-zinc-200 line-clamp-2">{m.quotedText}</p>
                              </div>
                            )}
                            {m.templateName && (
                              <p className="text-[10px] font-semibold text-teal-900/70 dark:text-teal-200/80 pr-4">
                                Template · {m.templateName}
                              </p>
                            )}
                            <p className="text-[12.5px] text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed pr-4">
                              {m.text}
                            </p>
                            <div className="flex items-center justify-end gap-1 text-[10px] text-slate-600/80 dark:text-teal-100/75 tabular-nums">
                              {m.isScheduled && <span>Scheduled ·</span>}
                              <span>{formatChatClock(m.scheduledFor || m.createdAt, venueTimezone)}</span>
                              {m.deliveryStatus === 'read' || m.deliveryStatus === 'delivered' ? (
                                <CheckCheck
                                  className={`w-3.5 h-3.5 ${
                                    m.deliveryStatus === 'read' ? 'text-sky-600 dark:text-sky-300' : ''
                                  }`}
                                />
                              ) : (
                                <Check className="w-3 h-3" />
                              )}
                            </div>

                            {m.plannerReaction && (
                              <button
                                type="button"
                                disabled={effectiveReadOnly}
                                data-wedding-mutating="true"
                                onClick={() => void handleToggleReaction(m, m.plannerReaction!)}
                                title="Click to remove reaction"
                                className="absolute -bottom-3 right-2.5 h-5 px-1.5 rounded-full bg-white dark:bg-[#17181b] border border-slate-200/90 dark:border-white/15 shadow-xs text-[11px] leading-none inline-flex items-center justify-center cursor-pointer"
                              >
                                {m.plannerReaction}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })
              )}

              {/* Viewport-clamped Message Reaction Popover (safe on 360px + Escape/outside-click dismiss) */}
              <WeddingAnchoredPopover
                open={Boolean(reactionMenu)}
                onClose={() => setReactionMenu(null)}
                anchorEl={reactionMenu?.anchorEl || null}
                preferredPlacement="top-start"
                width={232}
                ariaLabel="Choose message reaction"
              >
                {reactionMenu && (
                  <div className="flex items-center justify-between gap-0.5 px-2 py-1.5">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        disabled={effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => void handleToggleReaction(reactionMenu.message, emoji)}
                        className={`tahoe-touch-target relative w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-[#1c1c22] text-sm inline-flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                          reactionMenu.message.plannerReaction === emoji ? 'bg-teal-500/15' : ''
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </WeddingAnchoredPopover>

              {/* Message Action Menu Popover (Reply, Copy, Update RSVP) */}
              <WeddingAnchoredPopover
                open={Boolean(msgMenuState)}
                onClose={() => setMsgMenuState(null)}
                anchorEl={msgMenuState?.anchorEl || null}
                preferredPlacement="bottom-end"
                width={190}
                ariaLabel="Message options"
              >
                {msgMenuState && (
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(msgMenuState.message);
                        setMsgMenuState(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center gap-2 cursor-pointer"
                    >
                      <CornerUpLeft className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextSafe(msgMenuState.message.text);
                        setMsgMenuState(null);
                        showNotice('Message copied');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center gap-2 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 opacity-70" />
                      <span>Copy message</span>
                    </button>
                    {msgMenuState.message.direction === 'inbound' && !activeThread.isUnlinked && (
                      <button
                        type="button"
                        onClick={() => {
                          setMsgMenuState(null);
                          setDrawerOpen(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Update RSVP</span>
                      </button>
                    )}
                  </div>
                )}
              </WeddingAnchoredPopover>

              {/* Contextual Inline RSVP Strip: ONLY shown for unreviewed replies from Pending families */}
              {showContextualRsvpStrip && (
                <div className="pt-1 flex justify-center">
                  <div className="max-w-lg w-full rounded-2xl bg-white/95 dark:bg-[#17181b]/95 border border-teal-500/30 px-3.5 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                      Update {activeThread.title}&apos;s RSVP from this reply?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={rsvpBusy}
                        onClick={() => void handleContextualRsvp('attending')}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Confirmed
                      </button>
                      <button
                        type="button"
                        disabled={rsvpBusy}
                        onClick={() => void handleContextualRsvp('pending')}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Pending
                      </button>
                      <button
                        type="button"
                        disabled={rsvpBusy}
                        onClick={() => void handleContextualRsvp('declined')}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-800 dark:text-rose-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Declined
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div ref={feedEndRef} />
            </div>

            {/* Bottom Composer Bar (with strict 24h closed-window gate) */}
            <div className="relative z-10 shrink-0">
              <WeddingComposerQuickBar
                thread={activeThread}
                weddingTitle={wedding?.title || 'Wedding Celebration'}
                ceremonies={ceremonies || []}
                venueTimezone={venueTimezone}
                templates={templates || []}
                sending={sending}
                isReadOnly={effectiveReadOnly}
                replyingTo={replyingTo}
                onClearReply={() => setReplyingTo(null)}
                onSend={async (payload) => {
                  setSending(true);
                  try {
                    await sendMessage({ thread: activeThread, ...payload });
                    showNotice(
                      payload.isInternalNote
                        ? 'Private note saved'
                        : payload.scheduledFor
                        ? 'Message scheduled'
                        : 'Message sent'
                    );
                  } catch (err: any) {
                    showNotice(err?.message || 'Could not send message');
                  } finally {
                    setSending(false);
                  }
                }}
              />
            </div>
          </>
        )}
      </section>

      {/* ── COLUMN 3: CLOSED-BY-DEFAULT FAMILY DRAWER (Adaptive 3-Pane / Floating Overlay Parity) ── */}
      <SalonSplitInspector
        isOpen={drawerOpen && Boolean(activeThread) && !useFloatingDrawerOverlay && !compactDrawerMode}
        panelKey={activeThread ? `chat-family-${activeThread.key}` : 'closed'}
        onClose={() => setDrawerOpen(false)}
        size="compact"
        workspaceId="wedding-os-workspace"
        ariaLabel="Family chat details and RSVP drawer"
      >
        {familyDrawerBody}
      </SalonSplitInspector>

      {(useFloatingDrawerOverlay || compactDrawerMode) && (
        <MotionConfig reducedMotion="user">
          <AnimatePresence>
            {drawerOpen && Boolean(activeThread) && (
              <motion.aside
                key="wedding-chats-floating-family-drawer"
                aria-label="Family chat details and RSVP drawer"
                initial={{ opacity: 0, x: 20, scale: 0.99 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 16, scale: 0.99 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={`${compactDrawerMode ? 'flex' : 'hidden lg:flex'} flex-col justify-start absolute top-3 bottom-3 right-3 pointer-events-none min-h-0 z-[45] ${compactDrawerMode ? 'left-3 w-auto' : 'w-[336px] max-w-[calc(100%-1.5rem)]'}`}
              >
                <div className="pointer-events-auto w-full h-fit max-h-full min-h-0 flex flex-col rounded-2xl overflow-hidden salon-tahoe-drawer-glass-floating">
                  {familyDrawerBody}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </MotionConfig>
      )}
      </div>
    </WeddingReadOnlyGuard>
  );
}

export default WeddingChatsView;
