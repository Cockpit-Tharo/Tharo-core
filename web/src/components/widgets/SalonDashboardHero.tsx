'use client';

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Layers,
  MoreHorizontal,
  MoreVertical,
  Plus,
  RotateCcw,
  Unlink,
  Users
} from 'lucide-react';
import {
  AnchoredMenuPlacement,
  AnchoredRectSnapshot,
  computeAnchoredMenuPosition,
  computeLeftCascadePosition,
  snapshotDomRect,
} from './widgetMenuPosition';
import type { WidgetInteractionHandlers } from './WidgetCardContent';
import { dispatchSalonDrilldown, SalonDrilldownTarget } from '../salon/shared/salonDrilldown';

function normalizeDateWindow(scope: string | undefined): 'today' | 'week' | 'month' | 'quarter' | 'year' {
  if (scope === 'week' || scope === 'month' || scope === 'quarter' || scope === 'year') {
    return scope;
  }
  return 'today';
}

function resolveRescueMetricDrilldown(
  label: string | undefined,
  fallbackTab: string | undefined,
  rawDateWindow: string | undefined
): SalonDrilldownTarget {
  const dateWindow = normalizeDateWindow(rawDateWindow);
  const low = String(label || '').toLowerCase();
  if (low.includes('unbilled')) return { tab: 'schedule', statusFilter: 'unbilled', label: 'Unbilled Visits' };
  if (low.includes('pending bill') || low.includes('pending inv') || low === 'pending') {
    return { tab: 'invoices', status: 'pending', label: 'Pending Bills' };
  }
  if (low.includes('expir') || low.includes('pass')) {
    return { tab: 'loyalty', subTab: 'active_packages', passStatus: 'expiring_soon', label: 'Expiring Passes' };
  }
  if (low.includes('vip') || low.includes('risk') || low.includes('rebook')) {
    return { tab: 'clients', segment: 'At-Risk', label: 'At-Risk VIPs' };
  }
  if (low.includes('cancel') || low.includes('no-show') || low.includes('loss')) {
    return { tab: 'schedule', statusFilter: 'cancelled_or_no_show', label: 'Cancelled & No-Show' };
  }
  if (low.includes('backbar') || low.includes('low stock') || low.includes('stock')) {
    return { tab: 'inventory', subPage: 'catalog', stockFilter: 'low', openWatchlist: true, label: 'Low Stock' };
  }
  if (low.includes('allerg') || low.includes('waiver') || low.includes('consent')) {
    return { tab: 'forms', subTab: 'allergies', status: 'flagged', label: 'Allergy Flags' };
  }
  if (fallbackTab === 'expenses') {
    return { tab: 'expenses', dateWindow, label: 'Branch Expenses' };
  }
  if (fallbackTab === 'loyalty') {
    return { tab: 'loyalty', subTab: 'active_packages', passStatus: 'expiring_soon', label: 'Expiring Passes' };
  }
  if (fallbackTab === 'invoices') {
    return { tab: 'invoices', status: 'pending', label: 'Pending Bills' };
  }
  if (fallbackTab === 'clients') {
    return { tab: 'clients', segment: 'At-Risk', label: 'At-Risk VIPs' };
  }
  if (fallbackTab === 'inventory') {
    return { tab: 'inventory', subPage: 'catalog', stockFilter: 'risk', openWatchlist: true, label: 'Stock Alerts' };
  }
  return { tab: (fallbackTab || 'schedule') as 'schedule' };
}
import {
  FinanceLinePoint,
  FunnelStageDatum,
  SparklinePoint,
  TactileHatchedFunnel,
  TactileHatchedProgressPill,
  TactileMiniLineChart,
  TactileMiniSparkline,
  TactileSemiArcGauge
} from './SalonBentoCharts';
import {
  HERO_CARD_REGISTRY,
  MAX_HERO_STACK_CARDS,
  SalonHeroCardConfig,
  SalonHeroCardId,
  SalonHeroCardSize,
  useSalonHeroLayout
} from '@/hooks/useSalonHeroLayout';
import bentoStyles from './SalonBento.module.css';
import glassStyles from './WidgetGlass.module.css';
import { getSalonBentoToneBadgeClass } from '@/components/salon/shared/SalonStatusTheme';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;
const EMPTY_REC: AnyRecord = {};

const HERO_DECK_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8
};

const heroDeckSlideVariants = {
  enter: (direction: number) => ({
    y: direction > 0 ? 30 : -30,
    scale: 0.96,
    opacity: 0
  }),
  center: {
    y: 0,
    scale: 1,
    opacity: 1
  },
  exit: (direction: number) => ({
    y: direction > 0 ? -24 : 24,
    scale: 0.95,
    opacity: 0
  })
};

interface SalonDashboardHeroProps {
  liveData: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  isSuperAdmin: boolean;
  timeScope: string;
  isDarkMode?: boolean;
  isLoading?: boolean;
}

