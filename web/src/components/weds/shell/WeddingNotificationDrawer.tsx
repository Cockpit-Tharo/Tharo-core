'use client';

import React, {
  memo,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react';
import {
  AnimatePresence,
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
  Package,
} from 'lucide-react';
import type { WeddingAppNotification } from './weddingNotificationGrouping';
import {
  buildNotificationSections,
  formatNotificationTimestamp,
  getSourceDisplayName,
  type DateSectionKey,
  type NotificationFilterTab,
  type NotificationGroup,
} from './weddingNotificationGrouping';
import styles from '@/components/notifications/NotificationDrawer.module.css';

export interface WeddingNotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: WeddingAppNotification[];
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
  onNotificationClick?: (notification: WeddingAppNotification) => void;
  onSelectCustomer?: (idOrPhone: string) => void;
  onTestNotification?: () => void;
  isDarkMode?: boolean;
}

const FILTER_TABS: Array<{ id: NotificationFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'chats', label: 'Chats' },
  { id: 'issues', label: 'Issues' },
  { id: 'system', label: 'System' },
];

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
function getChannelVisuals(
  type: WeddingAppNotification['type'],
  sourceApp?: string,
  isResolved?: boolean
): ChannelVisuals {
  if (type === 'system' && sourceApp === 'suggestions') {
    return {
      displayName: 'Suggestions',
      solidSquircleClass: 'bg-amber-500 text-white shadow-[0_2px_6px_rgba(245,158,11,0.28)]',
      Icon: Sparkles,
    };
  }
  if (type === 'issue' || sourceApp === 'wedding_issues') {
    if (isResolved) {
      return {
        displayName: 'Guest Issues',
        solidSquircleClass: 'bg-slate-400/90 dark:bg-zinc-600 text-white shadow-none',
        Icon: Check,
      };
    }
    return {
      displayName: 'Guest Issues',
      solidSquircleClass: 'bg-amber-600 text-white shadow-[0_2px_6px_rgba(217,119,6,0.28)]',
      Icon: AlertTriangle,
    };
  }
  if (sourceApp === 'wedding_os') {
    return {
      displayName: 'Event Planner OS',
      solidSquircleClass: 'bg-emerald-600 text-white shadow-[0_2px_6px_rgba(5,150,105,0.28)]',
      Icon: Sparkles,
    };
  }
  if (sourceApp === 'salon_inventory') {
    return {
      displayName: 'Salon System · Inventory',
      solidSquircleClass: 'bg-amber-500 text-white shadow-[0_2px_6px_rgba(245,158,11,0.28)]',
      Icon: Package,
    };
  }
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
    'inline-flex items-center justify-center gap-1 h-7 sm:h-[26px] px-3 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed';

  if (tone === 'solidDestructive') {
    return `${base} bg-rose-600 hover:bg-rose-700 text-white border border-rose-400/40 shadow-xs`;
  }

  return isDark
    ? `${base} ${styles.pillGlassDark} text-white/95`
    : `${base} ${styles.pillGlassLight} text-slate-800`;
}

function getTier4IconCircleClasses(
  isDark: boolean,
  size: '24' | '26' | '28' = '26',
  displayClass = 'flex'
): string {
  const dims =
    size === '28'
      ? 'w-7 h-7 sm:w-6 sm:h-6'
      : size === '24'
        ? 'w-6 h-6'
        : 'w-[26px] h-[26px]';
  const glass = isDark ? `${styles.pillGlassDark} text-white/95` : `${styles.pillGlassLight} text-slate-800`;
  return `${styles.iconLens} ${dims} rounded-full ${displayClass} items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] active:scale-95 ${glass}`;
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
  return `${styles.cornerDismiss} hidden sm:flex absolute -top-1.5 -left-1.5 z-30 min-w-[22px] w-auto h-[22px] rounded-full items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] ${glass}`;
}

