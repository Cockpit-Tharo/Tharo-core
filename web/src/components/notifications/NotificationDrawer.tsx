'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AppNotification } from '@/hooks/useNotificationManager';
import {
  X,
  Bell,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Phone,
  Wallet,
  Sparkles,
  ShieldCheck,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  CheckCheck,
  Layers
} from 'lucide-react';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  unreadCount: number;
  permission: NotificationPermission;
  isSoundEnabled: boolean;
  onRequestPermission: () => Promise<string>;
  onToggleSound: () => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onSelectCustomer?: (customerPhoneOrId: string) => void;
  onTestNotification: () => void;
  isDarkMode?: boolean;
}

interface NotificationStackGroup {
  id: string;
  dayLabel: string;
  categoryLabel: string;
  appKey: string;
  icon: React.ReactNode;
  items: AppNotification[];
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  unreadCount,
  permission,
  isSoundEnabled,
  onRequestPermission,
  onToggleSound,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
  onSelectCustomer,
  onTestNotification,
  isDarkMode
}) => {
  const [filter, setFilter] = useState<'all' | 'message' | 'sla_breach' | 'system'>('all');
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isSlidingIn, setIsSlidingIn] = useState(false);
  const [expandedStackIds, setExpandedStackIds] = useState<Record<string, boolean>>({});

  // Hover expansion state for header pills (expanding on hover into "Read All" and "Clear All")
  const [isHoveringReadAll, setIsHoveringReadAll] = useState(false);
  const [isHoveringClearAll, setIsHoveringClearAll] = useState(false);

  // Scroll detection
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  // Slide-in and slide-out lifecycle transition (Apple fluid physical motion)
  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      const frame = requestAnimationFrame(() => {
        setIsSlidingIn(true);
      });
      return () => cancelAnimationFrame(frame);
    } else {
      setIsSlidingIn(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Toggle stack expansion / collapse
  const toggleStack = (groupId: string) => {
    setExpandedStackIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  // Filter notifications by selected tab
  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'message') return n.type === 'message';
      if (filter === 'sla_breach') return n.type === 'sla_breach';
      if (filter === 'system') return n.type === 'system' || n.type === 'wallet' || n.type === 'call';
      return true;
    });
  }, [notifications, filter]);

  const getIconForType = (type: AppNotification['type']) => {
    switch (type) {
      case 'message':
        return <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />;
      case 'sla_breach':
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />;
      case 'call':
        return <Phone className="w-3.5 h-3.5 text-indigo-500" />;
      case 'wallet':
        return <Wallet className="w-3.5 h-3.5 text-teal-500" />;
      default:
        return <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />;
    }
  };

  const getAppKeyForType = (type: AppNotification['type']) => {
    switch (type) {
      case 'message':
        return 'WHATSAPP';
      case 'sla_breach':
        return 'SLA ALERT';
      case 'call':
        return 'VOICE LOG';
      case 'wallet':
        return 'BILLING';
      default:
        return 'SYSTEM';
    }
  };

  const formatRelativeTime = (date: Date) => {
    const diffSeconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (diffSeconds < 60) return 'Just now';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return new Date(date).toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const formatDayHeader = (date: Date) => {
    const now = new Date();
    const d = new Date(date);
    if (now.toDateString() === d.toDateString()) {
      return 'Today';
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (yesterday.toDateString() === d.toDateString()) {
      return 'Yesterday';
    }
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  };

  // Group notifications into Stacks by Day & Channel
  const stackedGroups = useMemo<NotificationStackGroup[]>(() => {
    const groupsMap = new Map<string, NotificationStackGroup>();

    filtered.forEach((item) => {
      const day = formatDayHeader(item.timestamp);
      const appKey = getAppKeyForType(item.type);
      const groupKey = `${day}__${appKey}`;

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          id: groupKey,
          dayLabel: day,
          categoryLabel: appKey,
          appKey,
          icon: getIconForType(item.type),
          items: []
        });
      }

      groupsMap.get(groupKey)!.items.push(item);
    });

    return Array.from(groupsMap.values());
  }, [filtered]);

  // Scroll overflow check
  const checkScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const hasOverflow = el.scrollHeight > el.clientHeight + 4;
    setCanScrollUp(hasOverflow && el.scrollTop > 12);
    setCanScrollDown(hasOverflow && el.scrollTop + el.clientHeight < el.scrollHeight - 12);
  };

  useEffect(() => {
    checkScroll();
    const el = scrollContainerRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScroll);
    window.addEventListener('resize', checkScroll);
    return () => {
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [filtered, shouldRender, isSlidingIn, expandedStackIds]);

  const handleScrollUp = () => {
    scrollContainerRef.current?.scrollBy({ top: -160, behavior: 'smooth' });
  };

  const handleScrollDown = () => {
    scrollContainerRef.current?.scrollBy({ top: 160, behavior: 'smooth' });
  };

  // Dismiss a single notification
  const handleDismissNotification = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    onMarkAsRead(id);
  };

  // Dismiss all notifications in a stack
  const handleDismissStack = (e: React.MouseEvent, group: NotificationStackGroup) => {
    e.stopPropagation();
    group.items.forEach((item) => onMarkAsRead(item.id));
  };

  if (!shouldRender) return null;

  return (
    <>
      {/* ── CLICK-OUTSIDE DISMISS LAYER (Transparent, keeps workspace 100% visible) ── */}
      <div
        className="fixed inset-0 z-40 bg-transparent transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── FLOATING NOTIFICATION CENTER (NO outer rectangular enclosure or bounding box) ── */}
      <div
        className={`fixed top-14 sm:top-16 right-2.5 sm:right-5 z-50 w-[calc(100vw-1.25rem)] sm:w-[380px] max-w-sm flex flex-col gap-2.5 transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1) transform ${
          isSlidingIn
            ? 'translate-x-0 opacity-100'
            : 'translate-x-[115%] opacity-0 pointer-events-none'
        }`}
      >
        {/* ── 1. HEADER ROW (Permanently written OUTSIDE of boxes with ambient blur around pills) ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between px-1.5 pt-1 select-none shrink-0"
        >
          {/* Notification Center Title + Dynamic Count Badge with Ambient Feathered Blur */}
          <div className="relative flex items-center gap-2">
            <div
              className="pointer-events-none absolute -inset-x-3 -inset-y-1.5 -z-10 rounded-full backdrop-blur-xl bg-slate-900/8 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_100%)]"
              aria-hidden="true"
            />
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white drop-shadow-xs">
              Notification Center
            </h2>
            {notifications.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#008069] text-white shadow-xs animate-in zoom-in-95 duration-150">
                {unreadCount > 0 ? `${unreadCount} new` : `${notifications.length}`}
              </span>
            )}
          </div>

          {/* Right Action Pills: Read All & Clear All (Smooth hover expansion with ambient blur) */}
          <div className="flex items-center gap-1.5">
            {/* Double Check: Expands on hover into "Read All" */}
            {unreadCount > 0 && (
              <div className="relative">
                <div
                  className="pointer-events-none absolute -inset-2.5 -z-10 rounded-full backdrop-blur-xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onMouseEnter={() => setIsHoveringReadAll(true)}
                  onMouseLeave={() => setIsHoveringReadAll(false)}
                  onClick={onMarkAllAsRead}
                  className={`h-7 rounded-full flex items-center justify-center border shadow-xs transition-all duration-200 cursor-pointer backdrop-blur-xl ${
                    isHoveringReadAll
                      ? 'px-2.5 gap-1.5 bg-white/95 dark:bg-slate-800/95 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'w-7 bg-white/70 dark:bg-white/10 border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                  title="Mark all as read"
                  aria-label="Read All"
                >
                  <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                  {isHoveringReadAll && (
                    <span className="text-[11px] font-bold whitespace-nowrap animate-in fade-in duration-150">
                      Read All
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Clear All X Pill: Expands on hover into "Clear All" (matching Apple recording) */}
            <div className="relative">
              <div
                className="pointer-events-none absolute -inset-2.5 -z-10 rounded-full backdrop-blur-xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
                aria-hidden="true"
              />
              <button
                type="button"
                onMouseEnter={() => setIsHoveringClearAll(true)}
                onMouseLeave={() => setIsHoveringClearAll(false)}
                onClick={() => {
                  if (notifications.length > 0) {
                    onClearAll();
                  } else {
                    onClose();
                  }
                }}
                className={`h-7 rounded-full flex items-center justify-center border shadow-xs transition-all duration-200 cursor-pointer backdrop-blur-xl ${
                  isHoveringClearAll && notifications.length > 0
                    ? 'px-2.5 gap-1.5 bg-white/95 dark:bg-slate-800/95 border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400'
                    : 'w-7 bg-white/70 dark:bg-white/10 border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
                title={notifications.length > 0 ? 'Clear all notifications' : 'Close'}
                aria-label="Clear All"
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                {isHoveringClearAll && notifications.length > 0 && (
                  <span className="text-[11px] font-bold whitespace-nowrap animate-in fade-in duration-150">
                    Clear All
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── 2. ROW 2: ENABLE PUSH (LEFT) & CHIME ON (RIGHT) PILLS (With concentrated ambient blur) ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between gap-2 px-1 select-none shrink-0"
        >
          {/* Enable Push Status Pill */}
          <div className="relative">
            <div
              className="pointer-events-none absolute -inset-2.5 -z-10 rounded-full backdrop-blur-xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
              aria-hidden="true"
            />
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200/70 dark:border-white/10 backdrop-blur-xl bg-white/75 dark:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              {permission === 'granted' ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-bold truncate">Push Active</span>
              ) : (
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="font-bold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer truncate"
                >
                  Enable Push
                </button>
              )}
            </div>
          </div>

          {/* Chime Sound Toggle Pill */}
          <div className="relative">
            <div
              className="pointer-events-none absolute -inset-2.5 -z-10 rounded-full backdrop-blur-xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onToggleSound}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border backdrop-blur-xl text-[11px] font-semibold transition cursor-pointer shadow-xs active:scale-95 ${
                isSoundEnabled
                  ? 'border-emerald-300/80 dark:border-emerald-800/80 bg-white/80 dark:bg-white/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-slate-800/60 text-slate-500'
              }`}
            >
              {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{isSoundEnabled ? 'Chime ON' : 'Muted'}</span>
            </button>
          </div>
        </div>

        {/* ── 3. ROW 3: CATEGORY FILTER PILLS + TEST BUTTON ALONGSIDE (Overlapping blur creates high concentration) ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between gap-1.5 px-1 pb-1 select-none shrink-0"
        >
          {/* Category Filter Pills (Each with feathered radial blur) */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {(['all', 'message', 'sla_breach', 'system'] as const).map((tab) => (
              <div key={tab} className="relative shrink-0">
                <div
                  className="pointer-events-none absolute -inset-2 -z-10 rounded-full backdrop-blur-xl bg-slate-900/12 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer capitalize border active:scale-95 ${
                    filter === tab
                      ? 'bg-[#008069] text-white border-transparent shadow-xs'
                      : 'bg-white/70 dark:bg-white/10 border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-white/90 dark:hover:bg-white/20'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'message' ? 'Chats' : tab === 'sla_breach' ? 'SLA' : 'System'}
                </button>
              </div>
            ))}
          </div>

          {/* Test Trigger Button Alongside */}
          <div className="relative shrink-0">
            <div
              className="pointer-events-none absolute -inset-2.5 -z-10 rounded-full backdrop-blur-xl bg-slate-900/12 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onTestNotification}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200/60 dark:border-white/10 backdrop-blur-xl bg-white/70 dark:bg-white/10 text-[10.5px] font-semibold text-teal-600 dark:text-teal-400 hover:bg-white/90 dark:hover:bg-white/20 transition cursor-pointer shadow-xs active:scale-95"
              title="Dispatch simulated lead alert"
            >
              <Sparkles className="w-3 h-3" />
              <span>Test</span>
            </button>
          </div>
        </div>

        {/* ── 4. NOTIFICATION STACKS CONTAINER WITH SCROLL BUTTONS & GENIE HOVER ── */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          {/* Scroll Up Floating Button */}
          {canScrollUp && (
            <div className="absolute top-1 inset-x-0 flex justify-center z-30 pointer-events-none animate-in fade-in duration-150">
              <button
                type="button"
                onClick={handleScrollUp}
                className="pointer-events-auto flex items-center gap-1 px-3 py-1 rounded-full bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 text-[10.5px] font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-md"
              >
                <ChevronUp className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span>Scroll Up</span>
              </button>
            </div>
          )}

          {/* Scrollable Area for Stacks */}
          <div
            ref={scrollContainerRef}
            className="overflow-y-auto space-y-4 max-h-[65vh] pr-0.5 scrollbar-none pb-2 pt-0.5"
          >
            {stackedGroups.length === 0 ? (
              /* Empty State Liquid Glass Box */
              <div className="relative">
                <div
                  className="pointer-events-none absolute -inset-3 -z-10 rounded-3xl backdrop-blur-2xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_100%)]"
                  aria-hidden="true"
                />
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`rounded-2xl p-6 border shadow-lg backdrop-blur-2xl flex flex-col items-center justify-center text-center transition-all ${
                    isDarkMode
                      ? 'bg-[#151e28]/80 border-white/10 text-slate-300'
                      : 'bg-white/80 border-white/70 text-slate-600'
                  }`}
                >
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2 shadow-2xs">
                    <Bell className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">All Caught Up</p>
                  <p className="text-[10.5px] text-slate-400 dark:text-slate-500 max-w-xs mt-0.5">
                    New WhatsApp leads, urgent SLA alerts and system notices will stack here automatically.
                  </p>
                </div>
              </div>
            ) : (
              stackedGroups.map((group) => {
                const isExpanded = !!expandedStackIds[group.id];
                const hasMultiple = group.items.length > 1;
                const topItem = group.items[0];

                return (
                  <div key={group.id} className="relative group/stack">
                    {/* Day / Time Label Header with Show Less Option */}
                    <div className="px-1.5 pb-1 flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider select-none">
                      <span>{group.dayLabel}</span>
                      {isExpanded && hasMultiple && (
                        <button
                          type="button"
                          onClick={() => toggleStack(group.id)}
                          className="text-[10px] font-extrabold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer capitalize"
                        >
                          Show Less
                        </button>
                      )}
                    </div>

                    {/* ── IF EXPANDED: Show all notifications in that group unfolded ── */}
                    {isExpanded && hasMultiple ? (
                      <div className="flex flex-col gap-2.5 animate-in fade-in zoom-in-95 duration-200">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            className="relative"
                          >
                            <div
                              className="pointer-events-none absolute -inset-3 -z-10 rounded-3xl backdrop-blur-xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_100%)]"
                              aria-hidden="true"
                            />
                            <div
                              onClick={() => onMarkAsRead(item.id)}
                              className={`relative rounded-2xl p-3 border shadow-md backdrop-blur-2xl transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.98] border-white/60 dark:border-white/10 ${
                                isDarkMode
                                  ? 'bg-[#151e28]/85 text-slate-100 shadow-black/40'
                                  : 'bg-white/85 text-[#111b21] shadow-slate-900/10'
                              }`}
                            >
                              {/* Card Header: Upper Left Cross (X) Sign + App Info + Timestamp */}
                              <div className="flex items-center justify-between pb-1 text-[10px]">
                                <div className="flex items-center gap-1.5">
                                  {/* Individual Cross Sign (X) in Left Upper Corner */}
                                  <button
                                    type="button"
                                    onClick={(e) => handleDismissNotification(e, item.id)}
                                    className="w-5 h-5 rounded-full flex items-center justify-center bg-slate-200/80 dark:bg-white/15 text-slate-400 hover:bg-rose-500 hover:text-white transition-all cursor-pointer shadow-2xs mr-0.5 shrink-0"
                                    title="Dismiss notification"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                  <div className="w-4.5 h-4.5 rounded-md bg-emerald-500/15 flex items-center justify-center shrink-0">
                                    {getIconForType(item.type)}
                                  </div>
                                  <span className="font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                                    {group.appKey}
                                  </span>
                                </div>
                                <span className="text-slate-400 text-[9.5px]">
                                  {formatRelativeTime(item.timestamp)}
                                </span>
                              </div>

                              {/* Card Content */}
                              <div className="pt-0.5">
                                <div className="flex items-center gap-1.5">
                                  <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                                    {item.title}
                                  </h3>
                                  {!item.read && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-relaxed">
                                  {item.body}
                                </p>
                              </div>

                              {/* Card Action Footer */}
                              {item.customerName && (
                                <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px]">
                                  <span className="font-mono text-slate-400 truncate">
                                    {item.customerName}
                                  </span>
                                  {onSelectCustomer && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onClose();
                                        onSelectCustomer(item.customerId || item.phone || '');
                                      }}
                                      className="flex items-center gap-1 font-bold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                                    >
                                      <span>Open Chat</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* ── IF COLLAPSED: Apple Stack Deck with Layered Card Edges (Matching Image 8) ── */
                      <div className="relative">
                        {/* Ambient Halo Blur around Card Stack (NO bounding box, feathered radial outwards) */}
                        <div
                          className="pointer-events-none absolute -inset-3.5 -z-10 rounded-3xl backdrop-blur-2xl bg-slate-900/12 dark:bg-black/30 [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_100%)]"
                          aria-hidden="true"
                        />

                        {/* Stacked Edge 2 (Bottom layer peeking out) */}
                        {group.items.length >= 3 && (
                          <div
                            className={`absolute -bottom-2.5 inset-x-4 h-4 rounded-2xl border shadow-xs -z-20 transition-all duration-200 ${
                              isDarkMode
                                ? 'bg-[#151e28]/50 border-white/5 shadow-black/20'
                                : 'bg-white/50 border-white/40 shadow-slate-900/5'
                            }`}
                          />
                        )}

                        {/* Stacked Edge 1 (Middle layer peeking out) */}
                        {group.items.length >= 2 && (
                          <div
                            className={`absolute -bottom-1.5 inset-x-2 h-4 rounded-2xl border shadow-sm -z-10 transition-all duration-200 ${
                              isDarkMode
                                ? 'bg-[#151e28]/70 border-white/10 shadow-black/30'
                                : 'bg-white/70 border-white/60 shadow-slate-900/10'
                            }`}
                          />
                        )}

                        {/* Top Card in Stack (Genie hover effect, no green border) */}
                        <div
                          onClick={() => {
                            if (hasMultiple) {
                              toggleStack(group.id);
                            } else {
                              onMarkAsRead(topItem.id);
                            }
                          }}
                          className={`relative rounded-2xl p-3 border shadow-md backdrop-blur-2xl transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.98] border-white/60 dark:border-white/10 ${
                            isDarkMode
                              ? 'bg-[#151e28]/85 text-slate-100 shadow-black/40'
                              : 'bg-white/85 text-[#111b21] shadow-slate-900/10'
                          }`}
                        >
                          {/* Card Header: Upper Left Cross Sign (X) + App Info + Timestamp */}
                          <div className="flex items-center justify-between pb-1 text-[10px]">
                            <div className="flex items-center gap-1.5">
                              {/* Individual Cross Sign in Left Upper Corner */}
                              <button
                                type="button"
                                onClick={(e) => hasMultiple ? handleDismissStack(e, group) : handleDismissNotification(e, topItem.id)}
                                className="w-5 h-5 rounded-full flex items-center justify-center bg-slate-200/80 dark:bg-white/15 text-slate-400 hover:bg-rose-500 hover:text-white transition-all cursor-pointer shadow-2xs mr-0.5 shrink-0"
                                title={hasMultiple ? 'Dismiss stack' : 'Dismiss notification'}
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                              <div className="w-4.5 h-4.5 rounded-md bg-emerald-500/15 flex items-center justify-center shrink-0">
                                {getIconForType(topItem.type)}
                              </div>
                              <span className="font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                                {group.appKey}
                              </span>
                            </div>
                            <span className="text-slate-400 text-[9.5px]">
                              {formatRelativeTime(topItem.timestamp)}
                            </span>
                          </div>

                          {/* Title & Body Preview */}
                          <div className="pt-0.5">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                                {topItem.title}
                              </h3>
                              {!topItem.read && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-relaxed">
                              {topItem.body}
                            </p>
                          </div>

                          {/* Stack Expand Hint / Action Footer */}
                          <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px]">
                            {hasMultiple ? (
                              <span className="font-bold text-[#008069] dark:text-emerald-400 flex items-center gap-1">
                                <Layers className="w-3 h-3" />
                                <span>{group.items.length - 1} more notification{group.items.length - 1 > 1 ? 's' : ''}</span>
                              </span>
                            ) : (
                              <span className="font-mono text-slate-400 truncate">
                                {topItem.customerName || 'Direct Alert'}
                              </span>
                            )}

                            {hasMultiple ? (
                              <span className="text-[9.5px] text-slate-400 group-hover/stack:text-[#008069] dark:group-hover/stack:text-emerald-400 font-semibold transition-colors">
                                Unfold Stack
                              </span>
                            ) : (
                              onSelectCustomer && topItem.customerName && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onClose();
                                    onSelectCustomer(topItem.customerId || topItem.phone || '');
                                  }}
                                  className="flex items-center gap-1 font-bold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  <span>Open Chat</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* ── 5. BOTTOM "X MORE NOTIFICATIONS" PILL (Matching Image 8 with ambient blur) ── */}
            {filtered.length > 5 && (
              <div className="pt-2 pb-1 flex justify-center">
                <div className="relative">
                  <div
                    className="pointer-events-none absolute -inset-3 -z-10 rounded-full backdrop-blur-xl bg-slate-900/10 dark:bg-black/25 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_100%)]"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // Expand all stacks
                      const allExpanded: Record<string, boolean> = {};
                      stackedGroups.forEach((g) => {
                        allExpanded[g.id] = true;
                      });
                      setExpandedStackIds(allExpanded);
                    }}
                    className="px-4 py-1.5 rounded-full bg-white/75 dark:bg-white/10 backdrop-blur-xl border border-white/60 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 shadow-md hover:bg-white/95 dark:hover:bg-white/20 transition-all cursor-pointer active:scale-95"
                  >
                    {filtered.length} more notifications
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Scroll Down Floating Button */}
          {canScrollDown && (
            <div className="absolute bottom-1 inset-x-0 flex justify-center z-30 pointer-events-none animate-in fade-in duration-150">
              <button
                type="button"
                onClick={handleScrollDown}
                className="pointer-events-auto flex items-center gap-1 px-3 py-1 rounded-full bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 text-[10.5px] font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-md"
              >
                <ChevronDown className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span>Scroll Down</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
