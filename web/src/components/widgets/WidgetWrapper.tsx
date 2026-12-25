'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import {
  MoreHorizontal,
  X,
  Layers,
  SlidersHorizontal,
  ArrowUpRight,
  Check,
  Unlink
} from 'lucide-react';
import {
  AnchoredMenuPlacement,
  AnchoredRectSnapshot,
  computeAnchoredMenuPosition,
  snapshotDomRect,
} from './widgetMenuPosition';
import styles from './WidgetGlass.module.css';
import { getSalonWidgetSurfaceClass } from './SalonBentoWidgets';
import { getWeddingWidgetSurfaceClass } from './WeddingBentoWidgets';

interface WidgetWrapperProps {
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
  onOpenLibrary?: () => void;
  onNavigateSubTab?: (subTab: string) => void;
  children: React.ReactNode;
  isDarkMode?: boolean;
  isInStack?: boolean;
  stackCount?: number;
  maxStackSize?: number;
}

const SIZE_LABELS: Record<WidgetSize, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  xl: 'XL'
};

export function getWidgetSpanClass(size: WidgetSize, phoneMode: 'compact' | 'full' = 'compact'): string {
  if (size === 'xl') return styles.spanXl;
  if (size === 'lg') return styles.spanLg;
  if (size === 'md') {
    return phoneMode === 'compact' ? `${styles.spanMd} ${styles.spanMdCompactPhone}` : `${styles.spanMd} ${styles.spanMdFullPhone}`;
  }
  return styles.spanSm;
}

