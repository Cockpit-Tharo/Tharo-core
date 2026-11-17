'use client';

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
} from 'framer-motion';
import {
  X,
  Bell,
  BellOff,
  Check,
  MessageSquare,
  PhoneMissed,
  AlertTriangle,
  Wallet,
  Sparkles,
  Volume2,
  VolumeX,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AppNotification } from '@/hooks/useNotificationManager';
import {
  buildNotificationSections,
  formatNotificationTimestamp,
  getSourceDisplayName,
  type DateSectionKey,
  type NotificationFilterTab,
  type NotificationGroup,
} from './notificationGrouping';
import styles from './NotificationDrawer.module.css';

export interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  unreadCount: number;
  permission: NotificationPermission;
  isSoundEnabled: boolean;
  isPushPaused?: boolean;
  onRequestPermission: () => void;
  onTogglePushEnabled?: () => void;
  onToggleSound: () => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onDismissNotification: (id: string) => void;
  onDismissStack?: (ids: string[]) => void;
  onNotificationClick?: (notification: AppNotification) => void;
  onSelectCustomer?: (idOrPhone: string) => void;
  onTestNotification?: () => void;
  isDarkMode?: boolean;
}

const FILTER_TABS: Array<{ id: NotificationFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'chats', label: 'Chats' },
  { id: 'sla', label: 'SLA' },
  { id: 'system', label: 'System' },
];

const DRAWER_SPRING = {
  type: 'spring',
  stiffness: 440,
  damping: 38,
  mass: 0.85,
} as const;

const STACK_SPRING = {
  type: 'spring',
  stiffness: 380,
  damping: 32,
  mass: 0.8,
} as const;

const TAB_SPRING = {
  type: 'spring',
  stiffness: 500,
  damping: 36,
} as const;

const emptySubscribe = () => () => {};

