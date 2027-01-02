'use client';

import React, { memo, useState, useEffect, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Layers,
  Lock,
  MoreHorizontal,
  Plus,
  SlidersHorizontal,
  Unlink,
  X,
} from 'lucide-react';
import type { UserWidgetConfig, WidgetDefinition, WidgetSize } from '@/components/widgets/WidgetRegistry';
import type { WidgetInteractionHandlers } from '@/components/widgets/WidgetCardContent';
import {
  WeddingBentoCardContent,
  getWeddingWidgetSurfaceClass,
} from '@/components/widgets/WeddingBentoWidgets';
import {
  AnchoredMenuPlacement,
  AnchoredRectSnapshot,
  computeAnchoredMenuPosition,
  computeLeftCascadePosition,
  getDashboardSafeBounds,
  snapshotDomRect,
} from '@/components/widgets/widgetMenuPosition';
import styles from '@/components/widgets/WidgetGlass.module.css';
import {
  MAX_WEDDING_SMART_STACK_WIDGETS,
  WEDDING_ADMIN_ONLY_WIDGET_KEYS,
  WEDDING_WIDGET_REGISTRY,
  useWeddingWidgets,
} from './useWeddingWidgets';

const EMPTY_WIDGET_DATA: Record<string, unknown> = {};

const SIZE_LABELS: Record<WidgetSize, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  xl: 'XL',
};

const SIZE_DISPLAY_LABEL: Record<WidgetSize, string> = {
  sm: 'Small · 4 cols',
  md: 'Medium · 8 cols',
  lg: 'Large · 12 cols',
  xl: 'Large · 12 cols',
};

const DECK_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.82,
};

const deckSlideVariants = {
  enter: (direction: number) => ({
    y: direction > 0 ? 34 : -34,
    scale: 0.95,
    opacity: 0,
  }),
  center: {
    y: 0,
    scale: 1,
    opacity: 1,
  },
  exit: (direction: number) => ({
    y: direction > 0 ? -28 : 28,
    scale: 0.94,
    opacity: 0,
  }),
};

/* Uniform 12-column dense AURA layout — EVERY widget (S / M / L) locked to h-[268px] on desktop/tablet:
   - S (sm): 4 cols (col-span-12 sm:col-span-6 lg:col-span-4)
   - M (md): 8 cols (col-span-12 lg:col-span-8)
   - L (lg/xl): 12 cols (col-span-12) */
function getWidgetSpanClass(
  size: WidgetSize,
  _phoneMode: 'compact' | 'full' = 'compact',
  _widgetId?: string
): string {
  if (size === 'lg' || size === 'xl') {
    return 'col-span-12 min-h-[268px] md:h-[268px] md:min-h-[268px] md:max-h-[268px] flex flex-col';
  }
  if (size === 'md') {
    return 'col-span-12 lg:col-span-8 min-h-[268px] md:h-[268px] md:min-h-[268px] md:max-h-[268px] flex flex-col';
  }
  return 'col-span-12 sm:col-span-6 lg:col-span-4 h-[268px] min-h-[268px] max-h-[268px] flex flex-col';
}

interface WeddingWidgetWrapperProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  data?: unknown;
  onSetSize: (newSize: WidgetSize) => void;
  onRemove: () => void;
  onAddToStack?: (menuRect?: AnchoredRectSnapshot) => void;
  onCloseSmartStack?: () => void;
  isSmartStackOpen?: boolean;
  menuCloseToken?: number;
  onRemoveFromStack?: () => void;
  onEnterReshuffle?: () => void;
  onOpenLibrary?: () => void;
  onNavigateSubTab?: (subTab: string) => void;
  children: React.ReactNode;
  isDarkMode?: boolean;
  isInStack?: boolean;
  stackCount?: number;
}

