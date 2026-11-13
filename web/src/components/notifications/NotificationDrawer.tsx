'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Smartphone,
  ChevronDown,
  ChevronUp,
  CheckCheck,
  Trash2,
  Layers,
  ArrowRight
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

interface NotificationGroup {
  id: string;
  type: AppNotification['type'];
  title: string;
  icon: React.ReactNode;
  iconBg: string;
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
  const [showMobileGuide, setShowMobileGuide] = useState(false);
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isSlidingIn, setIsSlidingIn] = useState(false);

  // Set of group IDs that are unfolded (expanded into individual cards)
  const [unfoldedGroups, setUnfoldedGroups] = useState<Set<string>>(new Set());

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  // Smooth slide-in and slide-out lifecycle management (macOS liquid glass style)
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

  // Filter notifications by active tab
  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'message') return n.type === 'message';
      if (filter === 'sla_breach') return n.type === 'sla_breach';
      if (filter === 'system') return n.type === 'system' || n.type === 'wallet' || n.type === 'call';
      return true;
    });
  }, [notifications, filter]);

  // Group notifications logically for macOS stack behavior
  const groups = useMemo<NotificationGroup[]>(() => {
    const map = new Map<string, NotificationGroup>();

    filtered.forEach((item) => {
      let groupKey = item.type;
      let groupTitle = 'System & Events';
      let icon = <ShieldCheck className="w-4 h-4 text-blue-500" />;
      let iconBg = 'bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400';

      if (item.type === 'message') {
        groupKey = 'message';
        groupTitle = 'WhatsApp Inquiries';
        icon = <MessageSquare className="w-4 h-4 text-emerald-500" />;
        iconBg = 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400';
      } else if (item.type === 'sla_breach') {
        groupKey = 'sla_breach';
        groupTitle = 'SLA Escalations';
        icon = <AlertTriangle className="w-4 h-4 text-amber-500" />;
        iconBg = 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400';
      } else if (item.type === 'wallet') {
        groupKey = 'wallet';
        groupTitle = 'Billing & Wallet';
        icon = <Wallet className="w-4 h-4 text-teal-500" />;
        iconBg = 'bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-600 dark:text-teal-400';
      } else if (item.type === 'call') {
        groupKey = 'call';
        groupTitle = 'Incoming Calls';
        icon = <Phone className="w-4 h-4 text-indigo-500" />;
        iconBg = 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400';
      }

      if (!map.has(groupKey)) {
        map.set(groupKey, {
          id: groupKey,
          type: item.type,
          title: groupTitle,
          icon,
          iconBg,
          items: []
        });
      }
      map.get(groupKey)!.items.push(item);
    });

    return Array.from(map.values());
  }, [filtered]);

  // Toggle stack unfold
  const toggleGroupUnfold = (groupId: string) => {
    setUnfoldedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  // Clear specific group
  const handleClearGroup = (items: AppNotification[]) => {
    items.forEach((item) => onMarkAsRead(item.id));
  };

  // Dynamic scroll detection for Up / Down buttons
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
  }, [filtered, groups, unfoldedGroups, showMobileGuide, shouldRender, isSlidingIn]);

  const handleScrollUp = () => {
    scrollContainerRef.current?.scrollBy({ top: -160, behavior: 'smooth' });
  };

  const handleScrollDown = () => {
    scrollContainerRef.current?.scrollBy({ top: 160, behavior: 'smooth' });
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

  if (!shouldRender) return null;

  return (
    <>
      {/* ── 1. CLICK-OUTSIDE DISMISS LAYER (Transparent, keeps whole system 100% visible) ── */}
      <div
        className="fixed inset-0 z-40 bg-transparent transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── 2. VARIABLE RECTANGLE NOTIFICATION COLUMN (Slide-In / Slide-Out, Liquid Glass Boxes) ── */}
      <div
        className={`fixed top-14 sm:top-16 right-2 sm:right-5 z-50 w-[calc(100vw-1rem)] sm:w-[390px] max-w-sm flex flex-col gap-2.5 transition-all duration-300 ease-out transform ${
          isSlidingIn
            ? 'translate-x-0 opacity-100 scale-100'
            : 'translate-x-[115%] opacity-0 scale-95 pointer-events-none'
        }`}
      >
        {/* ── VARIABLE BACKDROP BLUR GRADIENT (Sized exactly to the notification cards height & width) ── */}
        <div
          className={`pointer-events-none absolute -inset-2.5 -z-10 rounded-[36px] bg-gradient-to-l from-black/10 via-black/5 to-transparent dark:from-black/25 dark:via-black/10 dark:to-transparent backdrop-blur-[7px] transition-opacity duration-300 ${
            isSlidingIn ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            maskImage: 'radial-gradient(ellipse at right center, black 65%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse at right center, black 65%, transparent 100%)'
          }}
          aria-hidden="true"
        />

        {/* ── BOX 1: TOP CONTROL & FILTER GLASS BAR ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="rounded-2xl border border-white/50 dark:border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.12)] bg-white/80 dark:bg-[#141414]/80 backdrop-blur-2xl p-3 shrink-0 flex flex-col gap-2.5 transition-all"
        >
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-2xs">
                <Bell className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs font-bold leading-tight text-slate-900 dark:text-white">
                    Notification Centre
                  </h2>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[9.5px] font-bold bg-[#008069] text-white shadow-2xs">
                      {unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Controls: Chime + Close */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleSound}
                className={`p-1.5 rounded-xl border text-[10px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                  isSoundEnabled
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200/80 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 text-slate-500'
                }`}
                title={`Chime sound: ${isSoundEnabled ? 'ON' : 'OFF'}`}
              >
                {isSoundEnabled ? <Volume2 className="w-3 h-3 text-emerald-600" /> : <VolumeX className="w-3 h-3" />}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition cursor-pointer"
                aria-label="Close Notification Center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filter Pills & Bulk Actions Row */}
          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-white/5 text-xs">
            <div className="flex items-center gap-1">
              {(['all', 'message', 'sla_breach', 'system'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer capitalize ${
                    filter === tab
                      ? 'bg-[#008069] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/10'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'message' ? 'Chats' : tab === 'sla_breach' ? 'SLA' : 'System'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  className="text-[10px] font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3 h-3" />
                  <span>Read all</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-slate-400 hover:text-rose-500 transition cursor-pointer p-0.5"
                  title="Clear all notifications"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── BOX 2: NOTIFICATIONS SCROLLABLE COLUMN WITH STACKING & UNFOLDING ── */}
        <div className="relative flex flex-col max-h-[72vh] sm:max-h-[calc(100vh-11rem)]">
          {/* Scroll Up Floating Button */}
          {canScrollUp && (
            <div className="absolute top-1 inset-x-0 flex justify-center z-30 pointer-events-none animate-in fade-in duration-150">
              <button
                type="button"
                onClick={handleScrollUp}
                className="pointer-events-auto flex items-center gap-1 px-3 py-0.5 rounded-full bg-white/90 dark:bg-[#1a1a1a]/90 border border-slate-200/80 dark:border-white/10 shadow-md text-slate-700 dark:text-slate-200 text-[10px] font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-md"
              >
                <ChevronUp className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                <span>Scroll Up</span>
              </button>
            </div>
          )}

          {/* Scroll Container */}
          <div
            ref={scrollContainerRef}
            className="overflow-y-auto space-y-3 pr-0.5 py-0.5 scrollbar-none"
          >
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-white/50 dark:border-white/10 shadow-lg bg-white/75 dark:bg-[#141414]/75 backdrop-blur-2xl p-8 flex flex-col items-center justify-center text-center text-slate-400">
                <Bell className="w-7 h-7 stroke-1 text-slate-300 dark:text-slate-600 mb-1.5 opacity-60" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No notifications</p>
                <p className="text-[10.5px] text-slate-400 max-w-xs mt-0.5">
                  Real-time WhatsApp inquiries, SLA alerts and updates will appear here.
                </p>
                <button
                  type="button"
                  onClick={onTestNotification}
                  className="mt-3 text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Send Test Alert</span>
                </button>
              </div>
            ) : (
              groups.map((group) => {
                const isUnfolded = unfoldedGroups.has(group.id);
                const hasMultiple = group.items.length > 1;

                // ── CASE A: UNFOLDED STACK (Expanded into individual cards with header) ──
                if (hasMultiple && isUnfolded) {
                  return (
                    <div key={group.id} className="space-y-2 animate-in fade-in duration-200">
                      {/* Unfolded Header with "Show less" & "X" */}
                      <div className="flex items-center justify-between px-1.5 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-slate-800 dark:text-white">
                            {group.title}
                          </span>
                          <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-semibold">
                            {group.items.length}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleGroupUnfold(group.id)}
                            className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-white/80 dark:bg-white/15 hover:bg-white dark:hover:bg-white/25 text-slate-700 dark:text-white border border-slate-200/60 dark:border-white/10 transition cursor-pointer shadow-2xs"
                          >
                            Show less
                          </button>
                          <button
                            type="button"
                            onClick={() => handleClearGroup(group.items)}
                            className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                            title="Clear this group"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Render each individual notification card in group */}
                      <div className="space-y-2">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => onMarkAsRead(item.id)}
                            className={`rounded-2xl border shadow-[0_6px_20px_rgba(0,0,0,0.08)] backdrop-blur-2xl p-3 sm:p-3.5 transition-all cursor-pointer relative group ${
                              !item.read
                                ? 'bg-white/90 dark:bg-[#1a1a1a]/90 border-emerald-300/60 dark:border-emerald-600/30'
                                : 'bg-white/75 dark:bg-[#141414]/75 border-white/50 dark:border-white/10 hover:bg-white/85 dark:hover:bg-[#181818]/85'
                            }`}
                          >
                            {/* Card Top Row: Icon + Title + Timestamp */}
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={`w-5.5 h-5.5 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${group.iconBg}`}>
                                  {group.icon}
                                </div>
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {item.title}
                                </span>
                                {!item.read && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                )}
                              </div>
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                                {formatRelativeTime(item.timestamp)}
                              </span>
                            </div>

                            {/* Card Body */}
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                              {item.body}
                            </p>

                            {/* Card Actions (Liquid Glass Pill Buttons) */}
                            {item.customerName && (
                              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
                                <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate">
                                  {item.customerName} {item.phone ? `(${item.phone})` : ''}
                                </span>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {onSelectCustomer && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onClose();
                                        onSelectCustomer(item.customerId || item.phone || '');
                                      }}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold transition cursor-pointer"
                                    >
                                      <span>Open Chat</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                }

                // ── CASE B: COLLAPSED STACK (Multiple notifications stacked physically like macOS) ──
                if (hasMultiple && !isUnfolded) {
                  const topItem = group.items[0];

                  return (
                    <div
                      key={group.id}
                      onClick={() => toggleGroupUnfold(group.id)}
                      className="cursor-pointer group select-none transition-transform active:scale-[0.98]"
                    >
                      {/* Top Card */}
                      <div className="rounded-2xl border border-white/50 dark:border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.12)] bg-white/85 dark:bg-[#181818]/85 backdrop-blur-2xl p-3 sm:p-3.5 relative z-10 transition-all hover:bg-white/95 dark:hover:bg-[#1e1e1e]/90">
                        {/* Card Top Row */}
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-5.5 h-5.5 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${group.iconBg}`}>
                              {group.icon}
                            </div>
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {topItem.title}
                            </span>
                            {!topItem.read && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                              {formatRelativeTime(topItem.timestamp)}
                            </span>
                            {/* Stack count badge */}
                            <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-white/15 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-white/10 shadow-2xs">
                              +{group.items.length - 1}
                            </span>
                          </div>
                        </div>

                        {/* Card Body */}
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {topItem.body}
                        </p>

                        {/* Stack Expand Hint */}
                        <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-1.5 border-t border-slate-100 dark:border-white/5">
                          <span>{group.title}</span>
                          <span className="font-semibold text-[#008069] dark:text-emerald-400 group-hover:underline flex items-center gap-0.5">
                            <span>Show all ({group.items.length})</span>
                            <ArrowRight className="w-2.5 h-2.5" />
                          </span>
                        </div>
                      </div>

                      {/* Stacked Card Edge 1 (Peeking out immediately underneath) */}
                      <div className="relative -mt-1.5 mx-2.5 h-2 rounded-b-2xl bg-white/70 dark:bg-[#1c1c1e]/75 backdrop-blur-xl border-x border-b border-slate-200/80 dark:border-white/10 shadow-xs transition-all pointer-events-none group-hover:h-2.5" />

                      {/* Stacked Card Edge 2 (Peeking out slightly narrower) */}
                      {group.items.length > 2 && (
                        <div className="relative -mt-1 mx-5 h-1.5 rounded-b-xl bg-white/50 dark:bg-[#1c1c1e]/55 backdrop-blur-md border-x border-b border-slate-200/60 dark:border-white/5 shadow-2xs transition-all pointer-events-none group-hover:h-2" />
                      )}
                    </div>
                  );
                }

                // ── CASE C: SINGLE NOTIFICATION CARD (No stack required) ──
                const singleItem = group.items[0];
                return (
                  <div
                    key={singleItem.id}
                    onClick={() => onMarkAsRead(singleItem.id)}
                    className={`rounded-2xl border shadow-[0_6px_20px_rgba(0,0,0,0.08)] backdrop-blur-2xl p-3 sm:p-3.5 transition-all cursor-pointer relative ${
                      !singleItem.read
                        ? 'bg-white/90 dark:bg-[#1a1a1a]/90 border-emerald-300/60 dark:border-emerald-600/30'
                        : 'bg-white/80 dark:bg-[#141414]/80 border-white/50 dark:border-white/10 hover:bg-white/90 dark:hover:bg-[#181818]/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-5.5 h-5.5 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${group.iconBg}`}>
                          {group.icon}
                        </div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {singleItem.title}
                        </span>
                        {!singleItem.read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                        {formatRelativeTime(singleItem.timestamp)}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {singleItem.body}
                    </p>

                    {singleItem.customerName && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate">
                          {singleItem.customerName} {singleItem.phone ? `(${singleItem.phone})` : ''}
                        </span>
                        {onSelectCustomer && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClose();
                              onSelectCustomer(singleItem.customerId || singleItem.phone || '');
                            }}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold transition cursor-pointer"
                          >
                            <span>Open Chat</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Scroll Down Floating Button */}
          {canScrollDown && (
            <div className="absolute bottom-1 inset-x-0 flex justify-center z-30 pointer-events-none animate-in fade-in duration-150">
              <button
                type="button"
                onClick={handleScrollDown}
                className="pointer-events-auto flex items-center gap-1 px-3 py-0.5 rounded-full bg-white/90 dark:bg-[#1a1a1a]/90 border border-slate-200/80 dark:border-white/10 shadow-md text-slate-700 dark:text-slate-200 text-[10px] font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-md"
              >
                <ChevronDown className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                <span>Scroll Down</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
