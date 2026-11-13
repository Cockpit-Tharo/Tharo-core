'use client';

import React, { useState, useEffect, useRef } from 'react';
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
  Trash2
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

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  // Smooth slide-in and slide-out lifecycle management (macOS Notification Center style)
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

  const filtered = notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'message') return n.type === 'message';
    if (filter === 'sla_breach') return n.type === 'sla_breach';
    if (filter === 'system') return n.type === 'system' || n.type === 'wallet' || n.type === 'call';
    return true;
  });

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
  }, [filtered, showMobileGuide, shouldRender, isSlidingIn]);

  const handleScrollUp = () => {
    scrollContainerRef.current?.scrollBy({ top: -160, behavior: 'smooth' });
  };

  const handleScrollDown = () => {
    scrollContainerRef.current?.scrollBy({ top: 160, behavior: 'smooth' });
  };

  if (!shouldRender) return null;

  const getIconForType = (type: AppNotification['type']) => {
    switch (type) {
      case 'message':
        return <MessageSquare className="w-4 h-4 text-emerald-500" />;
      case 'sla_breach':
        return <AlertTriangle className="w-4 h-4 text-amber-500" />;
      case 'call':
        return <Phone className="w-4 h-4 text-indigo-500" />;
      case 'wallet':
        return <Wallet className="w-4 h-4 text-teal-500" />;
      default:
        return <ShieldCheck className="w-4 h-4 text-blue-500" />;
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

  return (
    <>
      {/* ── CLICK-OUTSIDE DISMISS LAYER (Transparent, keeps whole system visible) ── */}
      <div
        className="fixed inset-0 z-40 bg-transparent transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── MAC-STYLE GRADIENT BLURRY VIGNETTE (Only behind notification zone on right edge) ── */}
      <div
        className={`pointer-events-none fixed inset-y-0 right-0 w-full sm:w-[480px] z-40 transition-opacity duration-300 ${
          isSlidingIn ? 'opacity-100' : 'opacity-0'
        } bg-gradient-to-l from-slate-900/15 via-slate-900/5 to-transparent dark:from-black/40 dark:via-black/15 dark:to-transparent backdrop-blur-[6px] [mask-image:linear-gradient(to_left,black_60%,transparent)]`}
        aria-hidden="true"
      />

      {/* ── VARIABLE RECTANGLE NOTIFICATION PANEL (Curved Corners, Slide-In / Slide-Out) ── */}
      <div
        className={`fixed top-14 sm:top-16 right-2 sm:right-5 z-50 w-[calc(100vw-1rem)] sm:w-[430px] max-w-md transition-all duration-300 ease-out transform ${
          isSlidingIn
            ? 'translate-x-0 opacity-100 scale-100'
            : 'translate-x-[115%] opacity-0 scale-95 pointer-events-none'
        }`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`flex flex-col h-auto max-h-[82vh] sm:max-h-[calc(100vh-5rem)] rounded-3xl border shadow-2xl overflow-hidden backdrop-blur-2xl transition-all ${
            isDarkMode
              ? 'bg-[#111b21]/90 border-slate-700/80 text-slate-100 shadow-black/70'
              : 'bg-white/95 border-slate-200/80 text-[#111b21] shadow-slate-900/20'
          }`}
        >
          {/* Header */}
          <div className="px-4.5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/60 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-2xs">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold leading-tight">Notification Center</h2>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shadow-2xs">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Real-time alerts, lead dispatches & system events
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-7.5 h-7.5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Close Notification Center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Controls Bar: Desktop Push Permission + Sound Toggle + Test Trigger */}
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-100/40 dark:bg-slate-900/40 space-y-2 text-xs shrink-0">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Desktop Push Status:
              </span>
              {permission === 'granted' ? (
                <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Enabled
                </span>
              ) : permission === 'denied' ? (
                <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400">
                  Blocked in Browser
                </span>
              ) : (
                <button
                  onClick={onRequestPermission}
                  className="text-[9.5px] font-bold px-2.5 py-1 rounded-md bg-[#008069] hover:bg-[#00725c] text-white shadow-xs transition cursor-pointer"
                >
                  Enable Desktop Push
                </button>
              )}
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <button
                onClick={onToggleSound}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-medium transition cursor-pointer ${
                  isSoundEnabled
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500'
                }`}
              >
                {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>Chime Sound: {isSoundEnabled ? 'ON' : 'OFF'}</span>
              </button>

              <button
                onClick={onTestNotification}
                className="flex items-center gap-1 text-[10.5px] font-semibold text-teal-600 dark:text-teal-400 hover:underline px-2 py-1 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Test Push & Chime</span>
              </button>
            </div>

            {/* Mobile & Closed Browser Explainer Card */}
            <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowMobileGuide((prev) => !prev)}
                className="w-full flex items-center justify-between text-[10.5px] text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition cursor-pointer font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Phones (iOS/Android) & Closed Browser</span>
                </span>
                {showMobileGuide ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
              </button>

              {showMobileGuide && (
                <div className="mt-1.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-[10.5px] leading-relaxed text-slate-600 dark:text-slate-300 animate-fade-in">
                  <div className="flex items-start gap-1.5">
                    <span className="font-bold text-slate-800 dark:text-white shrink-0">iPhone (iOS 16.4+):</span>
                    <span>
                      Tap <strong className="text-slate-800 dark:text-white">Share</strong> in Safari, then select <strong className="text-emerald-600 dark:text-emerald-400">"Add to Home Screen"</strong>. Once added as a PWA, Apple delivers lockscreen alerts and badges.
                    </span>
                  </div>

                  <div className="flex items-start gap-1.5">
                    <span className="font-bold text-slate-800 dark:text-white shrink-0">Android:</span>
                    <span>
                      Supported directly in Chrome via FCM. Delivers push notifications to system drawer even if browser is closed.
                    </span>
                  </div>

                  <div className="flex items-start gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">Staff Relay:</span>
                    <span>
                      Critical alerts (&gt;30m SLA or VIP leads) can be piped directly into your WhatsApp account.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Filter Pills & Actions */}
          <div className="px-3.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs shrink-0 bg-slate-50/50 dark:bg-slate-900/30">
            <div className="flex items-center gap-1">
              {(['all', 'message', 'sla_breach', 'system'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium transition cursor-pointer capitalize ${
                    filter === tab
                      ? 'bg-[#008069] text-white font-semibold shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'message' ? 'Chats' : tab === 'sla_breach' ? 'SLA' : 'System'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={onMarkAllAsRead}
                  className="text-[10.5px] text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  onClick={onClearAll}
                  className="text-[10.5px] text-slate-400 hover:text-red-500 transition cursor-pointer"
                  title="Clear notifications list"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* ── NOTIFICATION SCROLLABLE LIST WITH DYNAMIC VARIABLE HEIGHT & SCROLL BUTTONS ── */}
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Scroll Up Floating Button */}
            {canScrollUp && (
              <div className="absolute top-1.5 inset-x-0 flex justify-center z-20 pointer-events-none animate-in fade-in duration-150">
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

            {/* Scroll Container */}
            <div
              ref={scrollContainerRef}
              className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 flex-1 max-h-[50vh]"
            >
              {filtered.length === 0 ? (
                <div className="py-10 px-6 flex flex-col items-center justify-center text-center text-slate-400">
                  <Bell className="w-7 h-7 stroke-1 text-slate-300 dark:text-slate-600 mb-1.5" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No notifications in this filter</p>
                  <p className="text-[10.5px] text-slate-400 max-w-xs mt-0.5">
                    Incoming WhatsApp messages, calls, and SLA alerts will appear here in real-time.
                  </p>
                </div>
              ) : (
                filtered.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onMarkAsRead(item.id)}
                    className={`p-3 sm:p-3.5 transition flex items-start gap-2.5 cursor-pointer ${
                      !item.read
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <div className="w-7.5 h-7.5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      {getIconForType(item.type)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold truncate text-[#111b21] dark:text-white">
                            {item.title}
                          </span>
                          {!item.read && (
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          )}
                        </div>
                        <span className="text-[9.5px] text-slate-400 whitespace-nowrap">
                          {formatRelativeTime(item.timestamp)}
                        </span>
                      </div>

                      <p className="text-[10.5px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {item.body}
                      </p>

                      {item.customerName && (
                        <div className="pt-0.5 flex items-center justify-between">
                          <span className="text-[9.5px] font-mono text-slate-400 truncate">
                            {item.customerName} {item.phone ? `(${item.phone})` : ''}
                          </span>
                          {onSelectCustomer && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onClose();
                                onSelectCustomer(item.customerId || item.phone || '');
                              }}
                              className="flex items-center gap-1 text-[9.5px] font-semibold text-[#008069] hover:underline"
                            >
                              <span>Open Chat</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Scroll Down Floating Button */}
            {canScrollDown && (
              <div className="absolute bottom-1.5 inset-x-0 flex justify-center z-20 pointer-events-none animate-in fade-in duration-150">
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
      </div>
    </>
  );
};