function fmtCompactInr(val: number): string {
  const n = Number(val || 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 10000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

function getInitials(name?: string): string {
  if (!name) return 'CL';
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatScopeLabel(scope: string): string {
  if (scope === 'day') return "Today's";
  if (scope === 'week') return "This week's";
  if (scope === 'month') return "This month's";
  if (scope === 'quarter') return "This quarter's";
  if (scope === 'year') return "This year's";
  return "Today's";
}

interface HeroSlotUnitProps {
  unit: {
    type: 'single' | 'stack';
    id: string;
    size: SalonHeroCardSize;
    items: SalonHeroCardConfig[];
  };
  unitIndex: number;
  totalUnits: number;
  allVisibleUnits: Array<{
    type: 'single' | 'stack';
    id: string;
    size: SalonHeroCardSize;
    items: SalonHeroCardConfig[];
  }>;
  visibleCardsCount: number;
  isSuperAdmin: boolean;
  isDarkMode: boolean;
  renderCard: (cardId: SalonHeroCardId) => React.ReactNode;
  onSetSize: (cardId: SalonHeroCardId, size: SalonHeroCardSize) => void;
  onStackWith: (sourceId: SalonHeroCardId, targetId: SalonHeroCardId) => void;
  onUnstack: (cardId: SalonHeroCardId) => void;
  onMoveUnit: (unitId: string, dir: 'up' | 'down') => void;
  onToggleVisibility: (cardId: SalonHeroCardId) => void;
  onResetDefaults: () => void;
}

const HeroSlotUnit: React.FC<HeroSlotUnitProps> = ({
  unit,
  unitIndex,
  totalUnits,
  allVisibleUnits,
  visibleCardsCount,
  isSuperAdmin,
  isDarkMode,
  renderCard,
  onSetSize,
  onStackWith,
  onUnstack,
  onMoveUnit,
  onToggleVisibility,
  onResetDefaults
}) => {
  const isStack = unit.type === 'stack' && unit.items.length > 1;
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showStackTargets, setShowStackTargets] = useState(false);
  const [menuCoords, setMenuCoords] = useState<AnchoredMenuPlacement | null>(null);
  const [menuSnapshot, setMenuSnapshot] = useState<AnchoredRectSnapshot | null>(null);
  const [stackMeasuredHeight, setStackMeasuredHeight] = useState<number>(240);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const stackSheetRef = useRef<HTMLDivElement>(null);
  const lastWheelRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const safeIndex = activeIndex < unit.items.length ? activeIndex : 0;
  const activeCard = unit.items[safeIndex] || unit.items[0];
  const activeCardId = activeCard.id;
  const activeMeta = HERO_CARD_REGISTRY[activeCardId];
  const activeCardTitle =
    (!isSuperAdmin && activeMeta.staffTitle) ||
    (isSuperAdmin && activeMeta.adminTitle) ||
    activeMeta.title;

  useEffect(() => {
    if (!isStack || isHovered || isMenuOpen) return;
    const timer = setInterval(() => {
      setDirection(1);
      setActiveIndex((p) => (p + 1) % unit.items.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [isStack, isHovered, isMenuOpen, unit.items.length]);

  const computeMenuPosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const triggerRect = snapshotDomRect(triggerRef.current);
    if (!triggerRect) return;
    const vw = window.visualViewport?.width || window.innerWidth;
    const fallbackW = vw < 640 ? Math.min(228, vw - 24) : 196;
    const menuW = menuRef.current?.offsetWidth || fallbackW;
    const menuH = menuRef.current?.scrollHeight || 260;
    const next = computeAnchoredMenuPosition(triggerRect, menuW, menuH);
    setMenuCoords((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.maxHeight === next.maxHeight &&
      prev.openUp === next.openUp
        ? prev
        : next
    );
  }, []);

  const closeMenuAndStack = useCallback(() => {
    setShowStackTargets(false);
    setIsMenuOpen(false);
  }, []);

  const toggleMenu = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isMenuOpen) {
        closeMenuAndStack();
      } else {
        computeMenuPosition();
        setShowStackTargets(false);
        setIsMenuOpen(true);
      }
    },
    [isMenuOpen, closeMenuAndStack, computeMenuPosition]
  );

  useLayoutEffect(() => {
    if (!isMenuOpen) return;
    computeMenuPosition();
  }, [isMenuOpen, unit.size, isStack, computeMenuPosition]);

  useLayoutEffect(() => {
    if (!isMenuOpen || !menuRef.current) return;
    const snap = snapshotDomRect(menuRef.current);
    if (snap) {
      setMenuSnapshot((prev) =>
        prev &&
        prev.top === snap.top &&
        prev.left === snap.left &&
        prev.width === snap.width &&
        prev.height === snap.height
          ? prev
          : snap
      );
    }
    if (showStackTargets && stackSheetRef.current) {
      const sh = stackSheetRef.current.scrollHeight;
      if (sh > 0) {
        setStackMeasuredHeight((prev) => (Math.abs(prev - sh) > 2 ? sh : prev));
      }
    }
  }, [isMenuOpen, showStackTargets, menuCoords]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target) ||
        stackSheetRef.current?.contains(target)
      ) {
        return;
      }
      closeMenuAndStack();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showStackTargets) {
          setShowStackTargets(false);
        } else {
          closeMenuAndStack();
        }
      }
    };
    const baseTriggerTop = triggerRef.current ? triggerRef.current.getBoundingClientRect().top : null;
    const onResize = () => computeMenuPosition();
    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && (menuRef.current?.contains(target) || stackSheetRef.current?.contains(target))) {
        return;
      }
      const curTop = triggerRef.current ? triggerRef.current.getBoundingClientRect().top : null;
      if (baseTriggerTop !== null && curTop !== null && Math.abs(curTop - baseTriggerTop) <= 24) {
        computeMenuPosition();
        return;
      }
      closeMenuAndStack();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isMenuOpen, showStackTargets, closeMenuAndStack, computeMenuPosition]);

  const handleWheel = (e: React.WheelEvent) => {
    if (!isStack || !isHovered) return;
    if (Math.abs(e.deltaY) < 18) return;
    const now = Date.now();
    if (now - lastWheelRef.current < 320) return;
    lastWheelRef.current = now;
    setDirection(e.deltaY > 0 ? 1 : -1);
    setActiveIndex((p) =>
      e.deltaY > 0 ? (p + 1) % unit.items.length : (p - 1 + unit.items.length) % unit.items.length
    );
  };

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [role="button"]')) return;
    clearLongPress();
    longPressTimerRef.current = setTimeout(() => {
      computeMenuPosition();
      setShowStackTargets(false);
      setIsMenuOpen(true);
    }, 450);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t) {
      clearLongPress();
      return;
    }
    if (Math.hypot(t.clientX - start.x, t.clientY - start.y) > 8) {
      clearLongPress();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    clearLongPress();
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!isStack || !start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = start.x - t.clientX;
    const dy = start.y - t.clientY;
    // Horizontal-predominant swipe switches Hero cards cleanly without blocking page scroll
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setDirection(dx > 0 ? 1 : -1);
      setActiveIndex((p) =>
        dx > 0 ? (p + 1) % unit.items.length : (p - 1 + unit.items.length) % unit.items.length
      );
    }
  };

  // Strict Hero-only stack targets (no general dashboard widgets allowed!)
  const stackableHeroTargets = allVisibleUnits.filter(
    (other) => other.id !== unit.id && other.items.length < MAX_HERO_STACK_CARDS
  );

  const popoverCls = isDarkMode ? glassStyles.popoverGlassDark : glassStyles.popoverGlassLight;
  const pillCls = isDarkMode ? glassStyles.pillGlassDark : glassStyles.pillGlassLight;
  const stackLipCls = isDarkMode ? glassStyles.stackDeckLipDark : glassStyles.stackDeckLipLight;
  const segTrackCls = isDarkMode ? glassStyles.segmentedTrackDark : glassStyles.segmentedTrackLight;

  const spanClass = unit.size === 'full' ? '@[780px]/herogrid:col-span-12' : '@[780px]/herogrid:col-span-6';

  return (
    <div
      className={`${spanClass} min-w-0 relative flex flex-col ${glassStyles.widgetHost} ${isStack ? glassStyles.stackDeckHost : ''
        }`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, input, select, textarea, [role="button"]')) return;
        computeMenuPosition();
        setShowStackTargets(false);
        setIsMenuOpen(true);
      }}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        clearLongPress();
        touchStartRef.current = null;
      }}
    >
      {/* Stationary Top-Right Corner Options Trigger (Identical Hover-Only Liquid Glass Pill to Lower Grid) */}
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        aria-label={`Options for ${activeCardTitle}`}
        aria-expanded={isMenuOpen}
        title={isMenuOpen ? undefined : 'Hero card options'}
        className={`tahoe-touch-target ${glassStyles.cornerOptionBtn} ${glassStyles.cornerHoverOnly} ${isMenuOpen ? glassStyles.cornerHoverOpen : ''
          } w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center cursor-pointer ${isMenuOpen
            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
            : isDarkMode
              ? `${glassStyles.pillGlassDark} text-white/80 hover:text-white`
              : `${glassStyles.pillGlassLight} text-slate-600 hover:text-slate-950`
          }`}
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>

      {/* Main Hero Card or Animated Hero Smart Stack */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {isStack ? (
          <MotionConfig reducedMotion="user">
            <AnimatePresence initial={false} mode="wait" custom={direction}>
              <motion.div
                key={activeCardId}
                custom={direction}
                variants={heroDeckSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={HERO_DECK_SPRING}
                className="flex-1 flex flex-col min-w-0"
              >
                {renderCard(activeCardId)}
              </motion.div>
            </AnimatePresence>
          </MotionConfig>
        ) : (
          renderCard(activeCardId)
        )}

        {/* Physical Layered Bottom Lip for Stacked Hero Cards */}
        {isStack && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-4 -bottom-1.5 h-3 rounded-b-[18px] -z-10 ${stackLipCls}`}
          />
        )}

        {/* Edge-Docked Hover-Only Bottom Rim Scroller Capsule (Matches WidgetStackDeck 1:1) */}
        {isStack && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute -bottom-3 right-3.5 z-30 flex items-center gap-1.5 px-2 py-0.5 rounded-lg select-none ${glassStyles.stackPillHoverOnly
              } ${isMenuOpen ? glassStyles.stackPillVisible : ''} ${pillCls}`}
          >
            <button
              type="button"
              onClick={() => {
                setDirection(-1);
                setActiveIndex((p) => (p - 1 + unit.items.length) % unit.items.length);
              }}
              className={`tahoe-touch-target ${glassStyles.stackArrowBtn} p-0.5 cursor-pointer hover:text-[#008069] dark:hover:text-emerald-400 flex items-center justify-center`}
              aria-label="Previous Hero card in stack"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <div className="flex items-center gap-1">
              {unit.items.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (idx === safeIndex) return;
                    setDirection(idx > safeIndex ? 1 : -1);
                    setActiveIndex(idx);
                  }}
                  aria-label={`Show ${HERO_CARD_REGISTRY[item.id].title}`}
                  className={`tahoe-touch-target ${glassStyles.stackDotBtn} p-0 flex items-center justify-center cursor-pointer`}
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all ${idx === safeIndex
                      ? 'w-3.5 bg-[#008069] dark:bg-emerald-400'
                      : 'w-1.5 bg-slate-300 dark:bg-zinc-600'
                      }`}
                  />
                </button>
              ))}
            </div>
            <span className="text-[10px] font-semibold tabular-nums text-slate-600 dark:text-zinc-300 px-0.5">
              {safeIndex + 1}/{unit.items.length}
            </span>
            <button
              type="button"
              onClick={() => {
                setDirection(1);
                setActiveIndex((p) => (p + 1) % unit.items.length);
              }}
              className={`tahoe-touch-target ${glassStyles.stackArrowBtn} p-0.5 cursor-pointer hover:text-[#008069] dark:hover:text-emerald-400 flex items-center justify-center`}
              aria-label="Next Hero card in stack"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Portal-Anchored Liquid Glass Context Menu (Anchored cleanly below '...' trigger, no X close button) */}
      {isMenuOpen &&
        menuCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`${activeCardTitle} options`}
            data-tahoe-popover-child="true"
            data-widget-menu-owner={activeCardId}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${menuCoords.top}px`,
              left: `${menuCoords.left}px`,
              maxHeight: `${menuCoords.maxHeight}px`,
              zIndex: 210,
            }}
            className={`${glassStyles.widgetMenuSheet} w-[min(228px,calc(100vw-24px))] sm:w-[196px] overflow-y-auto overscroll-contain rounded-[16px] p-2 select-none text-slate-800 dark:text-zinc-100 ${popoverCls}`}
          >
            <div className="flex items-center pb-1.5 mb-1.5 border-b border-slate-200/70 dark:border-white/10 px-1.5">
              <span className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                {activeCardTitle}
              </span>
            </div>

            <div className="mb-1.5">
              <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 px-1 mb-1">
                Size
              </div>
              <div className={`grid grid-cols-2 gap-0.5 p-0.5 rounded-[10px] ${segTrackCls}`}>
                {(['half', 'full'] as const).map((sz) => {
                  const active = unit.size === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        onSetSize(activeCardId, sz);
                        closeMenuAndStack();
                      }}
                      className={`tahoe-touch-target relative ${glassStyles.widgetTouchPill} min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 rounded-[8px] text-[10.5px] font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer ${active
                        ? 'bg-white dark:bg-zinc-700 text-[#008069] dark:text-emerald-400 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10'
                        }`}
                    >
                      <span>{sz === 'half' ? 'Half' : 'Full'}</span>
                      {active && <Check className="w-2.5 h-2.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-0.5 text-[11.5px]">
              {stackableHeroTargets.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showStackTargets}
                  onClick={() => {
                    const snap = snapshotDomRect(menuRef.current);
                    if (snap) setMenuSnapshot(snap);
                    setShowStackTargets((v) => !v);
                  }}
                  className={`tahoe-touch-target relative ${glassStyles.widgetTouchAction} w-full flex items-center justify-between gap-1.5 px-2 py-2 sm:py-1 rounded-lg font-medium transition-colors text-left cursor-pointer ${
                    showStackTargets
                      ? 'bg-slate-900/[0.08] dark:bg-white/[0.13] text-slate-950 dark:text-white'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span className="truncate">Smart Stack</span>
                  </span>
                  <ChevronLeft className="w-3 h-3 text-slate-400 shrink-0" />
                </button>
              )}

              {isStack && (
                <button
                  type="button"
                  onClick={() => {
                    onUnstack(activeCardId);
                    closeMenuAndStack();
                  }}
                  className={`tahoe-touch-target relative ${glassStyles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left`}
                >
                  <Unlink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Unstack Card</span>
                </button>
              )}

              <div className="flex items-center gap-1 pt-0.5">
                <button
                  type="button"
                  disabled={unitIndex === 0}
                  onClick={() => {
                    onMoveUnit(unit.id, 'up');
                    closeMenuAndStack();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 disabled:opacity-35 text-[11px] font-medium cursor-pointer disabled:cursor-default"
                >
                  <ArrowUp className="w-3 h-3" />
                  <span>Earlier</span>
                </button>
                <button
                  type="button"
                  disabled={unitIndex === totalUnits - 1}
                  onClick={() => {
                    onMoveUnit(unit.id, 'down');
                    closeMenuAndStack();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 disabled:opacity-35 text-[11px] font-medium cursor-pointer disabled:cursor-default"
                >
                  <ArrowDown className="w-3 h-3" />
                  <span>Later</span>
                </button>
              </div>

              <div className="pt-1 mt-1 border-t border-slate-200/70 dark:border-white/10 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    closeMenuAndStack();
                  }}
                  className={`tahoe-touch-target relative ${glassStyles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                  <span>Reset Hero</span>
                </button>

                {visibleCardsCount > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleVisibility(activeCardId);
                      closeMenuAndStack();
                    }}
                    className={`tahoe-touch-target relative ${glassStyles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-medium transition-colors cursor-pointer text-left`}
                  >
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Hide Hero Card</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Left-Cascading Hero Smart Stack Drawer (Opens cleanly to the LEFT of the Hero '...' drawer, no X button) */}
      {isMenuOpen &&
        showStackTargets &&
        stackableHeroTargets.length > 0 &&
        typeof document !== 'undefined' &&
        (() => {
          const anchorSnap: AnchoredRectSnapshot = menuSnapshot || {
            top: menuCoords?.top || 72,
            left: menuCoords?.left || 400,
            right: (menuCoords?.left || 400) + 196,
            bottom: (menuCoords?.top || 72) + 260,
            width: 196,
            height: 260,
          };
          const stackPos = computeLeftCascadePosition(anchorSnap, 288, stackMeasuredHeight);
          return createPortal(
            <div
              ref={stackSheetRef}
              data-tahoe-smart-stack="true"
              data-tahoe-popover-child="true"
              role="dialog"
              aria-modal="false"
              aria-label={`Smart Stack for ${activeCardTitle}`}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: `${stackPos.top}px`,
                left: `${stackPos.left}px`,
                width: `${stackPos.width}px`,
                maxHeight: `${stackPos.maxHeight}px`,
                zIndex: 215,
              }}
              className={`pointer-events-auto rounded-[18px] p-3.5 flex flex-col overflow-hidden select-none text-slate-900 dark:text-zinc-100 ${
                isDarkMode ? glassStyles.gallerySheetDark : glassStyles.gallerySheetLight
              }`}
            >
              <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/75 dark:border-white/10 shrink-0">
                <div className="w-7 h-7 rounded-[9px] bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                  <Layers className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                      Smart Stack
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 whitespace-nowrap shrink-0">
                      Hero Cards
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    Combine with {activeCardTitle} (max {MAX_HERO_STACK_CARDS})
                  </p>
                </div>
              </div>

              <div className="pt-2.5 space-y-1.5 overflow-y-auto flex-1 min-h-0 overscroll-contain [scrollbar-width:thin]">
                {stackableHeroTargets.map((target) => {
                  const tId = target.items[0].id;
                  const tMeta = HERO_CARD_REGISTRY[tId];
                  const tName =
                    (!isSuperAdmin && tMeta.staffTitle) ||
                    (isSuperAdmin && tMeta.adminTitle) ||
                    tMeta.title;
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => {
                        onStackWith(activeCardId, tId);
                        closeMenuAndStack();
                      }}
                      className={`w-full min-h-[40px] flex items-center justify-between gap-2.5 p-2 rounded-[12px] transition-colors text-left cursor-pointer group ${
                        isDarkMode
                          ? `${glassStyles.subTileDark} hover:bg-white/10`
                          : `${glassStyles.subTileLight} hover:bg-slate-100/90`
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                          {target.type === 'stack'
                            ? `${tName} Stack (${target.items.length}/${MAX_HERO_STACK_CARDS})`
                            : tName}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {target.type === 'stack' ? 'Hero deck' : 'Hero summary widget'}
                        </div>
                      </div>
                      <span className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors bg-slate-900/[0.07] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 group-hover:bg-slate-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-950">
                        <Plus className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body
          );
        })()}
    </div>
  );
};

