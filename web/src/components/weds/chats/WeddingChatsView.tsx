'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  AlertCircle,
  ArrowLeft,
  Bot,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  CornerUpLeft,
  Download,
  EyeOff,
  FileText,
  Filter,
  Forward,
  Info,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  MoreVertical,
  Phone,
  Pin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Slash,
  Smile,
  Sparkles,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import { WeddingReadOnlyGuard } from '../planner/WeddingFormControls';
import styles from '@/components/chats/ChatsView.module.css';
import weddingCanvasStyles from './WeddingChatsCanvas.module.css';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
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
import { WeddingForwardMessageModal } from './WeddingForwardMessageModal';
import { WeddingSnippetsModal } from './WeddingSnippetsModal';
import { getWeddingStatusClass } from '../planner/WeddingStatusTheme';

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
  initialSearchQuery?: string;
  consumeEscapeRef?: React.MutableRefObject<(() => boolean) | null>;
}

const QUICK_REACTIONS = ['👍', '❤️', '🙏', '😂', '😮', '🎉'];
const WEDDING_SWIPE_THRESHOLD = 52;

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

function sanitizeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const trimmedStart = s.replace(/^\s+/, '');
  const escaped = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${s}` : s;
  return `"${escaped.replace(/"/g, '""')}"`;
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="bg-amber-300/75 dark:bg-amber-500/45 text-inherit rounded px-0.5">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

/**
 * Isolated Wedding OS WhatsApp Chat UI (modeled on Salon OS's calm 3-pane Liquid Glass ergonomics):
 * - Zero edits to Salon OS `web/src/components/chats/**`
 * - 2-row Left Sidebar (Search + Expanded Filter Popover | 4-pill `All | Unread | Unlisted | Done`)
 * - Floating specular `56px` / `52px` header, strict 24h window gate, closed-by-default Family Drawer
 * - Native touch swipe-to-reply, 420ms long-press react, smart auto-scroll, and optimistic send/retry
 */
