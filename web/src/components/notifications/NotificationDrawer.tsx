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
  onDismissNotification?: (id: string) => void;
  onDismissStack?: (ids: string[]) => void;
  onSelectCustomer?: (customerPhoneOrId: string) => void;
  onNotificationClick?: (notification: AppNotification) => void;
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
  onDismissNotification,
  onDismissStack,
  onSelectCustomer,
  onNotificationClick,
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

  // Dismiss / Clear a single notification
  const handleDismissNotification = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (onDismissNotification) {
      onDismissNotification(id);
    } else {
      onMarkAsRead(id);
    }
  };

  // Dismiss / Clear all notifications in a stack
  const handleDismissStack = (e: React.MouseEvent, group: NotificationStackGroup) => {
    e.stopPropagation();
    if (onDismissStack) {
      onDismissStack(group.items.map((item) => item.id));
    } else {
      group.items.forEach((item) => onMarkAsRead(item.id));
    }
  };

  // Open target lead or page for a notification (Per Image 3)
  const handleOpenNotificationTarget = (e: React.MouseEvent, item: AppNotification) => {
    e.stopPropagation();
    onMarkAsRead(item.id);
    onClose();
    if (onNotificationClick) {
      onNotificationClick(item);
    } else if (onSelectCustomer) {
      onSelectCustomer(item.customerId || item.phone || item.customerName || '');
    } else if (item.actionUrl) {
      window.location.href = item.actionUrl;
    }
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

      {/* ── AMBIENT GAUSSIAN BLUR FIELD (Variable center between pills and stack, fading out smoothly on all sides) ── */}
      <div
        className={`fixed inset-0 z-45 pointer-events-none transition-opacity duration-300 ${isSlidingIn ? 'opacity-100' : 'opacity-0'
          }`}
        style={{
          backdropFilter: 'blur(36px)',
          WebkitBackdropFilter: 'blur(36px)',
          backgroundColor: isDarkMode ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.60)',
          WebkitMaskImage: 'radial-gradient(ellipse 260px 480px at calc(100% - 195px) 320px, rgba(0,0,0,1) 0%, rgba(0,0,0,0.95) 55%, rgba(0,0,0,0.4) 80%, transparent 100%)',
          maskImage: 'radial-gradient(ellipse 260px 480px at calc(100% - 195px) 320px, rgba(0,0,0,1) 0%, rgba(0,0,0,0.95) 55%, rgba(0,0,0,0.4) 80%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      {/* ── FLOATING NOTIFICATION CENTER (Right-anchored with minimal but comfortable gap) ── */}
      <div
        className={`fixed top-14 sm:top-16 right-2 sm:right-3.5 z-50 w-full sm:w-[380px] max-w-[calc(100vw-1rem)] flex flex-col gap-2.5 transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1) pointer-events-none transform ${isSlidingIn
          ? 'translate-x-0 opacity-100'
          : 'translate-x-[115%] opacity-0'
          }`}
      >
        {/* ── 1. HEADER ROW (Permanently written OUTSIDE of the boxes with count badge & expanding pills) ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[370px] ml-auto mr-1 flex items-center justify-between px-1.5 pt-1 select-none shrink-0"
        >
          {/* Notification Center Title + Pill Badge */}
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white drop-shadow-xs">
              Notification Center
            </h2>
            {notifications.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#008069] text-white shadow-xs animate-in zoom-in-95 duration-150">
                {unreadCount > 0 ? `${unreadCount} new` : `${notifications.length}`}
              </span>
            )}
          </div>

          {/* Right Action Pills: Read All & Clear All (Smooth hover expansion) */}
          <div className="flex items-center gap-1.5">
            {/* Double Check: Expands on hover into "Read All" */}
            {unreadCount > 0 && (
              <button
                type="button"
                onMouseEnter={() => setIsHoveringReadAll(true)}
                onMouseLeave={() => setIsHoveringReadAll(false)}
                onClick={onMarkAllAsRead}
                className={`h-7 rounded-full flex items-center justify-center border shadow-2xs transition-all duration-200 cursor-pointer backdrop-blur-xl ${isHoveringReadAll
                  ? 'px-2.5 gap-1.5 bg-white dark:bg-slate-800 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'w-7 bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300'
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
            )}

            {/* Clear All X Pill: Expands on hover into "Clear All" (matching Apple recording) */}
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
              className={`h-7 rounded-full flex items-center justify-center border shadow-2xs transition-all duration-200 cursor-pointer backdrop-blur-xl ${isHoveringClearAll && notifications.length > 0
                ? 'px-2.5 gap-1.5 bg-white dark:bg-slate-800 border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400'
                : 'w-7 bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300'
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

        {/* ── 2. ROW 2: ENABLE PUSH (LEFT) & CHIME ON (RIGHT) PILLS ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[370px] ml-auto mr-1 flex items-center justify-between gap-2 px-1 select-none shrink-0"
        >
          {/* Enable Push Status Pill */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-xl bg-white/95 dark:bg-slate-800/95 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shadow-2xs">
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

          {/* Chime Sound Toggle Pill */}
          <button
            type="button"
            onClick={onToggleSound}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border backdrop-blur-xl text-[11px] font-semibold transition cursor-pointer shadow-2xs active:scale-95 ${isSoundEnabled
              ? 'border-emerald-300 dark:border-emerald-700 bg-white/95 dark:bg-slate-800/95 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200/80 dark:border-slate-700/80 bg-white/95 dark:bg-slate-800/95 text-slate-500'
              }`}
          >
            {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{isSoundEnabled ? 'Chime ON' : 'Muted'}</span>
          </button>
        </div>

        {/* ── 3. ROW 3: CATEGORY FILTER PILLS + TEST BUTTON ALONGSIDE ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[370px] ml-auto mr-1 flex items-center justify-between gap-1.5 px-1 pb-1 select-none shrink-0"
        >
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {(['all', 'message', 'sla_breach', 'system'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer capitalize shrink-0 border active:scale-95 ${filter === tab
                  ? 'bg-[#008069] text-white border-transparent shadow-xs font-bold'
                  : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-750'
                  }`}
              >
                {tab === 'all' ? 'All' : tab === 'message' ? 'Chats' : tab === 'sla_breach' ? 'SLA' : 'System'}
              </button>
            ))}
          </div>

          {/* Test Trigger Button Alongside */}
          <button
            type="button"
            onClick={onTestNotification}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-xl bg-white dark:bg-slate-800 text-[10.5px] font-semibold text-teal-600 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-750 transition cursor-pointer shadow-2xs active:scale-95 shrink-0"
            title="Dispatch simulated lead alert"
          >
            <Sparkles className="w-3 h-3" />
            <span>Test</span>
          </button>
        </div>

        {/* ── 4. NOTIFICATION STACKS CONTAINER WITH SCROLL BUTTONS & GENIE HOVER ── */}
        <div className="relative flex-1 min-h-0 flex flex-col w-full">
          {/* Scroll Up Floating Button */}
          {canScrollUp && (
            <div className="absolute top-1 inset-x-0 flex justify-center z-30 pointer-events-none animate-in fade-in duration-150">
              <button
                type="button"
                onClick={handleScrollUp}
                className="pointer-events-auto flex items-center gap-1 px-3 py-1 rounded-full bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 text-[10.5px] font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-2xl"
              >
                <ChevronUp className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span>Scroll Up</span>
              </button>
            </div>
          )}

          {/* Scrollable Area for Stacks: Transparent buffer & deep bottom runway */}
          <div
            ref={scrollContainerRef}
            className="overflow-y-auto space-y-4 max-h-[78vh] px-2 sm:px-3 pt-2 pb-24 sm:pb-32 scrollbar-none"
          >
            {stackedGroups.length === 0 ? (
              /* Empty State Liquid Glass Box */
              <div
                onClick={(e) => e.stopPropagation()}
                className={`pointer-events-auto w-full max-w-[370px] ml-auto mr-1 rounded-2xl p-6 border shadow-lg backdrop-blur-3xl flex flex-col items-center justify-center text-center transition-all ${isDarkMode
                  ? 'bg-[#151e28]/85 border-white/10 text-slate-300'
                  : 'bg-white/85 border-white/70 text-slate-600'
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
            ) : (
              stackedGroups.map((group) => {
                const isExpanded = !!expandedStackIds[group.id];
                const hasMultiple = group.items.length > 1;
                const topItem = group.items[0];

                return (
                  <div key={group.id} className="relative group/stack pointer-events-auto w-full max-w-[370px] ml-auto mr-1">
                    {/* Day / Time Label Header with Show Less Pill (Per User Request) */}
                    <div className="px-1.5 pb-1 flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider select-none">
                      <span>{group.dayLabel}</span>
                      {isExpanded && hasMultiple && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleStack(group.id);
                          }}
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/90 dark:bg-slate-800/90 border border-emerald-300 dark:border-emerald-700/60 text-[#008069] dark:text-emerald-400 shadow-2xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-all cursor-pointer flex items-center gap-1 active:scale-95 select-none"
                          title="Fold stack"
                        >
                          <span>Show Less</span>
                          <ChevronUp className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>

                    {/* ── IF EXPANDED: Show all notifications in that group unfolded ── */}
                    {isExpanded && hasMultiple ? (
                      <div className="flex flex-col gap-2.5 animate-in fade-in zoom-in-95 duration-200">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            className={`group/card relative rounded-2xl p-3 border backdrop-blur-3xl transition-all duration-200 ease-out border-white/60 dark:border-white/10 ${isDarkMode
                              ? 'bg-[#151e28]/85 text-slate-100 shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5),0_16px_40px_-4px_rgba(0,0,0,0.65),0_32px_68px_-8px_rgba(0,0,0,0.8)]'
                              : 'bg-white/85 text-[#111b21] shadow-[0_4px_24px_-2px_rgba(15,23,42,0.08),0_14px_36px_-4px_rgba(15,23,42,0.11),0_28px_60px_-8px_rgba(15,23,42,0.13)]'
                              }`}
                          >
                            {/* Curved Corner Dismiss (X) Pill: Appears on hover over the card */}
                            <button
                              type="button"
                              onClick={(e) => handleDismissNotification(e, item.id)}
                              className="absolute -top-2.5 -left-2.5 z-30 w-5.5 h-5.5 rounded-full flex items-center justify-center bg-slate-800/90 dark:bg-slate-700/90 text-white hover:bg-rose-600 dark:hover:bg-rose-500 shadow-md transition-all duration-200 cursor-pointer opacity-0 group-hover/card:opacity-100 scale-90 group-hover/card:scale-100 border border-white/40 active:scale-90"
                              title="Clear notification"
                              aria-label="Clear notification"
                            >
                              <X className="w-2.5 h-2.5 stroke-[2.5]" />
                            </button>

                            {/* Card Header: App Info + Timestamp - Clicking here folds stack back (Per Image 2) */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleStack(group.id);
                              }}
                              className="flex items-center justify-between pb-1.5 text-[10px] cursor-pointer group/header select-none hover:opacity-85 transition-opacity"
                              title="Click header row to fold stack back"
                            >
                              <div className="flex items-center gap-1.5">
                                <div className="w-4.5 h-4.5 rounded-md bg-emerald-500/15 flex items-center justify-center shrink-0">
                                  {getIconForType(item.type)}
                                </div>
                                <span className="font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400 group-hover/header:text-[#008069] dark:group-hover/header:text-emerald-400 transition-colors">
                                  {group.appKey}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-400 text-[9.5px]">
                                  {formatRelativeTime(item.timestamp)}
                                </span>
                                <span className="w-4 h-4 rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-400 group-hover/header:bg-emerald-100 dark:group-hover/header:bg-emerald-950/60 group-hover/header:text-emerald-600 dark:group-hover/header:text-emerald-400 transition-all">
                                  <ChevronUp className="w-2.5 h-2.5" />
                                </span>
                              </div>
                            </div>

                            {/* Card Content & Lead Target - Clicking here opens that particular page and lead (Per Image 3) */}
                            <div
                              onClick={(e) => handleOpenNotificationTarget(e, item)}
                              className="cursor-pointer group/body pt-0.5 rounded-xl hover:bg-black/[0.025] dark:hover:bg-white/[0.025] transition-colors -mx-1 px-1"
                              title={`Open lead: ${item.customerName || item.title}`}
                            >
                              <div className="flex items-center gap-1.5">
                                <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-tight group-hover/body:text-[#008069] dark:group-hover/body:text-emerald-400 transition-colors">
                                  {item.title}
                                </h3>
                                {!item.read && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-relaxed">
                                {item.body}
                              </p>

                              {/* Card Action Footer */}
                              {item.customerName && (
                                <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px]">
                                  <span className="font-mono text-slate-400 truncate group-hover/body:text-slate-600 dark:group-hover/body:text-slate-300">
                                    {item.customerName}
                                  </span>
                                  <div className="flex items-center gap-1 font-bold text-[#008069] dark:text-emerald-400 group-hover/body:underline">
                                    <span>Open Chat</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* ── IF COLLAPSED: Apple Stack Deck with Ambient Shadow Below Layers (Per Point 3) ── */
                      <div className="relative group/deck">
                        {/* Stacked Edge 2 (Bottom layer peeking out - 3+ items: holds multi-tier ambient shadow) */}
                        {group.items.length >= 3 && (
                          <div
                            className={`absolute -bottom-2.5 inset-x-3.5 h-5 rounded-2xl backdrop-blur-2xl -z-20 transition-all duration-200 border border-white/40 dark:border-white/5 ${isDarkMode
                              ? 'bg-[#151e28]/70 shadow-[0_8px_24px_-2px_rgba(0,0,0,0.5),0_18px_40px_-4px_rgba(0,0,0,0.65),0_32px_64px_-8px_rgba(0,0,0,0.8)]'
                              : 'bg-white/75 shadow-[0_8px_24px_-2px_rgba(15,23,42,0.08),0_18px_40px_-4px_rgba(15,23,42,0.11),0_32px_64px_-8px_rgba(15,23,42,0.13)]'
                              }`}
                          />
                        )}

                        {/* Stacked Edge 1 (Middle layer peeking out - 2+ items: holds ambient shadow if only 2 items) */}
                        {group.items.length >= 2 && (
                          <div
                            className={`absolute -bottom-1.25 inset-x-2 h-4.5 rounded-2xl backdrop-blur-2xl -z-10 transition-all duration-200 border border-white/50 dark:border-white/10 ${isDarkMode
                              ? `bg-[#151e28]/80 ${group.items.length === 2 ? 'shadow-[0_8px_24px_-2px_rgba(0,0,0,0.5),0_18px_40px_-4px_rgba(0,0,0,0.65),0_32px_64px_-8px_rgba(0,0,0,0.8)]' : 'shadow-xs'}`
                              : `bg-white/85 ${group.items.length === 2 ? 'shadow-[0_8px_24px_-2px_rgba(15,23,42,0.08),0_18px_40px_-4px_rgba(15,23,42,0.11),0_32px_64px_-8px_rgba(15,23,42,0.13)]' : 'shadow-xs'}`
                              }`}
                          />
                        )}

                        {/* Top Card in Stack (Zero heavy downward shadow when stacked so under-cards remain bright) */}
                        <div
                          className={`relative rounded-2xl p-3 border backdrop-blur-3xl transition-all duration-200 ease-out border-white/60 dark:border-white/10 ${
                            hasMultiple
                              ? (isDarkMode
                                  ? 'bg-[#151e28]/90 text-slate-100 shadow-xs'
                                  : 'bg-white/90 text-[#111b21] shadow-xs')
                              : (isDarkMode
                                  ? 'bg-[#151e28]/85 hover:bg-[#1a2533]/92 text-slate-100 shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5),0_16px_40px_-4px_rgba(0,0,0,0.65),0_32px_68px_-8px_rgba(0,0,0,0.8)] hover:shadow-[0_8px_32px_-2px_rgba(0,0,0,0.6),0_24px_52px_-4px_rgba(0,0,0,0.75),0_44px_88px_-8px_rgba(0,0,0,0.9)]'
                                  : 'bg-white/85 hover:bg-white/92 text-[#111b21] shadow-[0_4px_24px_-2px_rgba(15,23,42,0.08),0_14px_36px_-4px_rgba(15,23,42,0.11),0_28px_60px_-8px_rgba(15,23,42,0.13)] hover:shadow-[0_8px_32px_-2px_rgba(15,23,42,0.10),0_22px_48px_-4px_rgba(15,23,42,0.15),0_40px_80px_-8px_rgba(15,23,42,0.17)]')
                          }`}
                        >
                          {/* Curved Corner Dismiss (X) Pill: Appears on hover over stack to clear */}
                          <button
                            type="button"
                            onClick={(e) => hasMultiple ? handleDismissStack(e, group) : handleDismissNotification(e, topItem.id)}
                            className="absolute -top-2.5 -left-2.5 z-30 w-5.5 h-5.5 rounded-full flex items-center justify-center bg-slate-800/90 dark:bg-slate-700/90 text-white hover:bg-rose-600 dark:hover:bg-rose-500 shadow-md transition-all duration-200 cursor-pointer opacity-0 group-hover/deck:opacity-100 scale-90 group-hover/deck:scale-100 border border-white/40 active:scale-90"
                            title={hasMultiple ? "Clear all notifications in stack" : "Clear notification"}
                            aria-label="Clear notification stack"
                          >
                            <X className="w-2.5 h-2.5 stroke-[2.5]" />
                          </button>

                          {/* Card Header: App Info + Timestamp - Clicking header toggles/expands stack */}
                          <div
                            onClick={(e) => {
                              if (hasMultiple) {
                                e.stopPropagation();
                                toggleStack(group.id);
                              }
                            }}
                            className={`flex items-center justify-between pb-1 text-[10px] select-none ${hasMultiple ? 'cursor-pointer hover:opacity-85' : ''}`}
                            title={hasMultiple ? 'Click header to toggle stack' : undefined}
                          >
                            <div className="flex items-center gap-1.5">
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

                          {/* Card Content & Lead Target - Clicking here opens that particular page and lead (Per Image 3) */}
                          <div
                            onClick={(e) => handleOpenNotificationTarget(e, topItem)}
                            className="cursor-pointer group/body pt-0.5 rounded-xl hover:bg-black/[0.025] dark:hover:bg-white/[0.025] transition-colors -mx-1 px-1"
                            title={`Open lead: ${topItem.customerName || topItem.title}`}
                          >
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate group-hover/body:text-[#008069] dark:group-hover/body:text-emerald-400 transition-colors">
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

                          {/* Footer Action Row: Stack expansion indicator or Single Notification customer link */}
                          {hasMultiple ? (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleStack(group.id);
                              }}
                              className="pt-2 mt-1.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] text-[#008069] dark:text-emerald-400 font-bold select-none cursor-pointer hover:opacity-85"
                            >
                              <div className="flex items-center gap-1">
                                <Layers className="w-3 h-3 text-emerald-500" />
                                <span>{group.items.length - 1} more {group.items.length - 1 === 1 ? 'notification' : 'notifications'}</span>
                              </div>
                              <span className="hover:underline">Unfold Stack</span>
                            </div>
                          ) : (
                            topItem.customerName && (
                              <div
                                onClick={(e) => handleOpenNotificationTarget(e, topItem)}
                                className="pt-1.5 mt-1 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] cursor-pointer"
                              >
                                <span className="font-mono text-slate-400 truncate">
                                  {topItem.customerName}
                                </span>
                                <div className="flex items-center gap-1 font-bold text-[#008069] dark:text-emerald-400 hover:underline">
                                  <span>Open Chat</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* ── 5. BOTTOM "X MORE NOTIFICATIONS" PILL ── */}
            {filtered.length > 5 && (
              <div className="pointer-events-auto w-full max-w-[370px] ml-auto mr-1 pt-2 pb-1 flex justify-center">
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
                  className="px-4 py-1.5 rounded-full bg-white/75 dark:bg-white/10 backdrop-blur-2xl border border-white/60 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 shadow-md hover:bg-white/95 dark:hover:bg-white/20 transition-all cursor-pointer active:scale-95"
                >
                  {filtered.length} more notifications
                </button>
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