const WeddingWidgetWrapper: React.FC<WeddingWidgetWrapperProps> = ({
  definition,
  size,
  data,
  onSetSize,
  onRemove,
  onAddToStack,
  onCloseSmartStack,
  isSmartStackOpen = false,
  menuCloseToken = 0,
  onRemoveFromStack,
  onEnterReshuffle,
  onOpenLibrary,
  onNavigateSubTab,
  children,
  isDarkMode = false,
  isInStack = false,
  stackCount = 1,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [menuCoords, setMenuCoords] = useState<AnchoredMenuPlacement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const gridEl = hostRef.current?.closest('[class*="widgetBentoGrid"]') as HTMLElement | null;
      const measuredGridWidth = gridEl?.clientWidth || window.innerWidth;
      setIsPhoneViewport(measuredGridWidth >= 340 && measuredGridWidth < 540);
    };
    sync();
    window.addEventListener('resize', sync);
    const gridEl = hostRef.current?.closest('[class*="widgetBentoGrid"]') as HTMLElement | null;
    const ro = gridEl && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    if (gridEl && ro) ro.observe(gridEl);
    return () => {
      window.removeEventListener('resize', sync);
      ro?.disconnect();
    };
  }, []);

  const computeAndSetMenuPosition = useCallback(() => {
    const anchor = triggerRef.current || hostRef.current;
    if (!anchor || typeof window === 'undefined') return;
    const rect = snapshotDomRect(anchor);
    if (!rect) return;
    const vw = window.visualViewport?.width || window.innerWidth;
    const isCoarse = window.matchMedia?.('(hover: none), (pointer: coarse)')?.matches;
    const fallbackWidth = vw < 640 || isCoarse ? Math.min(228, vw - 24) : 184;
    const measuredWidth = menuRef.current?.offsetWidth || fallbackWidth;
    const fallbackHeight = isInStack ? (vw < 640 || isCoarse ? 330 : 236) : vw < 640 || isCoarse ? 290 : 212;
    const measuredHeight = menuRef.current?.scrollHeight || fallbackHeight;
    const next = computeAnchoredMenuPosition(rect, measuredWidth, measuredHeight);
    setMenuCoords((prev) =>
      prev &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.maxHeight === next.maxHeight &&
        prev.openUp === next.openUp
        ? prev
        : next
    );
  }, [isInStack]);

  const closeMenuAndStack = useCallback(() => {
    setIsMenuOpen(false);
    if (isSmartStackOpen) {
      onCloseSmartStack?.();
    }
  }, [isSmartStackOpen, onCloseSmartStack]);

  const openMenu = useCallback(() => {
    computeAndSetMenuPosition();
    setIsMenuOpen(true);
  }, [computeAndSetMenuPosition]);

  const toggleMenu = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isMenuOpen) closeMenuAndStack();
      else openMenu();
    },
    [isMenuOpen, closeMenuAndStack, openMenu]
  );

  useLayoutEffect(() => {
    if (!isMenuOpen) return;
    computeAndSetMenuPosition();
  }, [isMenuOpen, size, isInStack, computeAndSetMenuPosition]);

  useEffect(() => {
    if (menuCloseToken > 0) {
      setIsMenuOpen(false);
    }
  }, [menuCloseToken]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl) return;
      if (menuRef.current?.contains(targetEl) || triggerRef.current?.contains(targetEl)) return;
      if (targetEl.closest('[data-tahoe-smart-stack="true"]')) return;
      closeMenuAndStack();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[data-tahoe-smart-stack="true"]')) return;
        closeMenuAndStack();
      }
    };
    const openTriggerTop = triggerRef.current ? triggerRef.current.getBoundingClientRect().top : null;
    const handleViewportChange = () => computeAndSetMenuPosition();
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (menuRef.current?.contains(target) || target.closest?.('[data-tahoe-smart-stack="true"]'))) {
        return;
      }
      const curTop = triggerRef.current ? triggerRef.current.getBoundingClientRect().top : null;
      if (openTriggerTop !== null && curTop !== null && Math.abs(curTop - openTriggerTop) <= 24) {
        computeAndSetMenuPosition();
        return;
      }
      closeMenuAndStack();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
    };
  }, [isMenuOpen, closeMenuAndStack, computeAndSetMenuPosition]);

  const clearLongPress = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    touchOriginRef.current = null;
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [role="button"]')) return;
    clearLongPress();
    const t = e.touches[0];
    if (t) touchOriginRef.current = { x: t.clientX, y: t.clientY };
    longPressTimer.current = setTimeout(() => openMenu(), 450);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const origin = touchOriginRef.current;
    const t = e.touches[0];
    if (!origin || !t) {
      clearLongPress();
      return;
    }
    if (Math.hypot(t.clientX - origin.x, t.clientY - origin.y) > 8) {
      clearLongPress();
    }
  };

  const cardSurfaceClass = getWeddingWidgetSurfaceClass(definition.id, size, data, isDarkMode);
  const availableSizeChoices = (definition.supportedSizes || ['md', 'lg']) as WidgetSize[];
  const supportsSm = definition.supportedSizes.includes('sm');
  const phoneLargeTarget: WidgetSize = definition.supportedSizes.includes('lg')
    ? 'lg'
    : definition.supportedSizes.includes('xl')
      ? 'xl'
      : 'md';
  const phoneSmallTarget: WidgetSize = supportsSm ? 'sm' : definition.defaultSize;
  const isPhoneSmallActive =
    size === 'sm' || (size === 'md' && supportsSm && definition.supportedSizes.includes('lg'));
  const isStackFull = stackCount >= MAX_WEDDING_SMART_STACK_WIDGETS;
  const canNavigate = Boolean(definition.targetSubTab && onNavigateSubTab);

  const handleWidgetSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canNavigate) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [role="button"], [role="menu"], [role="menuitem"]')) {
      return;
    }
    onNavigateSubTab?.(definition.targetSubTab!);
  };

  return (
    <div
      ref={hostRef}
      data-widget-id={definition.id}
      onClick={handleWidgetSurfaceClick}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, input, select, textarea, [role="button"]')) return;
        openMenu();
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      className={`${styles.widgetHost} relative overflow-visible w-full h-full flex-1 rounded-[24px] p-4 select-none flex flex-col justify-between ${canNavigate ? 'cursor-pointer' : ''
        } ${cardSurfaceClass}`}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        className={`tahoe-touch-target ${styles.cornerOptionBtn} ${styles.cornerHoverOnly} ${isMenuOpen ? styles.cornerHoverOpen : ''
          } w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center cursor-pointer ${isMenuOpen
            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
            : isDarkMode
              ? `${styles.pillGlassDark} text-white/80 hover:text-white`
              : `${styles.pillGlassLight} text-slate-600 hover:text-slate-950`
          }`}
        title={isMenuOpen ? undefined : 'Widget options'}
        aria-label={`Options for ${definition.title}`}
        aria-expanded={isMenuOpen}
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>

      {isMenuOpen &&
        menuCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`${definition.title} options`}
            data-tahoe-popover-child="true"
            data-widget-menu-owner={definition.id}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${menuCoords.top}px`,
              left: `${menuCoords.left}px`,
              maxHeight: `${menuCoords.maxHeight}px`,
              zIndex: 210,
            }}
            className={`${styles.widgetMenuSheet} w-[min(228px,calc(100vw-24px))] sm:w-[192px] overflow-y-auto overscroll-contain rounded-[16px] p-2 select-none text-slate-800 dark:text-zinc-100 ${isDarkMode ? styles.popoverGlassDark : styles.popoverGlassLight
              }`}
          >
            <div className="flex items-center pb-1.5 mb-1.5 border-b border-slate-200/70 dark:border-white/10 px-1.5">
              <span className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                {definition.title}
              </span>
            </div>

            <div className="mb-1.5">
              <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 px-1 mb-1">
                Size
              </div>
              {isPhoneViewport ? (
                <div
                  className={`grid grid-cols-2 gap-0.5 p-0.5 rounded-[10px] ${isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                    }`}
                >
                  {[
                    { key: 's', label: 'Small', target: phoneSmallTarget, active: isPhoneSmallActive, enabled: supportsSm },
                    { key: 'l', label: 'Large', target: phoneLargeTarget, active: !isPhoneSmallActive, enabled: true },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={!opt.enabled}
                      onClick={() => {
                        onSetSize(opt.target);
                        closeMenuAndStack();
                      }}
                      className={`tahoe-touch-target relative ${styles.widgetTouchPill} min-h-[36px] py-1.5 rounded-[8px] text-[10.5px] font-semibold transition-colors flex items-center justify-center gap-1 ${!opt.enabled
                        ? 'opacity-30 cursor-not-allowed text-slate-400'
                        : opt.active
                          ? 'bg-white dark:bg-zinc-700 text-[#008069] dark:text-emerald-400 shadow-2xs cursor-pointer'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer'
                        }`}
                    >
                      <span>{opt.label}</span>
                      {opt.active && <Check className="w-2.5 h-2.5" />}
                    </button>
                  ))}
                </div>
              ) : (
                <div
                  className={`grid gap-0.5 p-0.5 rounded-[10px] ${availableSizeChoices.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                    } ${isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight}`}
                >
                  {availableSizeChoices.map((s) => {
                    const isSupported = definition.supportedSizes.includes(s);
                    const isCurrent = size === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={!isSupported}
                        onClick={() => {
                          onSetSize(s);
                          closeMenuAndStack();
                        }}
                        className={`tahoe-touch-target relative ${styles.widgetTouchPill} min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 rounded-[8px] text-[10.5px] font-semibold transition-colors flex items-center justify-center gap-0.5 ${!isSupported
                          ? 'opacity-30 cursor-not-allowed text-slate-400'
                          : isCurrent
                            ? 'bg-white dark:bg-zinc-700 text-[#008069] dark:text-emerald-400 shadow-2xs cursor-pointer'
                            : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer'
                          }`}
                      >
                        <span>{SIZE_LABELS[s]}</span>
                        {isCurrent && <Check className="w-2.5 h-2.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-0.5 text-[11.5px]">
              {definition.targetSubTab && onNavigateSubTab && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenuAndStack();
                    onNavigateSubTab(definition.targetSubTab!);
                  }}
                  className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span className="truncate">Open Workspace</span>
                </button>
              )}

              {onAddToStack && (
                <button
                  type="button"
                  disabled={isInStack && isStackFull}
                  aria-expanded={isSmartStackOpen}
                  onClick={() => {
                    if (isSmartStackOpen) {
                      onCloseSmartStack?.();
                      return;
                    }
                    const menuRect = snapshotDomRect(menuRef.current);
                    onAddToStack(menuRect || undefined);
                  }}
                  className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center justify-between gap-1.5 px-2 py-2 sm:py-1 rounded-lg font-medium transition-colors text-left ${isInStack && isStackFull
                    ? 'opacity-45 cursor-not-allowed text-slate-400'
                    : isSmartStackOpen
                      ? 'bg-slate-900/[0.08] dark:bg-white/[0.13] text-slate-950 dark:text-white cursor-pointer'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/8 cursor-pointer'
                    }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span className="truncate">{isInStack ? 'Add to Stack' : 'Smart Stack'}</span>
                  </span>
                  {isInStack && (
                    <span className="text-[10px] tabular-nums text-slate-400 dark:text-zinc-400 shrink-0">
                      {stackCount}/{MAX_WEDDING_SMART_STACK_WIDGETS}
                    </span>
                  )}
                </button>
              )}

              {isInStack && onRemoveFromStack && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenuAndStack();
                    onRemoveFromStack();
                  }}
                  className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left`}
                >
                  <Unlink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">Unstack Widget</span>
                </button>
              )}

              {onEnterReshuffle && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenuAndStack();
                    onEnterReshuffle();
                  }}
                  className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left`}
                >
                  <GripVertical className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300 shrink-0" />
                  <span className="truncate">Reshuffle Widgets</span>
                </button>
              )}

              {onOpenLibrary && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenuAndStack();
                    onOpenLibrary();
                  }}
                  className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                  <span className="truncate">Edit Widgets</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  closeMenuAndStack();
                  onRemove();
                }}
                className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center gap-2 px-2 py-2 sm:py-1 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 font-medium transition-colors cursor-pointer text-left`}
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Remove</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {children}
    </div>
  );
};