interface ChannelVisuals {
  displayName: string;
  solidSquircleClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

/**
 * Layer 3 left anchor: solid, vibrant 36x36px app squircle (never translucent)
 * so the eye anchors immediately against Liquid Glass surfaces.
 */
function getChannelVisuals(type: AppNotification['type']): ChannelVisuals {
  switch (type) {
    case 'message':
      return {
        displayName: getSourceDisplayName(type),
        solidSquircleClass: 'bg-[#25D366] text-white shadow-[0_2px_6px_rgba(37,211,102,0.28)]',
        Icon: MessageSquare,
      };
    case 'call':
      return {
        displayName: getSourceDisplayName(type),
        solidSquircleClass: 'bg-rose-600 text-white shadow-[0_2px_6px_rgba(225,29,72,0.28)]',
        Icon: PhoneMissed,
      };
    case 'sla_breach':
      return {
        displayName: getSourceDisplayName(type),
        solidSquircleClass: 'bg-amber-500 text-white shadow-[0_2px_6px_rgba(245,158,11,0.28)]',
        Icon: AlertTriangle,
      };
    case 'wallet':
      return {
        displayName: getSourceDisplayName(type),
        solidSquircleClass: 'bg-sky-500 text-white shadow-[0_2px_6px_rgba(14,165,233,0.28)]',
        Icon: Wallet,
      };
    case 'system':
    default:
      return {
        displayName: getSourceDisplayName(type),
        solidSquircleClass: 'bg-slate-600 text-white shadow-[0_2px_6px_rgba(71,85,105,0.25)]',
        Icon: Bell,
      };
  }
}

function getTier4CapsuleClasses(
  isDark: boolean,
  tone: 'neutral' | 'solidDestructive' = 'neutral'
): string {
  const base =
    'inline-flex items-center justify-center gap-1 h-[26px] px-3 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed';

  if (tone === 'solidDestructive') {
    return `${base} bg-rose-600 hover:bg-rose-700 text-white border border-rose-400/40 shadow-xs`;
  }

  return isDark
    ? `${base} ${styles.pillGlassDark} text-white/95`
    : `${base} ${styles.pillGlassLight} text-slate-800`;
}

function getTier4IconCircleClasses(isDark: boolean, size: '24' | '26' = '26'): string {
  const dims = size === '24' ? 'w-6 h-6' : 'w-[26px] h-[26px]';
  const glass = isDark ? `${styles.pillGlassDark} text-white/95` : `${styles.pillGlassLight} text-slate-800`;
  return `${styles.iconLens} ${dims} rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] active:scale-95 ${glass}`;
}

function getTier2CardClasses(isDark: boolean, isUnread: boolean, isUrgent: boolean): string {
  const base = 'relative rounded-[20px] p-3 transition-colors duration-150 select-none';
  const densityClass = isDark
    ? isUnread
      ? styles.cardGlassDarkUnread
      : styles.cardGlassDarkRead
    : isUnread
      ? styles.cardGlassLightUnread
      : styles.cardGlassLightRead;

  return `${base} ${densityClass} ${isUrgent ? styles.cardUrgentRing : ''}`;
}

function getCornerDismissClasses(isDark: boolean): string {
  const glass = isDark
    ? `${styles.pillGlassDark} text-white/90 hover:text-white`
    : `${styles.pillGlassLight} text-slate-700 hover:text-slate-900`;
  return `${styles.cornerDismiss} absolute -top-1.5 -left-1.5 z-30 min-w-[22px] w-auto h-[22px] rounded-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] ${glass}`;
}

function formatCardLines(notif: AppNotification, displayName: string): {
  primaryTitle: string;
  secondaryContext: string | null;
  previewBody: string;
} {
  const customerName = notif.customerName?.trim() || '';
  const rawTitle = notif.title?.trim() || displayName;
  const rawBody = notif.body?.trim() || '';

  const primaryTitle = customerName || rawTitle;
  const secondaryContext =
    customerName && rawTitle.toLowerCase() !== customerName.toLowerCase()
      ? rawTitle
      : !customerName && rawTitle.toLowerCase() !== displayName.toLowerCase()
        ? displayName
        : null;

  let previewBody = rawBody;
  if (customerName && previewBody.toLowerCase().startsWith(`${customerName.toLowerCase()}:`)) {
    previewBody = previewBody.slice(customerName.length + 1).trim();
  }

  return { primaryTitle, secondaryContext, previewBody };
}

export function NotificationDrawer({
  isOpen,
  onClose,
  notifications,
  permission,
  isSoundEnabled,
  isPushPaused = false,
  onRequestPermission,
  onTogglePushEnabled,
  onToggleSound,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
  onDismissNotification,
  onDismissStack,
  onNotificationClick,
  onSelectCustomer,
  onTestNotification,
  isDarkMode = false,
}: NotificationDrawerProps) {
  const hasMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [activeFilter, setActiveFilter] = useState<NotificationFilterTab>('all');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(new Set());
  const [isConfirmingClear, setIsConfirmingClear] = useState<boolean>(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [canScrollUp, setCanScrollUp] = useState<boolean>(false);
  const [canScrollDown, setCanScrollDown] = useState<boolean>(false);

  const panelRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const clearConfirmRef = useRef<HTMLDivElement>(null);

  const isVisibleConfirm = isConfirmingClear && notifications.length > 0 && isOpen;

  // Refresh clock asynchronously on open and every 60s while drawer stays visible
  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      setNow(new Date());
    });
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(interval);
    };
  }, [isOpen]);

  // Revert two-step Clear All confirmation on outside click or 6s inactivity
  useEffect(() => {
    if (!isVisibleConfirm) return;

    const timer = window.setTimeout(() => {
      setIsConfirmingClear(false);
    }, 6000);

    const handleInternalPointer = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && clearConfirmRef.current?.contains(target)) return;
      if (target && panelRef.current?.contains(target)) {
        setIsConfirmingClear(false);
      }
    };

    document.addEventListener('mousedown', handleInternalPointer);
    document.addEventListener('touchstart', handleInternalPointer, { passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleInternalPointer);
      document.removeEventListener('touchstart', handleInternalPointer);
    };
  }, [isVisibleConfirm]);

  // Outside click and Escape key handling for tray dismissal
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isVisibleConfirm) {
          setIsConfirmingClear(false);
        } else {
          onClose();
        }
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('button[aria-label="Notifications"]')) return;
      setIsConfirmingClear(false);
      onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen, isVisibleConfirm, onClose]);

  const sections = useMemo(
    () => buildNotificationSections(notifications, activeFilter, now),
    [notifications, activeFilter, now]
  );

  const visibleUnreadCount = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.unreadCount, 0),
    [sections]
  );

  // Compute dynamic Scroll Edge Effect masks cleanly via ResizeObserver
  const checkScrollBounds = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = el;
    setCanScrollUp(scrollTop > 8);
    setCanScrollDown(scrollHeight - scrollTop - clientHeight > 8);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(checkScrollBounds);
    const el = scrollRef.current;
    if (!el) return () => window.cancelAnimationFrame(raf);

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => checkScrollBounds())
        : null;
    observer?.observe(el);
    window.addEventListener('resize', checkScrollBounds, { passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', checkScrollBounds);
    };
  }, [isOpen, sections, expandedGroupIds, checkScrollBounds]);

  const toggleGroupExpanded = useCallback((groupId: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }, []);

  const handleDismissGroup = useCallback(
    (group: NotificationGroup) => {
      const itemIds = group.items.map((item) => item.id);
      if (onDismissStack) {
        onDismissStack(itemIds);
      } else {
        itemIds.forEach((id) => onDismissNotification(id));
      }
      setExpandedGroupIds((prev) => {
        if (!prev.has(group.id)) return prev;
        const next = new Set(prev);
        next.delete(group.id);
        return next;
      });
    },
    [onDismissNotification, onDismissStack]
  );

  const handleNotificationActivate = useCallback(
    (notif: AppNotification) => {
      if (!notif.read) onMarkAsRead(notif.id);
      onNotificationClick?.(notif);
    },
    [onMarkAsRead, onNotificationClick]
  );

  const handleOpenChat = useCallback(
    (event: React.MouseEvent, notif: AppNotification) => {
      event.stopPropagation();
      if (!notif.read) onMarkAsRead(notif.id);
      if (onNotificationClick && (notif.type === 'message' || notif.type === 'sla_breach')) {
        onNotificationClick(notif);
      } else {
        const customerKey = notif.customerId || notif.phone;
        if (customerKey) {
          onSelectCustomer?.(customerKey);
        } else {
          onNotificationClick?.(notif);
        }
      }
      onClose();
    },
    [onMarkAsRead, onSelectCustomer, onNotificationClick, onClose]
  );

  const handlePushButtonClick = () => {
    if (onTogglePushEnabled) {
      onTogglePushEnabled();
    } else {
      onRequestPermission();
    }
  };

  if (!hasMounted) return null;

  const isPushGrantedAndActive = permission === 'granted' && !isPushPaused;
  const pushTitle =
    permission === 'denied'
      ? 'Desktop notifications blocked in browser settings. Click to retry.'
      : isPushGrantedAndActive
        ? 'Desktop push alerts active. Click to pause.'
        : permission === 'granted'
          ? 'Desktop push alerts paused. Click to resume.'
          : 'Enable desktop push alerts';
  const PushIcon = isPushGrantedAndActive
    ? ShieldCheck
    : permission === 'granted' && isPushPaused
      ? BellOff
      : Shield;

  const hasVisibleNotifications = sections.length > 0;
  const showDateLabels =
    sections.length > 1 || (sections.length === 1 && sections[0].key !== 'today');

  let groupRenderIndex = 0;

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id="tharo-notification-center">
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.aside
              key="notification-drawer"
              ref={panelRef}
              role="region"
              aria-label="Notification Center"
              data-state="open"
              data-testid="notification-drawer"
              initial={{ x: 'calc(100% + 24px)', opacity: 0.98 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 'calc(100% + 24px)', opacity: 0.98 }}
              transition={DRAWER_SPRING}
              className="fixed z-50 top-3 right-3 left-3 sm:left-auto sm:w-[392px] sm:max-w-[calc(100vw-1.5rem)] h-fit max-h-[calc(100dvh-1.5rem)] flex flex-col font-sans"
            >
              {/* LAYER 1: Feathered, Ultra-Transparent Outer Glass Surface (Dissolves seamlessly at perimeter) */}
              <div
                aria-hidden="true"
                data-testid="notification-tray-glass"
                className={`pointer-events-none absolute -top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px] z-0 ${
                  isDarkMode ? styles.trayGlassDark : styles.trayGlassLight
                }`}
              />

              {/* Foreground Stack */}
              <div className="relative z-10 flex flex-col max-h-[calc(100dvh-1.5rem)]">
                {/* LAYER 2: Unboxed Header & Top Controls (Floating Directly on Tier-1 Glass) */}
                <header className="shrink-0 px-4 pt-3.5 pb-1 flex flex-col gap-2.5">
                  {/* Row 1: Bare Heading (left) + Four 26px Circular Tier-4 Glass Icon Lenses (right) */}
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className={`text-[17px] font-semibold tracking-normal truncate pl-0.5 ${
                        isDarkMode ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      Notification Center
                    </h2>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handlePushButtonClick}
                        data-testid="push-toggle-btn"
                        aria-pressed={isPushGrantedAndActive}
                        aria-label={pushTitle}
                        title={pushTitle}
                        className={getTier4IconCircleClasses(isDarkMode, '26')}
                      >
                        <PushIcon
                          className={`w-3.5 h-3.5 ${
                            isPushGrantedAndActive
                              ? isDarkMode
                                ? 'text-[#25D366]'
                                : 'text-[#008069]'
                              : permission === 'denied'
                                ? 'text-rose-500'
                                : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={onToggleSound}
                        data-testid="sound-toggle-btn"
                        aria-pressed={isSoundEnabled}
                        aria-label={isSoundEnabled ? 'Mute notification chime' : 'Enable notification chime'}
                        title={isSoundEnabled ? 'Chime ON — click to mute' : 'Muted — click to enable chime'}
                        className={getTier4IconCircleClasses(isDarkMode, '26')}
                      >
                        {isSoundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 opacity-65" />
                        )}
                      </button>

                      {onTestNotification && (
                        <button
                          type="button"
                          onClick={onTestNotification}
                          data-testid="test-notification-btn"
                          aria-label="Send sample notification"
                          title="Send sample notification"
                          className={getTier4IconCircleClasses(isDarkMode, '26')}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setIsConfirmingClear(false);
                          onClose();
                        }}
                        data-testid="drawer-close-btn"
                        aria-label="Close Notification Center"
                        title="Close Notification Center"
                        className={getTier4IconCircleClasses(isDarkMode, '26')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Floating Tier-4 Liquid Glass Segmented Capsule (All | Chats | SLA | System) */}
                  <div
                    role="tablist"
                    aria-label="Filter notifications by category"
                    className={`grid grid-cols-4 p-0.5 rounded-full ${
                      isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                    }`}
                  >
                    {FILTER_TABS.map((tab) => {
                      const isSelected = activeFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setActiveFilter(tab.id)}
                          data-testid={`filter-tab-${tab.id}`}
                          className={`relative h-[26px] rounded-full text-[12px] tracking-normal transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] ${
                            isSelected
                              ? isDarkMode
                                ? 'font-semibold text-white'
                                : 'font-semibold text-slate-900'
                              : isDarkMode
                                ? 'font-medium text-white/65 hover:text-white'
                                : 'font-medium text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {isSelected && (
                            <motion.span
                              layoutId="notif-tab-pill"
                              transition={TAB_SPRING}
                              className={`absolute inset-0 rounded-full ${
                                isDarkMode ? styles.pillGlassDark : styles.pillGlassLight
                              }`}
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Row 3: Compact Top Action Row (Read All / Morphing Clear All) */}
                  {hasVisibleNotifications && (
                    <div className="flex items-center justify-end pt-0.5">
                      <motion.div
                        layout="position"
                        ref={clearConfirmRef}
                        className="flex items-center gap-1.5"
                      >
                        {!isVisibleConfirm ? (
                          <>
                            <button
                              type="button"
                              onClick={onMarkAllAsRead}
                              disabled={visibleUnreadCount === 0}
                              data-testid="read-all-btn"
                              title={
                                visibleUnreadCount > 0
                                  ? 'Mark all visible notifications as read'
                                  : 'All visible notifications are read'
                              }
                              className={getTier4CapsuleClasses(isDarkMode)}
                            >
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Read All</span>
                            </button>

                            <motion.button
                              layoutId="clear-all-morph"
                              type="button"
                              onClick={() => setIsConfirmingClear(true)}
                              data-testid="clear-all-btn"
                              title="Clear all notifications"
                              className={getTier4CapsuleClasses(isDarkMode)}
                            >
                              <span>Clear All</span>
                            </motion.button>
                          </>
                        ) : (
                          <div
                            role="group"
                            aria-label="Confirm clearing all notifications"
                            className="flex items-center gap-1.5"
                          >
                            <motion.button
                              layoutId="clear-all-morph"
                              type="button"
                              onClick={() => {
                                setIsConfirmingClear(false);
                                onClearAll();
                              }}
                              data-testid="confirm-clear-all-btn"
                              className={getTier4CapsuleClasses(isDarkMode, 'solidDestructive')}
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              <span>Confirm Clear</span>
                            </motion.button>

                            <button
                              type="button"
                              onClick={() => setIsConfirmingClear(false)}
                              data-testid="cancel-clear-all-btn"
                              className={getTier4CapsuleClasses(isDarkMode)}
                            >
                              <span>Cancel</span>
                            </button>
                          </div>
                        )}
                      </motion.div>
                    </div>
                  )}
                </header>

                {/* Scrollable Body: pt-3 px-4 guarantees -top-1.5 -left-1.5 cross & hover bridge never clip on Card #1 */}
                <div
                  ref={scrollRef}
                  onScroll={checkScrollBounds}
                  data-testid="notification-scroll-viewport"
                  data-scroll-top={canScrollUp ? 'true' : 'false'}
                  data-scroll-bottom={canScrollDown ? 'true' : 'false'}
                  className={`${styles.scrollViewport} ${
                    isDarkMode ? styles.scrollViewportDark : ''
                  } flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3 pb-4`}
                >
                  {!hasVisibleNotifications ? (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      data-testid="notification-empty-state"
                      className={`rounded-[20px] py-8 px-4 text-center flex flex-col items-center justify-center ${
                        isDarkMode ? styles.cardGlassDarkRead : styles.cardGlassLightRead
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full mb-2.5 flex items-center justify-center ${
                          isDarkMode ? styles.pillGlassDark : styles.pillGlassLight
                        } ${isDarkMode ? 'text-white/85' : 'text-slate-700'}`}
                      >
                        <Bell className="w-[18px] h-[18px]" />
                      </div>
                      <p
                        className={`text-[13.5px] font-semibold ${
                          isDarkMode ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {activeFilter === 'all'
                          ? 'No Notifications'
                          : `No ${FILTER_TABS.find((t) => t.id === activeFilter)?.label ?? ''} alerts`}
                      </p>
                      <p
                        className={`mt-1 text-[12px] leading-relaxed max-w-[230px] ${
                          isDarkMode ? 'text-white/65' : 'text-slate-600'
                        }`}
                      >
                        {activeFilter === 'all'
                          ? 'Incoming messages, SLA warnings, and updates appear here.'
                          : 'Switch to All to see notifications from other categories.'}
                      </p>
                    </motion.div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {sections.map((section) => (
                        <section
                          key={section.key}
                          aria-label={section.label}
                          data-testid={`notification-section-${section.key}`}
                          className="flex flex-col"
                        >
                          {showDateLabels && (
                            <h3
                              className={`text-[12px] font-semibold tracking-normal px-1 pb-1.5 ${
                                isDarkMode ? 'text-white/75' : 'text-slate-700'
                              }`}
                            >
                              {section.label}
                            </h3>
                          )}

                          <div className="flex flex-col gap-2">
                            <AnimatePresence mode="popLayout" initial={false}>
                              {section.groups.map((group) => {
                                const currentIndex = groupRenderIndex++;
                                const enterDelay = Math.min(currentIndex * 0.025, 0.14);
                                const isStack = group.items.length > 1;
                                const isExpanded = isStack && expandedGroupIds.has(group.id);
                                const latest = group.latest;
                                const displayTitle =
                                  group.contextLabel || getSourceDisplayName(latest.type);

                                return (
                                  <motion.div
                                    key={group.id}
                                    layout="position"
                                    data-testid={
                                      isStack
                                        ? isExpanded
                                          ? `notification-group-${group.id}`
                                          : `notification-stack-${group.id}`
                                        : `notification-item-${latest.id}`
                                    }
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{
                                      opacity: 1,
                                      y: 0,
                                      transition: {
                                        opacity: { duration: 0.18, delay: enterDelay },
                                        y: { ...STACK_SPRING, delay: enterDelay },
                                      },
                                    }}
                                    exit={{
                                      opacity: 0,
                                      x: 24,
                                      transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
                                    }}
                                    transition={{ layout: STACK_SPRING }}
                                    className="relative flex flex-col"
                                  >
                                    {/* Smooth Accordion Header (Expanded Stacks Only — zero Card #1 scaleY stretch) */}
                                    <AnimatePresence initial={false}>
                                      {isStack && isExpanded && (
                                        <motion.div
                                          key="expanded-header"
                                          initial={{ height: 0, opacity: 0, marginBottom: 0 }}
                                          animate={{ height: 'auto', opacity: 1, marginBottom: 8 }}
                                          exit={{ height: 0, opacity: 0, marginBottom: 0 }}
                                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                          className="overflow-hidden"
                                        >
                                          <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
                                            <button
                                              type="button"
                                              aria-expanded={true}
                                              data-testid={`expanded-group-header-${group.id}`}
                                              onClick={() => toggleGroupExpanded(group.id)}
                                              className={`text-left text-[15px] font-semibold tracking-normal truncate cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] ${
                                                isDarkMode ? 'text-white' : 'text-slate-900'
                                              }`}
                                            >
                                              {displayTitle}
                                            </button>

                                            <div className="flex items-center gap-1.5 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() => toggleGroupExpanded(group.id)}
                                                data-testid={`show-less-btn-${group.id}`}
                                                className={getTier4CapsuleClasses(isDarkMode)}
                                              >
                                                <span>Show less</span>
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => handleDismissGroup(group)}
                                                data-testid={`clear-group-btn-${group.id}`}
                                                aria-label={`Dismiss all ${group.items.length} notifications in ${displayTitle}`}
                                                title={`Dismiss all (${group.items.length})`}
                                                className={getTier4IconCircleClasses(isDarkMode, '24')}
                                              >
                                                <X className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>

                                    {/* Persistent Lead Card #1 (Always 1:1 height, zero vertical FLIP stretch!) */}
                                    <div
                                      className={`relative transition-[padding] duration-200 ${
                                        isStack && !isExpanded ? 'pb-3.5' : 'pb-0'
                                      }`}
                                    >
                                      <AnimatePresence initial={false}>
                                        {isStack && !isExpanded && (
                                          <>
                                            {group.items.length >= 3 && (
                                              <motion.div
                                                key="deck-layer-3"
                                                aria-hidden="true"
                                                initial={{ opacity: 0, y: 0 }}
                                                animate={{ opacity: 0.7, y: 11 }}
                                                exit={{ opacity: 0, y: 0 }}
                                                transition={{ duration: 0.18 }}
                                                onClick={() => toggleGroupExpanded(group.id)}
                                                className={`absolute inset-x-0 top-0 bottom-3.5 rounded-[20px] cursor-pointer z-[1] origin-bottom scale-[0.92] ${
                                                  isDarkMode
                                                    ? styles.cardGlassDarkRead
                                                    : styles.cardGlassLightRead
                                                }`}
                                              />
                                            )}

                                            <motion.div
                                              key="deck-layer-2"
                                              aria-hidden="true"
                                              initial={{ opacity: 0, y: 0 }}
                                              animate={{ opacity: 0.85, y: 6 }}
                                              exit={{ opacity: 0, y: 0 }}
                                              transition={{ duration: 0.18 }}
                                              onClick={() => toggleGroupExpanded(group.id)}
                                              className={`absolute inset-x-0 top-0 bottom-3.5 rounded-[20px] cursor-pointer z-[2] origin-bottom scale-[0.96] ${
                                                isDarkMode
                                                  ? styles.cardGlassDarkRead
                                                  : styles.cardGlassLightRead
                                              }`}
                                            />
                                          </>
                                        )}
                                      </AnimatePresence>

                                      <div className="relative z-[3]">
                                        <SingleNotificationCard
                                          notif={latest}
                                          now={now}
                                          sectionKey={section.key}
                                          isDarkMode={isDarkMode}
                                          onActivate={
                                            isStack && !isExpanded
                                              ? () => toggleGroupExpanded(group.id)
                                              : () => handleNotificationActivate(latest)
                                          }
                                          onDismiss={() =>
                                            isStack && !isExpanded
                                              ? handleDismissGroup(group)
                                              : onDismissNotification(latest.id)
                                          }
                                          onOpenChat={(e) => handleOpenChat(e, latest)}
                                          isStackSummary={isStack && !isExpanded}
                                          stackCount={group.items.length}
                                          stackUnreadCount={
                                            isExpanded ? (latest.read ? 0 : 1) : group.unreadCount
                                          }
                                          hasUrgentInStack={
                                            isExpanded
                                              ? latest.priority === 'urgent'
                                              : group.hasUrgent
                                          }
                                        />
                                      </div>
                                    </div>

                                    {/* Accordion Card-Deck Peel for Cards #2..N (glides neatly tucked behind Card #1) */}
                                    <AnimatePresence initial={false}>
                                      {isStack && isExpanded && (
                                        <motion.div
                                          key="expanded-rest"
                                          initial={{ height: 0, opacity: 0 }}
                                          animate={{ height: 'auto', opacity: 1 }}
                                          exit={{ height: 0, opacity: 0 }}
                                          transition={{
                                            height: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                                            opacity: { duration: 0.18 },
                                          }}
                                          className="-mx-4 px-4 overflow-hidden"
                                        >
                                          <div className="flex flex-col gap-2 pt-2">
                                            {group.items.slice(1).map((item, childIdx) => (
                                              <motion.div
                                                key={item.id}
                                                initial={{ y: -12, opacity: 0 }}
                                                animate={{
                                                  y: 0,
                                                  opacity: 1,
                                                  transition: {
                                                    ...STACK_SPRING,
                                                    delay: childIdx * 0.025,
                                                  },
                                                }}
                                                exit={{
                                                  y: -10,
                                                  opacity: 0,
                                                  transition: {
                                                    duration: 0.15,
                                                    ease: [0.4, 0, 1, 1],
                                                  },
                                                }}
                                              >
                                                <SingleNotificationCard
                                                  notif={item}
                                                  now={now}
                                                  sectionKey={section.key}
                                                  isDarkMode={isDarkMode}
                                                  onActivate={() => handleNotificationActivate(item)}
                                                  onDismiss={() => onDismissNotification(item.id)}
                                                  onOpenChat={(e) => handleOpenChat(e, item)}
                                                  isStackSummary={false}
                                                  stackCount={0}
                                                  stackUnreadCount={0}
                                                />
                                              </motion.div>
                                            ))}
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </motion.div>
                                );
                              })}
                            </AnimatePresence>
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </LayoutGroup>
    </MotionConfig>
  );
}

interface SingleNotificationCardProps {
  notif: AppNotification;
  now: Date;
  sectionKey: DateSectionKey;
  isDarkMode: boolean;
  onActivate: () => void;
  onDismiss: () => void;
  onOpenChat: (event: React.MouseEvent) => void;
  isStackSummary: boolean;
  stackCount: number;
  stackUnreadCount: number;
  hasUrgentInStack?: boolean;
}

function SingleNotificationCard({
  notif,
  now,
  sectionKey,
  isDarkMode,
  onActivate,
  onDismiss,
  onOpenChat,
  isStackSummary,
  stackCount,
  stackUnreadCount,
  hasUrgentInStack = false,
}: SingleNotificationCardProps) {
  const { displayName, solidSquircleClass, Icon } = getChannelVisuals(notif.type);
  const isUnread = isStackSummary ? stackUnreadCount > 0 : !notif.read;
  const isUrgent = notif.priority === 'urgent' || (isStackSummary && hasUrgentInStack);
  const formattedTime = formatNotificationTimestamp(notif.timestamp, now, sectionKey);
  const canOpenChat = !isStackSummary && Boolean(notif.phone || notif.customerId);
  const { primaryTitle, secondaryContext, previewBody } = formatCardLines(notif, displayName);
  const actionLabel = notif.type === 'message' || notif.type === 'call' ? 'Reply' : 'Open';

  return (
    <div
      data-testid={isStackSummary ? `collapsed-stack-card-${notif.id}` : `card-${notif.id}`}
      data-unread={isUnread ? 'true' : 'false'}
      data-has-action={canOpenChat ? 'true' : 'false'}
      className={`${styles.cardWrapper} ${getTier2CardClasses(isDarkMode, isUnread, isUrgent)}`}
    >
      {/* Top-Left Tier-4 Specular Glass Corner Dismiss X / Stack Clear All (sibling, never nested) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        data-stack-summary={isStackSummary ? 'true' : undefined}
        data-testid={`dismiss-btn-${notif.id}`}
        aria-label={
          isStackSummary
            ? `Clear all ${stackCount} notifications in this stack`
            : `Dismiss notification: ${primaryTitle}`
        }
        title={isStackSummary ? undefined : 'Dismiss notification'}
        className={getCornerDismissClasses(isDarkMode)}
      >
        {isStackSummary ? (
          <>
            <span className={styles.stackDismissIcon} aria-hidden="true">
              <X className="w-3 h-3 stroke-[2.25]" />
            </span>
            <span className={`${styles.stackDismissLabel} text-[11px] font-medium leading-none`}>
              Clear All
            </span>
          </>
        ) : (
          <X className="w-3 h-3 stroke-[2.25]" />
        )}
      </button>

      {/* Primary Interactive Card Surface (z-10 cleanly above ::before corner bridge) */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isStackSummary ? false : undefined}
        aria-label={
          isStackSummary
            ? `${primaryTitle}, ${stackCount} grouped notifications. Click to expand stack.`
            : `${isUnread ? 'Unread: ' : ''}${primaryTitle}${secondaryContext ? `, ${secondaryContext}` : ''}`
        }
        onClick={onActivate}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onActivate();
          }
        }}
        className="relative z-10 flex items-start gap-3 cursor-pointer rounded-[14px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884]"
      >
        {/* Solid Vibrant 36x36px App Squircle Icon (never translucent) */}
        <div
          aria-hidden="true"
          className={`w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0 mt-0.5 ${solidSquircleClass}`}
        >
          <Icon className="w-[18px] h-[18px]" />
        </div>

        {/* Strict 3-Tier Content Hierarchy */}
        <div className="flex-1 min-w-0">
          {/* Tier 1: Sender/Title + Muted Relative/Clock Timestamp */}
          <div className="flex items-center justify-between gap-2 min-h-[20px]">
            <h4
              className={`text-[13.5px] leading-tight tracking-normal truncate ${
                isUnread
                  ? isDarkMode
                    ? 'font-semibold text-white'
                    : 'font-semibold text-slate-900'
                  : isDarkMode
                    ? 'font-medium text-white/85'
                    : 'font-medium text-slate-700'
              }`}
            >
              {primaryTitle}
            </h4>

            <span
              className={`${styles.timeLabel} text-[11.5px] font-normal whitespace-nowrap shrink-0 min-w-[54px] text-right ${
                isDarkMode ? 'text-white/58' : 'text-slate-600'
              }`}
            >
              {formattedTime}
            </span>
          </div>

          {/* Tier 2: Optional Thread/Lead Context Subtitle */}
          {secondaryContext && (
            <p
              className={`mt-0.5 text-[12px] leading-snug font-medium tracking-normal truncate ${
                isDarkMode ? 'text-white/78' : 'text-slate-600'
              }`}
            >
              {secondaryContext}
            </p>
          )}

          {/* Tier 3: Clean Body Preview */}
          <p
            className={`mt-0.5 text-[13px] leading-[1.35] tracking-normal line-clamp-3 ${
              isDarkMode ? 'text-white/88' : 'text-slate-700'
            }`}
          >
            {previewBody}
          </p>
        </div>
      </div>

      {/* Sibling Top-Right Tier-4 Specular Glass Action Capsule (Reply / Open) */}
      {canOpenChat && (
        <button
          type="button"
          onClick={onOpenChat}
          data-testid={`open-chat-btn-${notif.id}`}
          aria-label={`${actionLabel} to ${primaryTitle}`}
          className={`${styles.hoverAction} absolute top-2.5 right-3 z-20 h-6 px-2.5 rounded-full text-[11.5px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] active:scale-95 ${
            isDarkMode ? `${styles.pillGlassDark} text-white` : `${styles.pillGlassLight} text-slate-900`
          }`}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