const SalonDashboardHeroInner: React.FC<SalonDashboardHeroProps> = ({
  liveData,
  handlers,
  isSuperAdmin,
  timeScope,
  isDarkMode = false,
  isLoading = false
}) => {
  const {
    heroRenderUnits,
    setHeroCardSize,
    stackHeroCards,
    unstackHeroCard,
    toggleHeroCardVisibility,
    moveHeroUnit,
    resetHeroDefaults
  } = useSalonHeroLayout();

  const [financeSlideIdx, setFinanceSlideIdx] = useState(0);
  const [queueFilter, setQueueFilter] = useState<'all' | 'in_chair' | 'checked_in'>('all');
  const [ticketCursor, setTicketCursor] = useState(0);
  const [rescueSlideIdx, setRescueSlideIdx] = useState(0);
  const [activeTimelineIdx, setActiveTimelineIdx] = useState<number | null>(null);
  const [showFloorMenu, setShowFloorMenu] = useState(false);
  const floorMenuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showFloorMenu) return;
    const onOutside = (e: PointerEvent) => {
      if (floorMenuWrapRef.current && !floorMenuWrapRef.current.contains(e.target as Node)) {
        setShowFloorMenu(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [showFloorMenu]);

  const bookings = (liveData?.salon_total_bookings || EMPTY_REC) as AnyRecord;
  const gross = (liveData?.salon_gross_earnings || EMPTY_REC) as AnyRecord;
  const net = (liveData?.salon_net_profit || EMPTY_REC) as AnyRecord;
  const floor = (liveData?.salon_live_floor_queue || EMPTY_REC) as AnyRecord;
  const waitlist = (liveData?.salon_walkin_waitlist || EMPTY_REC) as AnyRecord;
  const waiting = (liveData?.salon_avg_waiting_time || EMPTY_REC) as AnyRecord;
  const spotlight = (liveData?.salon_operational_spotlight || EMPTY_REC) as AnyRecord;
  const retention = (liveData?.salon_rebook_retention_prompt || EMPTY_REC) as AnyRecord;
  const chairUtil = (liveData?.salon_chair_utilization || EMPTY_REC) as AnyRecord;
  const trend = (liveData?.salon_revenue_expense_trend || EMPTY_REC) as AnyRecord;

  // ── Card 1 Data: Booking-to-Bill Conversion ──
  const funnelStages: FunnelStageDatum[] = useMemo(() => {
    if (Array.isArray(bookings.funnelStages) && bookings.funnelStages.length > 0) {
      return bookings.funnelStages;
    }
    const br = (bookings.breakdown || {}) as AnyRecord;
    const total = Number(bookings.total || 0);
    const done = Number(br.done || 0);
    const seated = Number(br.inChair || 0) + done;
    return [
      { id: 'booked', label: 'Scheduled', count: total, value: 0, conversionPct: total > 0 ? 100 : 0, dropOffPct: 0 },
      { id: 'confirmed', label: 'Confirmed', count: total, value: 0, conversionPct: total > 0 ? 100 : 0, dropOffPct: 0 },
      { id: 'seated', label: 'Seated', count: seated, value: 0, conversionPct: total > 0 ? Math.round((seated / total) * 100) : 0, dropOffPct: 0 },
      { id: 'completed', label: 'Completed', count: done, value: 0, conversionPct: total > 0 ? Math.round((done / total) * 100) : 0, dropOffPct: 0 },
      { id: 'billed', label: 'Billed', count: done, value: 0, conversionPct: Number(bookings.conversionPct || 0), dropOffPct: 0 }
    ];
  }, [bookings]);

  const conversionPct = Number(bookings.conversionPct || 0);
  const unbilledCount = Number(bookings.unbilledCompletedCount || 0);
  const scheduledValue = Number(funnelStages[0]?.value || 0);
  const heroConversionDisplay =
    conversionPct > 0 || scheduledValue <= 0 ? `${conversionPct}%` : fmtCompactInr(scheduledValue);
  const heroConversionCaption =
    conversionPct > 0 || scheduledValue <= 0 ? 'Billed conversion' : 'Scheduled value';

  // ── Card 2 Data: Gross Earnings & Net Margin (SuperAdmin) OR Chair Load & Shift Pulse (Staff) ──
  const financeCards = useMemo(() => {
    if (!isSuperAdmin) {
      const occPct = Number(chairUtil.occupancyPct || 0);
      const peakPct = Number(chairUtil.peakLoadPct || 0);
      const covPct = Number(chairUtil.staffCoveragePct || 0);
      return [
        {
          id: 'occ',
          title: 'Chair Load & Shift Pulse',
          modeLabel: 'Occupied Now',
          heroValue: `${occPct}%`,
          heroCaption: `${String(chairUtil.formatted || '0/0')} stations busy`,
          gaugePct: occPct,
          badgePct: `${peakPct}%`,
          metaLine: `Peak: ${String(chairUtil.peakWindowLabel || 'No peak yet')} · Open: ${String(chairUtil.idleWindowLabel || 'No stations')}`,
          targetSubTab: 'schedule'
        },
        {
          id: 'peak',
          title: 'Chair Load & Shift Pulse',
          modeLabel: 'Peak Window',
          heroValue: `${peakPct}%`,
          heroCaption: String(chairUtil.peakWindowLabel || 'No peak yet'),
          gaugePct: peakPct,
          badgePct: `${occPct}%`,
          metaLine: `Live stations ${String(chairUtil.formatted || '0/0')} · Staff coverage ${covPct}%`,
          targetSubTab: 'schedule'
        },
        {
          id: 'coverage',
          title: 'Chair Load & Shift Pulse',
          modeLabel: 'Staff Coverage',
          heroValue: `${covPct}%`,
          heroCaption: 'On-duty stylists',
          gaugePct: covPct,
          badgePct: `${occPct}%`,
          metaLine: `Open capacity: ${String(chairUtil.idleWindowLabel || 'No stations')}`,
          targetSubTab: 'staff'
        }
      ];
    }

    const grossAmt = Number(gross.amount || 0);
    const netAmt = Number(net.amount || 0);
    const avgTicket = Number(gross.avgTicket || 0);
    const prevAvgTicket = Number(gross.prevAvgTicket || 0);
    const catalogAvg = Number(gross.catalogAvgServicePrice || 0);
    const marginNum = Number(net.marginNum ?? gross.percentage ?? 0);
    const expenseCoverPct = Number(net.expenseCoverPct ?? 0);
    const healthScore = Number(net.healthScore ?? Math.max(0, Math.min(100, marginNum)));
    const totalLeakage = Number(net.totalLeakage || 0);
    const billsCount = Number(
      gross.billCount ??
        gross.settledBillsCount ??
        (typeof gross.change === 'string' && gross.change.includes('bill')
          ? parseInt(gross.change, 10) || 0
          : avgTicket > 0 && grossAmt > 0
            ? Math.round(grossAmt / avgTicket)
            : 0)
    );
    const billsLabel = `${billsCount} ${billsCount === 1 ? 'bill' : 'bills'}`;
    const leakageLabel = totalLeakage > 0 ? `${fmtCompactInr(totalLeakage)} leaked` : 'Zero leakage';

    // Exact un-clamped gauge math:
    // - Gross slide shows net margin % (or expense coverage % when expenses exceed gross)
    // - Avg ticket compares against prior-period ticket or studio catalog average service price
    const grossGaugePct =
      grossAmt <= 0
        ? 0
        : marginNum > 0
          ? Math.min(100, marginNum)
          : Math.max(0, Math.min(100, expenseCoverPct));
    const ticketBaseline = prevAvgTicket > 0 ? prevAvgTicket : catalogAvg;
    const ticketGaugePct =
      avgTicket > 0 && ticketBaseline > 0
        ? Math.min(100, Math.round((avgTicket / (ticketBaseline * 1.5)) * 100))
        : avgTicket > 0
          ? 50
          : 0;

    const grossGrowthNum = Number(gross.growthPct || 0);
    return [
      {
        id: 'gross',
        title: 'Gross Earnings & Margin',
        modeLabel: 'Gross Earnings',
        heroValue: fmtCompactInr(grossAmt),
        heroCaption: 'Settled revenue',
        gaugePct: grossGaugePct,
        badgePct: grossGrowthNum !== 0 ? `${grossGrowthNum > 0 ? '+' : ''}${grossGrowthNum}%` : billsLabel,
        isNegative: grossGrowthNum < 0,
        metaLine: `Avg ticket: ${fmtCompactInr(avgTicket)} · ${billsLabel} · ${leakageLabel}`,
        subSummary: `Services ${fmtCompactInr(Number(gross.serviceAmount || 0))} · Retail ${fmtCompactInr(Number(gross.retailAmount || 0))}`,
        targetSubTab: 'invoices'
      },
      {
        id: 'net',
        title: 'Gross Earnings & Margin',
        modeLabel: 'Net Margin',
        heroValue: fmtCompactInr(netAmt),
        heroCaption: String(net.margin || `${marginNum}% margin`),
        gaugePct: Math.max(0, Math.min(100, healthScore)),
        badgePct: `${marginNum}%`,
        isNegative: marginNum < 0 || netAmt < 0,
        metaLine: `Health ${healthScore}/100 · ${leakageLabel} · Gross ${fmtCompactInr(grossAmt)}`,
        subSummary: `Expenses ${fmtCompactInr(Number(net.expensesAmount ?? Math.max(0, grossAmt - netAmt)))} · ${net.isDeficit || netAmt < 0 ? 'Deficit' : 'Surplus'}`,
        targetSubTab: 'expenses'
      },
      {
        id: 'ticket',
        title: 'Gross Earnings & Margin',
        modeLabel: 'Avg Ticket',
        heroValue: fmtCompactInr(avgTicket),
        heroCaption: 'Per settled bill',
        gaugePct: ticketGaugePct,
        badgePct: String(gross.change || `${marginNum}%`),
        isNegative: String(gross.change || '').trim().startsWith('-'),
        metaLine: `Services ${fmtCompactInr(Number(gross.serviceAmount || 0))} · Retail ${fmtCompactInr(Number(gross.retailAmount || 0))}`,
        subSummary: `Catalog avg ${fmtCompactInr(catalogAvg)} · ${billsLabel}`,
        targetSubTab: 'pos'
      }
    ];
  }, [isSuperAdmin, chairUtil, gross, net, bookings]);

  const activeFinance = financeCards[financeSlideIdx % financeCards.length];

  const financeLinePoints = useMemo<FinanceLinePoint[]>(() => {
    const pts = Array.isArray(trend.points) ? trend.points : [];
    const slideId = String(activeFinance?.id || 'gross');
    return pts.slice(0, 8).map((p: AnyRecord) => {
      const rev = Number(p.revenue || 0);
      const exp = Number(p.expenses || 0);
      const netVal = Number(p.net ?? rev - exp);
      return {
        label: String(p.label || ''),
        value: slideId === 'net' ? netVal : rev
      };
    });
  }, [trend.points, activeFinance?.id]);

  // ── Card 3 Data: Live Floor & Walk-In Queue ──
  const floorItems: Array<{
    id: string;
    clientName: string;
    service: string;
    stylist: string;
    station?: string;
    price: number;
    time: string;
    status: string;
    isUnbilled?: boolean;
  }> = useMemo(() => (Array.isArray(floor.items) ? floor.items : []), [floor.items]);

  const waitlistItems: Array<{
    id: string;
    clientName: string;
    service: string;
    stylist?: string;
    waitMins?: number;
    waitTime?: string;
  }> = useMemo(() => (Array.isArray(waitlist.items) ? waitlist.items : []), [waitlist.items]);

  const filteredFloorTickets = useMemo(() => {
    if (queueFilter === 'all') return floorItems;
    if (queueFilter === 'in_chair') return floorItems.filter((it) => it.status === 'in_chair');
    return floorItems.filter((it) => it.status === 'checked_in' || it.status === 'confirmed');
  }, [floorItems, queueFilter]);

  const activeTicket =
    filteredFloorTickets.length > 0
      ? filteredFloorTickets[ticketCursor % filteredFloorTickets.length]
      : null;

  const waitingCount = Number(waitlist.currentlyWaiting ?? waiting.currentlyWaiting ?? waitlistItems.length ?? 0);
  const avgWaitMins = Number(waiting.avgMinutes || 0);

  const avatarPeople = useMemo(() => {
    const names = [
      ...floorItems.map((i) => i.clientName),
      ...waitlistItems.map((w) => w.clientName)
    ].filter(Boolean);
    const unique = Array.from(new Set(names));
    return unique.slice(0, 3);
  }, [floorItems, waitlistItems]);

  // ── Card 4 Data: Revenue Rescue & Retention Pipeline ──
  const slides: Array<{
    id: string;
    tag: string;
    heroValue: string;
    progressPct?: number;
    headline: string;
    detail: string;
    chartTitle?: string;
    chartSeries?: Array<{ label: string; value: number; valueLabel: string }>;
    kpis?: Array<{ label: string; value: string }>;
    ctaLabel?: string;
    targetSubTab?: string;
  }> = useMemo(() => {
    if (Array.isArray(spotlight.slides) && spotlight.slides.length > 0) {
      return spotlight.slides;
    }
    return [
      {
        id: 'recovery',
        tag: 'Revenue Rescue',
        heroValue: '₹0',
        progressPct: 0,
        headline: `${Number(retention.recallPct || 0)}% returning client base`,
        detail: 'Pipeline synced in real time across billing, passes & CRM.',
        chartTitle: 'Comparable recovery pipeline',
        chartSeries: [
          { label: 'Pending', value: 0, valueLabel: '₹0' },
          { label: 'Unbilled', value: 0, valueLabel: '₹0' },
          { label: 'Expiring', value: 0, valueLabel: '₹0' },
          { label: 'VIP 1-Visit', value: 0, valueLabel: '₹0' }
        ],
        kpis: [
          { label: 'Pending Bills', value: '₹0' },
          { label: 'Expiring Passes', value: '₹0' }
        ],
        ctaLabel: 'Renew Passes',
        targetSubTab: 'loyalty'
      }
    ];
  }, [spotlight.slides, retention.recallPct]);

  const safeRescueIdx = rescueSlideIdx % slides.length;
  const activeSlide = slides[safeRescueIdx];
  const timelineBuckets = useMemo(() => {
    const raw = Array.isArray(activeSlide.chartSeries) ? activeSlide.chartSeries.slice(0, 4) : [];
    if (raw.length > 0) return raw;
    return [
      { label: 'Pending', value: 0, valueLabel: '₹0' },
      { label: 'Unbilled', value: 0, valueLabel: '₹0' },
      { label: 'Expiring', value: 0, valueLabel: '₹0' },
      { label: 'VIP 1-Visit', value: 0, valueLabel: '₹0' }
    ];
  }, [activeSlide.chartSeries]);

  const highestBucketIdx = useMemo(() => {
    let best = -1;
    let bestVal = 0;
    timelineBuckets.forEach((b, idx) => {
      if (Number(b.value || 0) > bestVal) {
        bestVal = Number(b.value || 0);
        best = idx;
      }
    });
    return best;
  }, [timelineBuckets]);

  const focusedTimelineIdx = activeTimelineIdx !== null ? activeTimelineIdx : highestBucketIdx;
  const repeatPct = Number(retention.recallPct || 0);
  const atRiskCount = Number(retention.atRiskCount || 0);
  const atRiskSpendTotal = Number(retention.atRiskSpendTotal || 0);

  const pipelineProgressPct = useMemo(() => {
    if (typeof activeSlide.progressPct === 'number' && Number.isFinite(activeSlide.progressPct)) {
      return Math.max(0, Math.min(100, Math.round(activeSlide.progressPct)));
    }
    return 0;
  }, [activeSlide.progressPct]);

  const sparkSeries = useMemo<{ items: SparklinePoint[]; tone: 'positive' | 'negative' | 'neutral' }>(() => {
    const pts = Array.isArray(trend.points) ? trend.points : [];
    const slideId = String(activeSlide.id || 'recovery');
    const slidePoints = Array.isArray(activeSlide.chartSeries) ? activeSlide.chartSeries : [];

    if (slideId === 'leakage') {
      const leakPts: SparklinePoint[] = pts
        .slice(0, 8)
        .map((p: AnyRecord) => ({
          label: String(p.label || ''),
          value: Number(p.leakage || 0),
          valueLabel: `Leak ${fmtCompactInr(Number(p.leakage || 0))}`
        }));
      if (leakPts.some((p) => p.value > 0)) {
        return { items: leakPts, tone: 'negative' };
      }
      if (slidePoints.length >= 2) {
        const mapped = slidePoints.slice(0, 8).map((b) => ({
          label: String(b.label || ''),
          value: Number(b.value || 0),
          valueLabel: b.valueLabel
        }));
        const hasVal = mapped.some((m) => m.value > 0);
        return { items: mapped, tone: hasVal ? 'negative' : 'neutral' };
      }
      return { items: [], tone: 'neutral' };
    }

    if (slideId === 'capacity') {
      if (slidePoints.length >= 2) {
        const mapped = slidePoints.slice(0, 8).map((b) => ({
          label: String(b.label || ''),
          value: Number(b.value || 0),
          valueLabel: b.valueLabel || `${Number(b.value || 0)}%`
        }));
        return {
          items: mapped,
          tone: mapped.some((m) => m.value > 0) ? 'positive' : 'neutral'
        };
      }
    }

    if (slideId === 'compliance') {
      if (slidePoints.length >= 2) {
        const mapped = slidePoints.slice(0, 8).map((b) => ({
          label: String(b.label || ''),
          value: Number(b.value || 0),
          valueLabel: b.valueLabel || `${Number(b.value || 0)}%`
        }));
        const hasRisk = mapped.some((m) => m.value > 0 && m.value < 60);
        return {
          items: mapped,
          tone: hasRisk ? 'negative' : mapped.some((m) => m.value > 0) ? 'positive' : 'neutral'
        };
      }
    }

    // Default / Recovery slide: plot period net/revenue points, or recovery pipeline buckets
    const netPts: SparklinePoint[] = pts.slice(0, 8).map((p: AnyRecord) => {
      const val = Number(p.revenue || 0);
      return {
        label: String(p.label || ''),
        value: val,
        valueLabel: fmtCompactInr(val)
      };
    });
    if (netPts.some((p) => p.value > 0)) {
      const netVal = Number(net.amount || 0);
      return {
        items: netPts,
        tone: netVal < 0 ? 'negative' : 'positive'
      };
    }

    const bucketPts: SparklinePoint[] = timelineBuckets.map((b) => ({
      label: String(b.label || ''),
      value: Number(b.value || 0),
      valueLabel: b.valueLabel
    }));
    if (bucketPts.some((b) => b.value > 0)) {
      return { items: bucketPts, tone: 'negative' };
    }
    return { items: [], tone: 'neutral' };
  }, [trend.points, activeSlide.id, activeSlide.chartSeries, timelineBuckets, net.amount]);

  const kpiPair = useMemo(
    () =>
      Array.isArray(activeSlide.kpis) && activeSlide.kpis.length >= 2
        ? activeSlide.kpis.slice(0, 2)
        : [
          { label: 'Pending Bills', value: '₹0' },
          { label: 'Expiring Passes', value: '₹0' }
        ],
    [activeSlide.kpis]
  );

  const renderHeroCard = useCallback(
    (cardId: SalonHeroCardId): React.ReactNode => {
      if (cardId === 'hero_booking_funnel') {
        return (
          <article
            onClick={() =>
              dispatchSalonDrilldown(
                unbilledCount > 0
                  ? { tab: 'schedule', statusFilter: 'unbilled', label: 'Unbilled Visits' }
                  : { tab: 'schedule', statusFilter: 'all', label: 'Appointments' },
                handlers?.onNavigateSubTab,
                'hero_booking_funnel'
              )
            }
            className={`@container ${bentoStyles.heroCharcoal} p-5 sm:p-6 flex flex-col justify-between gap-4 cursor-pointer min-w-0 flex-1 h-full`}
          >
            <div className="flex items-start justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-white dark:text-[#141514] leading-tight truncate">
                  Booking-to-Bill Conversion
                </h2>
                <p className="text-[12px] text-white/55 dark:text-[#5A5E5A] mt-0.5 truncate">
                  {formatScopeLabel(timeScope)} funnel · live sync
                </p>
              </div>
              <span
                className={`tabular-nums leading-4 ${getSalonBentoToneBadgeClass(
                  unbilledCount > 0 ? 'amber' : 'emerald',
                  isDarkMode ? 'light' : 'dark'
                )}`}
              >
                {isLoading ? (
                  <span className="inline-block h-3 w-12 rounded bg-current opacity-25 animate-pulse align-middle" />
                ) : unbilledCount > 0 ? (
                  `${unbilledCount} unbilled`
                ) : (
                  `${conversionPct}% billed`
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 @[460px]:grid-cols-12 gap-4 items-end flex-1 min-w-0">
              <div className="@[460px]:col-span-5 @[540px]:col-span-4 flex flex-col justify-end gap-2.5 min-w-0">
                <div className="flex items-center gap-2 text-[11.5px] text-white/65 dark:text-[#5A5E5A] font-medium">
                  <span>{heroConversionCaption}</span>
                </div>
                <div className="text-[28px] @[480px]:text-[32px] @[560px]:text-[38px] font-bold tabular-nums tracking-[-0.03em] text-white dark:text-[#141514] leading-none">
                  {isLoading ? (
                    <span className="inline-block h-8 w-20 rounded-lg bg-white/15 dark:bg-[#141514]/15 animate-pulse" />
                  ) : (
                    heroConversionDisplay
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-white/55 dark:text-[#5A5E5A] tabular-nums pt-1 border-t border-white/10 dark:border-[#141514]/10">
                  <span>WhatsApp: <strong className="text-white/90 dark:text-[#141514]">{Number(bookings.whatsappConfirmedCount || 0)}</strong></span>
                  <span>Online: <strong className="text-white/90 dark:text-[#141514]">{Number(bookings.onlineBookedCount || 0)}</strong></span>
                  <span>Cancel loss: <strong className="text-white/90 dark:text-[#141514]">{fmtCompactInr(Number(bookings.lostCancelValue || 0))}</strong></span>
                </div>
              </div>

              <div className="@[460px]:col-span-7 @[540px]:col-span-8 min-w-0 h-full flex flex-col justify-end">
                <TactileHatchedFunnel stages={funnelStages} invertedLight={isDarkMode} />
              </div>
            </div>
          </article>
        );
      }

      if (cardId === 'hero_earnings_margin') {
        const mappedWindow = normalizeDateWindow(timeScope);
        const financeTarget: SalonDrilldownTarget =
          activeFinance.id === 'gross'
            ? { tab: 'invoices', status: 'paid', dateWindow: mappedWindow, label: 'Settled Invoices' }
            : activeFinance.id === 'net'
            ? { tab: 'expenses', dateWindow: mappedWindow, label: 'Branch Expenses' }
            : activeFinance.id === 'ticket'
            ? { tab: 'pos', label: 'POS Checkout' }
            : activeFinance.id === 'occ'
            ? { tab: 'schedule', statusFilter: 'in_chair', label: 'Occupied Chairs' }
            : activeFinance.id === 'peak'
            ? { tab: 'schedule', viewMode: 'calendar', calendarScale: 'day', label: 'Peak Window' }
            : { tab: 'staff', subTab: 'roster', floorStatus: 'on_duty', label: 'On-Duty Stylists' };
        return (
          <article
            onClick={() =>
              dispatchSalonDrilldown(financeTarget, handlers?.onNavigateSubTab, 'hero_earnings_margin')
            }
            className={`${bentoStyles.heroAlabaster} p-4 sm:p-5 flex flex-col gap-3.5 cursor-pointer min-w-0 flex-1 h-full`}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] leading-tight truncate">
                  {activeFinance.title}
                </h2>
                <p className="text-[11px] text-[#5A5E5A] dark:text-zinc-400 truncate mt-0.5">
                  {activeFinance.modeLabel}
                </p>
              </div>
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setFinanceSlideIdx((p) => (p - 1 + financeCards.length) % financeCards.length)}
                  className={`tahoe-touch-target relative ${bentoStyles.heroArrowBtn}`}
                  aria-label="Previous financial metric"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFinanceSlideIdx((p) => (p + 1) % financeCards.length)}
                  className={`tahoe-touch-target relative ${bentoStyles.heroArrowBtn}`}
                  aria-label="Next financial metric"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(() => {
              const isNeg = isSuperAdmin && 'isNegative' in activeFinance && Boolean(activeFinance.isNegative);
              const numericPositive = Number(gross.amount || 0) > 0 && !isNeg;
              const gaugeTone: 'positive' | 'negative' | 'neutral' = isNeg
                ? 'negative'
                : numericPositive
                  ? 'positive'
                  : 'neutral';
              const panelClass = isNeg ? bentoStyles.heroCoralPanel : bentoStyles.heroMintPanel;
              if (isSuperAdmin) {
                return (
                  <div className={`${panelClass} p-4 sm:p-5 flex flex-col justify-between gap-2.5 min-w-0 flex-1`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span
                            className={`text-[24px] sm:text-[26px] font-bold tabular-nums tracking-[-0.03em] leading-none ${isNeg ? 'text-[#991B1B]' : 'text-[#141514]'
                              }`}
                          >
                            {isLoading ? (
                              <span className="inline-block h-7 w-20 rounded-lg bg-[#141514]/12 animate-pulse" />
                            ) : (
                              activeFinance.heroValue
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span
                              className={`text-[13px] font-bold tabular-nums leading-none ${gaugeTone === 'negative'
                                ? 'text-[#B91C1C]'
                                : gaugeTone === 'positive'
                                  ? 'text-[#065F46]'
                                  : 'text-[#141514]'
                                }`}
                            >
                              {activeFinance.badgePct}
                            </span>
                            <span
                              className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 ${gaugeTone === 'negative'
                                ? 'bg-[#DC2626] text-white'
                                : gaugeTone === 'positive'
                                  ? 'bg-[#059669] text-white'
                                  : 'bg-white text-[#141514]'
                                }`}
                            >
                              {isNeg ? (
                                <ArrowDownRight className="w-2.5 h-2.5 stroke-[2.5]" />
                              ) : (
                                <ArrowUpRight className="w-2.5 h-2.5 stroke-[2.5]" />
                              )}
                            </span>
                          </span>
                        </div>
                        <div className="text-[10.5px] font-semibold text-[#141514]/75 uppercase tracking-[0.04em] mt-0.5">
                          {activeFinance.modeLabel} · {activeFinance.heroCaption}
                        </div>
                      </div>

                      {'subSummary' in activeFinance && activeFinance.subSummary && (
                        <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#141514]/[0.08] border border-[#141514]/12 text-[10.5px] font-semibold text-[#141514] tabular-nums max-w-full truncate">
                          {activeFinance.subSummary}
                        </div>
                      )}
                    </div>

                    <TactileMiniLineChart
                      points={financeLinePoints}
                      isNegative={isNeg}
                    />

                    <p className="text-[10.5px] font-medium text-[#141514]/80 leading-snug tabular-nums truncate">
                      {activeFinance.metaLine}
                    </p>
                  </div>
                );
              }
              return (
                <div className={`${panelClass} p-[20px] sm:p-[22px] flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0 flex-1`}>
                  <div className="flex flex-col justify-between gap-4 sm:max-w-[44%] min-w-0 h-full">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-semibold text-[#141514]/80 uppercase tracking-[0.04em]">
                        {activeFinance.modeLabel}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`text-[20px] font-bold tabular-nums tracking-[-0.03em] leading-none ${gaugeTone === 'negative'
                            ? 'text-[#B91C1C]'
                            : gaugeTone === 'positive'
                              ? 'text-[#065F46]'
                              : 'text-[#141514]'
                            }`}
                        >
                          {activeFinance.badgePct}
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${gaugeTone === 'negative'
                            ? 'bg-[#DC2626] text-white'
                            : gaugeTone === 'positive'
                              ? 'bg-[#059669] text-white'
                              : 'bg-white text-[#141514]'
                            }`}
                        >
                          {isNeg ? (
                            <ArrowDownRight className="w-3 h-3 stroke-[2.4]" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3 stroke-[2.4]" />
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#141514]/80 leading-snug tabular-nums">
                        {activeFinance.metaLine}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 flex items-center justify-center min-w-0">
                    <TactileSemiArcGauge
                      pct={activeFinance.gaugePct}
                      heroValue={activeFinance.heroValue}
                      heroCaption={activeFinance.heroCaption}
                      tone={gaugeTone}
                    />
                  </div>
                </div>
              );
            })()}
          </article>
        );
      }

      if (cardId === 'hero_live_floor') {
        const floorTarget: SalonDrilldownTarget =
          queueFilter === 'in_chair'
            ? { tab: 'schedule', statusFilter: 'in_chair', label: 'In Chair' }
            : queueFilter === 'checked_in'
            ? { tab: 'schedule', statusFilter: 'checked_in', label: 'Checked-In Lobby' }
            : { tab: 'schedule', viewMode: 'calendar', calendarScale: 'day', label: 'Live Schedule' };
        return (
          <article
            onClick={() =>
              dispatchSalonDrilldown(floorTarget, handlers?.onNavigateSubTab, 'hero_live_floor')
            }
            className={`${bentoStyles.heroAlabaster} p-4 sm:p-5 flex flex-col justify-between gap-3.5 cursor-pointer min-w-0 relative flex-1 h-full`}
          >
            <div className="flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.02em] leading-tight truncate">
                  Live Floor &amp; Queue
                </h2>
                <p className="text-[12px] text-[#5A5E5A] dark:text-zinc-400 tabular-nums truncate mt-0.5">
                  {waitingCount} waiting · {avgWaitMins}m avg wait · {String(floor.formatted || '0 In Chair')}
                </p>
              </div>

              <div className="flex items-center -space-x-2 shrink-0">
                {avatarPeople.length > 0 ? (
                  avatarPeople.map((person, idx) => (
                    <span
                      key={`${person}-${idx}`}
                      title={person}
                      className={`w-9 h-9 rounded-full ring-2 ring-white dark:ring-[#222428] text-[11px] font-bold inline-flex items-center justify-center ${idx === 0
                        ? 'bg-[#95F29B] text-[#141514]'
                        : idx === 1
                          ? 'bg-[#A799FF] text-[#141514]'
                          : 'bg-[#1E1F1E] text-white dark:bg-[#E8EAE6] dark:text-[#141514]'
                        }`}
                    >
                      {getInitials(person)}
                    </span>
                  ))
                ) : (
                  <span className="w-9 h-9 rounded-full bg-[#E6E8E3] dark:bg-[#2B2E34] text-[#5A5E5A] dark:text-zinc-300 inline-flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </span>
                )}
              </div>
            </div>

            {(() => {
              const nextUpTickets = filteredFloorTickets
                .filter((tk) => !activeTicket || tk.id !== activeTicket.id)
                .slice(0, 2);
              const occPct = Math.max(0, Math.min(100, Number(chairUtil.occupancyPct || chairUtil.percentage || 0)));
              const activeChairsLabel = String(chairUtil.formatted || floor.formatted || '0/0');
              return (
                <div className="flex-1 flex flex-col justify-center gap-2.5 min-w-0">
                  <div className="px-3 py-2 rounded-[14px] bg-white/70 dark:bg-white/[0.04] border border-[#E2E4DF] dark:border-white/[0.08] space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#141514] dark:text-zinc-200 tabular-nums">
                      <span>Floor Load · {activeChairsLabel}</span>
                      <span className="text-[#5A5E5A] dark:text-zinc-400">
                        {occPct}% occupied · {waitingCount} in lobby
                      </span>
                    </div>
                    <div className="w-full h-[6px] rounded-full bg-[#E6E8E3] dark:bg-white/[0.08] overflow-hidden flex">
                      {occPct > 0 && (
                        <div
                          style={{ width: `${occPct}%` }}
                          className="h-full rounded-full bg-[#10B981] transition-all duration-200"
                        />
                      )}
                    </div>
                  </div>

                  {isLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                      {[0, 1].map((skIdx) => (
                        <div
                          key={skIdx}
                          className="px-3 py-2.5 rounded-[14px] border bg-white/70 dark:bg-white/[0.04] border-[#E1E4DD] dark:border-white/[0.08] flex items-center justify-between gap-2"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="h-3 w-24 rounded bg-slate-200/80 dark:bg-white/10 animate-pulse" />
                            <div className="h-2.5 w-32 rounded bg-slate-200/60 dark:bg-white/[0.07] animate-pulse" />
                          </div>
                          <div className="h-3.5 w-10 rounded bg-slate-200/80 dark:bg-white/10 animate-pulse shrink-0" />
                        </div>
                      ))}
                    </div>
                  ) : nextUpTickets.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                      {nextUpTickets.map((tk, idx) => {
                        const statusNorm = String(tk.status || '').toLowerCase();
                        const isChair = statusNorm === 'in_chair' || statusNorm === 'in chair' || statusNorm === 'completed';
                        return (
                          <div
                            key={`${tk.id}-${idx}`}
                            className="px-3 py-2 rounded-[14px] border bg-white/80 dark:bg-white/[0.05] border-[#E1E4DD] dark:border-white/[0.08] flex items-start justify-between gap-2 min-w-0"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: isChair ? '#10B981' : '#F59E0B' }}
                                />
                                <span className="salon-mobile-no-char-wrap text-[12px] md:text-[11.5px] font-semibold text-[#141514] dark:text-zinc-100 leading-snug truncate md:whitespace-normal md:break-words">
                                  {tk.clientName}
                                </span>
                              </div>
                              <div className="salon-mobile-no-char-wrap text-[10.5px] md:text-[10px] text-[#5A5E5A] dark:text-zinc-400 leading-snug truncate md:whitespace-normal md:break-words mt-0.5">
                                {tk.service} · {tk.stylist}
                              </div>
                            </div>
                            <div className="text-right shrink-0 tabular-nums whitespace-nowrap">
                              <div className="text-[11px] font-bold text-[#141514] dark:text-white">
                                {fmtCompactInr(tk.price)}
                              </div>
                              <div className="text-[9.5px] text-[#6B7280] dark:text-zinc-400">
                                {tk.time || tk.status}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-3 py-2 rounded-[14px] border border-dashed border-[#D8DCD4] dark:border-white/[0.1] flex items-center justify-between text-[11px] text-[#6B7280] dark:text-zinc-400 tabular-nums">
                      <span>{waitingCount} waiting in lobby · {String(floor.formatted || '0 In Chair')}</span>
                      <span>Tap to view schedule</span>
                    </div>
                  )}
                </div>
              );
            })()}

            <div
              onClick={(e) => e.stopPropagation()}
              className={`${bentoStyles.heroInsetStrip} px-3 py-2.5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between min-w-0`}
            >
              <div className="flex items-center justify-between gap-2 min-w-0 md:flex-1">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-2 h-2 rounded-full shrink-0 bg-[#10B981]" />
                  {isLoading ? (
                    <div className="h-3.5 w-32 rounded bg-slate-200/80 dark:bg-white/10 animate-pulse" />
                  ) : activeTicket ? (
                    <div className="salon-mobile-no-char-wrap min-w-0 flex-1 flex items-center gap-1.5 text-[13px] md:text-[12px] text-[#141514] dark:text-zinc-100 leading-snug tabular-nums">
                      <strong className="font-semibold truncate min-w-0">
                        {activeTicket.clientName}
                      </strong>
                      <span className="hidden md:inline text-[#5A5E5A] dark:text-zinc-400 shrink-0 whitespace-nowrap">
                        · {fmtCompactInr(activeTicket.price)} · {activeTicket.time}
                      </span>
                    </div>
                  ) : (
                    <span className="salon-mobile-no-char-wrap text-[12px] text-[#5A5E5A] dark:text-zinc-400 truncate">
                      Floor is clear for this filter — tap to open live schedule
                    </span>
                  )}
                </div>

                {activeTicket && !isLoading && (
                  <div className="flex md:hidden items-center gap-1 shrink-0 whitespace-nowrap text-[11px] font-medium text-[#5A5E5A] dark:text-zinc-300 tabular-nums">
                    <span className="font-semibold text-[#141514] dark:text-white">
                      {fmtCompactInr(activeTicket.price)}
                    </span>
                    <span>· {activeTicket.time}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 min-w-0">
                <div className="inline-flex items-center p-[2.5px] rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.08] border border-slate-900/[0.08] dark:border-white/12 text-[10px] font-semibold shrink-0">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'in_chair', label: 'Chair' },
                      { id: 'checked_in', label: 'Lobby' }
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setQueueFilter(tab.id);
                        setTicketCursor(0);
                      }}
                      className={`tahoe-touch-target relative px-2 py-[2px] rounded-[6px] transition-all duration-150 cursor-pointer border ${queueFilter === tab.id
                        ? 'bg-white text-[#0f766e] border-slate-200/75 shadow-2xs dark:bg-white/[0.16] dark:text-teal-300 dark:border-white/15 font-semibold'
                        : 'border-transparent text-[#5A5E5A] dark:text-zinc-400 hover:text-[#141514] dark:hover:text-white'
                        }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                {activeTicket && (activeTicket.status === 'in_chair' || activeTicket.isUnbilled) && handlers?.onNavigateSubTab && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatchSalonDrilldown(
                        { tab: 'pos', appointmentId: activeTicket.id, label: activeTicket.clientName },
                        handlers.onNavigateSubTab,
                        'hero_live_floor'
                      )
                    }
                    className="tahoe-touch-target relative px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-[#1E1F1E] hover:bg-[#323432] dark:bg-[#95F29B] dark:text-[#141514] text-white transition-colors cursor-pointer"
                  >
                    POS
                  </button>
                )}

                {activeTicket && (activeTicket.status === 'checked_in' || activeTicket.status === 'confirmed') && handlers?.onUpdateSalonApptStatus && (
                  <button
                    type="button"
                    onClick={() => handlers.onUpdateSalonApptStatus?.(activeTicket.id, 'in_chair')}
                    className="tahoe-touch-target relative px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-[#95F29B] hover:bg-[#82E489] text-[#141514] transition-colors cursor-pointer"
                  >
                    Seat
                  </button>
                )}

                {filteredFloorTickets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTicketCursor((c) => (c + 1) % filteredFloorTickets.length)}
                    aria-label="Next ticket"
                    title="Next ticket"
                    className="tahoe-touch-target relative w-7 h-7 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-[#141514] dark:text-zinc-200 cursor-pointer transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <div ref={floorMenuWrapRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setShowFloorMenu((v) => !v)}
                    aria-label="Floor quick actions"
                    aria-expanded={showFloorMenu}
                    className="tahoe-touch-target relative w-7 h-7 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-[#141514] dark:text-zinc-200 cursor-pointer transition-colors"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>
                  {showFloorMenu && (
                    <div className="absolute right-0 top-8 z-30 w-40 rounded-[14px] p-1.5 bg-white dark:bg-[#1E2024] border border-[#E2E4DF] dark:border-[#34373F] shadow-lg text-[11.5px]">
                      <button
                        type="button"
                        onClick={() => {
                          setShowFloorMenu(false);
                          dispatchSalonDrilldown(
                            { tab: 'schedule', viewMode: 'calendar', calendarScale: 'day', label: 'Live Schedule' },
                            handlers?.onNavigateSubTab,
                            'hero_live_floor'
                          );
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F3F4F1] dark:hover:bg-white/8 font-medium cursor-pointer"
                      >
                        Open Schedule
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowFloorMenu(false);
                          dispatchSalonDrilldown(
                            { tab: 'waitlist', status: 'Waiting', label: 'Waiting Lounge' },
                            handlers?.onNavigateSubTab,
                            'hero_live_floor'
                          );
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F3F4F1] dark:hover:bg-white/8 font-medium cursor-pointer"
                      >
                        Open Waitlist
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowFloorMenu(false);
                          dispatchSalonDrilldown(
                            { tab: 'pos', appointmentId: activeTicket?.id, label: activeTicket?.clientName },
                            handlers?.onNavigateSubTab,
                            'hero_live_floor'
                          );
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F3F4F1] dark:hover:bg-white/8 font-medium cursor-pointer"
                      >
                        Open POS
                      </button>
                    </div>
                  )}
                </div>
                  </div>
              </div>
            </div>
          </article>
        );
      }

      // Default: 'hero_revenue_rescue'
      return (
        <article className={`@container ${bentoStyles.heroWhiteSplit} p-4 sm:p-5 flex-1 flex flex-col justify-between min-w-0 h-full`}>
          <div className="grid grid-cols-1 @[460px]:grid-cols-12 gap-4 flex-1 min-w-0">
            <div className="@[460px]:col-span-5 @[760px]:col-span-4 flex flex-col justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] leading-snug">
                  {activeSlide.tag}
                </h2>
                <p className="text-[10.5px] text-[#6B7280] dark:text-zinc-400">
                  Slide {safeRescueIdx + 1} of {slides.length}
                </p>
              </div>

              <div className="relative pl-5 py-1 space-y-2.5 @[760px]:space-y-3 flex-1 flex flex-col justify-center">
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-3 bottom-3 w-[1.5px] bg-[#D4D7D2] dark:bg-[#353840]"
                />
                {timelineBuckets.map((bucket, idx) => {
                  const valNum = Number(bucket.value || 0);
                  const isSolid = idx === focusedTimelineIdx || (valNum > 0 && idx === highestBucketIdx);
                  const isVipHighlight =
                    safeRescueIdx === 0 && bucket.label.toLowerCase().includes('vip') && atRiskCount > 0;
                  const subText = isVipHighlight
                    ? bucket.valueLabel || `${atRiskCount} guests · ${fmtCompactInr(atRiskSpendTotal)} LTV`
                    : bucket.valueLabel || fmtCompactInr(valNum);

                  return (
                    <button
                      key={`${bucket.label}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveTimelineIdx(idx);
                        dispatchSalonDrilldown(
                          resolveRescueMetricDrilldown(
                            bucket.label,
                            activeSlide.targetSubTab,
                            timeScope === 'day' ? 'today' : timeScope
                          ),
                          handlers?.onNavigateSubTab,
                          'hero_revenue_rescue'
                        );
                      }}
                      onMouseEnter={() => setActiveTimelineIdx(idx)}
                      className="relative w-full text-left flex flex-col gap-0.5 cursor-pointer group min-w-0"
                    >
                      <span
                        className={`absolute -left-[18px] top-[3px] w-[11px] h-[11px] rounded-full transition-colors ${isSolid
                          ? 'bg-[#1E1F1E] dark:bg-[#95F29B] border-[1.5px] border-[#1E1F1E] dark:border-[#95F29B]'
                          : 'bg-white dark:bg-[#1B1D21] border-[1.5px] border-[#A3A8A2] dark:border-zinc-500 group-hover:border-[#1E1F1E] dark:group-hover:border-white'
                          }`}
                      />
                      <span
                        className={`text-[12.5px] font-semibold leading-tight break-words ${isSolid
                          ? 'text-[#141514] dark:text-white'
                          : 'text-[#4B5563] dark:text-zinc-300'
                          }`}
                      >
                        {bucket.label}
                      </span>
                      <span className="text-[10.5px] tabular-nums text-[#6B7280] dark:text-zinc-400 leading-snug break-words">
                        {subText}
                      </span>
                    </button>
                  );
                })}
              </div>

              {slides.length > 1 && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECEEE9] dark:border-white/[0.07]">
                  <div className="flex items-center gap-1">
                    {slides.map((sl, i) => (
                      <button
                        key={sl.id}
                        type="button"
                        onClick={() => {
                          setRescueSlideIdx(i);
                          setActiveTimelineIdx(null);
                        }}
                        aria-label={sl.tag}
                        className="p-1 cursor-pointer"
                      >
                        <span
                          className={`block h-[4px] rounded-full transition-all ${i === safeRescueIdx
                            ? 'w-4 bg-[#1E1F1E] dark:bg-[#95F29B]'
                            : 'w-1.5 bg-[#D4D7D2] dark:bg-white/20 hover:bg-[#9CA3AF]'
                            }`}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRescueSlideIdx((p) => (p - 1 + slides.length) % slides.length);
                        setActiveTimelineIdx(null);
                      }}
                      className="tahoe-touch-target relative w-7 h-7 rounded-full border border-[#E2E4DF] dark:border-[#34373F] hover:bg-[#F3F4F1] dark:hover:bg-white/8 inline-flex items-center justify-center cursor-pointer transition-colors"
                      aria-label="Previous operational insight"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRescueSlideIdx((p) => (p + 1) % slides.length);
                        setActiveTimelineIdx(null);
                      }}
                      className="tahoe-touch-target relative w-7 h-7 rounded-full border border-[#E2E4DF] dark:border-[#34373F] hover:bg-[#F3F4F1] dark:hover:bg-white/8 inline-flex items-center justify-center cursor-pointer transition-colors"
                      aria-label="Next operational insight"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="@[460px]:col-span-7 @[760px]:col-span-8 grid grid-cols-1 @[760px]:grid-cols-2 gap-3 min-w-0">
              <div
                onClick={() =>
                  dispatchSalonDrilldown(
                    resolveRescueMetricDrilldown(
                      timelineBuckets[focusedTimelineIdx]?.label || activeSlide.ctaLabel || activeSlide.tag,
                      activeSlide.targetSubTab,
                      timeScope === 'day' ? 'today' : timeScope
                    ),
                    handlers?.onNavigateSubTab,
                    'hero_revenue_rescue'
                  )
                }
                className={`${bentoStyles.heroMintPanel} p-3.5 @[520px]:p-4 flex flex-col justify-between gap-3 cursor-pointer h-full min-w-0`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <div className="text-[10.5px] @[480px]:text-[11px] font-semibold text-[#141514]/75 leading-tight">
                      {safeRescueIdx === 0 ? 'Recoverable pipeline' : activeSlide.tag}
                    </div>
                    <div className="text-[22px] @[440px]:text-[25px] @[540px]:text-[28px] font-bold tabular-nums tracking-[-0.03em] text-[#141514] leading-none mt-1">
                      {isLoading ? (
                        <span className="inline-block h-6 w-20 rounded-md bg-[#141514]/12 animate-pulse" />
                      ) : (
                        activeSlide.heroValue
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatchSalonDrilldown(
                        resolveRescueMetricDrilldown(
                          activeSlide.ctaLabel || activeSlide.tag,
                          activeSlide.targetSubTab,
                          timeScope === 'day' ? 'today' : timeScope
                        ),
                        handlers?.onNavigateSubTab,
                        'hero_revenue_rescue'
                      );
                    }}
                    className="tahoe-touch-target relative inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-[#141514]/10 hover:bg-[#141514]/16 text-[#141514] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <span>{activeSlide.ctaLabel || 'Renew Passes'}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="space-y-2 min-w-0">
                  <div className="text-[10.5px] @[480px]:text-[11px] font-semibold text-[#141514]/85 leading-snug break-words">
                    {activeSlide.headline}
                  </div>
                  {activeSlide.detail && (
                    <div className="text-[10px] text-[#141514]/70 leading-snug break-words">
                      {activeSlide.detail}
                    </div>
                  )}
                  <TactileHatchedProgressPill
                    pct={pipelineProgressPct}
                    ariaLabel={`${activeSlide.tag} progress`}
                  />
                  <div className="hidden @[760px]:flex items-center justify-between gap-2 pt-2 border-t border-[#141514]/10 text-[10.5px] font-medium text-[#141514]/75 tabular-nums">
                    <span>
                      Top focus: <strong className="text-[#141514]">{timelineBuckets[highestBucketIdx]?.label || 'Pending'}</strong>
                    </span>
                    <span className="font-semibold text-[#141514]">
                      {timelineBuckets[highestBucketIdx]?.valueLabel || fmtCompactInr(Number(timelineBuckets[highestBucketIdx]?.value || 0))}
                    </span>
                  </div>
                </div>
              </div>

              <div
                onClick={() =>
                  dispatchSalonDrilldown(
                    resolveRescueMetricDrilldown(
                      kpiPair[0]?.label,
                      safeRescueIdx === 0 ? 'invoices' : activeSlide.targetSubTab || 'schedule',
                      timeScope === 'day' ? 'today' : timeScope
                    ),
                    handlers?.onNavigateSubTab,
                    'hero_revenue_rescue'
                  )
                }
                className={`${bentoStyles.heroLavenderPanel} p-3.5 @[520px]:p-4 flex flex-col justify-between gap-2.5 cursor-pointer h-full min-w-0`}
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="grid grid-cols-1 @[280px]:grid-cols-2 gap-2 @[480px]:gap-3 flex-1 min-w-0">
                    {kpiPair.map((kpi) => {
                      const isLossMetric = /loss|discount|pending|expiring|unbilled|low|allergy/i.test(kpi.label);
                      const isZeroVal = /^₹?0(\s|$)/.test(String(kpi.value || '').trim());
                      return (
                        <div
                          key={kpi.label}
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatchSalonDrilldown(
                              resolveRescueMetricDrilldown(
                                kpi.label,
                                safeRescueIdx === 0 ? 'invoices' : activeSlide.targetSubTab || 'schedule',
                                timeScope === 'day' ? 'today' : timeScope
                              ),
                              handlers?.onNavigateSubTab,
                              'hero_revenue_rescue'
                            );
                          }}
                          className="min-w-0 hover:opacity-80 transition-opacity"
                        >
                          <div className="flex items-start gap-1 text-[9.5px] @[480px]:text-[10.5px] font-semibold text-[#141514]/80 leading-tight">
                            {!isZeroVal && (
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0 mt-1"
                                style={{ backgroundColor: isLossMetric ? '#DC2626' : '#059669' }}
                              />
                            )}
                            <span className="break-words">{kpi.label}</span>
                          </div>
                          <div className="text-[14.5px] @[420px]:text-[16px] @[500px]:text-[18px] @[640px]:text-[20px] @[820px]:text-[22px] font-bold tabular-nums tracking-[-0.025em] text-[#141514] leading-tight mt-0.5 break-words @[300px]:whitespace-nowrap">
                            {kpi.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#141514]/70 shrink-0" />
                </div>

                <TactileMiniSparkline items={sparkSeries.items} tone={sparkSeries.tone} />
              </div>
            </div>
          </div>
        </article>
      );
    },
    [
      handlers,
      timeScope,
      unbilledCount,
      conversionPct,
      heroConversionCaption,
      heroConversionDisplay,
      bookings,
      funnelStages,
      activeFinance,
      financeCards.length,
      isSuperAdmin,
      isDarkMode,
      waitingCount,
      avgWaitMins,
      floor.formatted,
      avatarPeople,
      activeTicket,
      chairUtil.formatted,
      chairUtil.occupancyPct,
      chairUtil.percentage,
      queueFilter,
      filteredFloorTickets,
      showFloorMenu,
      safeRescueIdx,
      activeSlide,
      slides,
      timelineBuckets,
      focusedTimelineIdx,
      highestBucketIdx,
      atRiskCount,
      atRiskSpendTotal,
      repeatPct,
      pipelineProgressPct,
      kpiPair,
      sparkSeries,
      financeLinePoints,
      gross.amount
    ]
  );

  const visibleCardsCount = heroRenderUnits.reduce((sum, u) => sum + u.items.length, 0);

  return (
    <section
      aria-label="Salon Operations Command Spotlight"
      className="@container/herogrid min-w-0"
    >
      <div className="grid grid-cols-1 @[780px]/herogrid:grid-cols-12 gap-3 sm:gap-4 min-w-0 items-stretch">
        {heroRenderUnits.map((unit, idx) => (
          <HeroSlotUnit
            key={unit.id}
            unit={unit}
            unitIndex={idx}
            totalUnits={heroRenderUnits.length}
            allVisibleUnits={heroRenderUnits}
            visibleCardsCount={visibleCardsCount}
            isSuperAdmin={isSuperAdmin}
            isDarkMode={isDarkMode}
            renderCard={renderHeroCard}
            onSetSize={setHeroCardSize}
            onStackWith={stackHeroCards}
            onUnstack={unstackHeroCard}
            onMoveUnit={moveHeroUnit}
            onToggleVisibility={toggleHeroCardVisibility}
            onResetDefaults={resetHeroDefaults}
          />
        ))}
      </div>
    </section>
  );
};

export const SalonDashboardHero = memo(SalonDashboardHeroInner);