const MemoizedWeddingWidgetTile = memo<{
  widgetId: string;
  definition: WidgetDefinition;
  size: WidgetSize;
  renderSize: WidgetSize;
  spanCls: string;
  data: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  isDarkMode: boolean;
  onSetSize: (widgetId: string, size: WidgetSize) => void;
  onRemove: (widgetId: string) => void;
  onAddToStack: (widgetId: string, menuRect?: AnchoredRectSnapshot) => void;
  onCloseSmartStack: () => void;
  isSmartStackOpen: boolean;
  menuCloseToken: number;
  onEnterReshuffle: () => void;
  onOpenLibrary: () => void;
  isReshuffleMode: boolean;
  isDragging: boolean;
  isDragOver: boolean;
  onDragStartUnit: (e: React.DragEvent, unitId: string) => void;
  onDragOverUnit: (e: React.DragEvent, unitId: string) => void;
  onDropUnit: (e: React.DragEvent, unitId: string) => void;
  onDragEndUnit: () => void;
}>(({
  widgetId,
  definition,
  size,
  renderSize,
  spanCls,
  data,
  handlers,
  isDarkMode,
  onSetSize,
  onRemove,
  onAddToStack,
  onCloseSmartStack,
  isSmartStackOpen,
  menuCloseToken,
  onEnterReshuffle,
  onOpenLibrary,
  isReshuffleMode,
  isDragging,
  isDragOver,
  onDragStartUnit,
  onDragOverUnit,
  onDropUnit,
  onDragEndUnit,
}) => {
  const handleSetSize = useCallback((newSize: WidgetSize) => onSetSize(widgetId, newSize), [widgetId, onSetSize]);
  const handleRemove = useCallback(() => onRemove(widgetId), [widgetId, onRemove]);
  const handleAddToStack = useCallback(
    (menuRect?: AnchoredRectSnapshot) => onAddToStack(widgetId, menuRect),
    [widgetId, onAddToStack]
  );

  return (
    <div
      data-reshuffle-card="true"
      draggable={isReshuffleMode}
      onDragStart={(e) => onDragStartUnit(e, widgetId)}
      onDragOver={(e) => onDragOverUnit(e, widgetId)}
      onDrop={(e) => onDropUnit(e, widgetId)}
      onDragEnd={onDragEndUnit}
      onClickCapture={(e) => {
        if (isReshuffleMode) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={`${spanCls} relative rounded-[24px] transition-[transform,opacity,box-shadow] duration-150 ${
        isDragging ? 'opacity-45 scale-[0.98]' : ''
      } ${isDragOver ? 'ring-2 ring-white/60 scale-[1.01]' : ''}`}
    >
      {isReshuffleMode && (
        <div
          aria-label={`Drag ${definition.title}`}
          title="Drag to reorder"
          className="absolute -top-2.5 -left-2.5 z-40 h-7 w-7 rounded-full bg-[#14151a] text-white shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>
      )}
      <WeddingWidgetWrapper
        definition={definition}
        size={size}
        data={data}
        onSetSize={handleSetSize}
        onRemove={handleRemove}
        onAddToStack={handleAddToStack}
        onCloseSmartStack={onCloseSmartStack}
        isSmartStackOpen={isSmartStackOpen}
        menuCloseToken={menuCloseToken}
        onEnterReshuffle={onEnterReshuffle}
        onOpenLibrary={onOpenLibrary}
        onNavigateSubTab={handlers?.onNavigateSubTab}
        isDarkMode={isDarkMode}
      >
        <WeddingBentoCardContent
          definition={definition}
          size={renderSize}
          data={data}
          handlers={handlers}
          isDarkMode={isDarkMode}
        />
      </WeddingWidgetWrapper>
    </div>
  );
});
MemoizedWeddingWidgetTile.displayName = 'MemoizedWeddingWidgetTile';

const WeddingWidgetStackDeck = memo<{
  items: UserWidgetConfig[];
  telemetry: Record<string, unknown>;
  liveData?: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  onSetSize: (widgetId: string, size: WidgetSize) => void;
  onRemove: (widgetId: string) => void;
  onAddToStack?: (widgetId: string, menuRect?: AnchoredRectSnapshot) => void;
  onCloseSmartStack?: () => void;
  activeStackWidgetId?: string | null;
  menuCloseToken?: number;
  onRemoveFromStack: (widgetId: string) => void;
  onEnterReshuffle?: () => void;
  onOpenLibrary?: () => void;
  compactPhoneMode?: boolean;
  isDarkMode?: boolean;
}>(({
  items,
  telemetry,
  liveData,
  handlers,
  onSetSize,
  onRemove,
  onAddToStack,
  onCloseSmartStack,
  activeStackWidgetId = null,
  menuCloseToken = 0,
  onRemoveFromStack,
  onEnterReshuffle,
  onOpenLibrary,
  compactPhoneMode = false,
  isDarkMode = false,
}) => {
  const visibleItems = useMemo(() => items.slice(0, MAX_WEDDING_SMART_STACK_WIDGETS), [items]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  const lastWheelTsRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (isHovered || visibleItems.length <= 1) return;
    const timer = setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % visibleItems.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [visibleItems.length, isHovered]);

  const safeIndex = activeIndex < visibleItems.length ? activeIndex : 0;
  const currentItem = visibleItems[safeIndex] || visibleItems[0];
  const currentItemId = currentItem?.id || '';
  const definition = currentItemId ? WEDDING_WIDGET_REGISTRY[currentItemId] : undefined;

  const baseTelemetry = currentItemId ? telemetry[currentItemId] : undefined;
  const liveWidgetData = currentItemId ? liveData?.[currentItemId] : undefined;
  const mergedData = useMemo(() => {
    if (baseTelemetry && liveWidgetData && typeof baseTelemetry === 'object' && typeof liveWidgetData === 'object') {
      return { ...(baseTelemetry as Record<string, unknown>), ...(liveWidgetData as Record<string, unknown>) };
    }
    return (liveWidgetData as Record<string, unknown>) || (baseTelemetry as Record<string, unknown>) || EMPTY_WIDGET_DATA;
  }, [baseTelemetry, liveWidgetData]);

  if (!visibleItems.length || !currentItem || !definition) return null;

  const currentSize = currentItem.size || definition.defaultSize;
  const renderSize: WidgetSize =
    compactPhoneMode && currentSize === 'md' && definition.supportedSizes.includes('sm') ? 'sm' : currentSize;

  return (
    <MotionConfig reducedMotion="user">
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onWheel={(e) => {
          if (visibleItems.length <= 1 || !isHovered || Math.abs(e.deltaY) < 18) return;
          const now = Date.now();
          if (now - lastWheelTsRef.current < 320) return;
          lastWheelTsRef.current = now;
          setDirection(e.deltaY > 0 ? 1 : -1);
          setActiveIndex((prev) =>
            e.deltaY > 0 ? (prev + 1) % visibleItems.length : (prev - 1 + visibleItems.length) % visibleItems.length
          );
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          if (!start || visibleItems.length <= 1) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = start.x - t.clientX;
          const dy = start.y - t.clientY;
          if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            setDirection(dx > 0 ? 1 : -1);
            setActiveIndex((prev) =>
              dx > 0 ? (prev + 1) % visibleItems.length : (prev - 1 + visibleItems.length) % visibleItems.length
            );
          }
        }}
        className={`relative group/stackdeck ${styles.stackDeckHost} w-full h-full flex-1 flex flex-col`}
      >
        {visibleItems.length > 1 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-4 -bottom-1.5 h-3 rounded-b-[18px] -z-10 transition-opacity duration-150 ${isDarkMode ? styles.stackDeckLipDark : styles.stackDeckLipLight
              }`}
          />
        )}

        <WeddingWidgetWrapper
          definition={definition}
          size={currentSize}
          data={mergedData}
          onSetSize={(newSize) => onSetSize(currentItemId, newSize)}
          onRemove={() => onRemove(currentItemId)}
          onAddToStack={onAddToStack ? (rect) => onAddToStack(currentItemId, rect) : undefined}
          onCloseSmartStack={onCloseSmartStack}
          isSmartStackOpen={activeStackWidgetId === currentItemId}
          menuCloseToken={menuCloseToken}
          onRemoveFromStack={() => onRemoveFromStack(currentItemId)}
          onEnterReshuffle={onEnterReshuffle}
          onOpenLibrary={onOpenLibrary}
          onNavigateSubTab={handlers?.onNavigateSubTab}
          isDarkMode={isDarkMode}
          isInStack={true}
          stackCount={visibleItems.length}
        >
          <div className="relative flex-1 min-h-0 -m-4 p-4 rounded-[24px] overflow-hidden">
            <AnimatePresence initial={false} custom={direction} mode="popLayout">
              <motion.div
                key={currentItem.id}
                custom={direction}
                variants={deckSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={DECK_SPRING}
                className="h-full w-full"
              >
                <WeddingBentoCardContent
                  definition={definition}
                  size={renderSize}
                  data={mergedData}
                  handlers={handlers}
                  isDarkMode={isDarkMode}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </WeddingWidgetWrapper>

        {visibleItems.length > 1 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute -bottom-3 right-3.5 z-30 flex items-center gap-1.5 px-2 py-0.5 rounded-lg select-none bg-[#14151a]/95 text-white shadow-md"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDirection(-1);
                setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
              }}
              className={`tahoe-touch-target ${styles.stackArrowBtn} w-4 h-4 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer`}
              aria-label="Previous stacked widget"
            >
              <ChevronUp className="w-3 h-3" />
            </button>

            <div className="flex items-center gap-1">
              {visibleItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (idx === safeIndex) return;
                    setDirection(idx > safeIndex ? 1 : -1);
                    setActiveIndex(idx);
                  }}
                  className={`tahoe-touch-target ${styles.stackDotBtn} p-0 flex items-center justify-center cursor-pointer`}
                  aria-label={`Show ${WEDDING_WIDGET_REGISTRY[item.id]?.title || 'widget'}`}
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all ${idx === safeIndex
                      ? 'w-3.5 bg-[#008069] dark:bg-emerald-400'
                      : 'w-1.5 bg-slate-300 dark:bg-zinc-600 hover:bg-slate-400'
                      }`}
                  />
                </button>
              ))}
            </div>

            <span className="text-[10px] font-semibold tabular-nums px-0.5 text-slate-600 dark:text-zinc-300">
              {safeIndex + 1}/{visibleItems.length}
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDirection(1);
                setActiveIndex((prev) => (prev + 1) % visibleItems.length);
              }}
              className={`tahoe-touch-target ${styles.stackArrowBtn} w-4 h-4 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer`}
              aria-label="Next stacked widget"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </MotionConfig>
  );
});
WeddingWidgetStackDeck.displayName = 'WeddingWidgetStackDeck';

const WeddingStackPickerModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  sourceWidgetId: string | null;
  activeWidgets: UserWidgetConfig[];
  anchorBounds?: AnchoredRectSnapshot | null;
  onStack: (sourceWidgetId: string, targetWidgetId: string) => void;
  isDarkMode?: boolean;
}> = ({ isOpen, onClose, sourceWidgetId, activeWidgets, anchorBounds, onStack, isDarkMode = false }) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const openMenuTopRef = useRef<number | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number>(300);
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      openMenuTopRef.current = null;
      return;
    }
    const ownerEl = document.querySelector('[data-widget-menu-owner]') as HTMLElement | null;
    openMenuTopRef.current = ownerEl
      ? Math.round(ownerEl.getBoundingClientRect().top)
      : anchorBounds?.top ?? null;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      if (sheetRef.current?.contains(el) || el.closest('[data-widget-menu-owner]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onResize = () => setViewportTick((t) => t + 1);
    const onScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (sheetRef.current?.contains(target) || target.closest?.('[data-widget-menu-owner]'))) {
        return;
      }
      const curOwner = document.querySelector('[data-widget-menu-owner]') as HTMLElement | null;
      const curTop = curOwner ? curOwner.getBoundingClientRect().top : null;
      if (
        openMenuTopRef.current !== null &&
        curTop !== null &&
        Math.abs(curTop - openMenuTopRef.current) <= 24
      ) {
        onResize();
        return;
      }
      onClose();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isOpen, onClose, anchorBounds?.top]);

  const stackCounts = useMemo(() => {
    const counts = new Map<string, number>();
    activeWidgets.forEach((w) => {
      if (w.stackId) counts.set(w.stackId, (counts.get(w.stackId) || 0) + 1);
    });
    return counts;
  }, [activeWidgets]);

  const sourceEntry = sourceWidgetId ? activeWidgets.find((w) => w.id === sourceWidgetId) : undefined;
  const sourceDef = sourceWidgetId ? WEDDING_WIDGET_REGISTRY[sourceWidgetId] : undefined;
  const sourceSize: WidgetSize = sourceEntry?.size || sourceDef?.defaultSize || 'sm';

  const availableTargets = useMemo(() => {
    if (!sourceWidgetId || !sourceDef) return [];
    const seenStackIds = new Set<string>();
    return activeWidgets.filter((w) => {
      if (w.id === sourceWidgetId) return false;
      if (sourceEntry?.stackId && w.stackId === sourceEntry.stackId) return false;
      const tDef = WEDDING_WIDGET_REGISTRY[w.id];
      if (!tDef) return false;
      const targetSize: WidgetSize = w.size || tDef.defaultSize;
      if (targetSize !== sourceSize) return false;
      if (w.stackId) {
        if (seenStackIds.has(w.stackId)) return false;
        seenStackIds.add(w.stackId);
      }
      return true;
    });
  }, [activeWidgets, sourceWidgetId, sourceDef, sourceEntry, sourceSize]);

  useLayoutEffect(() => {
    if (!isOpen || !sheetRef.current) return;
    const nextH = sheetRef.current.scrollHeight;
    if (nextH > 0) setMeasuredHeight((prev) => (Math.abs(prev - nextH) > 2 ? nextH : prev));
  }, [isOpen, availableTargets.length, viewportTick]);

  const placement = useMemo(() => {
    void viewportTick;
    const fallbackMenuRect: AnchoredRectSnapshot = anchorBounds || {
      top: 72,
      left: 400,
      right: 592,
      bottom: 300,
      width: 192,
      height: 228,
    };
    return computeLeftCascadePosition(fallbackMenuRect, 304, measuredHeight);
  }, [anchorBounds, measuredHeight, viewportTick]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && sourceWidgetId && sourceDef && (
          <motion.div
            ref={sheetRef}
            data-tahoe-smart-stack="true"
            data-tahoe-popover-child="true"
            role="dialog"
            aria-modal="false"
            aria-label={`Smart Stack for ${sourceDef.title}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${placement.left}px`,
              top: `${placement.top}px`,
              width: `${placement.width}px`,
              maxHeight: `${placement.maxHeight}px`,
              zIndex: 215,
            }}
            initial={{ opacity: 0, x: placement.side === 'left' ? 10 : -10, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: placement.side === 'left' ? 8 : -8, scale: 0.98 }}
            transition={SHEET_SPRING}
            className={`pointer-events-auto rounded-[18px] p-3.5 flex flex-col overflow-hidden select-none text-slate-900 dark:text-zinc-100 ${isDarkMode ? styles.gallerySheetDark : styles.gallerySheetLight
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
                    {SIZE_DISPLAY_LABEL[sourceSize]}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                  Combine with {sourceDef.title} (max {MAX_WEDDING_SMART_STACK_WIDGETS})
                </p>
              </div>
            </div>

            <div className="pt-2.5 space-y-1.5 overflow-y-auto flex-1 min-h-0 overscroll-contain [scrollbar-width:thin]">
              {availableTargets.length === 0 ? (
                <div className="px-2 py-4 text-center space-y-1">
                  <p className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200">
                    No matching {SIZE_DISPLAY_LABEL[sourceSize]} widgets
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Smart Stacks combine widgets of the same footprint. Resize another widget to{' '}
                    <span className="font-semibold">{sourceSize.toUpperCase()}</span> to stack with {sourceDef.title}.
                  </p>
                </div>
              ) : (
                availableTargets.map((target) => {
                  const targetDef = WEDDING_WIDGET_REGISTRY[target.id];
                  if (!targetDef) return null;
                  const currentCount = target.stackId ? stackCounts.get(target.stackId) || 1 : 1;
                  const isFull = currentCount >= MAX_WEDDING_SMART_STACK_WIDGETS;

                  return (
                    <button
                      key={target.id}
                      type="button"
                      disabled={isFull}
                      onClick={() => {
                        onStack(sourceWidgetId, target.id);
                        onClose();
                      }}
                      className={`w-full min-h-[40px] flex items-center justify-between gap-2.5 p-2 rounded-[12px] transition-colors text-left ${isFull ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer group'
                        } ${isDarkMode
                          ? `${styles.subTileDark} ${!isFull ? 'hover:bg-white/10' : ''}`
                          : `${styles.subTileLight} ${!isFull ? 'hover:bg-slate-100/90' : ''}`
                        }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                          {target.stackId
                            ? `${targetDef.title} Stack (${currentCount}/${MAX_WEDDING_SMART_STACK_WIDGETS})`
                            : targetDef.title}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {isFull
                            ? `Stack full (${MAX_WEDDING_SMART_STACK_WIDGETS}/${MAX_WEDDING_SMART_STACK_WIDGETS})`
                            : targetDef.sublabel}
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${isFull
                          ? 'bg-slate-200/80 dark:bg-white/10 text-slate-400'
                          : 'bg-slate-900/[0.07] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 group-hover:bg-slate-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-950'
                          }`}
                      >
                        {isFull ? <Lock className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};

interface WeddingWidgetGridProps {
  weddingId?: string;
  timeScope?: string;
  onOpenEditWidgets?: () => void;
  liveData?: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  isDarkMode?: boolean;
  isSuperAdmin?: boolean;
}

export const WeddingWidgetGrid: React.FC<WeddingWidgetGridProps> = ({
  weddingId,
  timeScope = 'event',
  onOpenEditWidgets,
  liveData,
  handlers,
  isDarkMode,
  isSuperAdmin = true,
}) => {
  const [observedDark, setObservedDark] = useState(false);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const [gridWidth, setGridWidth] = useState<number>(1024);
  const [stackPickerAnchor, setStackPickerAnchor] = useState<AnchoredRectSnapshot | null>(null);
  const [stackPickerSourceId, setStackPickerSourceId] = useState<string | null>(null);
  const [menuCloseToken, setMenuCloseToken] = useState<number>(0);
  const [isReshuffleMode, setIsReshuffleMode] = useState<boolean>(false);
  const [draggingUnitId, setDraggingUnitId] = useState<string | null>(null);
  const [dragOverUnitId, setDragOverUnitId] = useState<string | null>(null);

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const syncW = () => {
      if (el.clientWidth > 0) setGridWidth(el.clientWidth);
    };
    syncW();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncW);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const sync = () => setObservedDark(document.documentElement.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const isPhoneTwoCol = gridWidth >= 340 && gridWidth < 540;
  const effectiveIsDark = isDarkMode ?? observedDark;

  const {
    widgets,
    renderUnits,
    telemetry,
    removeWidget,
    setWidgetSize,
    addToStack,
    removeFromStack,
    reorderRenderUnits,
  } = useWeddingWidgets({
    weddingId,
    timeScope,
    skipTelemetryFetch: Boolean(liveData),
  });

  useEffect(() => {
    if (!isReshuffleMode) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-reshuffle-card="true"]') || target?.closest('[data-reshuffle-bar="true"]')) {
        return;
      }
      setIsReshuffleMode(false);
      setDraggingUnitId(null);
      setDragOverUnitId(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsReshuffleMode(false);
        setDraggingUnitId(null);
        setDragOverUnitId(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isReshuffleMode]);

  const handleEnterReshuffle = useCallback(() => {
    setIsReshuffleMode(true);
    setMenuCloseToken((t) => t + 1);
  }, []);

  const handleDragStartUnit = useCallback(
    (e: React.DragEvent, unitId: string) => {
      if (!isReshuffleMode) return;
      setDraggingUnitId(unitId);
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', unitId);
      } catch {}
    },
    [isReshuffleMode]
  );

  const handleDragOverUnit = useCallback(
    (e: React.DragEvent, unitId: string) => {
      if (!isReshuffleMode) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (draggingUnitId && draggingUnitId !== unitId && dragOverUnitId !== unitId) {
        setDragOverUnitId(unitId);
      }
    },
    [isReshuffleMode, draggingUnitId, dragOverUnitId]
  );

  const handleDropUnit = useCallback(
    (e: React.DragEvent, targetUnitId: string) => {
      if (!isReshuffleMode) return;
      e.preventDefault();
      let sourceUnitId = draggingUnitId;
      if (!sourceUnitId) {
        try {
          sourceUnitId = e.dataTransfer.getData('text/plain') || null;
        } catch {}
      }
      if (sourceUnitId && sourceUnitId !== targetUnitId) {
        reorderRenderUnits(sourceUnitId, targetUnitId);
      }
      setDraggingUnitId(null);
      setDragOverUnitId(null);
    },
    [isReshuffleMode, draggingUnitId, reorderRenderUnits]
  );

  const handleDragEndUnit = useCallback(() => {
    setDraggingUnitId(null);
    setDragOverUnitId(null);
  }, []);

  const handleSetWidgetSizeWithScroll = useCallback(
    (widgetId: string, nextSize: WidgetSize) => {
      setWidgetSize(widgetId, nextSize);
      if (typeof window === 'undefined') return;
      window.setTimeout(() => {
        const container = gridContainerRef.current;
        if (!container) return;
        const target =
          (container.querySelector(`[data-widget-id="${CSS.escape(widgetId)}"]`) as HTMLElement | null) ||
          (container.querySelector(`[data-stack-items~="${CSS.escape(widgetId)}"]`) as HTMLElement | null);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }, 170);
    },
    [setWidgetSize]
  );

  const openStackPicker = useCallback((widgetId: string, menuRect?: AnchoredRectSnapshot) => {
    if (menuRect) {
      setStackPickerAnchor(menuRect);
    } else {
      const cardEl =
        gridContainerRef.current?.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(widgetId)}"]`) ||
        gridContainerRef.current?.querySelector<HTMLElement>(`[data-stack-items~="${CSS.escape(widgetId)}"]`);
      const rect = cardEl?.getBoundingClientRect();
      if (rect) {
        setStackPickerAnchor({
          left: Math.round(rect.right - 192),
          top: Math.round(rect.top + 28),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          width: 192,
          height: 220,
        });
      } else {
        const bounds = getDashboardSafeBounds(12);
        setStackPickerAnchor({
          left: bounds.rightLimit - 192,
          top: bounds.safeTop + 16,
          right: bounds.rightLimit,
          bottom: bounds.safeTop + 236,
          width: 192,
          height: 220,
        });
      }
    }
    setStackPickerSourceId(widgetId);
  }, []);

  useEffect(() => {
    if (!stackPickerSourceId) return;
    const syncAnchor = () => {
      const activeMenu = document.querySelector<HTMLElement>(
        `[data-widget-menu-owner="${CSS.escape(stackPickerSourceId)}"]`
      );
      if (activeMenu) {
        const r = activeMenu.getBoundingClientRect();
        setStackPickerAnchor({
          top: Math.round(r.top),
          left: Math.round(r.left),
          right: Math.round(r.right),
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          height: Math.round(r.height),
        });
      }
    };
    window.addEventListener('resize', syncAnchor);
    return () => window.removeEventListener('resize', syncAnchor);
  }, [stackPickerSourceId]);

  const handleOpenGallery = useCallback(() => {
    if (onOpenEditWidgets) {
      onOpenEditWidgets();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:open-edit-widgets'));
    }
  }, [onOpenEditWidgets]);

  const handleCloseStackPicker = useCallback(() => {
    setStackPickerSourceId(null);
  }, []);

  const handleStackConfirm = useCallback(
    (srcId: string, targetId: string) => {
      addToStack(srcId, targetId);
      setStackPickerSourceId(null);
      setMenuCloseToken((t) => t + 1);
    },
    [addToStack]
  );

  const mergedDataById = useMemo(() => {
    const map: Record<string, Record<string, unknown>> = {};
    for (const w of widgets) {
      const base = telemetry[w.id] as Record<string, unknown> | undefined;
      const live = liveData?.[w.id] as Record<string, unknown> | undefined;
      if (base && live) {
        map[w.id] = { ...base, ...live };
      } else {
        map[w.id] = live || base || EMPTY_WIDGET_DATA;
      }
    }
    return map;
  }, [widgets, telemetry, liveData]);

  return (
    <div ref={gridContainerRef} className={`@container ${styles.widgetGridContainer} select-none`}>
      {widgets.length === 0 ? (
        <div
          className={`p-8 rounded-[22px] flex flex-col items-center justify-center text-center border border-slate-900/[0.06] dark:border-white/[0.08] shadow-[0_1px_3px_rgba(15,23,42,0.03)] ${effectiveIsDark ? styles.widgetCardDark : styles.widgetCardLight
            }`}
        >
          <p className="text-[13px] font-semibold text-slate-900 dark:text-white">No Widgets Added</p>
          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">
            Open Edit Widgets in the bottom-left utility rail to customize your Wedding Cockpit bento grid.
          </p>
          <button
            type="button"
            onClick={handleOpenGallery}
            className={`tahoe-touch-target relative ${styles.widgetTouchAction} mt-3 px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer`}
          >
            Edit Widgets
          </button>
        </div>
      ) : (
        <>
          {isReshuffleMode && (
            <div
              data-reshuffle-bar="true"
              className="mb-3 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#14151a] text-white text-[11.5px] font-medium"
            >
              <span className="inline-flex items-center gap-1.5">
                <GripVertical className="w-3.5 h-3.5 text-white/75 shrink-0" />
                <span>Reshuffle mode — drag any 6-dot handle to reorder. Click outside or press Esc to finish.</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsReshuffleMode(false);
                  setDraggingUnitId(null);
                  setDragOverUnitId(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white text-[#0F0F12] text-[11px] font-semibold cursor-pointer shrink-0"
              >
                Done
              </button>
            </div>
          )}
          <div className="grid grid-cols-12 gap-4 grid-flow-dense items-stretch">
          {renderUnits.map((unit) => {
            const visibleItems = isSuperAdmin
              ? unit.items
              : unit.items.filter((it) => !WEDDING_ADMIN_ONLY_WIDGET_KEYS.has(it.id));
            if (visibleItems.length === 0) return null;

            if (unit.type === 'stack' && visibleItems.length > 1) {
              const stackSize = unit.size || WEDDING_WIDGET_REGISTRY[visibleItems[0]?.id]?.defaultSize || 'sm';
              const allSupportSm = visibleItems.every((it) => WEDDING_WIDGET_REGISTRY[it.id]?.supportedSizes.includes('sm'));
              const allSupportLg = visibleItems.every((it) => WEDDING_WIDGET_REGISTRY[it.id]?.supportedSizes.includes('lg'));
              const phoneMode: 'compact' | 'full' =
                allSupportSm && (stackSize === 'sm' || (stackSize === 'md' && allSupportLg)) ? 'compact' : 'full';
              const spanCls = getWidgetSpanClass(stackSize, phoneMode, visibleItems[0]?.id);
              const isDragging = draggingUnitId === unit.id;
              const isDragOver = dragOverUnitId === unit.id;
              return (
                <div
                  key={unit.id}
                  data-reshuffle-card="true"
                  data-stack-items={visibleItems.map((i) => i.id).join(' ')}
                  draggable={isReshuffleMode}
                  onDragStart={(e) => handleDragStartUnit(e, unit.id)}
                  onDragOver={(e) => handleDragOverUnit(e, unit.id)}
                  onDrop={(e) => handleDropUnit(e, unit.id)}
                  onDragEnd={handleDragEndUnit}
                  onClickCapture={(e) => {
                    if (isReshuffleMode) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={`${spanCls} relative rounded-[24px] transition-[transform,opacity,box-shadow] duration-150 ${
                    isDragging ? 'opacity-45 scale-[0.98]' : ''
                  } ${isDragOver ? 'ring-2 ring-white/60 scale-[1.01]' : ''}`}
                >
                  {isReshuffleMode && (
                    <div
                      aria-label="Drag stacked widget"
                      title="Drag to reorder"
                      className="absolute -top-2.5 -left-2.5 z-40 h-7 w-7 rounded-full bg-[#14151a] text-white shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <WeddingWidgetStackDeck
                    items={visibleItems}
                    telemetry={telemetry}
                    liveData={liveData}
                    handlers={handlers}
                    onSetSize={handleSetWidgetSizeWithScroll}
                    onRemove={removeWidget}
                    onAddToStack={
                      visibleItems.length < MAX_WEDDING_SMART_STACK_WIDGETS ? openStackPicker : undefined
                    }
                    onCloseSmartStack={handleCloseStackPicker}
                    activeStackWidgetId={stackPickerSourceId}
                    menuCloseToken={menuCloseToken}
                    onRemoveFromStack={removeFromStack}
                    onEnterReshuffle={handleEnterReshuffle}
                    onOpenLibrary={handleOpenGallery}
                    compactPhoneMode={isPhoneTwoCol && phoneMode === 'compact'}
                    isDarkMode={effectiveIsDark}
                  />
                </div>
              );
            }

            const item = visibleItems[0];
            const definition = WEDDING_WIDGET_REGISTRY[item.id];
            if (!definition) return null;

            const currentSize = item.size || definition.defaultSize;
            const supportsSm = definition.supportedSizes.includes('sm');
            const supportsLg = definition.supportedSizes.includes('lg');
            const phoneMode: 'compact' | 'full' =
              supportsSm && (currentSize === 'sm' || (currentSize === 'md' && supportsLg)) ? 'compact' : 'full';
            const spanCls = getWidgetSpanClass(currentSize, phoneMode, item.id);
            const renderSize: WidgetSize = currentSize === 'xl' ? 'lg' : currentSize;
            const mergedData = mergedDataById[item.id] || EMPTY_WIDGET_DATA;

            return (
              <MemoizedWeddingWidgetTile
                key={item.id}
                widgetId={item.id}
                definition={definition}
                size={currentSize}
                renderSize={renderSize}
                spanCls={spanCls}
                data={mergedData}
                handlers={handlers}
                isDarkMode={effectiveIsDark}
                onSetSize={handleSetWidgetSizeWithScroll}
                onRemove={removeWidget}
                onAddToStack={openStackPicker}
                onCloseSmartStack={handleCloseStackPicker}
                isSmartStackOpen={stackPickerSourceId === item.id}
                menuCloseToken={menuCloseToken}
                onEnterReshuffle={handleEnterReshuffle}
                onOpenLibrary={handleOpenGallery}
                isReshuffleMode={isReshuffleMode}
                isDragging={draggingUnitId === unit.id}
                isDragOver={dragOverUnitId === unit.id}
                onDragStartUnit={handleDragStartUnit}
                onDragOverUnit={handleDragOverUnit}
                onDropUnit={handleDropUnit}
                onDragEndUnit={handleDragEndUnit}
              />
            );
          })}
          </div>
        </>
      )}

      {stackPickerSourceId && (
        <WeddingStackPickerModal
          isOpen={!!stackPickerSourceId}
          sourceWidgetId={stackPickerSourceId}
          activeWidgets={widgets}
          anchorBounds={stackPickerAnchor}
          onStack={handleStackConfirm}
          onClose={handleCloseStackPicker}
          isDarkMode={effectiveIsDark}
        />
      )}
    </div>
  );
};
