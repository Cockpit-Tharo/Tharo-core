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
  Smartphone,
  ChevronDown,
  ChevronUp,
  CheckCheck,
  Trash2,
  Clock,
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
  const [expandedStackIds, setExpandedStackIds] = useState<Record<string, boolean>>({});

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
        return 'WHATSAPP LEAD';
      case 'sla_breach':
        return 'SLA BREACH ALERT';
      case 'call':
        return 'VOICE CALL LOG';
      case 'wallet':
        return 'META API & BILLING';
      default:
        return 'SYSTEM NOTIFICATION';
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

  // Group notifications into Stacks by Day & Channel (macOS stacked cards architecture)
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
          iconBg: item.type === 'message'
            ? 'bg-emerald-500/10 text-emerald-600'
            : item.type === 'sla_breach'
            ? 'bg-amber-500/10 text-amber-600'
            : 'bg-blue-500/10 text-blue-600',
          items: []
        });
      }

      groupsMap.get(groupKey)!.items.push(item);
    });

    return Array.from(groupsMap.values());
  }, [filtered]);

  if (!shouldRender) return null;

  return (
    <>
      {/* ── CLICK-OUTSIDE DISMISS LAYER (Transparent, keeps whole system visible) ── */}
      <div
        className="fixed inset-0 z-40 bg-transparent transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── MACOS-STYLE FLOATING COLUMN OF LIQUID GLASS BOXES ── */}
      <div
        className={`fixed top-14 sm:top-16 right-2.5 sm:right-5 z-50 w-[calc(100vw-1.25rem)] sm:w-[380px] max-w-sm flex flex-col gap-3 transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1) transform ${
          isSlidingIn
            ? 'translate-x-0 opacity-100'
            : 'translate-x-[115%] opacity-0 pointer-events-none'
        }`}
      >
        {/* ── VARIABLE SUBTLE GRADIENT BLUR VIGNETTE (Only as tall as the active notification content) ── */}
        <div
          className="pointer-events-none absolute -inset-2 -z-10 rounded-[32px] bg-gradient-to-l from-slate-900/15 via-slate-900/5 to-transparent dark:from-black/35 dark:via-black/10 dark:to-transparent backdrop-blur-[8px] [mask-image:linear-gradient(to_left,black_70%,transparent)] transition-all duration-300"
          aria-hidden="true"
        />

        {/* ── 1. TOP WIDGET BOX: CONTROL CENTER & PREFERENCES ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`rounded-2xl p-3 border shadow-lg backdrop-blur-2xl transition-all ${
            isDarkMode
              ? 'bg-[#151e28]/85 border-white/10 text-slate-100 shadow-black/40'
              : 'bg-white/80 border-white/70 text-[#111b21] shadow-slate-900/10'
          }`}
        >
          {/* Header Row */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/50 dark:border-white/5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Bell className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-extrabold tracking-tight">Notification Center</h2>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-[#008069] text-white shadow-2xs">
                    {unreadCount}
                  </span>
                )}
              </div>
            </div>

            {/* Top Action Icons */}
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  className="p-1 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                  title="Clear all notifications"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Hardware Controls & Push Pill */}
          <div className="pt-2 flex items-center justify-between gap-1.5 text-[10.5px]">
            {/* Desktop Push Status Pill */}
            <div className="flex items-center gap-1 truncate">
              <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
              {permission === 'granted' ? (
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 truncate">Push Active</span>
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

            {/* Sound Toggle Button */}
            <button
              type="button"
              onClick={onToggleSound}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                isSoundEnabled
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/60 text-slate-500'
              }`}
            >
              {isSoundEnabled ? <Volume2 className="w-3 h-3 text-emerald-600" /> : <VolumeX className="w-3 h-3" />}
              <span>{isSoundEnabled ? 'Chime ON' : 'Muted'}</span>
            </button>

            {/* Test Trigger */}
            <button
              type="button"
              onClick={onTestNotification}
              className="flex items-center gap-1 text-[10px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Test</span>
            </button>
          </div>

          {/* Filter Pills */}
          <div className="pt-2 flex items-center gap-1 overflow-x-auto scrollbar-none">
            {(['all', 'message', 'sla_breach', 'system'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer capitalize shrink-0 ${
                  filter === tab
                    ? 'bg-[#008069] text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/10'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'message' ? 'Chats' : tab === 'sla_breach' ? 'SLA' : 'System'}
              </button>
            ))}
          </div>
        </div>

        {/* ── 2. SCROLLABLE CONTAINER OF STACKED NOTIFICATION BOXES ── */}
        <div className="flex flex-col gap-3.5 max-h-[70vh] overflow-y-auto pr-0.5 scrollbar-none pb-4">
          {stackedGroups.length === 0 ? (
            /* Empty State Liquid Glass Card */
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
          ) : (
            stackedGroups.map((group) => {
              const isExpanded = !!expandedStackIds[group.id];
              const hasMultiple = group.items.length > 1;
              const topItem = group.items[0];

              return (
                <div key={group.id} className="relative group/stack">
                  {/* Day Label Header */}
                  <div className="px-1.5 pb-1 flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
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

                  {/* ── IF EXPANDED: Show all notifications in that group ── */}
                  {isExpanded && hasMultiple ? (
                    <div className="flex flex-col gap-2 animate-in fade-in zoom-in-95 duration-200">
                      {group.items.map((item, idx) => (
                        <div
                          key={item.id}
                          onClick={() => onMarkAsRead(item.id)}
                          className={`rounded-2xl p-3 border shadow-md backdrop-blur-2xl transition-all cursor-pointer hover:scale-[1.01] active:scale-[0.98] ${
                            !item.read
                              ? 'border-emerald-300/80 dark:border-emerald-800/80'
                              : 'border-white/50 dark:border-white/10'
                          } ${
                            isDarkMode
                              ? 'bg-[#151e28]/85 text-slate-100 shadow-black/40'
                              : 'bg-white/85 text-[#111b21] shadow-slate-900/10'
                          }`}
                        >
                          {/* Card Header */}
                          <div className="flex items-center justify-between pb-1 text-[10px]">
                            <div className="flex items-center gap-1.5">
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

                          {/* Card Title & Content */}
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
                      ))}
                    </div>
                  ) : (
                    /* ── IF COLLAPSED: Show stacked deck with layered card edges ── */
                    <div className="relative">
                      {/* Stacked Edge 2 (Bottom layer) */}
                      {group.items.length >= 3 && (
                        <div
                          className={`absolute -bottom-2.5 inset-x-4 h-4 rounded-2xl border shadow-xs -z-20 transition-all ${
                            isDarkMode
                              ? 'bg-[#151e28]/50 border-white/5 shadow-black/20'
                              : 'bg-white/50 border-white/40 shadow-slate-900/5'
                          }`}
                        />
                      )}

                      {/* Stacked Edge 1 (Middle layer) */}
                      {group.items.length >= 2 && (
                        <div
                          className={`absolute -bottom-1.5 inset-x-2 h-4 rounded-2xl border shadow-sm -z-10 transition-all ${
                            isDarkMode
                              ? 'bg-[#151e28]/70 border-white/10 shadow-black/30'
                              : 'bg-white/70 border-white/60 shadow-slate-900/10'
                          }`}
                        />
                      )}

                      {/* Top Visible Card */}
                      <div
                        onClick={() => {
                          if (hasMultiple) {
                            toggleStack(group.id);
                          } else {
                            onMarkAsRead(topItem.id);
                          }
                        }}
                        className={`rounded-2xl p-3 border shadow-md backdrop-blur-2xl transition-all cursor-pointer hover:scale-[1.01] active:scale-[0.98] ${
                          !topItem.read
                            ? 'border-emerald-300/80 dark:border-emerald-800/80'
                            : 'border-white/50 dark:border-white/10'
                        } ${
                          isDarkMode
                            ? 'bg-[#151e28]/85 text-slate-100 shadow-black/40'
                            : 'bg-white/85 text-[#111b21] shadow-slate-900/10'
                        }`}
                      >
                        {/* Top Line: Channel + Time */}
                        <div className="flex items-center justify-between pb-1 text-[10px]">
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

                        {/* Title & Body */}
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
                              {topItem.customerName || 'Direct Notification'}
                            </span>
                          )}

                          {hasMultiple ? (
                            <span className="text-[9.5px] text-slate-400 group-hover/stack:text-slate-600 dark:group-hover/stack:text-slate-300 transition-colors">
                              Click to unfold stack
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
        </div>
      </div>
    </>
  );
};
