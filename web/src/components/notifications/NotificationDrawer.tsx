'use client';

import React, { useState, useEffect } from 'react';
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
  Share,
  Info,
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

  if (!isOpen) return null;

  const isIOS = typeof window !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  const filtered = notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'message') return n.type === 'message';
    if (filter === 'sla_breach') return n.type === 'sla_breach';
    if (filter === 'system') return n.type === 'system' || n.type === 'wallet' || n.type === 'call';
    return true;
  });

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
    <div className="fixed inset-0 z-50 flex items-start justify-end p-2 sm:p-4 sm:pt-16 md:pt-16 bg-black/30 dark:bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      {/* Click outside backdrop */}
      <div className="fixed inset-0 -z-10" onClick={onClose} />

      {/* Floating Rectangle Container with Curved Corners */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[calc(100vh-5rem)] rounded-3xl border shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150 ${
          isDarkMode
            ? 'bg-[#111b21] border-[#202c33] text-slate-100 shadow-black/60'
            : 'bg-white border-slate-200/80 text-[#111b21] shadow-slate-900/15'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#202c33] flex items-center justify-between bg-slate-50/80 dark:bg-[#1a2329]/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold leading-tight">Notification Center</h2>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Real-time WhatsApp alerts & system notifications
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close Notification Center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Controls Bar: Desktop Push Permission + Sound Toggle + Test Trigger */}
        <div className="p-3.5 border-b border-slate-200 dark:border-[#202c33] bg-slate-100/50 dark:bg-[#151e24] space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Desktop Push Status:
            </span>
            {permission === 'granted' ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Enabled
              </span>
            ) : permission === 'denied' ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400">
                Blocked in Browser
              </span>
            ) : (
              <button
                onClick={onRequestPermission}
                className="text-[10px] font-bold px-2.5 py-1 rounded-md bg-[#008069] hover:bg-[#00725c] text-white shadow-xs transition cursor-pointer"
              >
                Enable Desktop Push
              </button>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              onClick={onToggleSound}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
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
              className="flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline px-2 py-1 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Test Push & Chime</span>
            </button>
          </div>

          {/* Mobile & Closed Browser Explainer Card */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-[#202c33]">
            <button
              type="button"
              onClick={() => setShowMobileGuide(prev => !prev)}
              className="w-full flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition cursor-pointer font-medium"
            >
              <span className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-indigo-500" />
                <span>Phones (iOS/Android) & Closed Browser</span>
              </span>
              {showMobileGuide ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
            </button>

            {showMobileGuide && (
              <div className="mt-2 p-2.5 rounded-lg bg-white dark:bg-[#1a2329] border border-slate-200 dark:border-slate-700/80 space-y-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 animate-fade-in">
                <div className="flex items-start gap-1.5">
                  <span className="font-bold text-slate-800 dark:text-white shrink-0">iPhone (iOS 16.4+):</span>
                  <span>
                    Tap <strong className="text-slate-800 dark:text-white">Share</strong> in Safari, then select <strong className="text-emerald-600 dark:text-emerald-400">"Add to Home Screen"</strong>. Once added as a PWA, Apple APNs delivers native lockscreen notifications and app icon badges even when closed.
                  </span>
                </div>

                <div className="flex items-start gap-1.5">
                  <span className="font-bold text-slate-800 dark:text-white shrink-0">Android:</span>
                  <span>
                    Supported directly in Chrome via Google Play Services / FCM. Delivers push notifications to the notification drawer even if Chrome is completely closed.
                  </span>
                </div>

                <div className="flex items-start gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[10.5px] text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">Staff WhatsApp Relay:</span>
                  <span>
                    Critical alerts (&gt;30m SLA or VIP leads) can be piped directly into your personal WhatsApp account so you never miss a patient.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Filter Pills & Actions */}
        <div className="px-4 py-2 border-b border-slate-200 dark:border-[#202c33] flex items-center justify-between text-xs">
          <div className="flex items-center gap-1">
            {(['all', 'message', 'sla_breach', 'system'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer capitalize ${
                  filter === tab
                    ? 'bg-[#008069] text-white font-semibold'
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
                className="text-[11px] text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
                title="Mark all as read"
              >
                <CheckCheck className="w-3.5 h-3.5" />
              </button>
            )}
            {notifications.length > 0 && (
              <button
                onClick={onClearAll}
                className="text-[11px] text-slate-400 hover:text-red-500 transition cursor-pointer"
                title="Clear notifications list"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Notification Scrollable List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#202c33]/60">
          {filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <Bell className="w-8 h-8 stroke-1 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No notifications in this filter</p>
              <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                Incoming WhatsApp messages, calls, and SLA alerts will appear here in real-time.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => onMarkAsRead(item.id)}
                className={`p-4 transition flex items-start gap-3 cursor-pointer ${
                  !item.read
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-[#151e24]'
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  {getIconForType(item.type)}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold truncate text-[#111b21] dark:text-white">
                        {item.title}
                      </span>
                      {!item.read && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.body}
                  </p>

                  {item.customerName && (
                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[10px] font-mono text-slate-400 truncate">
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
                          className="flex items-center gap-1 text-[10px] font-semibold text-[#008069] hover:underline"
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
      </div>
    </div>
  );
};