export function WeddingChatsView({
  isDarkMode,
  isReadOnly = false,
  controlledWeddingSlug,
  onNavigateWeddingSubTab,
  onMobileThreadOpenChange,
  compactDrawerMode = false,
  initialSearchQuery,
  consumeEscapeRef,
}: WeddingChatsViewProps) {
  const {
    wedding,
    households,
    ceremonies,
    availableWeddings,
    templates,
    snippets,
    loading,
    threads,
    getThreadMessages,
    sendMessage,
    retryMessage,
    reactToMessage,
    pinThread,
    snoozeThread,
    markThreadRead,
    markThreadUnread,
    updateThreadMeta,
    requestAiDraft,
    cancelScheduledMessage,
    forwardMessage,
    removeChatItem,
    createSnippet,
    deleteSnippet,
    setHouseholdPipoMode,
    applyRsvpStatus,
    linkOrCreateHousehold,
    actOnUnlinkedThread,
    assignThreadToWedding,
    refresh,
  } = useWeddingChats(controlledWeddingSlug);

  const [queueTab, setQueueTab] = useState<WeddingChatQueueTab>('all');
  const [search, setSearch] = useState(initialSearchQuery || '');
  const [sideFilter, setSideFilter] = useState('all');
  const [rsvpFilter, setRsvpFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [deskFilter, setDeskFilter] = useState('all');
  const [needsRoomOnly, setNeedsRoomOnly] = useState(false);
  const [needsPickupOnly, setNeedsPickupOnly] = useState(false);
  const [window24hOnly, setWindow24hOnly] = useState(false);
  const [voiceOnly, setVoiceOnly] = useState(false);
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false); // Closed by default (Salon OS pattern)
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [rsvpPopoverOpen, setRsvpPopoverOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [rowMenu, setRowMenu] = useState<{ thread: WeddingChatThread; anchorEl: HTMLElement | null } | null>(null);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [searchActiveIdx, setSearchActiveIdx] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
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
  const [headerHeight, setHeaderHeight] = useState(compactDrawerMode ? 52 : 56);
  const [composerHeight, setComposerHeight] = useState(compactDrawerMode ? 96 : 104);
  const [listScrollMask, setListScrollMask] = useState({ top: false, bottom: false });
  const [feedScrollMask, setFeedScrollMask] = useState({ top: false, bottom: false });
  const [showJumpBottom, setShowJumpBottom] = useState(false);
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);
  const [draftByThread, setDraftByThread] = useState<Record<string, string>>({});
  const [forwardModalText, setForwardModalText] = useState<string | null>(null);
  const [snippetsModalOpen, setSnippetsModalOpen] = useState(false);
  const [scheduledModalOpen, setScheduledModalOpen] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    downloadUrl?: string;
    title?: string;
  } | null>(null);

  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const rsvpBtnRef = useRef<HTMLButtonElement | null>(null);
  const headerStackRef = useRef<HTMLDivElement | null>(null);
  const composerWrapperRef = useRef<HTMLDivElement | null>(null);
  const composerEscapeRef = useRef<(() => boolean) | null>(null);
  const focusComposerRef = useRef<(() => void) | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevMsgCountRef = useRef<number>(0);
  const prevThreadKeyRef = useRef<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchLongPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!compactDrawerMode || !initialSearchQuery) return;
    setSearch(initialSearchQuery);
  }, [compactDrawerMode, initialSearchQuery]);

  useEffect(() => {
    if (compactDrawerMode) return;
    onMobileThreadOpenChange?.(mobileOpen);
    return () => {
      onMobileThreadOpenChange?.(false);
    };
  }, [compactDrawerMode, mobileOpen, onMobileThreadOpenChange]);

  const counts = useMemo(() => {
    let allCount = threads.length;
    let unread = 0;
    let pending = 0;
    for (const t of threads) {
      if (t.unreadCount > 0) unread += 1;
      if (!t.isUnlinked && (t.rsvpStatus === 'pending' || t.rsvpStatus === 'maybe')) {
        pending += 1;
      }
    }
    return { all: allCount, unread, pending };
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (queueTab === 'unread' && t.unreadCount === 0) return false;
      if (queueTab === 'pending' && (t.isUnlinked || (t.rsvpStatus !== 'pending' && t.rsvpStatus !== 'maybe'))) {
        return false;
      }
      if (sideFilter !== 'all' && t.side !== sideFilter) return false;
      if (rsvpFilter !== 'all') {
        if (rsvpFilter === 'confirmed') {
          if (t.rsvpStatus !== 'confirmed' && t.rsvpStatus !== 'partial') return false;
        } else if (rsvpFilter === 'pending') {
          if (t.rsvpStatus !== 'pending' && t.rsvpStatus !== 'maybe') return false;
        } else if (t.rsvpStatus !== rsvpFilter) {
          return false;
        }
      }
      if (modeFilter !== 'all' && t.pipoChatMode !== modeFilter) return false;
      if (deskFilter !== 'all' && (t.deskTag || '') !== deskFilter) return false;
      if (needsRoomOnly && !t.needsRoom) return false;
      if (needsPickupOnly && !t.needsPickup) return false;
      if (window24hOnly && !t.is24hOpen) return false;
      if (voiceOnly && !t.hasVoiceReply) return false;
      if (unlinkedOnly && !t.isUnlinked) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.lastSnippet.toLowerCase().includes(q) ||
        t.inviteCode.toLowerCase().includes(q)
      );
    });
  }, [
    threads,
    queueTab,
    sideFilter,
    rsvpFilter,
    modeFilter,
    deskFilter,
    needsRoomOnly,
    needsPickupOnly,
    window24hOnly,
    voiceOnly,
    unlinkedOnly,
    search,
  ]);

  // Load saved per-thread drafts when wedding changes so sidebar shows "Draft:" preview
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefix = `tharo_wed_chat_draft_${wedding?._id || 'default'}_`;
    const next: Record<string, string> = {};
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          const val = window.localStorage.getItem(k);
          if (val && val.trim()) next[k.slice(prefix.length)] = val;
        }
      }
    } catch {
      // Ignore storage errors
    }
    setDraftByThread(next);
  }, [wedding?._id]);

  // Auto-open unique search match when compactDrawerMode opens with initialSearchQuery
  useEffect(() => {
    if (!compactDrawerMode || !initialSearchQuery || !initialSearchQuery.trim()) return;
    if (filteredThreads.length === 1) {
      setSelectedKey(filteredThreads[0].key);
      setMobileOpen(true);
    }
  }, [compactDrawerMode, initialSearchQuery, filteredThreads]);

  const effectiveReadOnly = Boolean(isReadOnly || wedding?.myAccess === 'view');
  const conciergeEnabled = Boolean(wedding?.pipoConfig?.conciergeEnabled);

  useAdaptiveWorkspaceLayout('wedding-os-workspace', {
    isRightInspectorOpen: drawerOpen,
  });

  // Keep desktop selection valid while starting compactDrawerMode cleanly on the inbox list
  useEffect(() => {
    if (!compactDrawerMode && !selectedKey && filteredThreads.length > 0) {
      setSelectedKey(filteredThreads[0].key);
    } else if (selectedKey && !threads.some((t) => t.key === selectedKey)) {
      setSelectedKey(compactDrawerMode ? null : filteredThreads[0]?.key || null);
    }
  }, [compactDrawerMode, selectedKey, filteredThreads, threads]);

  const activeThread: WeddingChatThread | null = useMemo(
    () => threads.find((t) => t.key === selectedKey) || null,
    [threads, selectedKey]
  );

  // Measure floating header + composer dynamically so multi-line drafts & chips never cover latest messages
  useEffect(() => {
    const headerEl = headerStackRef.current;
    const composerEl = composerWrapperRef.current;
    const syncHeights = () => {
      if (headerEl) {
        const h = Math.round(headerEl.getBoundingClientRect().height);
        if (h > 0) setHeaderHeight(h);
      }
      if (composerEl) {
        const h = Math.round(composerEl.getBoundingClientRect().height);
        if (h > 0) setComposerHeight(h);
      }
    };
    syncHeights();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(syncHeights);
    if (headerEl) obs.observe(headerEl);
    if (composerEl) obs.observe(composerEl);
    return () => obs.disconnect();
  }, [activeThread?.key, activeThread?.needsWeddingTag, inChatSearchOpen, compactDrawerMode]);

  // Priority Escape dismissal: lightbox & modals -> composer -> popovers -> drawer -> side drawer
  const consumeEscape = useCallback((): boolean => {
    if (lightboxMedia) {
      setLightboxMedia(null);
      return true;
    }
    if (forwardModalText !== null) {
      setForwardModalText(null);
      return true;
    }
    if (snippetsModalOpen) {
      setSnippetsModalOpen(false);
      return true;
    }
    if (scheduledModalOpen) {
      setScheduledModalOpen(false);
      return true;
    }
    if (composerEscapeRef.current?.()) return true;
    if (reactionMenu) {
      setReactionMenu(null);
      return true;
    }
    if (msgMenuState) {
      setMsgMenuState(null);
      return true;
    }
    if (rowMenu) {
      setRowMenu(null);
      return true;
    }
    if (moreOpen) {
      setMoreOpen(false);
      return true;
    }
    if (rsvpPopoverOpen) {
      setRsvpPopoverOpen(false);
      return true;
    }
    if (filterOpen) {
      setFilterOpen(false);
      return true;
    }
    if (inChatSearchOpen) {
      setInChatSearchOpen(false);
      setInChatQuery('');
      return true;
    }
    if (drawerOpen) {
      setDrawerOpen(false);
      return true;
    }
    return false;
  }, [lightboxMedia, forwardModalText, snippetsModalOpen, scheduledModalOpen, reactionMenu, msgMenuState, rowMenu, moreOpen, rsvpPopoverOpen, filterOpen, inChatSearchOpen, drawerOpen]);

  useEffect(() => {
    if (!consumeEscapeRef) return;
    consumeEscapeRef.current = consumeEscape;
    return () => {
      consumeEscapeRef.current = null;
    };
  }, [consumeEscapeRef, consumeEscape]);

  useEffect(() => {
    if (compactDrawerMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (consumeEscape()) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compactDrawerMode, consumeEscape]);

  const messages = useMemo(
    () => getThreadMessages(activeThread),
    [activeThread, getThreadMessages]
  );

  const scheduledMessages = useMemo(
    () => messages.filter((m) => m.direction === 'outbound' && m.isScheduled),
    [messages]
  );

  const syncScrollMask = useCallback(
    (el: HTMLElement | null, setter: React.Dispatch<React.SetStateAction<{ top: boolean; bottom: boolean }>>, isFeed = false) => {
      if (!el) return;
      const distBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setter({
        top: el.scrollTop > 8,
        bottom: distBottom > 8,
      });
      if (isFeed) {
        const nearBottom = distBottom < 140;
        isNearBottomRef.current = nearBottom;
        setShowJumpBottom(distBottom > 220);
        if (nearBottom) setUnreadBelowCount(0);
      }
    },
    []
  );

  const scrollFeedToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    feedEndRef.current?.scrollIntoView({ behavior, block: 'end' });
    setShowJumpBottom(false);
    setUnreadBelowCount(0);
    isNearBottomRef.current = true;
  }, []);

  // Smart auto-scroll: always scroll on thread switch; only auto-scroll new messages if user is already near bottom
  useEffect(() => {
    const currKey = activeThread?.key || null;
    const switchedThread = currKey !== prevThreadKeyRef.current;
    const addedCount = messages.length - prevMsgCountRef.current;
    prevThreadKeyRef.current = currKey;
    prevMsgCountRef.current = messages.length;

    if (switchedThread) {
      isNearBottomRef.current = true;
      setUnreadBelowCount(0);
      setShowJumpBottom(false);
      window.requestAnimationFrame(() => {
        feedEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
        syncScrollMask(feedScrollRef.current, setFeedScrollMask, true);
      });
      return;
    }
    if (addedCount > 0) {
      if (isNearBottomRef.current) {
        feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      } else {
        setUnreadBelowCount((c) => c + addedCount);
      }
    }
  }, [activeThread?.key, messages.length, syncScrollMask]);

  const showNotice = (msg: string) => {
    setToast(msg);
  };

  const scrollToMessageByRef = useCallback((targetRef: string) => {
    if (!targetRef) return;
    const el =
      (document.querySelector(`[data-msg-wamid="${CSS.escape(targetRef)}"]`) as HTMLElement | null) ||
      (document.querySelector(`[data-msg-id="${CSS.escape(targetRef)}"]`) as HTMLElement | null);
    if (!el) {
      setToast('Quoted message is older than the loaded window.');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(el.getAttribute('data-msg-id'));
    window.setTimeout(() => setHighlightedMsgId(null), 900);
  }, []);

  // Highlight + Prev/Next jump in-chat search (never removes context messages)
  const searchMatchIds = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return [];
    return messages.filter((m) => m.text.toLowerCase().includes(q)).map((m) => m.id);
  }, [messages, inChatQuery]);

  useEffect(() => {
    setSearchActiveIdx(0);
  }, [inChatQuery, activeThread?.key]);

  const jumpToSearchMatch = useCallback(
    (nextIdx: number) => {
      if (searchMatchIds.length === 0) return;
      const wrapped = (nextIdx + searchMatchIds.length) % searchMatchIds.length;
      setSearchActiveIdx(wrapped);
      scrollToMessageByRef(searchMatchIds[wrapped]);
    },
    [searchMatchIds, scrollToMessageByRef]
  );

  const handleSelectThread = (thread: WeddingChatThread) => {
    setSelectedKey(thread.key);
    setMobileOpen(true);
    setMoreOpen(false);
    setRsvpPopoverOpen(false);
    setRowMenu(null);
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

  const handleExportThread = (targetThread: WeddingChatThread | null = activeThread) => {
    if (!targetThread) return;
    const targetMessages = targetThread.key === activeThread?.key ? messages : getThreadMessages(targetThread);
    const rows = [
      ['Time', 'Direction', 'Sender', 'Message'],
      ...targetMessages.map((m) => [
        m.createdAt,
        m.direction,
        m.authorName || targetThread.title,
        m.text.replace(/\r?\n/g, ' '),
      ]),
    ];
    const csv = `\uFEFF${rows.map((r) => r.map((v) => sanitizeCsvCell(v)).join(',')).join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetThread.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_chat.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMoreOpen(false);
    setRowMenu(null);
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

  const activeFilterCount =
    (sideFilter !== 'all' ? 1 : 0) +
    (rsvpFilter !== 'all' ? 1 : 0) +
    (modeFilter !== 'all' ? 1 : 0) +
    (deskFilter !== 'all' ? 1 : 0) +
    (needsRoomOnly ? 1 : 0) +
    (needsPickupOnly ? 1 : 0) +
    (window24hOnly ? 1 : 0) +
    (voiceOnly ? 1 : 0) +
    (unlinkedOnly ? 1 : 0);

  const venueTimezone = wedding?.venueTimezone || 'Asia/Kolkata';

  const familyDrawerBody = activeThread ? (
    <WeddingFamilyDrawer
      thread={activeThread}
      households={households || []}
      isDarkMode={isDarkMode}
      conciergeEnabled={conciergeEnabled}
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

  const deskOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of threads) {
      if (t.deskTag && t.deskTag.trim()) set.add(t.deskTag.trim());
    }
    return Array.from(set).sort();
  }, [threads]);

  const resetAllFilters = useCallback(() => {
    setSideFilter('all');
    setRsvpFilter('all');
    setModeFilter('all');
    setDeskFilter('all');
    setNeedsRoomOnly(false);
    setNeedsPickupOnly(false);
    setWindow24hOnly(false);
    setVoiceOnly(false);
    setUnlinkedOnly(false);
  }, []);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handleBubbleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>, m: WeddingChatMessageItem) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const anchorEl = e.currentTarget;
      touchLongPressOriginRef.current = { x: touch.clientX, y: touch.clientY };
      clearLongPressTimer();
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        if (!effectiveReadOnly && (m.direction === 'inbound' || m.direction === 'outbound')) {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(20);
          }
          setMsgMenuState(null);
          setReactionMenu({ message: m, anchorEl });
        }
      }, 420);
    },
    [clearLongPressTimer, effectiveReadOnly]
  );

  const handleBubbleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!touchLongPressOriginRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - touchLongPressOriginRef.current.x);
      const dy = Math.abs(touch.clientY - touchLongPressOriginRef.current.y);
      if (dx > 8 || dy > 8) {
        clearLongPressTimer();
      }
    },
    [clearLongPressTimer]
  );

  const handleBubbleTouchEnd = useCallback(() => {
    clearLongPressTimer();
    touchLongPressOriginRef.current = null;
  }, [clearLongPressTimer]);

  const assistSnapBack = useCallback((el: HTMLDivElement) => {
    if (el.dataset.snapAssisting === '1') return;
    el.dataset.snapAssisting = '1';
    const step = () => {
      if (el.dataset.snapAssisting !== '1') return;
      const rest = Math.max(0, el.scrollWidth - el.clientWidth);
      const rem = rest - el.scrollLeft;
      if (rem <= 1.5) {
        el.scrollLeft = rest;
        delete el.dataset.snapAssisting;
        return;
      }
      el.scrollLeft += Math.max(rem * 0.48, 6);
      window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }, []);

  const handleTrackSwipeScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>, m: WeddingChatMessageItem) => {
      const el = e.currentTarget;
      if (el.dataset.snapInit !== '1') return;
      const restScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (restScroll <= 0) return;

      const pullX = Math.max(0, restScroll - el.scrollLeft);
      const prevPull = Number(el.dataset.prevPull || 0);
      el.dataset.prevPull = String(pullX);

      if (pullX > 6) {
        clearLongPressTimer();
      }

      const badgeEl = el.parentElement?.querySelector('[data-swipe-reply-badge="true"]') as HTMLDivElement | null;
      if (badgeEl) {
        badgeEl.style.opacity = String(Math.min(pullX / 48, 1));
        if (pullX >= WEDDING_SWIPE_THRESHOLD) {
          badgeEl.style.transform = 'scale(1.12)';
          badgeEl.dataset.armed = 'true';
        } else {
          const progress = Math.min(pullX / WEDDING_SWIPE_THRESHOLD, 1);
          badgeEl.style.transform = `scale(${0.6 + 0.4 * progress})`;
          delete badgeEl.dataset.armed;
        }
      }

      if (pullX >= WEDDING_SWIPE_THRESHOLD && el.dataset.swipeArmed !== '1') {
        el.dataset.swipeArmed = '1';
      }

      if (pullX <= 36 && el.dataset.swipeArmed === '1') {
        el.dataset.swipeArmed = '2';
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(15);
          } catch {
            // Ignore haptic failure
          }
        }
        setReplyingTo(m);
      }

      if (pullX <= 8 && el.dataset.swipeArmed === '2') {
        delete el.dataset.swipeArmed;
        delete el.dataset.snapAssisting;
        focusComposerRef.current?.();
        return;
      }

      if (
        pullX > 4 &&
        pullX < prevPull - 1.5 &&
        el.dataset.touchActive !== '1' &&
        el.dataset.snapAssisting !== '1'
      ) {
        const sinceWheel = e.timeStamp - Number(el.dataset.lastWheelTs || 0);
        if (sinceWheel > 28 || prevPull - pullX >= 5) {
          assistSnapBack(el);
        }
      }
    },
    [assistSnapBack, clearLongPressTimer]
  );

  return (
    <WeddingReadOnlyGuard
      isReadOnly={effectiveReadOnly}
      className="flex-1 min-w-0 min-h-0 flex h-full overflow-hidden bg-transparent relative"
    >
      <div
        id="wedding-chats-workspace"
        data-wedding-chats-workspace="true"
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className="flex-1 min-w-0 min-h-0 flex h-full overflow-hidden bg-transparent relative"
      >
      {!compactDrawerMode && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 ${
            isDarkMode ? styles.trayGlassDark : styles.trayGlassLight
          }`}
        />
      )}
      <TahoeDelegatedTooltips />
      <SalonNoticeToast notice={toast ? { message: toast, tone: 'info' } : null} onDismiss={() => setToast(null)} />

      {/* ── COLUMN 1: CALM 2-ROW LEFT THREAD LIST (Salon OS Parity, Zero Pagination) ── */}
      <section
        className={`${
          compactDrawerMode
            ? mobileOpen
              ? 'hidden'
              : 'flex w-full'
            : `${mobileOpen ? 'hidden md:flex' : 'flex'} w-full md:w-[296px] xl:w-[348px]`
        } shrink-0 h-full flex-col relative z-10 overflow-hidden ${
          isDarkMode ? styles.sidebarGlassDark : styles.sidebarGlassLight
        }`}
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
                className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:outline-none focus-visible:outline-none"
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
              disabled={isRefreshing}
              onClick={() => {
                setIsRefreshing(true);
                void refresh().finally(() => setIsRefreshing(false));
              }}
              data-tahoe-tooltip="Refresh chats"
              aria-label="Refresh chats"
              className="h-8 w-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isRefreshing || (loading && threads.length === 0) ? 'animate-spin' : ''
                }`}
              />
            </button>
          </div>

          {/* Row 2: 3-Pill Pure Wedding Queue Control (matches Salon OS calm cadence) */}
          <div data-no-ptr="true">
            <SalonSegmentedControl<WeddingChatQueueTab>
              layoutId="wedding-chats-queue-segment"
              ariaLabel="Wedding chat queues"
              compact={false}
              equalWidth
              className="w-full [@media(pointer:coarse)]:!h-[40px]"
              buttonClassName="px-1 text-[10.5px] sm:text-[11px] whitespace-nowrap"
              value={queueTab}
              onChange={(val) => setQueueTab(val)}
              options={[
                { value: 'all', label: `All (${counts.all})` },
                { value: 'unread', label: counts.unread > 0 ? `Unread (${counts.unread})` : 'Unread' },
                { value: 'pending', label: counts.pending > 0 ? `Pending (${counts.pending})` : 'Pending' },
              ]}
            />
          </div>
        </div>

        {/* Multi-Faceted Wedding Filter Popover */}
        <WeddingAnchoredPopover
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          anchorEl={filterBtnRef.current}
          preferredPlacement="bottom-end"
          width={272}
          ariaLabel="Filter wedding threads"
        >
          <div className="p-3 space-y-3 max-h-[70vh] overflow-y-auto scrollbar-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">Filter Chats</span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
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

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                RSVP Status
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: 'all', label: 'All' },
                  { value: 'confirmed', label: 'Confirmed' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'declined', label: 'Declined' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRsvpFilter(opt.value)}
                    className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      rsvpFilter === opt.value
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#24262e]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                Reply Handling
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: 'all', label: 'All' },
                  { value: 'pipo', label: 'Pipo 24×7' },
                  { value: 'human', label: 'Human Only' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setModeFilter(opt.value)}
                    className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      modeFilter === opt.value
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#24262e]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {deskOptions.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                  Desk Tag
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeskFilter('all')}
                    className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      deskFilter === 'all'
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#24262e]'
                    }`}
                  >
                    All
                  </button>
                  {deskOptions.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setDeskFilter(tag)}
                      className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        deskFilter === tag
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#24262e]'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200/75 dark:border-white/[0.08] space-y-2">
              {[
                { label: 'Needs Room Only', checked: needsRoomOnly, toggle: () => setNeedsRoomOnly((v) => !v) },
                { label: 'Needs Pickup Only', checked: needsPickupOnly, toggle: () => setNeedsPickupOnly((v) => !v) },
                { label: '24h Window Open', checked: window24hOnly, toggle: () => setWindow24hOnly((v) => !v) },
                { label: 'Voice Notes Only', checked: voiceOnly, toggle: () => setVoiceOnly((v) => !v), icon: true },
                { label: 'Unknown Numbers Only', checked: unlinkedOnly, toggle: () => setUnlinkedOnly((v) => !v) },
              ].map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  role="switch"
                  aria-checked={sw.checked}
                  onClick={sw.toggle}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-zinc-100">
                    {sw.icon && <Mic className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                    <span>{sw.label}</span>
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors inline-flex items-center ${
                      sw.checked
                        ? 'bg-teal-600 justify-end'
                        : 'bg-slate-300/90 dark:bg-white/15 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </WeddingAnchoredPopover>

        {/* Native Continuous Thread List (Zero Pagination + Scroll-Edge Fade Masks + Row Actions) */}
        <div
          ref={listScrollRef}
          data-scroll-top={listScrollMask.top ? 'true' : 'false'}
          data-scroll-bottom={listScrollMask.bottom ? 'true' : 'false'}
          onScroll={(e) => syncScrollMask(e.currentTarget, setListScrollMask)}
          className={`flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1 scrollbar-none ${styles.scrollViewport} ${
            compactDrawerMode ? 'pb-3' : 'pb-24 lg:pb-3'
          }`}
        >
          {filteredThreads.length === 0 ? (
            <div className="p-6 text-center space-y-2.5">
              <MessageSquare className="w-7 h-7 text-slate-300 dark:text-zinc-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  {search.trim() || activeFilterCount > 0 || queueTab !== 'all'
                    ? 'No matching wedding threads'
                    : 'No wedding chats yet'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {search.trim() || activeFilterCount > 0 || queueTab !== 'all'
                    ? 'Try clearing search filters or check Households.'
                    : 'Add families or send an invite blast from Households.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {(search.trim() || activeFilterCount > 0 || queueTab !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      resetAllFilters();
                      setQueueTab('all');
                    }}
                    className="h-8 px-3 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/85 dark:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateWeddingSubTab('households')}
                  className="h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#006b57] text-white text-[11px] font-semibold cursor-pointer shadow-2xs"
                >
                  Open Households
                </button>
              </div>
            </div>
          ) : (
            filteredThreads.map((t) => {
              const selected = activeThread?.key === t.key;
              const draftPreview = draftByThread[t.key];
              const isSnoozedActive = Boolean(
                t.chatSnoozedUntil && new Date(t.chatSnoozedUntil).getTime() > Date.now()
              );
              return (
                <div
                  key={t.key}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectThread(t)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectThread(t);
                    }
                  }}
                  className={`group relative rounded-[14px] px-2.5 py-2 flex items-center gap-2.5 cursor-pointer transition outline-none focus:outline-none focus-visible:outline-none ${
                    isDarkMode
                      ? selected
                        ? styles.rowCardSelectedDark
                        : styles.rowCardDark
                      : selected
                      ? styles.rowCardSelectedLight
                      : styles.rowCardLight
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold ${
                        t.isUnlinked
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : 'bg-[#008069]/12 text-[#008069] dark:bg-emerald-500/18 dark:text-emerald-300'
                      }`}
                    >
                      {t.isUnlinked ? '#' : getInitials(t.title)}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate inline-flex items-center gap-1 min-w-0">
                        {t.chatPinned && (
                          <Pin className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0 rotate-45" />
                        )}
                        <span className="truncate">{t.title}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums whitespace-nowrap">
                          {formatChatClock(t.lastActivityAt, venueTimezone)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Thread actions for ${t.title}`}
                          aria-haspopup="menu"
                          aria-expanded={rowMenu?.thread.key === t.key}
                          onClick={(e) => {
                            e.stopPropagation();
                            const anchor = e.currentTarget;
                            setRowMenu((prev) =>
                              prev?.thread.key === t.key ? null : { thread: t, anchorEl: anchor }
                            );
                          }}
                          className={`h-5 rounded-full inline-flex items-center justify-center bg-white/95 dark:bg-[#2b2c33] text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white border border-slate-300/80 dark:border-white/25 shadow-2xs transition-all duration-150 cursor-pointer shrink-0 ${
                            rowMenu?.thread.key === t.key
                              ? 'w-5 opacity-100'
                              : 'w-5 opacity-85 [@media(hover:hover)]:w-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:border-0 [@media(hover:hover)]:overflow-hidden [@media(hover:hover)]:group-hover:w-5 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:border group-focus-within:w-5 group-focus-within:opacity-100 group-focus-within:border'
                          }`}
                        >
                          <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 mt-0.5">
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate inline-flex items-center gap-1 min-w-0">
                        {draftPreview ? (
                          <>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              Draft:
                            </span>
                            <span className="truncate italic">{draftPreview}</span>
                          </>
                        ) : (
                          <>
                            {t.hasVoiceReply && <Mic className="w-3 h-3 text-teal-600 shrink-0" />}
                            {!t.hasVoiceReply && t.lastMessageDirection === 'outbound' && (
                              <>
                                {t.lastMessageDeliveryStatus === 'read' ||
                                t.lastMessageDeliveryStatus === 'delivered' ? (
                                  <CheckCheck
                                    className={`w-3 h-3 shrink-0 ${
                                      t.lastMessageDeliveryStatus === 'read'
                                        ? 'text-sky-600 dark:text-sky-300'
                                        : 'text-slate-400 dark:text-zinc-400'
                                    }`}
                                  />
                                ) : (
                                  <Check className="w-3 h-3 text-slate-400 dark:text-zinc-400 shrink-0" />
                                )}
                                <span className="font-medium shrink-0">You:</span>
                              </>
                            )}
                            <span className="truncate">{t.lastSnippet}</span>
                          </>
                        )}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {isSnoozedActive && (
                          <span
                            title="Snoozed conversation"
                            className={`${getWeddingStatusClass('violet')} !px-1 !py-0.5`}
                          >
                            <AlarmClock className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {t.needsWeddingTag && (
                          <span className={`${getWeddingStatusClass('teal')} !px-1.5 !py-0.5 !text-[9.5px]`}>
                            Tag
                          </span>
                        )}
                        {t.isUnlinked ? (
                          <span className={`${getWeddingStatusClass('neutral')} !px-1.5 !py-0.5 !text-[9.5px]`}>
                            Unsaved
                          </span>
                        ) : t.unreadCount > 0 ? (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#008069] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                            {t.unreadCount}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <WeddingAnchoredPopover
          open={Boolean(rowMenu)}
          onClose={() => setRowMenu(null)}
          anchorEl={rowMenu?.anchorEl || null}
          preferredPlacement="bottom-end"
          width={208}
          ariaLabel="Conversation row options"
        >
          {rowMenu && (
            <div className="p-1.5 space-y-0.5">
              <button
                type="button"
                disabled={effectiveReadOnly && Boolean(rowMenu.thread.householdId && !rowMenu.thread.isUnlinked)}
                onClick={() => {
                  const target = rowMenu.thread;
                  const nextPinned = !target.chatPinned;
                  setRowMenu(null);
                  void pinThread(target, nextPinned)
                    .then(() =>
                      showNotice(nextPinned ? 'Pinned conversation to top' : 'Unpinned conversation')
                    )
                    .catch((err: any) => showNotice(err?.message || 'Could not update pin'));
                }}
                className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
              >
                <span>{rowMenu.thread.chatPinned ? 'Unpin Conversation' : 'Pin to Top'}</span>
                <Pin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              </button>

              {rowMenu.thread.householdId && !rowMenu.thread.isUnlinked && (
                <button
                  type="button"
                  disabled={effectiveReadOnly}
                  data-wedding-mutating="true"
                  onClick={() => {
                    const target = rowMenu.thread;
                    const currentlySnoozed = Boolean(
                      target.chatSnoozedUntil &&
                        new Date(target.chatSnoozedUntil).getTime() > Date.now()
                    );
                    setRowMenu(null);
                    if (effectiveReadOnly || !target.householdId) return;
                    const nextIso = currentlySnoozed
                      ? null
                      : new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
                    void snoozeThread(target.householdId, nextIso)
                      .then(() =>
                        showNotice(
                          currentlySnoozed
                            ? 'Snooze cleared'
                            : 'Snoozed 3 hours (auto-wakes if guest replies)'
                        )
                      )
                      .catch((err: any) => showNotice(err?.message || 'Could not update snooze'));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
                >
                  <span>
                    {rowMenu.thread.chatSnoozedUntil &&
                    new Date(rowMenu.thread.chatSnoozedUntil).getTime() > Date.now()
                      ? 'Clear Snooze'
                      : 'Snooze 3 Hours'}
                  </span>
                  <AlarmClock className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                </button>
              )}

              {(rowMenu.thread.householdId || rowMenu.thread.isUnlinked) &&
                rowMenu.thread.unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={effectiveReadOnly}
                    data-wedding-mutating="true"
                    onClick={() => {
                      const target = rowMenu.thread;
                      setRowMenu(null);
                      if (effectiveReadOnly) return;
                      if (target.isUnlinked) {
                        void actOnUnlinkedThread(target.phone, 'mark_read').then(() =>
                          showNotice('Marked unlisted replies as read')
                        );
                      } else if (target.householdId) {
                        void markThreadRead(target.householdId).then(() =>
                          showNotice('Marked replies as read')
                        );
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
                  >
                    <span>Mark Read</span>
                    <CheckCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  </button>
                )}

              {rowMenu.thread.householdId &&
                !rowMenu.thread.isUnlinked &&
                rowMenu.thread.unreadCount === 0 && (
                  <button
                    type="button"
                    disabled={effectiveReadOnly}
                    data-wedding-mutating="true"
                    onClick={() => {
                      const target = rowMenu.thread;
                      setRowMenu(null);
                      if (effectiveReadOnly || !target.householdId) return;
                      void markThreadUnread(target.householdId).then(() =>
                        showNotice('Marked conversation as unread')
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
                  >
                    <span>Mark Unread</span>
                    <Mail className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  </button>
                )}

              {rowMenu.thread.phone && (
                <button
                  type="button"
                  onClick={() => {
                    void copyTextSafe(rowMenu.thread.phone);
                    setRowMenu(null);
                    showNotice('Phone number copied');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>Copy Phone</span>
                  <Copy className="w-3.5 h-3.5 opacity-60" />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleExportThread(rowMenu.thread)}
                className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>Export CSV</span>
                <Download className="w-3.5 h-3.5 opacity-60" />
              </button>
            </div>
          )}
        </WeddingAnchoredPopover>
      </section>

      {/* ── COLUMN 2: CONVERSATION CANVAS (Wedding Doodle Wallpaper + Floating Header & Composer) ── */}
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
          isDarkMode ? weddingCanvasStyles.chatCanvasWeddingDark : weddingCanvasStyles.chatCanvasWeddingLight
        }`}
      >
        {!activeThread ? (
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-[#008069] dark:text-emerald-400">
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
            {/* Floating Specular Header + Expandable Search/Assign Stack */}
            <div ref={headerStackRef} className="absolute top-0 inset-x-0 z-20 flex flex-col">
              <header
                className={`${
                  compactDrawerMode ? 'h-[52px] px-2.5 gap-1.5' : 'h-[56px] px-3 sm:px-4 gap-2'
                } flex items-center justify-between shrink-0 select-none ${
                  isDarkMode ? styles.floatingHeaderDark : styles.floatingHeaderLight
                }`}
              >
                <div className={`flex items-center ${compactDrawerMode ? 'gap-2' : 'gap-2 sm:gap-2.5'} min-w-0 flex-1 overflow-hidden`}>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      if (compactDrawerMode) setSelectedKey(null);
                    }}
                    aria-label="Back to chat list"
                    className={`${
                      compactDrawerMode ? 'inline-flex w-7 h-7' : 'md:hidden inline-flex w-8 h-8'
                    } rounded-full items-center justify-center shrink-0 cursor-pointer transition ${
                      isDarkMode ? styles.specularPillDark : styles.specularPillLight
                    } text-slate-700 dark:text-zinc-200`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className={`min-w-0 flex-1 flex items-center ${
                      compactDrawerMode ? 'gap-2' : 'gap-2 sm:gap-2.5'
                    } text-left cursor-pointer group focus:outline-none overflow-hidden`}
                  >
                    <div
                      className={`${
                        compactDrawerMode ? 'w-8 h-8 text-[11px]' : 'w-9 h-9 text-xs'
                      } rounded-full bg-[#008069] text-white flex items-center justify-center font-semibold shrink-0 shadow-xs`}
                    >
                      {activeThread.isUnlinked ? '#' : getInitials(activeThread.title)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h2
                          className={`${
                            compactDrawerMode ? 'text-[13px]' : 'text-[13.5px]'
                          } font-semibold text-slate-900 dark:text-white truncate group-hover:underline`}
                        >
                          {activeThread.title}
                        </h2>
                        {!compactDrawerMode && activeThread.needsWeddingTag && (
                          <span className={`${getWeddingStatusClass('amber')} !px-1.5 !text-[10px] shrink-0`}>
                            Needs Wedding Tag
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
                        {compactDrawerMode ? (
                          activeThread.isUnlinked
                            ? 'Unsaved number · tap to link'
                            : activeThread.is24hOpen
                            ? `24h · ${Math.max(1, Math.round(activeThread.hoursLeft24h))}h left`
                            : 'Window closed'
                        ) : (
                          <>
                            {activeThread.phone}
                            {!activeThread.isUnlinked
                              ? ` · ${activeThread.memberCount} member${activeThread.memberCount === 1 ? '' : 's'} · ${
                                  activeThread.is24hOpen
                                    ? `24h (${Math.max(1, Math.round(activeThread.hoursLeft24h))}h left)`
                                    : 'Window closed'
                                }${activeThread.inviteCode ? ` · ${activeThread.inviteCode}` : ''}`
                              : ' · Unsaved number — tap to save family'}
                          </>
                        )}
                      </p>
                    </div>
                  </button>
                </div>

                <div className={`flex items-center ${compactDrawerMode ? 'gap-1' : 'gap-1 sm:gap-1.5'} shrink-0`}>
                  {!activeThread.isUnlinked && activeThread.householdId && (
                    <>
                      <button
                        ref={rsvpBtnRef}
                        type="button"
                        disabled={rsvpBusy || effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => setRsvpPopoverOpen((v) => !v)}
                        data-tahoe-tooltip="Update guest RSVP status"
                        aria-label="Update guest RSVP status"
                        className={`${
                          compactDrawerMode ? 'h-7 px-2 text-[10.5px]' : 'h-8 px-2.5 text-[11px]'
                        } rounded-full font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50 transition ${
                          activeThread.rsvpStatus === 'confirmed' || activeThread.rsvpStatus === 'partial'
                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                            : activeThread.rsvpStatus === 'declined'
                            ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25'
                            : 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-500/30 hover:bg-amber-500/25'
                        }`}
                      >
                        <span>
                          {activeThread.rsvpStatus === 'confirmed' || activeThread.rsvpStatus === 'partial'
                            ? 'Confirmed'
                            : activeThread.rsvpStatus === 'declined'
                            ? 'Declined'
                            : 'Pending'}
                        </span>
                        <ChevronDown className="w-3 h-3 opacity-80" />
                      </button>

                      <WeddingAnchoredPopover
                        open={rsvpPopoverOpen}
                        onClose={() => setRsvpPopoverOpen(false)}
                        anchorEl={rsvpBtnRef.current}
                        preferredPlacement="bottom-end"
                        width={176}
                        ariaLabel="Update family RSVP"
                      >
                        <div className="p-1.5 space-y-0.5">
                          <p className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Family RSVP Status
                          </p>
                          {(
                            [
                              { mode: 'attending', label: 'Confirmed', active: activeThread.rsvpStatus === 'confirmed' || activeThread.rsvpStatus === 'partial' },
                              { mode: 'pending', label: 'Pending', active: activeThread.rsvpStatus === 'pending' || activeThread.rsvpStatus === 'maybe' },
                              { mode: 'declined', label: 'Declined', active: activeThread.rsvpStatus === 'declined' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.mode}
                              type="button"
                              disabled={rsvpBusy || effectiveReadOnly}
                              data-wedding-mutating="true"
                              onClick={() => {
                                setRsvpPopoverOpen(false);
                                void handleContextualRsvp(opt.mode);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition ${
                                opt.active
                                  ? 'bg-[#008069]/12 text-[#008069] dark:text-emerald-300 font-semibold'
                                  : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08]'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {opt.active && <Check className="w-3.5 h-3.5" />}
                            </button>
                          ))}
                        </div>
                      </WeddingAnchoredPopover>
                    </>
                  )}

                  {!compactDrawerMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setInChatSearchOpen((v) => !v);
                        if (inChatSearchOpen) setInChatQuery('');
                      }}
                      data-tahoe-tooltip="Search in conversation"
                      aria-label="Search in conversation"
                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition ${
                        inChatSearchOpen
                          ? 'bg-[#008069] text-white shadow-xs'
                          : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                      }`}
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {activeThread.phone && (
                    <a
                      href={`tel:${activeThread.phone}`}
                      data-tahoe-tooltip="Call family"
                      aria-label="Call family"
                      className={`${
                        compactDrawerMode ? 'inline-flex w-7 h-7' : 'hidden @[420px]:inline-flex w-8 h-8'
                      } rounded-full text-[#008069] dark:text-emerald-400 items-center justify-center shrink-0 transition ${
                        isDarkMode ? styles.specularPillDark : styles.specularPillLight
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                  )}

                  {!activeThread.isUnlinked && activeThread.householdId && (
                    <div
                      role="group"
                      aria-label="Reply handling mode"
                      data-tahoe-tooltip={
                        !conciergeEnabled
                          ? 'Pipo 24×7 AI is OFF in Wedding Settings — chats are never read by AI'
                          : activeThread.pipoChatMode === 'human'
                          ? 'Human mode — click Pipo to enable 24×7 AI replies'
                          : 'Pipo 24×7 AI auto-replies active'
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
                        onClick={() => {
                          if (!conciergeEnabled) {
                            showNotice('Enable Pipo 24×7 Concierge in Wedding Settings to allow AI replies');
                            return;
                          }
                          void handleToggleHeaderPipoMode('pipo');
                        }}
                        aria-pressed={conciergeEnabled && activeThread.pipoChatMode !== 'human'}
                        aria-label="Switch to Pipo AI mode"
                        className={`relative ${
                          compactDrawerMode ? 'w-6 h-6 justify-center' : 'px-1.5 @[600px]:px-2.5 py-1 gap-1'
                        } rounded-full text-[10.5px] @[600px]:text-[11px] font-semibold inline-flex items-center transition cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-y-1.5 after:inset-x-0 sm:after:hidden ${
                          conciergeEnabled && activeThread.pipoChatMode !== 'human'
                            ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950 shadow-2xs'
                            : 'text-slate-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        <Bot className="w-3 h-3 shrink-0" />
                        {!compactDrawerMode && (
                          <span className="hidden @[600px]:inline">Pipo</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={updatingPipoMode || effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => void handleToggleHeaderPipoMode('human')}
                        aria-pressed={!conciergeEnabled || activeThread.pipoChatMode === 'human'}
                        aria-label="Switch to Human mode"
                        className={`relative ${
                          compactDrawerMode ? 'w-6 h-6 justify-center' : 'px-1.5 @[600px]:px-2.5 py-1 gap-1'
                        } rounded-full text-[10.5px] @[600px]:text-[11px] font-semibold inline-flex items-center transition cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-y-1.5 after:inset-x-0 sm:after:hidden ${
                          !conciergeEnabled || activeThread.pipoChatMode === 'human'
                            ? 'bg-amber-500/20 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200 border border-amber-400/40'
                            : 'text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        <User className="w-3 h-3 shrink-0" />
                        {!compactDrawerMode && <span className="hidden @[600px]:inline">Human</span>}
                      </button>
                    </div>
                  )}

                  {!compactDrawerMode && (
                    <button
                      type="button"
                      data-testid="wedding-chat-info-btn"
                      onClick={() => setDrawerOpen((v) => !v)}
                      data-tahoe-tooltip={drawerOpen ? 'Hide family details' : 'Family details & RSVP'}
                      aria-label="Toggle family details"
                      aria-pressed={drawerOpen}
                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition ${
                        drawerOpen
                          ? 'bg-[#008069] text-white shadow-xs'
                          : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                      }`}
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    ref={moreBtnRef}
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    aria-label="More chat options"
                    className={`${
                      compactDrawerMode ? 'w-7 h-7' : 'w-8 h-8'
                    } rounded-full inline-flex items-center justify-center cursor-pointer transition ${
                      isDarkMode ? styles.specularPillDark : styles.specularPillLight
                    } text-slate-600 dark:text-zinc-300`}
                  >
                    <MoreVertical className="w-4 h-4" />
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
                      {compactDrawerMode && (
                        <button
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            setInChatSearchOpen((v) => !v);
                            if (inChatSearchOpen) setInChatQuery('');
                          }}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Search in Chat</span>
                          <Search className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        </button>
                      )}
                      {activeThread.phone && !compactDrawerMode && (
                        <a
                          href={`tel:${activeThread.phone}`}
                          onClick={() => setMoreOpen(false)}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 @[420px]:hidden"
                        >
                          <span>Call Family</span>
                          <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        </a>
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
                          disabled={effectiveReadOnly}
                          data-wedding-mutating="true"
                          onClick={() => {
                            setMoreOpen(false);
                            if (effectiveReadOnly) return;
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
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
                        >
                          <span>Mark Replies Read</span>
                          <CheckCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        </button>
                      )}
                      {activeThread.householdId && !activeThread.isUnlinked && activeThread.unreadCount === 0 && (
                        <button
                          type="button"
                          disabled={effectiveReadOnly}
                          data-wedding-mutating="true"
                          onClick={() => {
                            setMoreOpen(false);
                            if (effectiveReadOnly || !activeThread.householdId) return;
                            void markThreadUnread(activeThread.householdId).then(() =>
                              showNotice('Marked conversation as unread')
                            );
                          }}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
                        >
                          <span>Mark as Unread</span>
                          <Mail className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        </button>
                      )}
                      {activeThread.householdId && !activeThread.isUnlinked && (
                        <button
                          type="button"
                          disabled={effectiveReadOnly}
                          data-wedding-mutating="true"
                          onClick={() => {
                            setMoreOpen(false);
                            if (effectiveReadOnly || !activeThread.householdId) return;
                            const isSnoozed = Boolean(
                              activeThread.chatSnoozedUntil &&
                                new Date(activeThread.chatSnoozedUntil).getTime() > Date.now()
                            );
                            const nextIso = isSnoozed
                              ? null
                              : new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
                            void snoozeThread(activeThread.householdId, nextIso).then(() =>
                              showNotice(isSnoozed ? 'Snooze cleared' : 'Snoozed 3 hours')
                            );
                          }}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
                        >
                          <span>
                            {activeThread.chatSnoozedUntil &&
                            new Date(activeThread.chatSnoozedUntil).getTime() > Date.now()
                              ? 'Clear Snooze'
                              : 'Snooze 3 Hours'}
                          </span>
                          <AlarmClock className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        </button>
                      )}
                      {scheduledMessages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            setScheduledModalOpen(true);
                          }}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Scheduled Queue ({scheduledMessages.length})</span>
                          <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          setSnippetsModalOpen(true);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span>Manage Quick Snippets</span>
                        <Slash className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportThread(activeThread)}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span>Export Transcript CSV</span>
                        <Download className="w-3.5 h-3.5 opacity-60" />
                      </button>
                    </div>
                  </WeddingAnchoredPopover>
                </div>
              </header>

              <AnimatePresence>
                {activeThread.needsWeddingTag && (availableWeddings || []).length >= 1 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="shrink-0 overflow-hidden px-3 sm:px-4 py-2 bg-amber-50/92 dark:bg-amber-950/85 backdrop-blur-xl border-b border-amber-300/70 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-2"
                  >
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
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {inChatSearchOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className={`shrink-0 overflow-hidden px-3 sm:px-5 py-2 flex items-center gap-1.5 ${
                      isDarkMode ? styles.floatingHeaderDark : styles.floatingHeaderLight
                    }`}
                  >
                    <div className="salon-tahoe-search-well flex-1 h-8 rounded-xl px-2.5 flex items-center gap-1.5 min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        autoFocus
                        value={inChatQuery}
                        onChange={(e) => setInChatQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && searchMatchIds.length > 0) {
                            e.preventDefault();
                            jumpToSearchMatch(searchActiveIdx + (e.shiftKey ? -1 : 1));
                          }
                        }}
                        placeholder="Find messages in this chat"
                        className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus-visible:outline-none"
                      />
                      {inChatQuery.trim() && (
                        <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {searchMatchIds.length > 0
                            ? `${searchActiveIdx + 1} of ${searchMatchIds.length}`
                            : '0 found'}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={searchMatchIds.length === 0}
                      onClick={() => jumpToSearchMatch(searchActiveIdx - 1)}
                      aria-label="Previous search match"
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={searchMatchIds.length === 0}
                      onClick={() => jumpToSearchMatch(searchActiveIdx + 1)}
                      aria-label="Next search match"
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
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
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Message Feed (dynamically padded via ResizeObserver + Scroll-Edge Masks + Native Trackpad/Touch Swipe) */}
            <div
              ref={feedScrollRef}
              data-scroll-top={feedScrollMask.top ? 'true' : 'false'}
              data-scroll-bottom={feedScrollMask.bottom ? 'true' : 'false'}
              onScroll={(e) => syncScrollMask(e.currentTarget, setFeedScrollMask, true)}
              style={{
                paddingTop: headerHeight + 12,
                paddingBottom: composerHeight + 16,
              }}
              className={`relative z-10 flex-1 min-h-0 overflow-y-auto ${
                compactDrawerMode ? 'px-3' : 'px-3 sm:px-6'
              } space-y-2.5 scrollbar-none ${styles.scrollViewport}`}
            >
              {messages.length === 0 ? (
                <div className="pt-8 text-center">
                  <span
                    className={`inline-block px-3.5 py-2 rounded-2xl text-xs text-slate-500 dark:text-zinc-400 ${
                      isDarkMode ? styles.specularPillDark : styles.specularPillLight
                    }`}
                  >
                    {`No messages exchanged with ${activeThread.title} yet.`}
                  </span>
                </div>
              ) : (
                messages.map((m, idx) => {
                  const prevDay = idx > 0 ? formatChatDayChip(messages[idx - 1].createdAt, venueTimezone) : '';
                  const currDay = formatChatDayChip(m.createdAt, venueTimezone);
                  const showDay = currDay !== prevDay;
                  const isHighlighted = highlightedMsgId === m.id;
                  const hasReactions = Boolean(m.plannerReaction || m.guestReaction);

                  return (
                    <React.Fragment key={m.id}>
                      {showDay && (
                        <div className="flex justify-center pt-1">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-slate-600 dark:text-zinc-300 ${
                              isDarkMode ? styles.specularPillDark : styles.specularPillLight
                            }`}
                          >
                            {currDay}
                          </span>
                        </div>
                      )}

                      {m.direction === 'internal' ? (
                        <div
                          data-msg-id={m.id}
                          className={`group flex justify-center transition ${
                            isHighlighted ? 'ring-2 ring-[#008069] ring-offset-2 rounded-2xl' : ''
                          }`}
                        >
                          <div className="relative max-w-md w-full rounded-2xl bg-amber-50/92 dark:bg-amber-950/60 backdrop-blur-md border border-amber-300/70 dark:border-amber-500/35 px-3.5 py-2 text-xs text-amber-950 dark:text-amber-100 shadow-2xs">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionMenu(null);
                                setMsgMenuState({ message: m, anchorEl: e.currentTarget });
                              }}
                              aria-label="Note actions"
                              className={`opacity-0 [@media(pointer:coarse)]:opacity-90 group-hover:opacity-100 focus:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-amber-100/95 dark:bg-amber-950 text-amber-800 dark:text-amber-200 inline-flex items-center justify-center cursor-pointer ${styles.stationaryAction}`}
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-amber-800 dark:text-amber-300 mb-0.5 pr-6">
                              <span className="inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                Private Note · {m.authorName || 'Planner'}
                              </span>
                              <span className="tabular-nums">{formatChatClock(m.createdAt, venueTimezone)}</span>
                            </div>
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {renderHighlightedText(m.text, inChatQuery)}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="relative flex items-center group overscroll-x-none transition-colors duration-150">
                          {/* Stationary Left Swipe-to-Reply Pill Badge (Salon OS MacBook trackpad + touch parity) */}
                          <div
                            aria-hidden="true"
                            data-swipe-reply-badge="true"
                            style={{ opacity: 0, transform: 'scale(0.6)' }}
                            className="pointer-events-none absolute left-1 z-0 w-7 h-7 rounded-full flex items-center justify-center bg-white/95 dark:bg-[#24262c]/95 border border-slate-200/80 dark:border-white/15 shadow-[0_2px_8px_rgba(15,23,42,0.12)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.45)] text-slate-700 dark:text-zinc-200 data-[armed=true]:text-[#008069] dark:data-[armed=true]:text-emerald-400 transition-[color] duration-100 will-change-transform"
                          >
                            <CornerUpLeft className="w-3.5 h-3.5" />
                          </div>

                          {/* Native Scroll-Snap Track: works natively on MacBook Trackpad two-finger swipe + Mobile Touch */}
                          <div
                            ref={(el) => {
                              if (el && el.dataset.snapInit !== '1') {
                                el.scrollLeft = 104;
                                el.dataset.snapInit = '1';
                                window.requestAnimationFrame(() => {
                                  if (el.scrollWidth > el.clientWidth && el.scrollLeft < 10) {
                                    el.scrollLeft = el.scrollWidth - el.clientWidth;
                                  }
                                });
                              }
                            }}
                            onScroll={(e) => handleTrackSwipeScroll(e, m)}
                            onWheelCapture={(e) => {
                              e.currentTarget.dataset.lastWheelTs = String(e.timeStamp);
                              if (e.deltaX < -2) {
                                delete e.currentTarget.dataset.snapAssisting;
                              }
                            }}
                            onTouchStartCapture={(e) => {
                              e.currentTarget.dataset.touchActive = '1';
                              delete e.currentTarget.dataset.snapAssisting;
                            }}
                            onTouchEndCapture={(e) => {
                              const el = e.currentTarget;
                              delete el.dataset.touchActive;
                              const rest = Math.max(0, el.scrollWidth - el.clientWidth);
                              if (rest - el.scrollLeft > 4) {
                                assistSnapBack(el);
                              }
                            }}
                            onTouchCancelCapture={(e) => {
                              const el = e.currentTarget;
                              delete el.dataset.touchActive;
                              const rest = Math.max(0, el.scrollWidth - el.clientWidth);
                              if (rest - el.scrollLeft > 4) {
                                assistSnapBack(el);
                              }
                            }}
                            className={`relative z-10 w-full flex items-center overscroll-x-none scrollbar-none overflow-x-auto overflow-y-hidden snap-x snap-mandatory ${
                              hasReactions ? 'pb-3.5 -mb-1' : ''
                            }`}
                          >
                            <div aria-hidden="true" className="shrink-0 w-[104px] h-1" />

                            <div
                              data-swipe-row="true"
                              className={`shrink-0 w-full snap-end flex items-center gap-1.5 ${
                                m.direction === 'outbound' ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              {/* Floating Specular Quick-React Button (120ms Stationary Hover) */}
                              <div className={`relative shrink-0 ${m.direction === 'outbound' ? 'order-first' : 'order-last'}`}>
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
                                  className={`tahoe-touch-target relative w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer disabled:opacity-40 ${
                                    styles.stationaryAction
                                  } ${
                                    isDarkMode ? styles.specularPillDark : styles.specularPillLight
                                  } text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white ${
                                    reactionMenu?.message.id === m.id
                                      ? 'opacity-100 ring-2 ring-[#008069]'
                                      : 'opacity-70 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100'
                                  }`}
                                >
                                  <Smile className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Message Bubble */}
                              <div
                                data-msg-id={m.id}
                                data-msg-wamid={m.wamid || undefined}
                                onTouchStart={(e) => handleBubbleTouchStart(e, m)}
                                onTouchMove={handleBubbleTouchMove}
                                onTouchEnd={handleBubbleTouchEnd}
                                onTouchCancel={handleBubbleTouchEnd}
                                className={`relative ${
                                  compactDrawerMode ? 'max-w-[86%] px-3' : 'max-w-[82%] sm:max-w-[70%] px-3.5'
                                } rounded-[18px] py-2.5 space-y-1.5 transition-shadow ${
                                  m.direction === 'outbound'
                                    ? `rounded-tr-[4px] ${isDarkMode ? styles.bubbleOutboundDark : styles.bubbleOutboundLight}`
                                    : `rounded-tl-[4px] ${isDarkMode ? styles.bubbleInboundDark : styles.bubbleInboundLight}`
                                } ${isHighlighted ? 'ring-2 ring-[#008069] ring-offset-2' : ''}`}
                              >
                                {/* Stationary Top-Right Context Chevron Menu */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setReactionMenu(null);
                                    setMsgMenuState({ message: m, anchorEl: e.currentTarget });
                                  }}
                                  aria-label="Message actions"
                                  className={`tahoe-touch-target absolute top-1.5 right-1.5 w-5 h-5 rounded-full inline-flex items-center justify-center cursor-pointer z-20 ${
                                    styles.stationaryAction
                                  } ${
                                    msgMenuState?.message.id === m.id
                                      ? 'opacity-100 bg-black/15 dark:bg-white/20 text-slate-900 dark:text-white'
                                      : 'opacity-75 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:opacity-100 bg-black/5 dark:bg-white/10 hover:bg-black/15 text-slate-600 dark:text-zinc-200'
                                  }`}
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>

                                {m.quotedText && (
                                  <button
                                    type="button"
                                    onClick={() => scrollToMessageByRef(m.replyToWamid || m.quotedText || '')}
                                    className="w-full text-left rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border-l-4 border-[#008069] dark:border-emerald-400 px-2.5 py-1.5 text-[11px] space-y-0.5 cursor-pointer hover:bg-black/[0.09] dark:hover:bg-white/[0.12] transition"
                                  >
                                    <p className="font-semibold text-[#008069] dark:text-emerald-400 truncate text-[10.5px]">
                                      {m.quotedSender || 'Quoted message'}
                                    </p>
                                    <p className="text-slate-600 dark:text-zinc-300 line-clamp-2 text-[10.5px]">
                                      {m.quotedText}
                                    </p>
                                  </button>
                                )}

                                {m.direction === 'outbound' && m.templateName && (
                                  <p className="flex items-center gap-1 text-[10.5px] font-medium text-[#008069] dark:text-emerald-400 pr-5 pb-1 border-b border-black/5 dark:border-white/10">
                                    <Sparkles className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{m.templateName}</span>
                                  </p>
                                )}

                                {m.direction === 'inbound' && m.replyType === 'audio' ? (
                                  <div className="space-y-1.5 pr-4">
                                    {m.mediaProxyUrl && !m.mediaExpired ? (
                                      <div className="flex items-center gap-2 min-w-[210px] sm:min-w-[250px]">
                                        <span className="w-8 h-8 rounded-full bg-[#008069]/15 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 flex items-center justify-center shrink-0">
                                          <Mic className="w-4 h-4" />
                                        </span>
                                        <audio
                                          controls
                                          preload="metadata"
                                          src={m.mediaProxyUrl}
                                          className="h-8 w-full max-w-[190px] sm:max-w-[220px] accent-[#008069]"
                                        />
                                        {m.mediaDownloadUrl && (
                                          <a
                                            href={m.mediaDownloadUrl}
                                            download={m.mediaMeta?.fileName || 'voice-note.ogg'}
                                            onClick={(e) => e.stopPropagation()}
                                            data-tahoe-tooltip="Download audio"
                                            aria-label="Download audio"
                                            className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-slate-600 dark:text-zinc-200 hover:text-[#008069] dark:hover:text-emerald-300 ${
                                              isDarkMode ? styles.specularPillDark : styles.specularPillLight
                                            }`}
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-200">
                                        <span className="w-7 h-7 rounded-full bg-[#008069]/12 text-[#008069] dark:text-emerald-300 flex items-center justify-center shrink-0">
                                          <Mic className="w-3.5 h-3.5" />
                                        </span>
                                        <div className="min-w-0">
                                          <p className="font-semibold">Voice message</p>
                                          <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                            {m.wamid?.startsWith('wamid.demo')
                                              ? 'Demo thread audio placeholder'
                                              : 'Media unavailable (WhatsApp retains media for ~14 days)'}
                                          </p>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ) : m.direction === 'inbound' && m.replyType === 'image' ? (
                                  <div className="space-y-1.5 pr-4">
                                    {m.mediaProxyUrl && !m.mediaExpired ? (
                                      <div className="relative group/img inline-block max-w-[260px]">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setLightboxMedia({
                                              url: m.mediaProxyUrl!,
                                              downloadUrl: m.mediaDownloadUrl,
                                              title: m.mediaMeta?.fileName || 'Shared Image',
                                            });
                                          }}
                                          className="block rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-black/5 cursor-pointer hover:opacity-95 transition"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={m.mediaProxyUrl}
                                            alt={m.mediaMeta?.fileName || 'Shared WhatsApp image'}
                                            className="max-h-[240px] w-auto object-cover"
                                          />
                                        </button>
                                        {m.mediaDownloadUrl && (
                                          <a
                                            href={m.mediaDownloadUrl}
                                            download={m.mediaMeta?.fileName || 'image.jpg'}
                                            onClick={(e) => e.stopPropagation()}
                                            aria-label="Download image"
                                            className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white inline-flex items-center justify-center opacity-0 group-hover/img:opacity-100 [@media(pointer:coarse)]:opacity-95 transition"
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2 text-[11px] text-slate-600 dark:text-zinc-300">
                                        <FileText className="w-4 h-4 text-[#008069] dark:text-emerald-300 shrink-0" />
                                        <span>
                                          {m.mediaExpired
                                            ? 'Image expired from WhatsApp servers (14d limit)'
                                            : m.text}
                                        </span>
                                      </div>
                                    )}
                                    {m.text && !/^\[Image/i.test(m.text.trim()) && (
                                      <p className="text-[12.5px] text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed">
                                        {renderHighlightedText(m.text, inChatQuery)}
                                      </p>
                                    )}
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
                                ) : m.direction === 'inbound' && m.replyType === 'video' ? (
                                  <div className="space-y-1.5 pr-4">
                                    {m.mediaProxyUrl && !m.mediaExpired ? (
                                      <div className="space-y-1.5">
                                        <video
                                          controls
                                          playsInline
                                          preload="metadata"
                                          src={m.mediaProxyUrl}
                                          className="max-w-[260px] max-h-[220px] rounded-xl border border-black/10 dark:border-white/10 bg-black"
                                        />
                                        {m.mediaDownloadUrl && (
                                          <a
                                            href={m.mediaDownloadUrl}
                                            download={m.mediaMeta?.fileName || 'video.mp4'}
                                            onClick={(e) => e.stopPropagation()}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-300 hover:underline"
                                          >
                                            <Download className="w-3 h-3" />
                                            <span>Download Video</span>
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2 text-[11px] text-slate-600 dark:text-zinc-300">
                                        <Video className="w-4 h-4 text-[#008069] dark:text-emerald-300 shrink-0" />
                                        <span>Video unavailable (WhatsApp retains media for ~14 days)</span>
                                      </div>
                                    )}
                                    {m.text && !/^\[Video/i.test(m.text.trim()) && (
                                      <p className="text-[12.5px] text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed">
                                        {renderHighlightedText(m.text, inChatQuery)}
                                      </p>
                                    )}
                                  </div>
                                ) : m.direction === 'inbound' && m.replyType === 'document' ? (
                                  <div className="space-y-1.5 pr-4">
                                    {m.mediaDownloadUrl && !m.mediaExpired ? (
                                      <a
                                        href={m.mediaDownloadUrl}
                                        download={m.mediaMeta?.fileName || 'attachment.pdf'}
                                        onClick={(e) => e.stopPropagation()}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10 hover:bg-black/[0.07] dark:hover:bg-white/[0.12] transition max-w-[260px]"
                                      >
                                        <div className="w-8 h-8 rounded-lg bg-[#008069]/15 dark:bg-emerald-500/20 flex items-center justify-center shrink-0">
                                          <FileText className="w-4 h-4 text-[#008069] dark:text-emerald-300" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="text-[12px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                            {m.mediaMeta?.fileName || 'Document Attachment'}
                                          </div>
                                          <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                                            Tap to download
                                          </div>
                                        </div>
                                        <Download className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-300 shrink-0" />
                                      </a>
                                    ) : (
                                      <p className="text-[12.5px] text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed">
                                        {renderHighlightedText(m.text, inChatQuery)}
                                      </p>
                                    )}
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
                                ) : (
                                  <div className="space-y-1.5 pr-4">
                                    <p className="text-[12.5px] text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed">
                                      {renderHighlightedText(m.text, inChatQuery)}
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

                                <div
                                  className={`flex items-center justify-end gap-1.5 text-[10px] tabular-nums flex-wrap ${
                                    m.direction === 'outbound'
                                      ? 'text-slate-600/80 dark:text-teal-100/75'
                                      : 'text-slate-400 dark:text-zinc-500'
                                  }`}
                                >
                                  {m.isDemoSimulated && (
                                    <span className={`${getWeddingStatusClass('amber')} !px-1.5 !py-0.5 !text-[9px]`}>
                                      Demo
                                    </span>
                                  )}
                                  {m.isScheduled && <span>Scheduled ·</span>}
                                  <span>{formatChatClock(m.scheduledFor || m.createdAt, venueTimezone)}</span>
                                  {m.direction === 'outbound' &&
                                    (m.deliveryStatus === 'failed' ? (
                                      <>
                                        <span
                                          title={m.lastError || 'Delivery failed'}
                                          className="inline-flex items-center gap-0.5 text-rose-700 dark:text-rose-300 font-semibold"
                                        >
                                          <AlertCircle className="w-3 h-3" />
                                          Failed
                                        </span>
                                        {!effectiveReadOnly && activeThread && (
                                          <button
                                            type="button"
                                            data-wedding-mutating="true"
                                            onClick={() => {
                                              void retryMessage(activeThread, m).catch((err: any) =>
                                                showNotice(err?.message || 'Retry failed')
                                              );
                                            }}
                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[9.5px] font-semibold cursor-pointer"
                                          >
                                            <RotateCcw className="w-2.5 h-2.5" />
                                            Retry
                                          </button>
                                        )}
                                      </>
                                    ) : m.deliveryStatus === 'pending' ? (
                                      <Clock className="w-3 h-3 opacity-75" />
                                    ) : m.deliveryStatus === 'read' || m.deliveryStatus === 'delivered' ? (
                                      <CheckCheck
                                        className={`w-3.5 h-3.5 ${
                                          m.deliveryStatus === 'read' ? 'text-sky-600 dark:text-sky-300' : ''
                                        }`}
                                      />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    ))}
                                </div>

                                {hasReactions && (
                                  <div
                                    className={`absolute -bottom-3 ${
                                      m.direction === 'outbound' ? 'right-2.5' : 'left-2.5'
                                    } flex items-center gap-1`}
                                  >
                                    {m.plannerReaction && (
                                      <motion.button
                                        initial={{ scale: 0.7, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                        type="button"
                                        disabled={effectiveReadOnly}
                                        data-wedding-mutating="true"
                                        onClick={() => void handleToggleReaction(m, m.plannerReaction!)}
                                        title="Click to remove reaction"
                                        className={`h-5 px-1.5 rounded-full text-[11px] leading-none inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${
                                          isDarkMode ? styles.specularPillDark : styles.specularPillLight
                                        }`}
                                      >
                                        {m.plannerReaction}
                                      </motion.button>
                                    )}
                                    {m.guestReaction && (
                                      <motion.span
                                        initial={{ scale: 0.7, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                        title="Guest reaction"
                                        className={`h-5 px-1.5 rounded-full text-[11px] leading-none inline-flex items-center justify-center ${
                                          isDarkMode ? styles.specularPillDark : styles.specularPillLight
                                        }`}
                                      >
                                        {m.guestReaction}
                                      </motion.span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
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

              {/* Message Action Menu Popover (Reply, Copy, Forward, Update RSVP, Delete/Hide) */}
              <WeddingAnchoredPopover
                open={Boolean(msgMenuState)}
                onClose={() => setMsgMenuState(null)}
                anchorEl={msgMenuState?.anchorEl || null}
                preferredPlacement="bottom-end"
                width={208}
                ariaLabel="Message options"
              >
                {msgMenuState && (
                  <div className="p-1.5 space-y-0.5">
                    {msgMenuState.message.direction !== 'internal' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(msgMenuState.message);
                          setMsgMenuState(null);
                          window.requestAnimationFrame(() => focusComposerRef.current?.());
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center gap-2 cursor-pointer"
                      >
                        <CornerUpLeft className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Reply</span>
                      </button>
                    )}
                    {msgMenuState.message.direction !== 'internal' && (
                      <button
                        type="button"
                        disabled={effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => {
                          const targetMsg = msgMenuState.message;
                          const anchor = msgMenuState.anchorEl;
                          setMsgMenuState(null);
                          if (effectiveReadOnly) return;
                          setReactionMenu({ message: targetMsg, anchorEl: anchor });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center gap-2 cursor-pointer disabled:opacity-45"
                      >
                        <Smile className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>React to message</span>
                      </button>
                    )}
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
                    {msgMenuState.message.direction !== 'internal' && msgMenuState.message.text && (
                      <button
                        type="button"
                        disabled={effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => {
                          const textToForward = msgMenuState.message.text;
                          setMsgMenuState(null);
                          if (effectiveReadOnly) return;
                          setForwardModalText(textToForward);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center gap-2 cursor-pointer disabled:opacity-45"
                      >
                        <Forward className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Forward to Family</span>
                      </button>
                    )}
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
                    {msgMenuState.message.isScheduled && msgMenuState.message.rawId && (
                      <button
                        type="button"
                        disabled={effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => {
                          const jobId = msgMenuState.message.rawId!;
                          setMsgMenuState(null);
                          if (effectiveReadOnly) return;
                          void cancelScheduledMessage(jobId)
                            .then(() => showNotice('Scheduled message cancelled'))
                            .catch((err: any) =>
                              showNotice(err?.message || 'Could not cancel scheduled message')
                            );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-rose-500/10 text-left text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer disabled:opacity-45"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel Scheduled Send</span>
                      </button>
                    )}
                    {msgMenuState.message.rawId && (
                      <button
                        type="button"
                        disabled={effectiveReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => {
                          const msg = msgMenuState.message;
                          setMsgMenuState(null);
                          if (effectiveReadOnly || !msg.rawId) return;
                          const itemType =
                            msg.direction === 'internal'
                              ? 'internal_note'
                              : msg.direction === 'inbound'
                              ? 'inbound'
                              : 'outbound';
                          void removeChatItem({
                            itemType,
                            itemId: msg.rawId,
                            householdId: activeThread.householdId || undefined,
                          })
                            .then((res) =>
                              showNotice(
                                res.mode === 'deleted'
                                  ? 'Removed permanently'
                                  : 'Hidden from CRM view'
                              )
                            )
                            .catch((err: any) =>
                              showNotice(err?.message || 'Could not remove message')
                            );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-rose-500/10 text-left text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer disabled:opacity-45"
                      >
                        {msgMenuState.message.direction === 'internal' ||
                        msgMenuState.message.isScheduled ||
                        msgMenuState.message.deliveryStatus === 'failed' ? (
                          <>
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {msgMenuState.message.direction === 'internal'
                                ? 'Delete Note'
                                : 'Delete Draft / Failed'}
                            </span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hide from CRM view</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </WeddingAnchoredPopover>

              <div ref={feedEndRef} />
            </div>

            <MotionConfig reducedMotion="user">
              <AnimatePresence>
                {showJumpBottom && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.85, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.85, y: 8 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    type="button"
                    onClick={() => scrollFeedToBottom('smooth')}
                    style={{ bottom: composerHeight + 12 }}
                    aria-label="Scroll to latest message"
                    className={`absolute right-4 z-20 h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold shadow-lg cursor-pointer transition ${
                      isDarkMode ? styles.specularPillDark : styles.specularPillLight
                    } text-slate-800 dark:text-zinc-100`}
                  >
                    <ChevronDown className="w-4 h-4" />
                    {unreadBelowCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#008069] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {unreadBelowCount}
                      </span>
                    )}
                  </motion.button>
                )}
              </AnimatePresence>
            </MotionConfig>

            {/* Floating Bottom Composer Stack (ResizeObserver-tracked clearance) */}
            <div ref={composerWrapperRef} className="absolute bottom-0 inset-x-0 z-20">
              <WeddingComposerQuickBar
                thread={activeThread}
                weddingId={wedding?._id ? String(wedding._id) : undefined}
                weddingTitle={wedding?.title || 'Wedding Celebration'}
                ceremonies={ceremonies || []}
                venueTimezone={venueTimezone}
                templates={templates || []}
                customSnippets={snippets}
                scheduledCount={scheduledMessages.length}
                sending={sending}
                isReadOnly={effectiveReadOnly}
                isDarkMode={isDarkMode}
                compactDrawerMode={compactDrawerMode}
                consumeEscapeRef={composerEscapeRef}
                focusComposerRef={focusComposerRef}
                replyingTo={replyingTo}
                onClearReply={() => setReplyingTo(null)}
                onOpenSnippetsModal={() => setSnippetsModalOpen(true)}
                onOpenScheduledQueue={() => setScheduledModalOpen(true)}
                onAiDraft={async (mode, draftText) => {
                  try {
                    return await requestAiDraft({
                      familyName: activeThread.title,
                      draftText,
                      recentMessages: messages.slice(-6).map((m) => ({
                        direction: m.direction,
                        text: m.text,
                      })),
                      mode,
                    });
                  } catch (err: any) {
                    showNotice(err?.message || 'AI draft unavailable');
                    return '';
                  }
                }}
                onDraftChange={(threadKey, draftText) => {
                  setDraftByThread((prev) => {
                    if (draftText.trim()) {
                      if (prev[threadKey] === draftText) return prev;
                      return { ...prev, [threadKey]: draftText };
                    }
                    if (!(threadKey in prev)) return prev;
                    const { [threadKey]: _removed, ...rest } = prev;
                    return rest;
                  });
                }}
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
                    throw err;
                  } finally {
                    setSending(false);
                  }
                }}
              />
            </div>
          </>
        )}
      </section>

      {/* ── COLUMN 4: DOCKED / FLUSH FAMILY DETAILS DRAWER (Salon CustomerDrawer Parity) ── */}
      <MotionConfig reducedMotion="user">
        <AnimatePresence>
          {drawerOpen && Boolean(activeThread) && (
            compactDrawerMode ? (
              <motion.aside
                key="wedding-chats-compact-family-drawer"
                aria-label="Family chat details and RSVP drawer"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }}
                className={`absolute inset-0 z-30 w-full flex flex-col h-full select-none ${
                  isDarkMode ? styles.inspectorGlassDark : styles.inspectorGlassLight
                }`}
              >
                {familyDrawerBody}
              </motion.aside>
            ) : (
              <>
                <div
                  className="fixed inset-0 bg-black/[0.08] dark:bg-black/[0.2] z-[115] xl:hidden transition-opacity"
                  onClick={() => setDrawerOpen(false)}
                />
                <motion.aside
                  key="wedding-chats-docked-family-drawer"
                  aria-label="Family chat details and RSVP drawer"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 24 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }}
                  className={`fixed xl:static inset-y-0 right-0 z-[120] xl:z-20 w-full sm:w-[340px] xl:w-[320px] flex flex-col h-full shrink-0 select-none ${
                    isDarkMode ? styles.inspectorGlassDark : styles.inspectorGlassLight
                  }`}
                >
                  {familyDrawerBody}
                </motion.aside>
              </>
            )
          )}
        </AnimatePresence>
      </MotionConfig>
      <WeddingForwardMessageModal
        open={forwardModalText !== null}
        sourceText={forwardModalText || ''}
        threads={threads}
        sourceThreadKey={activeThread?.key}
        isDarkMode={isDarkMode}
        isReadOnly={effectiveReadOnly}
        onClose={() => setForwardModalText(null)}
        onForward={async (target, text) => {
          await forwardMessage({
            sourceText: text,
            targetHouseholdId: target.householdId || undefined,
            targetPhoneE164: target.phone,
          });
          showNotice(`Forwarded to ${target.title}`);
        }}
      />

      <WeddingSnippetsModal
        open={snippetsModalOpen}
        snippets={snippets}
        isDarkMode={isDarkMode}
        isReadOnly={effectiveReadOnly}
        onClose={() => setSnippetsModalOpen(false)}
        onCreate={createSnippet}
        onDelete={deleteSnippet}
      />

      <MotionConfig reducedMotion="user">
        <AnimatePresence>
          {scheduledModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[275] flex items-center justify-center p-4 bg-black/[0.14] dark:bg-black/[0.36] backdrop-blur-xs"
              onClick={() => setScheduledModalOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Scheduled WhatsApp queue"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md rounded-[24px] overflow-hidden flex flex-col max-h-[80vh] ${
                  isDarkMode ? styles.modalGlassDark : styles.modalGlassLight
                }`}
              >
                <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                      <CalendarClock className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Scheduled Messages ({scheduledMessages.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScheduledModalOpen(false)}
                    aria-label="Close scheduled queue"
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-500 dark:text-zinc-300 cursor-pointer ${
                      isDarkMode ? styles.specularPillDark : styles.specularPillLight
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 scrollbar-none">
                  {scheduledMessages.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">No pending scheduled sends.</p>
                  ) : (
                    scheduledMessages.map((sm) => (
                      <div
                        key={sm.id}
                        className="rounded-2xl border border-slate-200/75 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          <span className="tabular-nums">
                            Scheduled · {formatChatClock(sm.scheduledFor || sm.createdAt, venueTimezone)}
                          </span>
                          {sm.rawId && (
                            <button
                              type="button"
                              disabled={effectiveReadOnly}
                              data-wedding-mutating="true"
                              onClick={() => {
                                if (effectiveReadOnly || !sm.rawId) return;
                                void cancelScheduledMessage(sm.rawId)
                                  .then(() => showNotice('Scheduled message cancelled'))
                                  .catch((err: any) =>
                                    showNotice(err?.message || 'Could not cancel message')
                                  );
                              }}
                              className="h-7 px-2.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-semibold cursor-pointer disabled:opacity-45 transition"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-800 dark:text-zinc-100 whitespace-pre-wrap break-words">
                          {sm.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tahoe Full-Screen Media Lightbox */}
        <AnimatePresence>
          {lightboxMedia && (() => {
            const mediaImages = messages.filter(
              (msg) => msg.direction === 'inbound' && msg.replyType === 'image' && Boolean(msg.mediaProxyUrl) && !msg.mediaExpired
            );
            const currentIndex = mediaImages.findIndex((msg) => msg.mediaProxyUrl === lightboxMedia.url);
            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-[290] bg-black/82 backdrop-blur-sm flex flex-col items-center justify-center p-4"
                onClick={() => setLightboxMedia(null)}
                role="dialog"
                aria-modal="true"
                aria-label="Image preview"
              >
                <div
                  className="w-full max-w-4xl flex items-center justify-between mb-3 px-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-xs font-medium text-white/85 tabular-nums truncate pr-3">
                    {mediaImages.length > 0 && currentIndex >= 0
                      ? `Image ${currentIndex + 1} of ${mediaImages.length}`
                      : lightboxMedia.title || 'Image Preview'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {lightboxMedia.downloadUrl && (
                      <a
                        href={lightboxMedia.downloadUrl}
                        download={lightboxMedia.title || 'image.jpg'}
                        className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setLightboxMedia(null)}
                      aria-label="Close image preview"
                      className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <motion.div
                  initial={{ scale: 0.96, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.96, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="relative flex items-center justify-center w-full max-w-4xl max-h-[80vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {currentIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const prevImg = mediaImages[currentIndex - 1];
                        if (prevImg?.mediaProxyUrl) {
                          setLightboxMedia({
                            url: prevImg.mediaProxyUrl,
                            downloadUrl: prevImg.mediaDownloadUrl,
                            title: prevImg.mediaMeta?.fileName || 'Shared Image',
                          });
                        }
                      }}
                      className="absolute left-2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition"
                      aria-label="Previous image"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={lightboxMedia.url}
                    alt={lightboxMedia.title || 'Media preview'}
                    className="max-w-full max-h-[78vh] rounded-2xl object-contain shadow-2xl"
                  />
                  {currentIndex >= 0 && currentIndex < mediaImages.length - 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextImg = mediaImages[currentIndex + 1];
                        if (nextImg?.mediaProxyUrl) {
                          setLightboxMedia({
                            url: nextImg.mediaProxyUrl,
                            downloadUrl: nextImg.mediaDownloadUrl,
                            title: nextImg.mediaMeta?.fileName || 'Shared Image',
                          });
                        }
                      }}
                      className="absolute right-2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition"
                      aria-label="Next image"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  )}
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </MotionConfig>
      </div>
    </WeddingReadOnlyGuard>
  );
}

export default WeddingChatsView;