export const WidgetWrapper: React.FC<WidgetWrapperProps> = ({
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
  onOpenLibrary,
  onNavigateSubTab,
  children,
  isDarkMode = false,
  isInStack = false,
  stackCount = 1,
  maxStackSize = 4
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);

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
  const [menuCoords, setMenuCoords] = useState<AnchoredMenuPlacement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);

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
      if (isMenuOpen) {
        closeMenuAndStack();
      } else {
        openMenu();
      }
    },
    [isMenuOpen, closeMenuAndStack, openMenu]
  );

  React.useLayoutEffect(() => {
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
      if (menuRef.current?.contains(targetEl) || triggerRef.current?.contains(targetEl)) {
        return;
      }
      if (targetEl.closest('[data-tahoe-smart-stack="true"]')) {
        return;
      }
      closeMenuAndStack();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[data-tahoe-smart-stack="true"]')) return;
        closeMenuAndStack();
      }
    };
    const openTriggerTop = triggerRef.current ? triggerRef.current.getBoundingClientRect().top : null;
    const handleViewportChange = () => {
      computeAndSetMenuPosition();
    };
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
    longPressTimer.current = setTimeout(() => {
      openMenu();
    }, 450);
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

  const handleTouchEnd = () => {
    clearLongPress();
  };

  const cardSurfaceClass =
    definition.vertical === 'salon'
      ? getSalonWidgetSurfaceClass(definition.id, size, data, isDarkMode)
      : definition.vertical === 'wedding_os'
      ? getWeddingWidgetSurfaceClass(definition.id, size, data, isDarkMode)
      : isDarkMode
      ? styles.widgetCardDark
      : styles.widgetCardLight;
  const availableSizeChoices = [
    'sm',
    'md',
    'lg',
    ...(definition.supportedSizes.includes('xl') ? ['xl'] : [])
  ] as WidgetSize[];
  const supportsSm = definition.supportedSizes.includes('sm');
  const phoneLargeTarget: WidgetSize = definition.supportedSizes.includes('lg')
    ? 'lg'
    : definition.supportedSizes.includes('xl')
    ? 'xl'
    : 'md';
  const phoneSmallTarget: WidgetSize = supportsSm ? 'sm' : definition.defaultSize;
  const isPhoneSmallActive =
    size === 'sm' || (size === 'md' && supportsSm && definition.supportedSizes.includes('lg'));
  const isStackFull = stackCount >= maxStackSize;
  const canNavigate = Boolean(definition.targetSubTab && onNavigateSubTab);

  const handleWidgetSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canNavigate) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, select, textarea, [role="button"], [role="menu"], [role="menuitem"]'
      )
    ) {
      return;
    }
    let dispatchedHandled = false;
    if (typeof window !== 'undefined') {
      const drillEvent = new CustomEvent('tharo:widget-drilldown', {
        cancelable: true,
        detail: {
          vertical: definition.vertical,
          widgetId: definition.id,
          targetSubTab: definition.targetSubTab,
        },
      });
      dispatchedHandled = !window.dispatchEvent(drillEvent);
    }
    if (!dispatchedHandled) {
      onNavigateSubTab?.(definition.targetSubTab!);
    }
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
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`@container ${styles.widgetHost} relative overflow-visible w-full h-full flex-1 rounded-[20px] sm:rounded-[22px] ${
        definition.vertical === 'salon' && isInStack && stackCount > 1
          ? 'px-3 pt-3 pb-8 sm:p-4'
          : 'p-3 sm:p-4'
      } select-none flex flex-col justify-between transition-transform duration-150 ${
        canNavigate ? 'cursor-pointer hover:-translate-y-[1px]' : ''
      } ${cardSurfaceClass}`}
    >
      {/* Stationary Top-Right Corner Options Trigger (Straddles Exact Top-Right Corner Vertex — Never Clipped) */}
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        className={`tahoe-touch-target ${styles.cornerOptionBtn} ${styles.cornerHoverOnly} ${
          isMenuOpen ? styles.cornerHoverOpen : ''
        } w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center cursor-pointer ${
          isMenuOpen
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

      {/* Portal-Anchored Liquid Glass Context Menu (Anchored cleanly below '...' trigger, no X close button) */}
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
              zIndex: 210
            }}
            className={`${styles.widgetMenuSheet} w-[min(228px,calc(100vw-24px))] sm:w-[192px] overflow-y-auto overscroll-contain rounded-[16px] p-2 select-none text-slate-800 dark:text-zinc-100 ${
              isDarkMode ? styles.popoverGlassDark : styles.popoverGlassLight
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
                  className={`grid grid-cols-2 gap-0.5 p-0.5 rounded-[10px] ${
                    isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                  }`}
                >
                  {[
                    { key: 's', label: 'Small', target: phoneSmallTarget, active: isPhoneSmallActive, enabled: supportsSm },
                    { key: 'l', label: 'Large', target: phoneLargeTarget, active: !isPhoneSmallActive, enabled: true }
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={!opt.enabled}
                      onClick={() => {
                        onSetSize(opt.target);
                        closeMenuAndStack();
                      }}
                      className={`tahoe-touch-target relative ${styles.widgetTouchPill} min-h-[36px] py-1.5 rounded-[8px] text-[10.5px] font-semibold transition-colors flex items-center justify-center gap-1 ${
                        !opt.enabled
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
                  className={`grid gap-0.5 p-0.5 rounded-[10px] ${
                    availableSizeChoices.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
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
                        className={`tahoe-touch-target relative ${styles.widgetTouchPill} min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 rounded-[8px] text-[10.5px] font-semibold transition-colors flex items-center justify-center gap-0.5 ${
                          !isSupported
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
                  className={`tahoe-touch-target relative ${styles.widgetTouchAction} w-full flex items-center justify-between gap-1.5 px-2 py-2 sm:py-1 rounded-lg font-medium transition-colors text-left ${
                    isInStack && isStackFull
                      ? 'opacity-45 cursor-not-allowed text-slate-400'
                      : isSmartStackOpen
                      ? 'bg-slate-900/[0.08] dark:bg-white/[0.13] text-slate-950 dark:text-white cursor-pointer'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/8 cursor-pointer'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span className="truncate">
                      {isInStack ? 'Add to Stack' : 'Smart Stack'}
                    </span>
                  </span>
                  {isInStack && (
                    <span className="text-[10px] tabular-nums text-slate-400 dark:text-zinc-400 shrink-0">
                      {stackCount}/{maxStackSize}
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