function formatCardLines(notif: WeddingAppNotification, displayName: string): {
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

export function WeddingNotificationDrawer({
  isOpen,
  onClose,
  notifications,
  unreadCount,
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
}: WeddingNotificationDrawerProps) {
  const hasMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [activeFilter, setActiveFilter] = useState<NotificationFilterTab>('all');
  const [filterSwipeDir, setFilterSwipeDir] = useState<-1 | 0 | 1>(0);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(new Set());
  const [isConfirmingClear, setIsConfirmingClear] = useState<boolean>(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [canScrollUp, setCanScrollUp] = useState<boolean>(false);
  const [canScrollDown, setCanScrollDown] = useState<boolean>(false);

  const panelRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const clearConfirmRef = useRef<HTMLDivElement>(null);
  const drawerSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    blocked: boolean;
  } | null>(null);

  const handleSelectFilterTab = useCallback(
    (nextTab: NotificationFilterTab, explicitDir?: -1 | 0 | 1) => {
      if (nextTab === activeFilter) return;
      const curIdx = FILTER_TABS.findIndex((t) => t.id === activeFilter);
      const nextIdx = FILTER_TABS.findIndex((t) => t.id === nextTab);
      const computedDir: -1 | 0 | 1 =
        explicitDir !== undefined
          ? explicitDir
          : curIdx >= 0 && nextIdx >= 0
            ? nextIdx > curIdx
              ? 1
              : -1
            : 0;
      setFilterSwipeDir(computedDir);
      setActiveFilter(nextTab);
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
    },
    [activeFilter]
  );

  const handleCloseDrawer = useCallback(() => {
    setIsConfirmingClear(false);
    onClose();
  }, [onClose]);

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
          handleCloseDrawer();
        }
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('button[aria-label="Notifications"]')) return;
      handleCloseDrawer();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen, isVisibleConfirm, handleCloseDrawer]);

  const sections = useMemo(
    () => buildNotificationSections(notifications, activeFilter, now),
    [notifications, activeFilter, now]
  );

  const visibleUnreadCount = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.unreadCount, 0),
    [sections]
  );

  // Throttled Scroll Edge Effect bounds calculation via requestAnimationFrame + ResizeObserver
  const checkScrollBounds = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = el;
    const nextUp = scrollTop > 8;
    const nextDown = scrollHeight - scrollTop - clientHeight > 8;
    setCanScrollUp((prev) => (prev === nextUp ? prev : nextUp));
    setCanScrollDown((prev) => (prev === nextDown ? prev : nextDown));
  }, []);

  const handleViewportScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      checkScrollBounds();
    });
  }, [checkScrollBounds]);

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
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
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
    (notif: WeddingAppNotification) => {
      if (!notif.read) onMarkAsRead(notif.id);
      onNotificationClick?.(notif);
      if (notif.actionTab) {
        handleCloseDrawer();
      }
    },
    [onMarkAsRead, onNotificationClick, handleCloseDrawer]
  );

  const handleOpenChat = useCallback(
    (event: React.MouseEvent, notif: WeddingAppNotification) => {
      event.stopPropagation();
      if (!notif.read) onMarkAsRead(notif.id);
      if (notif.actionTab) {
        onNotificationClick?.(notif);
      } else if (onNotificationClick && (notif.type === 'message' || notif.type === 'issue')) {
        onNotificationClick(notif);
      } else {
        const customerKey = notif.customerId || notif.phone;
        if (customerKey) {
          onSelectCustomer?.(customerKey);
        } else {
          onNotificationClick?.(notif);
        }
      }
      handleCloseDrawer();
    },
    [onMarkAsRead, onSelectCustomer, onNotificationClick, handleCloseDrawer]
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

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence
        initial={false}
        onExitComplete={() => {
          setFilterSwipeDir(0);
          setActiveFilter('all');
        }}
      >
        {isOpen && (
          <motion.aside
            key="notification-drawer"
            ref={panelRef}
            role="region"
            aria-label="Notification Center"
            data-state="open"
            data-testid="notification-drawer"
            initial={{ opacity: 0, scale: 0.92, y: -4 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: {
                scale: { type: 'spring', stiffness: 440, damping: 32, mass: 0.72 },
                y: { type: 'spring', stiffness: 440, damping: 32, mass: 0.72 },
                opacity: { duration: 0.14, ease: 'easeOut' },
              },
            }}
            exit={{
              opacity: 0,
              scale: 0.92,
              y: -4,
              transition: {
                scale: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
                y: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
                opacity: { duration: 0.14, ease: 'easeIn' },
              },
            }}
            style={{ transformOrigin: 'calc(100% - 26px) 24px' }}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) {
                drawerSwipeRef.current = null;
                return;
              }
              const touch = e.touches[0];
              const edgeBlocked =
                typeof window !== 'undefined' &&
                (touch.clientX <= 16 || touch.clientX >= window.innerWidth - 16);
              const target = e.target as HTMLElement | null;
              if (target?.closest('[data-card-swipeable="true"]')) {
                drawerSwipeRef.current = null;
                return;
              }
              const tag = target?.tagName?.toLowerCase();
              const interactiveBlocked =
                tag === 'input' ||
                tag === 'textarea' ||
                tag === 'select' ||
                Boolean(target?.isContentEditable) ||
                target?.getAttribute('role') === 'slider';

              drawerSwipeRef.current = {
                startX: touch.clientX,
                startY: touch.clientY,
                startTime: Date.now(),
                blocked: edgeBlocked || interactiveBlocked,
              };
            }}
            onTouchEnd={(e) => {
              const g = drawerSwipeRef.current;
              drawerSwipeRef.current = null;
              if (!g || g.blocked || e.changedTouches.length === 0) return;

              const touch = e.changedTouches[0];
              const dx = touch.clientX - g.startX;
              const dy = touch.clientY - g.startY;
              const dt = Date.now() - g.startTime;

              if (Math.abs(dx) < 52 || Math.abs(dx) <= Math.abs(dy) * 1.45 || dt > 750) {
                return;
              }

              const curIdx = FILTER_TABS.findIndex((t) => t.id === activeFilter);
              if (dx < 0) {
                if (curIdx >= 0 && curIdx < FILTER_TABS.length - 1) {
                  handleSelectFilterTab(FILTER_TABS[curIdx + 1].id, 1);
                }
              } else {
                if (curIdx > 0) {
                  handleSelectFilterTab(FILTER_TABS[curIdx - 1].id, -1);
                } else if (dx >= 76) {
                  handleCloseDrawer();
                }
              }
            }}
            className="fixed z-50 top-2 right-2 left-2 sm:top-1 sm:left-auto sm:right-1.5 sm:w-[392px] sm:max-w-[calc(100vw-0.75rem)] h-fit max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-0.5rem)] flex flex-col font-sans transform-gpu will-change-transform"
          >
            {/* LAYER 1: Feathered, Ultra-Transparent Outer Glass Surface (Dissolves seamlessly at perimeter) */}
            <div
              aria-hidden="true"
              data-testid="notification-tray-glass"
              className={`pointer-events-none absolute inset-0 sm:-top-1 sm:-right-1.5 sm:-bottom-3 sm:-left-3.5 rounded-[26px] sm:rounded-[34px] z-0 ${
                isDarkMode ? styles.trayGlassDark : styles.trayGlassLight
              }`}
            />

            {/* Foreground Stack */}
            <div className="relative z-10 flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-0.5rem)]">
              {/* LAYER 2: Uniform concentric mobile margins (px-3.5 pt-3.5) and desktop Upper Bar Bell alignment (sm:pl-4 sm:pr-2 sm:pt-[3px]) */}
              <header className="shrink-0 px-3.5 pt-3.5 pb-1.5 sm:pl-4 sm:pr-2 sm:pt-[3px] sm:pb-1.5 flex flex-col gap-2.5 sm:gap-2">
                {/* Row 1: Phone Add-Notif + Heading (left) + Controls + Phone Back / Desktop Bell */}
                <div className="flex items-center justify-between gap-2 h-8">
                  <div className="flex items-center gap-2 min-w-0">
                    {onTestNotification && (
                      <button
                        type="button"
                        onClick={onTestNotification}
                        data-testid="test-notification-btn-mobile"
                        aria-label="Send sample notification"
                        title="Send sample notification"
                        className={getTier4IconCircleClasses(isDarkMode, '28', 'flex sm:hidden')}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <h2
                      className={`text-[16px] sm:text-[17px] font-semibold tracking-normal truncate ${
                        isDarkMode ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      Notification Center
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handlePushButtonClick}
                      data-testid="push-toggle-btn"
                      aria-pressed={isPushGrantedAndActive}
                      aria-label={pushTitle}
                      title={pushTitle}
                      className={getTier4IconCircleClasses(isDarkMode, '28')}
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
                      className={getTier4IconCircleClasses(isDarkMode, '28')}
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
                        className={getTier4IconCircleClasses(isDarkMode, '28', 'hidden sm:flex')}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleCloseDrawer}
                      data-testid="drawer-back-btn"
                      aria-label="Close Notification Center"
                      title="Close"
                      className={getTier4IconCircleClasses(isDarkMode, '28', 'flex sm:hidden')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleCloseDrawer}
                      data-testid="drawer-close-btn"
                      aria-expanded={true}
                      aria-label="Close Notification Center"
                      title="Close Notification Center"
                      className={`${styles.iconLens} hidden sm:flex w-8 h-8 rounded-full items-center justify-center shrink-0 relative transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884] active:scale-95 ${
                        isDarkMode
                          ? `${styles.pillGlassDark} text-white`
                          : `${styles.pillGlassLight} text-slate-900`
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0" />
                      {unreadCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 bg-rose-500 text-white text-[9.5px] font-semibold rounded-full flex items-center justify-center tabular-nums">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                  {/* Row 2: Floating Tier-4 Liquid Glass Segmented Capsule (All | Chats | Issues | System) */}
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
                          onClick={() => handleSelectFilterTab(tab.id)}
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

                  {/* Row 3: Compact Top Action Row (Read All / Clear All) */}
                  {hasVisibleNotifications && (
                    <div className="flex items-center justify-end pt-0.5">
                      <div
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

                            <button
                              type="button"
                              onClick={() => setIsConfirmingClear(true)}
                              data-testid="clear-all-btn"
                              title="Clear all notifications"
                              className={getTier4CapsuleClasses(isDarkMode)}
                            >
                              <span>Clear All</span>
                            </button>
                          </>
                        ) : (
                          <div
                            role="group"
                            aria-label="Confirm clearing all notifications"
                            className="flex items-center gap-1.5"
                          >
                            <button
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
                            </button>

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
                      </div>
                    </div>
                  )}
                </header>

                {/* Scrollable Body: Tahoe Scroll Edge Effect alpha fades + completely hidden scrollbar */}
                <div
                  ref={scrollRef}
                  onScroll={handleViewportScroll}
                  data-testid="notification-scroll-viewport"
                  data-scroll-top={canScrollUp ? 'true' : 'false'}
                  data-scroll-bottom={canScrollDown ? 'true' : 'false'}
                  className={`${styles.scrollViewport} flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 sm:px-4 pt-2 sm:pt-3 pb-4`}
                >
                  <motion.div
                    key={activeFilter}
                    initial={filterSwipeDir !== 0 ? { opacity: 0.72, x: filterSwipeDir * 24 } : false}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="transform-gpu"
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
                          ? 'Incoming guest messages, issues, and updates appear here.'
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
                            <AnimatePresence initial={false}>
                              {section.groups.map((group) => {
                                const isStack = group.items.length > 1;
                                const isExpanded = isStack && expandedGroupIds.has(group.id);
                                const latest = group.latest;
                                const displayTitle =
                                  group.contextLabel || getSourceDisplayName(latest.type);

                                return (
                                  <motion.div
                                    key={group.id}
                                    data-testid={
                                      isStack
                                        ? isExpanded
                                          ? `notification-group-${group.id}`
                                          : `notification-stack-${group.id}`
                                        : `notification-item-${latest.id}`
                                    }
                                    exit={{
                                      opacity: 0,
                                      x: 28,
                                      height: 0,
                                      marginBottom: -8,
                                      overflow: 'hidden',
                                      transition: {
                                        opacity: { duration: 0.14, ease: 'easeIn' },
                                        x: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
                                        height: { duration: 0.22, delay: 0.04, ease: [0.22, 1, 0.36, 1] },
                                        marginBottom: { duration: 0.22, delay: 0.04, ease: [0.22, 1, 0.36, 1] },
                                      },
                                    }}
                                    className="relative flex flex-col"
                                  >
                                    {/* Clean Right-Aligned Stack Controls (smooth accordion bar, no layout jump) */}
                                    <AnimatePresence initial={false}>
                                      {isStack && isExpanded && (
                                        <motion.div
                                          key="stack-controls"
                                          initial={{ height: 0, opacity: 0 }}
                                          animate={{
                                            height: 'auto',
                                            opacity: 1,
                                            transition: {
                                              height: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
                                              opacity: { duration: 0.16, delay: 0.03, ease: 'easeOut' },
                                            },
                                          }}
                                          exit={{
                                            height: 0,
                                            opacity: 0,
                                            transition: {
                                              height: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
                                              opacity: { duration: 0.11, ease: 'easeIn' },
                                            },
                                          }}
                                          className="overflow-hidden"
                                        >
                                          <div className="flex items-center justify-end gap-1.5 px-0.5 pb-1.5">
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
                                              className={getTier4IconCircleClasses(isDarkMode, '28')}
                                            >
                                              <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                            </button>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>

                                    {/* Persistent Lead Card #1 */}
                                    <div
                                      className={`relative transition-[padding] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                        isStack && !isExpanded ? 'pb-3.5' : 'pb-0'
                                      }`}
                                    >
                                      <AnimatePresence initial={false}>
                                        {isStack && !isExpanded && (
                                          <>
                                            {group.items.length >= 3 && (
                                              <motion.div
                                                key="deck-slice-2"
                                                aria-hidden="true"
                                                onClick={() => toggleGroupExpanded(group.id)}
                                                initial={{ opacity: 0, y: 0, scale: 0.98 }}
                                                animate={{ opacity: 0.7, y: 11, scale: 0.92 }}
                                                exit={{ opacity: 0, y: 0, scale: 0.98 }}
                                                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                                className={`absolute inset-x-0 top-0 bottom-3.5 rounded-[20px] cursor-pointer z-[1] origin-bottom ${
                                                  isDarkMode
                                                    ? styles.cardGlassDarkRead
                                                    : styles.cardGlassLightRead
                                                }`}
                                              />
                                            )}

                                            <motion.div
                                              key="deck-slice-1"
                                              aria-hidden="true"
                                              onClick={() => toggleGroupExpanded(group.id)}
                                              initial={{ opacity: 0, y: 0, scale: 0.98 }}
                                              animate={{ opacity: 0.85, y: 6, scale: 0.96 }}
                                              exit={{ opacity: 0, y: 0, scale: 0.98 }}
                                              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                              className={`absolute inset-x-0 top-0 bottom-3.5 rounded-[20px] cursor-pointer z-[2] origin-bottom ${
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
                                          key={latest.id}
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
                                              ? !latest.isResolved && latest.priority === 'urgent'
                                              : group.hasUrgent
                                          }
                                        />
                                      </div>
                                    </div>

                                    {/* Smooth Height Accordion for Stacked Cards #2..N */}
                                    <AnimatePresence initial={false}>
                                      {isStack && isExpanded && (
                                        <motion.div
                                          key="expanded-rest"
                                          initial={{ height: 0, opacity: 0, scale: 0.975 }}
                                          animate={{
                                            height: 'auto',
                                            opacity: 1,
                                            scale: 1,
                                            transition: {
                                              height: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
                                              opacity: { duration: 0.2, delay: 0.04, ease: 'easeOut' },
                                              scale: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
                                            },
                                          }}
                                          exit={{
                                            height: 0,
                                            opacity: 0,
                                            scale: 0.975,
                                            transition: {
                                              height: { duration: 0.21, ease: [0.32, 0.72, 0, 1] },
                                              opacity: { duration: 0.14, ease: 'easeIn' },
                                              scale: { duration: 0.21, ease: [0.32, 0.72, 0, 1] },
                                            },
                                          }}
                                          style={{ transformOrigin: 'top center' }}
                                          className="overflow-hidden"
                                        >
                                          <div className="flex flex-col gap-2 pt-2">
                                            <AnimatePresence initial={false}>
                                              {group.items.slice(1).map((item) => (
                                                <motion.div
                                                  key={item.id}
                                                  exit={{
                                                    opacity: 0,
                                                    height: 0,
                                                    marginBottom: -8,
                                                    overflow: 'hidden',
                                                    transition: {
                                                      opacity: { duration: 0.14, ease: 'easeIn' },
                                                      height: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
                                                      marginBottom: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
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
                                            </AnimatePresence>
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
                  </motion.div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
    </MotionConfig>
  );
}

interface SingleNotificationCardProps {
  notif: WeddingAppNotification;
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

const SingleNotificationCard = memo(function SingleNotificationCard({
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
  const isResolved = Boolean(notif.isResolved);
  const { displayName, solidSquircleClass, Icon } = getChannelVisuals(notif.type, notif.sourceApp, isResolved);
  const isUnread = isStackSummary ? stackUnreadCount > 0 : !notif.read;
  const isUrgent =
    !isResolved &&
    notif.sourceApp !== 'salon_inventory' &&
    (notif.priority === 'urgent' || (isStackSummary && hasUrgentInStack));
  const formattedTime = formatNotificationTimestamp(notif.timestamp, now, sectionKey);
  const canOpenChat =
    !isStackSummary && Boolean(notif.phone || notif.customerId || notif.actionTab);
  const { primaryTitle, secondaryContext, previewBody } = formatCardLines(notif, displayName);
  const actionLabel = notif.type === 'message' || notif.type === 'call' ? 'Reply' : 'Open';

  // Swipe-to-dismiss applies to individual cards as well as collapsed notification stacks on mobile
  const canSwipeDismiss = true;
  const cardWrapperRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const dismissTimerRef = useRef<number | null>(null);
  const cardSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    axis: 'horizontal' | 'vertical' | null;
    lastDx: number;
    dismissed: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  const finishCardSwipe = () => {
    const g = cardSwipeRef.current;
    cardSwipeRef.current = null;
    const el = cardWrapperRef.current;
    if (!g || g.axis !== 'horizontal' || !el) return;

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 240);

    const dt = Math.max(1, Date.now() - g.startTime);
    const dx = g.lastDx;
    const vx = Math.abs(dx) / dt;
    const cardWidth = el.offsetWidth || 320;
    const shouldDismiss =
      Math.abs(dx) >= Math.min(108, cardWidth * 0.3) || (Math.abs(dx) >= 44 && vx > 0.42);

    if (shouldDismiss) {
      g.dismissed = true;
      const dir = dx >= 0 ? 1 : -1;
      el.style.transition =
        'transform 190ms cubic-bezier(0.32, 0.72, 0, 1), opacity 165ms ease-out';
      el.style.transform = `translate3d(${dir * (cardWidth + 56)}px, 0, 0)`;
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
      dismissTimerRef.current = window.setTimeout(() => {
        dismissTimerRef.current = null;
        onDismiss();
      }, 175);
    } else {
      el.style.transition =
        'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out';
      el.style.transform = 'translate3d(0, 0, 0)';
      el.style.opacity = '1';
      window.setTimeout(() => {
        if (cardWrapperRef.current && !g.dismissed) {
          cardWrapperRef.current.style.transition = '';
          cardWrapperRef.current.style.transform = '';
          cardWrapperRef.current.style.opacity = '';
        }
      }, 270);
    }
  };

  return (
    <div
      ref={cardWrapperRef}
      data-testid={isStackSummary ? `collapsed-stack-card-${notif.id}` : `card-${notif.id}`}
      data-unread={isUnread ? 'true' : 'false'}
      data-has-action={canOpenChat ? 'true' : 'false'}
      data-card-swipeable={canSwipeDismiss ? 'true' : undefined}
      onTouchStart={(e) => {
        if (!canSwipeDismiss || e.touches.length !== 1) return;
        const isPhoneViewport =
          typeof window !== 'undefined' &&
          (window.innerWidth < 640 ||
            !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
        if (!isPhoneViewport) return;
        const t = e.touches[0];
        if (typeof window !== 'undefined' && (t.clientX <= 14 || t.clientX >= window.innerWidth - 14)) {
          return;
        }
        if (cardWrapperRef.current) {
          cardWrapperRef.current.style.transition = 'none';
        }
        cardSwipeRef.current = {
          startX: t.clientX,
          startY: t.clientY,
          startTime: Date.now(),
          axis: null,
          lastDx: 0,
          dismissed: false,
        };
      }}
      onTouchMove={(e) => {
        const g = cardSwipeRef.current;
        if (!g || g.dismissed || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dx = t.clientX - g.startX;
        const dy = t.clientY - g.startY;
        if (!g.axis) {
          if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
            g.axis = 'vertical';
            return;
          }
          if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.15) {
            g.axis = 'horizontal';
          } else {
            return;
          }
        }
        if (g.axis === 'horizontal') {
          e.stopPropagation();
          g.lastDx = dx;
          const el = cardWrapperRef.current;
          if (el) {
            el.style.transform = `translate3d(${dx}px, 0, 0)`;
            el.style.opacity = String(Math.max(0.24, 1 - Math.abs(dx) / 240));
          }
        }
      }}
      onTouchEnd={finishCardSwipe}
      onTouchCancel={finishCardSwipe}
      style={canSwipeDismiss ? { touchAction: 'pan-y' } : undefined}
      className={`${styles.cardWrapper} ${getTier2CardClasses(isDarkMode, isUnread, isUrgent)} ${isResolved && !isStackSummary ? 'opacity-75' : ''} sm:[touch-action:auto] will-change-transform`}
    >
      {/* Top-Left Tier-4 Specular Glass Corner Dismiss X / Stack Clear All (hidden on <640px phones) */}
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
        onClick={() => {
          if (suppressClickRef.current) return;
          onActivate();
        }}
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
});
