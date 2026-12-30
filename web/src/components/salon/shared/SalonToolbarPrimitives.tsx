'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Funnel,
  Grid3x3,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { SalonSegmentedControl } from './SalonSegmentedControl';
import { useSalonActiveAtlasMeta } from './SalonSemanticAtlas';
import {
  TAHOE_GLASS_MENU_SURFACE,
  ToolbarCompactProvider,
  useToolbarCompact,
  useToolbarCompactContext,
} from '@/components/shared/ToolbarCompactContext';
import {
  FLOATING_INSPECTOR_OPENED_EVENT,
  PIPO_STATE_EVENT,
  useAdaptiveWorkspaceLayout,
  type WorkspaceId,
} from '@/hooks/useAdaptiveWorkspaceLayout';
import { useMobileSheetLock } from '@/hooks/useMobileSheetLock';

export type SalonWorkspaceMode = 'docked' | 'overlay' | 'mobile';

const emptySubscribe = () => () => {};
const SALON_RAIL_STORAGE_EVENT = 'tharo-salon-rail-storage';
const subscribeSalonRailStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(SALON_RAIL_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SALON_RAIL_STORAGE_EVENT, callback);
  };
};

const SALON_FILTER_RAIL_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

/**
 * Tracks actual live workspace width (#salon-os-workspace or #tharo-bento-viewport)
 * + Pipo AI state + live table overflow via `useAdaptiveWorkspaceLayout` so Pipo AI,
 * FloatingNavRail, and Right Split Inspectors dynamically switch Left Filters consistently.
 */
export function useSalonWorkspaceMode(
  isRightInspectorOpen: boolean = false,
  workspaceId: WorkspaceId = 'salon-os-workspace'
): {
  mode: SalonWorkspaceMode;
  canvasWidth: number;
  isToolbarCompact: boolean;
  canOverlaysCoexist: boolean;
} {
  const layout = useAdaptiveWorkspaceLayout(workspaceId, {
    isRightInspectorOpen,
  });

  return {
    mode: layout.leftFilterMode,
    canvasWidth: layout.workspaceWidth,
    isToolbarCompact: layout.isToolbarCompact,
    canOverlaysCoexist: layout.canOverlaysCoexist,
  };
}

export function useSalonFilterController(
  storageKey: string,
  defaultOpen: boolean,
  isRightInspectorOpen: boolean = false,
  workspaceId: WorkspaceId = 'salon-os-workspace'
) {
  const persistedKey = `${storageKey}_v2`;
  const isDockedOpen = useSyncExternalStore(
    subscribeSalonRailStorage,
    () => {
      try {
        const saved = window.localStorage.getItem(persistedKey);
        if (saved === 'true') return true;
        if (saved === 'false') return false;
      } catch {
        // Ignore storage access restrictions
      }
      return defaultOpen;
    },
    () => defaultOpen
  );
  const layout = useAdaptiveWorkspaceLayout(workspaceId, {
    isRightInspectorOpen,
    isLeftFilterDockedOpen: isDockedOpen,
  });
  const mode = layout.leftFilterMode;
  const canvasWidth = layout.workspaceWidth;
  const [isOverlayOpen, setIsOverlayOpen] = useState<boolean>(false);
  const prevModeRef = useRef<SalonWorkspaceMode>(mode);

  useEffect(() => {
    if (prevModeRef.current !== mode && mode === 'docked') {
      const rafId = window.requestAnimationFrame(() => setIsOverlayOpen(false));
      prevModeRef.current = mode;
      return () => window.cancelAnimationFrame(rafId);
    }
    prevModeRef.current = mode;
    return undefined;
  }, [mode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFloatingInspectorOpened = (e: Event) => {
      const detail = (e as CustomEvent<{ workspaceId?: string }>).detail;
      if (detail?.workspaceId === workspaceId && !layout.canOverlaysCoexist) {
        setIsOverlayOpen(false);
      }
    };
    window.addEventListener(FLOATING_INSPECTOR_OPENED_EVENT, handleFloatingInspectorOpened);
    return () => {
      window.removeEventListener(FLOATING_INSPECTOR_OPENED_EVENT, handleFloatingInspectorOpened);
    };
  }, [layout.canOverlaysCoexist, workspaceId]);

  const toggleDocked = useCallback(() => {
    const next = !isDockedOpen;
    try {
      window.localStorage.setItem(persistedKey, String(next));
      window.dispatchEvent(new Event(SALON_RAIL_STORAGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, [persistedKey, isDockedOpen]);

  const closeOverlay = useCallback(() => setIsOverlayOpen(false), []);

  const toggleFilters = useCallback(() => {
    if (mode === 'docked') {
      toggleDocked();
    } else {
      setIsOverlayOpen((prev) => !prev);
    }
  }, [mode, toggleDocked]);

  const isInlineDocked = mode === 'docked' && isDockedOpen;
  const isFilterVisible = mode === 'docked' ? isDockedOpen : isOverlayOpen;
  const isToolbarCompact = layout.isToolbarCompact;
  const isPipoOpen = layout.isPipoOpen;
  const isDualDrawerSearchInToolbar = !isPipoOpen && isFilterVisible && isRightInspectorOpen;
  const isPipoWithOverlayDrawers = isPipoOpen && (isFilterVisible || isRightInspectorOpen);
  const isSearchCompact = Boolean(isPipoWithOverlayDrawers || canvasWidth < 680);
  const showToolbarSearch = true;
  const showDrawerSearch = false;

  return {
    mode,
    canvasWidth,
    isDockedOpen,
    isInlineDocked,
    isOverlayOpen,
    isFilterVisible,
    isToolbarCompact,
    isPipoOpen,
    isRightDocked: layout.isRightDocked,
    rightInspectorMode: layout.rightInspectorMode,
    isDualDrawerSearchInToolbar,
    isPipoWithOverlayDrawers,
    isSearchCompact,
    showToolbarSearch,
    showDrawerSearch,
    toggleFilters,
    closeOverlay,
  };
}

interface SalonFiltersToggleButtonProps {
  isOpen: boolean;
  onClick: () => void;
  activeCount?: number;
  compact?: boolean;
  disabled?: boolean;
  title?: string;
  icon?: React.ReactNode;
  className?: string;
}

/**
 * Standardized rounded-full specular Liquid Glass Filters toggle pill
 * shared across all 10 filterable Salon Operations views.
 */
export const SalonFiltersToggleButton: React.FC<SalonFiltersToggleButtonProps> = ({
  isOpen,
  onClick,
  activeCount = 0,
  compact,
  disabled = false,
  title,
  icon,
  className = '',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const effectiveOpen = !disabled && isOpen;
  const showIconOnly = isCompact || effectiveOpen;
  const resolvedLabel = title || (disabled ? 'No filters available' : effectiveOpen ? 'Hide Filters Panel' : 'Filters');
  return (
    <button
      type="button"
      data-salon-filters-toggle="true"
      disabled={disabled}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
      aria-expanded={effectiveOpen}
      aria-label={resolvedLabel}
      data-tahoe-tooltip={resolvedLabel}
      className={`tahoe-touch-target relative h-8 ${
        effectiveOpen ? 'w-8 px-0' : isCompact ? 'px-2.5' : 'px-3'
      } rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all duration-150 shrink-0 select-none ${
        disabled
          ? 'bg-slate-100/80 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/[0.07] text-slate-400 dark:text-zinc-500 opacity-65 cursor-not-allowed'
          : effectiveOpen || activeCount > 0
          ? 'bg-[#eef2f7] dark:bg-white/[0.14] border-slate-300/90 dark:border-white/22 text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] cursor-pointer'
          : 'bg-[#f1f5f9]/85 hover:bg-[#e8edf5] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border-slate-200/90 dark:border-white/12 text-slate-700 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.03),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] cursor-pointer'
      } ${className}`}
    >
      {icon ? (
        icon
      ) : effectiveOpen ? (
        <X className="w-3.5 h-3.5 shrink-0 text-slate-700 dark:text-slate-200" />
      ) : (
        <Funnel
          className={`w-3.5 h-3.5 shrink-0 ${
            disabled ? 'text-slate-400 dark:text-zinc-500' : 'text-slate-600 dark:text-slate-300'
          }`}
        />
      )}
      {!showIconOnly && <span className="whitespace-nowrap">Filters</span>}
      {!effectiveOpen && activeCount > 0 && (
        <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 tabular-nums">
          {activeCount}
        </span>
      )}
    </button>
  );
};

interface SalonAdaptiveFilterDrawerProps {
  mode: SalonWorkspaceMode;
  isDockedOpen: boolean;
  isOverlayOpen: boolean;
  onCloseOverlay: () => void;
  ariaLabel?: string;
  width?: number;
  children: React.ReactNode;
}

/**
 * Adaptive Left Filter container supporting inline docked rail on spacious canvas,
 * unobscured Tahoe Liquid Glass floating overlay when Pipo AI / Split Inspector constrains width,
 * and swipeable bottom sheet on compact mobile viewports.
 */
export const SalonAdaptiveFilterDrawer: React.FC<SalonAdaptiveFilterDrawerProps> = ({
  mode,
  isDockedOpen,
  isOverlayOpen,
  onCloseOverlay,
  ariaLabel = 'Filters and Operations',
  width = 252,
  children,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const dragControls = useDragControls();
  const [isDark, setIsDark] = useState(false);

  useMobileSheetLock(mode === 'mobile' && isOverlayOpen);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDark = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncDark();
    const obs = new MutationObserver(syncDark);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (mode === 'docked' || !isOverlayOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-salon-filters-toggle="true"]')) return;
      if (target.closest('[data-adaptive-right-inspector="true"]')) return;
      if (
        target.closest(
          '[data-tahoe-popover-child="true"], [data-salon-validation-popover="true"], [role="listbox"]'
        )
      ) {
        return;
      }
      if (overlayRef.current && overlayRef.current.contains(target)) return;
      onCloseOverlay();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseOverlay();
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mode, isOverlayOpen, onCloseOverlay]);

  if (mode === 'docked') {
    return (
      <AnimatePresence initial={false}>
        {isDockedOpen && (
          <motion.aside
            key="salon-docked-filter-rail"
            initial={{ width: 0, marginRight: 0, opacity: 0, x: -12 }}
            animate={{ width, marginRight: 12, opacity: 1, x: 0 }}
            exit={{ width: 0, marginRight: 0, opacity: 0, x: -12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            aria-label={ariaLabel}
            className="hidden lg:flex lg:flex-col h-fit max-h-full min-h-0 shrink-0 overflow-hidden z-20"
          >
            <div
              style={{ width }}
              className="h-fit max-h-full min-h-0 flex flex-col rounded-2xl salon-tahoe-drawer-glass overflow-hidden"
            >
              {children}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  if (mode === 'overlay') {
    return (
      <AnimatePresence>
        {isOverlayOpen && (
          <motion.aside
            ref={overlayRef}
            key="salon-tahoe-overlay-filters"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 top-[58px] origin-top-left z-40 w-[264px] max-w-[calc(100%-0.5rem)] h-fit max-h-[calc(100%-66px)] min-h-0 flex flex-col rounded-2xl salon-tahoe-drawer-glass-floating overflow-hidden"
          >
            {children}
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  if (!isMounted || typeof document === 'undefined') return null;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOverlayOpen && (
          <motion.div
            key="salon-mobile-filter-sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onCloseOverlay}
            style={{ paddingBottom: 'var(--keyboard-inset, 0px)' }}
            className={`${isDark ? 'dark' : ''} lg:hidden fixed inset-0 z-[120] bg-black/[0.20] dark:bg-black/[0.38] touch-none flex items-end sm:items-center justify-center p-0 sm:p-4`}
          >
            <motion.div
              ref={overlayRef}
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              data-salon-mobile-modal="true"
              data-paged-form-root="true"
              initial={{ y: '100%', opacity: 0.96 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.96 }}
              transition={SALON_FILTER_RAIL_SPRING}
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 500) {
                  onCloseOverlay();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-[420px] sm:mx-auto h-fit max-h-[calc(100dvh-env(safe-area-inset-top)-var(--keyboard-inset,0px)-0.75rem)] sm:max-h-[calc(100dvh-env(safe-area-inset-top)-var(--keyboard-inset,0px)-2rem)] min-h-0 flex flex-col rounded-t-[24px] rounded-b-none sm:rounded-[24px] salon-tahoe-drawer-glass-floating overflow-hidden pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] sm:pb-0 text-slate-900 dark:text-zinc-100"
            >
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="sm:hidden pt-3 pb-2 min-h-[36px] flex justify-center items-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                aria-hidden="true"
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
              </div>
              <div
                data-salon-sheet-content="true"
                className="flex flex-col flex-1 min-h-0 overflow-hidden overscroll-contain"
              >
                {children}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};

interface SalonToolbarBarProps {
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
  compactThreshold?: number;
  nowrap?: boolean;
  workspaceId?: WorkspaceId;
  onWidthChange?: (width: number) => void;
}

/**
 * Slim single-surface toolbar container matching Salon Inventory's quiet bar rhythm,
 * automatically broadcasting compact mode when drawers or viewport width squeeze the bar.
 */
export const SalonToolbarBar: React.FC<SalonToolbarBarProps> = ({
  children,
  className = '',
  compact,
  compactThreshold = 680,
  nowrap = false,
  workspaceId = 'salon-os-workspace',
  onWidthChange,
}) => {
  const sanitized = className.replace(/\bflex-wrap\b/g, '').trim();
  const barRef = useRef<HTMLDivElement>(null);
  const onWidthChangeRef = useRef(onWidthChange);
  const [measuredWidth, setMeasuredWidth] = useState<number>(1280);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const layout = useAdaptiveWorkspaceLayout(workspaceId);

  useEffect(() => {
    onWidthChangeRef.current = onWidthChange;
  }, [onWidthChange]);

  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) {
        setMeasuredWidth((prev) => (prev === w ? prev : w));
        onWidthChangeRef.current?.(w);
      }
    };
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const isBarCompact = Boolean(
    compact ?? (layout.isToolbarCompact || (measuredWidth > 0 && measuredWidth < compactThreshold))
  );

  return (
    <ToolbarCompactProvider value={{ isCompact: isBarCompact, onSearchExpandedChange: setIsSearchExpanded }}>
      <div
        ref={barRef}
        data-toolbar-compact={isBarCompact ? 'true' : 'false'}
        data-toolbar-search-open={isSearchExpanded ? 'true' : 'false'}
        className="@container relative z-30 w-full min-w-0 shrink-0"
      >
        <div
          className={`salon-toolbar-track p-2 rounded-2xl salon-tahoe-toolbar flex ${
            isSearchExpanded && measuredWidth > 0 && measuredWidth < 640
              ? 'flex-wrap'
              : (isBarCompact && measuredWidth >= 680) || nowrap
                ? 'flex-nowrap'
                : 'flex-wrap @[680px]:flex-nowrap'
          } items-center justify-between gap-2 min-w-0 max-w-full ${sanitized}`}
        >
          {children}
        </div>
      </div>
    </ToolbarCompactProvider>
  );
};

interface SalonToolbarSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  compact?: boolean;
  surface?: 'default' | 'toolbar';
  className?: string;
  enableSlashShortcut?: boolean;
  ariaLabel?: string;
}

/**
 * Compact toolbar search field with clear button, optional `/` keyboard shortcut,
 * and automatic icon-only collapse when drawers constrain toolbar width.
 */
export const SalonToolbarSearch: React.FC<SalonToolbarSearchProps> = ({
  value,
  onChange,
  placeholder,
  compact,
  className = '',
  enableSlashShortcut = true,
  ariaLabel,
}) => {
  const { isCompact: toolbarCompact, onSearchExpandedChange } = useToolbarCompactContext();
  const isCompact = compact ?? toolbarCompact;
  const cleanPlaceholder = placeholder.replace(/\.{2,}$/, '').trim();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isCompactExpanded, setIsCompactExpanded] = useState(false);

  const showCollapsedTrigger = isCompact && !isCompactExpanded && value.trim() === '';

  useEffect(() => {
    onSearchExpandedChange?.(isCompact && !showCollapsedTrigger);
    return () => onSearchExpandedChange?.(false);
  }, [isCompact, showCollapsedTrigger, onSearchExpandedChange]);

  useEffect(() => {
    if (!isCompactExpanded) return;
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(raf);
  }, [isCompactExpanded]);

  useEffect(() => {
    if (!enableSlashShortcut) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      if (isCompact) {
        setIsCompactExpanded(true);
        window.requestAnimationFrame(() => inputRef.current?.focus());
      } else {
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableSlashShortcut, isCompact]);

  if (showCollapsedTrigger) {
    return (
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={() => {
          setIsCompactExpanded(true);
          window.requestAnimationFrame(() => inputRef.current?.focus());
        }}
        data-tahoe-tooltip={ariaLabel || cleanPlaceholder}
        aria-label={ariaLabel || cleanPlaceholder}
        className="tahoe-touch-target relative h-8 w-8 rounded-xl salon-tahoe-search-trigger inline-flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white"
      >
        <Search className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div
      className={`group/search relative flex items-center h-8 rounded-xl salon-tahoe-search-well transition-all duration-150 min-w-0 ${
        isCompact
          ? 'flex-1 @[520px]:flex-initial @[520px]:w-56 max-w-full'
          : className || 'flex-1 min-w-0 max-w-[320px]'
      }`}
    >
      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-hover/search:text-slate-600 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-hover/search:text-zinc-300 dark:group-focus-within/search:text-zinc-200 pointer-events-none transition-colors duration-150" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (isCompact && value.trim() === '') {
            setIsCompactExpanded(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (value) onChange('');
            if (isCompact) setIsCompactExpanded(false);
            inputRef.current?.blur();
          }
        }}
        placeholder={cleanPlaceholder}
        aria-label={ariaLabel || cleanPlaceholder}
        className={`w-full h-full pl-8 ${
          value || isCompact ? 'pr-8' : 'pr-3'
        } rounded-xl bg-transparent border-0 text-base md:text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none font-sans`}
      />
      {(value || isCompact) && (
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              if (isCompact) setIsCompactExpanded(false);
            }}
            aria-label={value ? 'Clear search' : 'Close search'}
            data-tahoe-tooltip={value ? 'Clear search' : 'Close search'}
            className="relative w-5 h-5 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-2.5 h-2.5 stroke-[2.5]" />
          </button>
        </div>
      )}
    </div>
  );
};

interface SalonToolbarIconButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  badgeCount?: number;
  title?: string;
  className?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}

/**
 * Borderless icon-only utility action that reveals its full label on hover.
 */
export const SalonToolbarIconButton: React.FC<SalonToolbarIconButtonProps> = ({
  icon,
  label,
  onClick,
  isActive = false,
  disabled = false,
  badgeCount,
  title,
  className = '',
  buttonRef,
}) => {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={title || label}
      data-tahoe-tooltip={title || label}
      aria-pressed={isActive || undefined}
      className={`tahoe-touch-target relative h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors duration-150 select-none cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
        isActive
          ? 'bg-slate-900/10 dark:bg-white/14 text-slate-950 dark:text-white font-semibold'
          : 'text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10'
      } ${className}`}
    >
      <span className="relative inline-flex items-center justify-center shrink-0">
        {icon}
        {badgeCount !== undefined && badgeCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 bg-rose-500 text-white text-[9.5px] font-semibold rounded-full flex items-center justify-center tabular-nums shadow-2xs">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </span>
    </button>
  );
};

export interface SalonToolbarOverflowActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  badgeCount?: number;
  hidden?: boolean;
  title?: string;
}

export interface SalonToolbarOverflowViewToggle {
  value: string;
  layoutId: string;
  ariaLabel?: string;
  onChange: (next: string) => void;
  options: Array<{
    value: string;
    label: string;
    icon: React.ReactNode;
    title?: string;
    enableAtlasDoubleClick?: boolean;
  }>;
}

interface SalonToolbarOverflowMenuProps {
  items: SalonToolbarOverflowActionItem[];
  viewToggle?: SalonToolbarOverflowViewToggle;
  compact?: boolean;
  label?: string;
  hoverHighlightTone?: 'mint' | 'default';
}

/**
 * Renders secondary toolbar icons and view switcher inline when spacious,
 * collapsing them into a crisp 3-dots (`...`) Tahoe dropdown menu when compact.
 * Supports double-clicking the Grid View icon to toggle Atlas Zoom View seamlessly.
 */
export const SalonToolbarOverflowMenu: React.FC<SalonToolbarOverflowMenuProps> = ({
  items,
  viewToggle,
  compact,
  label = 'More actions & views',
  hoverHighlightTone = 'mint',
}) => {
  const menuHoverClass =
    hoverHighlightTone === 'default'
      ? 'hover:bg-slate-900/[0.06] hover:text-slate-950 dark:hover:bg-white/[0.12] dark:hover:text-white'
      : 'hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950';
  const menuIconHoverClass =
    hoverHighlightTone === 'default'
      ? 'group-hover:text-slate-800 dark:group-hover:text-white'
      : 'group-hover:text-slate-950 dark:group-hover:text-slate-950';
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; isDark: boolean }>({
    left: 0,
    top: 0,
    isDark: false,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const latestViewToggleRef = useRef<SalonToolbarOverflowViewToggle | undefined>(viewToggle);

  useEffect(() => {
    latestViewToggleRef.current = viewToggle;
  }, [viewToggle]);

  const visibleItems = items.filter((item) => !item.hidden);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleScroll = () => setIsOpen(false);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  const activeSegmentValue = viewToggle
    ? viewToggle.value === 'atlas'
      ? 'grid'
      : viewToggle.value
    : '';

  if (!isCompact) {
    return (
      <>
        {visibleItems.map((item) => (
          <SalonToolbarIconButton
            key={item.id}
            icon={item.icon}
            label={item.label}
            title={item.title || item.label}
            onClick={item.onClick}
            isActive={item.isActive}
            disabled={item.disabled}
            badgeCount={item.badgeCount}
          />
        ))}
        {viewToggle && (
          <SalonSegmentedControl
            layoutId={viewToggle.layoutId}
            ariaLabel={viewToggle.ariaLabel || 'View layout'}
            compact={false}
            equalWidth={false}
            className="w-fit self-start shrink-0"
            buttonClassName="w-7 px-0"
            value={activeSegmentValue}
            onChange={(next) => {
              const current = latestViewToggleRef.current;
              if (!current) return;
              // Do not exit Atlas on the first click of a double-click onto the active Grid segment
              if (next === 'grid' && current.value === 'atlas') return;
              current.onChange(next);
            }}
            options={viewToggle.options.map((opt) => {
              const supportsAtlas = Boolean(opt.enableAtlasDoubleClick);
              const isAtlasActive = viewToggle.value === 'atlas';
              return {
                value: opt.value,
                title: supportsAtlas
                  ? isAtlasActive
                    ? 'Atlas Zoom View (Double-click for Card Grid)'
                    : 'Grid View (Double-click for Atlas Zoom)'
                  : opt.title || opt.label,
                ariaLabel: opt.label,
                label:
                  supportsAtlas && isAtlasActive ? (
                    <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    opt.icon
                  ),
                onDoubleClick: supportsAtlas
                  ? () => {
                      const current = latestViewToggleRef.current;
                      if (!current) return;
                      current.onChange(current.value === 'atlas' ? 'grid' : 'atlas');
                    }
                  : undefined,
              };
            })}
          />
        )}
      </>
    );
  }

  if (visibleItems.length === 0 && !viewToggle) return null;

  const toggleMenu = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (!btnRef.current || typeof window === 'undefined') return;
    const rect = btnRef.current.getBoundingClientRect();
    const isDark = Boolean(
      btnRef.current.closest('.dark') || document.documentElement.classList.contains('dark')
    );
    const vpHeight = window.visualViewport?.height ?? window.innerHeight;
    const dockReserve = window.innerWidth < 1024 ? 86 : 12;
    const estWidth = 216;
    const left = Math.max(8, Math.min(rect.right - estWidth, window.innerWidth - estWidth - 8));
    const top = Math.max(8, Math.min(vpHeight - 220 - dockReserve, rect.bottom + 6));
    setCoords({ left, top, isDark });
    setIsOpen(true);
  };

  const hasAtlasOption = Boolean(
    viewToggle?.options.some((opt) => opt.enableAtlasDoubleClick || opt.value === 'grid')
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggleMenu}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        data-tahoe-tooltip={label}
        data-toolbar-overflow-trigger="true"
        className={`tahoe-touch-target relative h-8 w-8 rounded-xl border inline-flex items-center justify-center transition-colors duration-150 select-none cursor-pointer shrink-0 ${
          isOpen
            ? 'bg-[#eef1f6] dark:bg-white/[0.15] border-slate-300/95 dark:border-white/25 text-slate-900 dark:text-white shadow-2xs'
            : 'bg-slate-50/85 hover:bg-slate-100 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border-slate-200/80 dark:border-white/12 text-slate-700 dark:text-zinc-200'
        }`}
      >
        <MoreHorizontal className="w-4 h-4 shrink-0" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={coords.isDark ? 'dark' : ''}>
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              style={{
                position: 'fixed',
                left: `${coords.left}px`,
                top: `${coords.top}px`,
                zIndex: 260,
              }}
              className={`min-w-[208px] max-w-[min(260px,calc(100vw-1rem))] max-h-[calc(100dvh-6.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-1.5 ${TAHOE_GLASS_MENU_SURFACE} text-xs space-y-0.5 select-none animate-in fade-in zoom-in-95 duration-120`}
            >
              {viewToggle && (
                <>
                  {viewToggle.options.map((opt) => {
                    const active = opt.value === viewToggle.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          viewToggle.onChange(opt.value);
                          setIsOpen(false);
                        }}
                        className={`group w-full px-2.5 py-2 [@media(pointer:coarse)]:min-h-[44px] rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? `bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-[#0f766e] dark:text-teal-300 ${menuHoverClass}`
                            : `font-medium text-slate-700 dark:text-zinc-200 ${menuHoverClass}`
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0 truncate">
                          <span className={`shrink-0 text-slate-500 dark:text-zinc-400 ${menuIconHoverClass}`}>
                            {opt.icon}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {active && (
                          <Check className={`w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-teal-300 ${menuIconHoverClass}`} />
                        )}
                      </button>
                    );
                  })}
                  {hasAtlasOption &&
                    viewToggle.options.some((o) => o.enableAtlasDoubleClick) && (
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={viewToggle.value === 'atlas'}
                        onClick={() => {
                          viewToggle.onChange('atlas');
                          setIsOpen(false);
                        }}
                        className={`group w-full px-2.5 py-2 [@media(pointer:coarse)]:min-h-[44px] rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          viewToggle.value === 'atlas'
                            ? `bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-[#0f766e] dark:text-teal-300 ${menuHoverClass}`
                            : `font-medium text-slate-700 dark:text-zinc-200 ${menuHoverClass}`
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0 truncate">
                          <span className={`shrink-0 text-slate-500 dark:text-zinc-400 ${menuIconHoverClass}`}>
                            <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                          </span>
                          <span className="truncate">Atlas Zoom View</span>
                        </span>
                        {viewToggle.value === 'atlas' && (
                          <Check className={`w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-teal-300 ${menuIconHoverClass}`} />
                        )}
                      </button>
                    )}
                  {visibleItems.length > 0 && (
                    <div className="my-1 border-t border-slate-200/75 dark:border-white/10" />
                  )}
                </>
              )}

              {visibleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    item.onClick();
                    setIsOpen(false);
                  }}
                  className={`group w-full px-2.5 py-2 [@media(pointer:coarse)]:min-h-[44px] rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    item.isActive
                      ? `bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-[#0f766e] dark:text-teal-300 ${menuHoverClass}`
                      : `font-medium text-slate-700 dark:text-zinc-200 ${menuHoverClass}`
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <span className={`shrink-0 text-slate-500 dark:text-zinc-400 ${menuIconHoverClass}`}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.title || item.label}</span>
                  </span>
                  {item.badgeCount !== undefined && item.badgeCount > 0 && (
                    <span className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface SalonFilterPopoverProps {
  activeCount: number;
  onReset?: () => void;
  align?: 'left' | 'right';
  label?: string;
  children: React.ReactNode;
}

/**
 * Toolbar filter button opening a translucent Tahoe floating popover for multi-field filtering.
 */
export const SalonFilterPopover: React.FC<SalonFilterPopoverProps> = ({
  activeCount,
  onReset,
  align = 'left',
  label = 'Filters',
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-tahoe-popover-child="true"], [role="listbox"]')) return;
      if (containerRef.current && !containerRef.current.contains(target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
          isOpen || activeCount > 0
            ? 'bg-slate-100 dark:bg-white/[0.1] text-slate-900 dark:text-white border-slate-300 dark:border-white/20 shadow-2xs'
            : 'bg-white dark:bg-[#14161c]/95 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-white/[0.08]'
        }`}
      >
        <Funnel className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
        <span>{label}</span>
        {activeCount > 0 && (
          <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            {activeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={label}
          className={`absolute top-full mt-2 ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${TAHOE_GLASS_MENU_SURFACE} rounded-2xl p-3.5 w-72 max-w-[calc(100vw-2rem)] z-50 space-y-3`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              {label}
            </span>
            {activeCount > 0 && onReset && (
              <button
                type="button"
                onClick={onReset}
                className="text-[11.5px] font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          <div className="space-y-2.5">{children}</div>
        </div>
      )}
    </div>
  );
};

interface SalonToolbarPrimaryButtonProps {
  icon?: React.ReactNode;
  label: string;
  mobileLabel?: string;
  compact?: boolean;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
}

/**
 * Prominent primary action button pinned on the trailing edge of a Salon toolbar.
 */
export const SalonToolbarPrimaryButton: React.FC<SalonToolbarPrimaryButtonProps> = ({
  icon,
  label,
  mobileLabel,
  compact,
  onClick,
  isActive = false,
  disabled = false,
  title,
  className = '',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-tahoe-tooltip={title || label}
      aria-label={title || label}
      className={`tahoe-touch-target relative h-8 ${
        isCompact && icon ? 'w-8 px-0' : isCompact ? 'min-w-[32px] px-2.5' : 'px-3'
      } rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center shadow-2xs transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
        isActive ? 'ring-2 ring-teal-500/35 ring-offset-1 dark:ring-offset-[#14161c]' : ''
      } ${className}`}
    >
      {icon}
      {isCompact ? (
        !icon ? (
          <span className="whitespace-nowrap">{mobileLabel || label}</span>
        ) : null
      ) : mobileLabel ? (
        <>
          <span className="sm:hidden ml-1.5 whitespace-nowrap">{mobileLabel}</span>
          <span className="hidden sm:inline ml-1.5 whitespace-nowrap">{label}</span>
        </>
      ) : (
        <span className="ml-1.5 whitespace-nowrap">{label}</span>
      )}
    </button>
  );
};

export const SALON_LIST_PAGE_SIZE = 15;

export interface SalonGridBreakpointRule {
  minWidth: number;
  cols: number;
}

/** Canonical container-query column ladder shared across full-width Salon OS card grids. */
export const SALON_STANDARD_GRID_BREAKPOINTS: readonly SalonGridBreakpointRule[] = [
  { minWidth: 460, cols: 2 },
  { minWidth: 700, cols: 3 },
  { minWidth: 1060, cols: 4 },
];

/** Canonical Tailwind `@container` classes matching `SALON_STANDARD_GRID_BREAKPOINTS` with perimeter ring & hover shadow clearance. */
export const SALON_STANDARD_GRID_COLS_CLASS =
  'grid grid-cols-1 @[460px]:grid-cols-2 @[700px]:grid-cols-3 @[1060px]:grid-cols-4 gap-2.5 px-0.5 pt-1 pb-2.5';

/** Roomy `< lg` mobile & portrait-tablet stack grid stepping from 1 column on phones to 2 columns at `>= 500px`. */
export const SALON_MOBILE_CARD_GRID_CLASS =
  'lg:hidden grid grid-cols-1 min-[500px]:grid-cols-2 gap-2';

export interface SalonDynamicPageSizeOptions {
  viewMode?: 'table' | 'grid' | 'list' | 'atlas';
  isFilterRailDocked?: boolean;
  isRightInspectorOpen?: boolean;
  hasKpiRow?: boolean;
  extraTopOffset?: number;
  tableRowHeight?: number;
  gridCardHeight?: number;
  maxGridCols?: 2 | 3 | 4;
  /** Live canvas element housing the grid or table for true container-measured pagination. */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Exact CSS `@container` min-width -> column count thresholds matching the rendered grid. */
  gridBreakpoints?: readonly SalonGridBreakpointRule[];
  /** Fallback card height when `< lg` (1024px) stacked mobile/tablet list cards render instead of desktop table rows. */
  mobileCardHeight?: number;
  /** Minimum grid rows to preserve before dropping below 2 rows when space reasonably permits. */
  minRows?: number;
  /** Fraction of an extra grid row's pitch allowed as slight vertical scroll to avoid empty half-pages. */
  rowFillTolerance?: number;
  /** Fraction of an extra desktop table row allowed as slight vertical scroll to avoid empty space below tables. */
  tableFillTolerance?: number;
  /** Fallback bottom chrome height reserved for pagination footer when sibling measurement is unavailable. */
  footerReservePx?: number;
  /** Optional tab/subview key so ResizeObserver re-attaches cleanly when switching sub-views. */
  layoutKey?: string | number;
  /** Opt-in atomic Frame-0 target projection + 290ms animation freeze to eliminate mid-slide layout glitches. */
  deterministicTransition?: boolean;
  /** Width tier of the docked right inspector (`compact` | `standard` | `wide`) for deterministic Frame-0 projection. */
  rightInspectorSize?: 'compact' | 'standard' | 'wide';
  /** Enclosing workspace root DOM ID (defaults to `'salon-os-workspace'`). */
  workspaceId?: WorkspaceId;
}

interface CanvasCalibration {
  chromeX: number | null;
  chromeYKpiOpen: number | null;
  chromeYKpiClosed: number | null;
  kpiDelta: number;
}

interface RestingCanvasSnapshot {
  containerWidth: number;
  containerHeight: number | null;
  itemHeight: number | null;
  actualGridCols: number | null;
}

interface MeasuredCanvasMetrics {
  layoutSig: string;
  containerWidth: number | null;
  containerHeight: number | null;
  viewportWidth: number;
  viewportHeight: number;
  windowWidth: number;
  windowHeight: number;
  itemHeight: number | null;
  tableHeaderHeight: number | null;
  gapY: number;
  padY: number;
  actualGridCols: number | null;
  itemHeightByMode?: Record<string, number>;
  restingCache?: Record<string, RestingCanvasSnapshot>;
  calibration?: CanvasCalibration;
}

function readDomNavExpanded(): boolean {
  if (typeof document === 'undefined') return true;
  const drawer = document.querySelector('[data-testid="features-drawer"]');
  return drawer ? drawer.getAttribute('data-expanded') !== 'false' : true;
}

function readDomPipoOpen(): boolean {
  if (typeof document === 'undefined') return false;
  const bento = document.getElementById('tharo-bento-viewport');
  if (bento?.getAttribute('data-pipo-open') === 'true') return true;
  const pipo = document.querySelector('[data-testid="pipo-ai-drawer"]');
  return pipo?.getAttribute('data-open') === 'true';
}

function resolveTargetDrawerWidths(
  winW: number,
  isNavExpanded: boolean,
  isPipoOpen: boolean,
  isFilterDocked: boolean,
  isRightDocked: boolean,
  rightSize: 'compact' | 'standard' | 'wide' = 'standard'
) {
  const navW = winW >= 1024 ? (isNavExpanded ? 224 : 56) : 0;
  const pipoW = !isPipoOpen ? 0 : winW >= 1536 ? 392 : winW >= 1280 ? 368 : winW >= 640 ? 348 : 0;
  const filterW = winW >= 1024 && isFilterDocked ? 264 : 0;
  const rightBase =
    rightSize === 'wide'
      ? winW >= 1280
        ? 372
        : 336
      : rightSize === 'compact'
      ? winW >= 1280
        ? 310
        : 288
      : winW >= 1280
      ? 344
      : 312;
  const rightW = winW >= 1024 && isRightDocked ? rightBase + 12 : 0;
  return { navW, pipoW, filterW, rightW };
}

function getMedianNumber(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function resolveColsFromBreakpoints(
  width: number,
  maxGridCols: 2 | 3 | 4,
  gridBreakpoints?: readonly SalonGridBreakpointRule[]
): number {
  if (gridBreakpoints && gridBreakpoints.length > 0) {
    let matchedCols = 1;
    for (const rule of gridBreakpoints) {
      if (width >= rule.minWidth && rule.cols > matchedCols) {
        matchedCols = rule.cols;
      }
    }
    return Math.min(maxGridCols, Math.max(1, matchedCols));
  }
  if (maxGridCols === 2) {
    return width >= 560 ? 2 : 1;
  }
  if (maxGridCols === 4) {
    return width >= 1060 ? 4 : width >= 700 ? 3 : width >= 460 ? 2 : 1;
  }
  return width >= 700 ? 3 : width >= 460 ? 2 : 1;
}

function findVisibleGridElement(root: HTMLElement): HTMLElement | null {
  const queue: HTMLElement[] = [root];
  let visited = 0;
  while (queue.length > 0 && visited < 24) {
    const node = queue.shift()!;
    visited += 1;
    const style = window.getComputedStyle(node);
    if (style.display === 'none') continue;
    if (node !== root && style.display === 'grid' && node.offsetHeight > 0) {
      return node;
    }
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i];
      if (child instanceof HTMLElement) queue.push(child);
    }
  }
  return null;
}

function sampleCanvasDomMetrics(
  container: HTMLElement | null,
  isGridView: boolean,
  tableRowHeight: number,
  gridCardHeight: number,
  mobileCardHeight: number,
  layoutSig: string,
  workspaceId: WorkspaceId = 'salon-os-workspace'
): MeasuredCanvasMetrics {
  const viewport = document.getElementById('tharo-bento-viewport');
  const vpRect = viewport?.getBoundingClientRect();
  const viewportWidth = vpRect && vpRect.width > 0 ? Math.round(vpRect.width) : window.innerWidth;
  const viewportHeight = vpRect && vpRect.height > 0 ? Math.round(vpRect.height) : window.innerHeight;
  const windowWidth = Math.round(window.innerWidth);
  const windowHeight = Math.round(window.innerHeight);

  if (!container || !container.isConnected) {
    return {
      layoutSig,
      containerWidth: null,
      containerHeight: null,
      viewportWidth,
      viewportHeight,
      windowWidth,
      windowHeight,
      itemHeight: null,
      tableHeaderHeight: null,
      gapY: 12,
      padY: 0,
      actualGridCols: null,
    };
  }

  const rect = container.getBoundingClientRect();
  if (rect.width <= 0) {
    return {
      layoutSig,
      containerWidth: null,
      containerHeight: null,
      viewportWidth,
      viewportHeight,
      windowWidth,
      windowHeight,
      itemHeight: null,
      tableHeaderHeight: null,
      gapY: 12,
      padY: 0,
      actualGridCols: null,
    };
  }

  const cs = window.getComputedStyle(container);
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const padT = parseFloat(cs.paddingTop) || 0;
  const padB = parseFloat(cs.paddingBottom) || 0;
  const containerWidth = Math.max(0, Math.round(container.clientWidth - padL - padR));

  // Derive available vertical height from viewport/workspace top-to-bottom bounds so < lg natural
  // flow never oscillates with child scrollHeight, while respecting >= lg bounded flex containers.
  const workspaceEl =
    container.closest<HTMLElement>('[id$="-workspace"]') ||
    document.getElementById(workspaceId) ||
    document.getElementById('salon-os-workspace');
  const wsRect = workspaceEl?.getBoundingClientRect();
  const vpTop = vpRect ? vpRect.top : 0;
  const vpBottom = vpRect && vpRect.height > 0 ? Math.min(vpRect.bottom, window.innerHeight) : window.innerHeight;
  const shellBottom =
    wsRect && wsRect.height > 0 ? Math.min(vpBottom, Math.round(wsRect.bottom)) : vpBottom;
  const siblingFooter = container.nextElementSibling instanceof HTMLElement ? container.nextElementSibling : null;
  const siblingH = siblingFooter ? siblingFooter.getBoundingClientRect().height : 0;
  const footerReserve = siblingH > 20 && siblingH < 110 ? Math.round(siblingH + 8) : 14;
  const topRelativeToVp = rect.top - vpTop + (viewport?.scrollTop ?? 0);
  const effectiveTopOffset =
    window.innerWidth >= 1024
      ? Math.max(0, rect.top)
      : Math.min(Math.max(110, topRelativeToVp), Math.round(viewportHeight * 0.56));
  const mobileDockClearance = window.innerWidth >= 1024 ? 0 : 86;
  const boundedVpHeight = Math.max(
    220,
    Math.round(
      (window.innerWidth >= 1024 ? shellBottom : window.innerHeight - mobileDockClearance) -
        effectiveTopOffset -
        footerReserve
    )
  );
  const isBoundedFlexScroller =
    window.innerWidth >= 1024 &&
    (cs.overflowY === 'auto' ||
      cs.overflowY === 'scroll' ||
      (cs.overflowY === 'hidden' && parseFloat(cs.flexGrow || '0') > 0)) &&
    container.clientHeight > 120 &&
    container.clientHeight <= boundedVpHeight + 24;
  const containerHeight = isBoundedFlexScroller ? Math.round(container.clientHeight) : boundedVpHeight;

  let itemHeight: number | null = null;
  let tableHeaderHeight: number | null = null;
  let gapY = isGridView ? 12 : 0;
  let padY = Math.round(padT + padB);
  let actualGridCols: number | null = null;

  if (isGridView) {
    const gridEl = findVisibleGridElement(container);
    if (gridEl) {
      const gridStyle = window.getComputedStyle(gridEl);
      gapY = Math.round(parseFloat(gridStyle.rowGap) || parseFloat(gridStyle.gap) || 12);
      const gridPadT = parseFloat(gridStyle.paddingTop) || 0;
      const gridPadB = parseFloat(gridStyle.paddingBottom) || 0;
      const parentEl = gridEl.parentElement;
      const wrapperPadY =
        parentEl && parentEl !== container
          ? (parseFloat(window.getComputedStyle(parentEl).paddingTop) || 0) +
            (parseFloat(window.getComputedStyle(parentEl).paddingBottom) || 0)
          : 0;
      padY = Math.round(padT + padB + gridPadT + gridPadB + wrapperPadY);

      const templateCols = gridStyle.gridTemplateColumns?.trim();
      if (templateCols && templateCols !== 'none') {
        const trackCount = templateCols.split(/\s+/).filter(Boolean).length;
        if (trackCount >= 1 && trackCount <= 6) {
          actualGridCols = trackCount;
        }
      }

      const rawHeights: number[] = [];
      for (let i = 0; i < gridEl.children.length; i += 1) {
        const child = gridEl.children[i];
        if (!(child instanceof HTMLElement)) continue;
        const h = child.getBoundingClientRect().height;
        const w = child.getBoundingClientRect().width;
        if (h >= 68 && h <= 420 && (actualGridCols === 1 || w < gridEl.clientWidth * 0.85)) {
          rawHeights.push(Math.round(h));
        }
      }
      const medianH = getMedianNumber(rawHeights);
      if (medianH !== null) {
        const minClamp = Math.max(76, Math.round((gridCardHeight || 150) * 0.7));
        const maxClamp = Math.round((gridCardHeight || 150) * 1.65);
        itemHeight = Math.min(maxClamp, Math.max(minClamp, medianH));
      }
    }
  } else {
    const isMobileList = window.innerWidth < 1024;
    if (isMobileList) {
      gapY = 8;
      const mobileCardHeights: number[] = [];
      const findCards = (node: HTMLElement, depth: number) => {
        if (depth > 3) return;
        const style = window.getComputedStyle(node);
        if (style.display === 'none') return;
        if (style.display === 'grid' && node !== container) {
          const tpl = style.gridTemplateColumns?.trim();
          if (tpl && tpl !== 'none') {
            const tracks = tpl.split(/\s+/).filter(Boolean).length;
            if (tracks >= 1 && tracks <= 3) actualGridCols = tracks;
          }
          const cg = parseFloat(style.rowGap) || parseFloat(style.gap) || 0;
          if (cg >= 4 && cg <= 20) gapY = Math.round(cg);
        }
        for (let i = 0; i < node.children.length; i += 1) {
          const child = node.children[i];
          if (!(child instanceof HTMLElement)) continue;
          const childStyle = window.getComputedStyle(child);
          if (childStyle.display === 'none' || child.tagName === 'TABLE') continue;
          if (childStyle.display === 'grid') {
            findCards(child, depth + 1);
            continue;
          }
          const h = child.getBoundingClientRect().height;
          if (h >= 64 && h <= 260 && child.children.length >= 1) {
            mobileCardHeights.push(Math.round(h));
          } else if (child.children.length > 0) {
            const cg = parseFloat(childStyle.rowGap) || parseFloat(childStyle.gap) || 0;
            if (cg >= 4 && cg <= 20) gapY = Math.round(cg);
            findCards(child, depth + 1);
          }
        }
      };
      findCards(container, 0);
      const medianMobileH = getMedianNumber(mobileCardHeights);
      const fallbackMob = mobileCardHeight || Math.max(96, (tableRowHeight || 58) * 1.8);
      itemHeight =
        medianMobileH !== null
          ? Math.min(220, Math.max(70, medianMobileH))
          : fallbackMob;
    } else {
      const table = container.querySelector('table');
      if (table && table.offsetHeight > 0) {
        const thead = table.querySelector('thead');
        if (thead) {
          const th = Math.round(thead.getBoundingClientRect().height);
          if (th >= 28 && th <= 84) tableHeaderHeight = th;
        }
        const rows = Array.from(table.querySelectorAll('tbody tr'));
        const rowHeights = rows
          .map((row) => Math.round(row.getBoundingClientRect().height))
          .filter((h) => h >= 36 && h <= 160);
        const medianRowH = getMedianNumber(rowHeights);
        if (medianRowH !== null) {
          itemHeight = Math.min(
            Math.round((tableRowHeight || 60) * 2.1),
            Math.max(40, medianRowH)
          );
        }
      }
    }
  }

  return {
    layoutSig,
    containerWidth,
    containerHeight,
    viewportWidth,
    viewportHeight,
    windowWidth,
    windowHeight,
    itemHeight,
    tableHeaderHeight,
    gapY,
    padY,
    actualGridCols,
  };
}

/**
 * Dynamically calculates how many rows or cards comfortably fit in the active
 * canvas container across drawer states (filters, add/edit inspector, feature rail,
 * Pipo AI), KPI toggles, sub-tabs, and mobile card lists.
 */
export function useSalonDynamicPageSize({
  viewMode = 'table',
  isFilterRailDocked = false,
  isRightInspectorOpen = false,
  hasKpiRow = false,
  extraTopOffset = 0,
  tableRowHeight = 60,
  gridCardHeight = 190,
  maxGridCols = 3,
  containerRef,
  gridBreakpoints,
  mobileCardHeight = 128,
  minRows = 2,
  rowFillTolerance = 0.75,
  tableFillTolerance = 0.85,
  footerReservePx = 12,
  layoutKey,
  deterministicTransition = false,
  rightInspectorSize = 'standard',
  workspaceId = 'salon-os-workspace',
}: SalonDynamicPageSizeOptions = {}): number {
  const isGridView = viewMode === 'grid' || viewMode === 'atlas';
  const breakpointKey = gridBreakpoints
    ? gridBreakpoints.map((rule) => `${rule.minWidth}:${rule.cols}`).join(',')
    : '';

  const isRightInspectorOpenRef = useRef(isRightInspectorOpen);
  useEffect(() => {
    isRightInspectorOpenRef.current = isRightInspectorOpen;
  }, [isRightInspectorOpen]);

  const [shellState, setShellState] = useState<{ navExpanded: boolean; pipoOpen: boolean }>({
    navExpanded: true,
    pipoOpen: false,
  });

  useEffect(() => {
    if (!deterministicTransition || typeof window === 'undefined') return;
    const syncShell = (forcedPipo?: boolean) => {
      const nextNav = readDomNavExpanded();
      const nextPipo = typeof forcedPipo === 'boolean' ? forcedPipo : readDomPipoOpen();
      setShellState((prev) =>
        prev.navExpanded === nextNav && prev.pipoOpen === nextPipo
          ? prev
          : { navExpanded: nextNav, pipoOpen: nextPipo }
      );
    };
    const rafId = window.requestAnimationFrame(() => syncShell());

    const handlePipoEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ isOpen?: boolean }>).detail;
      syncShell(typeof detail?.isOpen === 'boolean' ? detail.isOpen : undefined);
    };

    const obs =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => syncShell())
        : null;
    const featuresDrawer = document.querySelector('[data-testid="features-drawer"]');
    const bentoEl = document.getElementById('tharo-bento-viewport');
    const pipoEl = document.querySelector('[data-testid="pipo-ai-drawer"]');
    if (obs) {
      if (featuresDrawer) {
        obs.observe(featuresDrawer, { attributes: true, attributeFilter: ['data-expanded'] });
      }
      if (bentoEl) {
        obs.observe(bentoEl, { attributes: true, attributeFilter: ['data-pipo-open'] });
      }
      if (pipoEl) {
        obs.observe(pipoEl, { attributes: true, attributeFilter: ['data-open'] });
      }
    }
    window.addEventListener(PIPO_STATE_EVENT, handlePipoEvent);
    return () => {
      window.cancelAnimationFrame(rafId);
      obs?.disconnect();
      window.removeEventListener(PIPO_STATE_EVENT, handlePipoEvent);
    };
  }, [deterministicTransition]);

  // Exclude transient Right Inspector state so opening/closing a card drawer NEVER alters pageSize or shuffles cards
  const layoutSig = deterministicTransition
    ? `${layoutKey ?? ''}|${isGridView ? 'g' : 't'}|${isFilterRailDocked ? 1 : 0}|n${shellState.navExpanded ? 1 : 0}|p${shellState.pipoOpen ? 1 : 0}|${hasKpiRow ? 1 : 0}`
    : `${layoutKey ?? ''}|${isGridView ? 'g' : 't'}|${isFilterRailDocked ? 1 : 0}|${hasKpiRow ? 1 : 0}`;

  const [metrics, setMetrics] = useState<MeasuredCanvasMetrics>({
    layoutSig,
    containerWidth: null,
    containerHeight: null,
    viewportWidth: 1280,
    viewportHeight: 800,
    windowWidth: 1280,
    windowHeight: 800,
    itemHeight: null,
    tableHeaderHeight: null,
    gapY: isGridView ? 12 : 0,
    padY: 0,
    actualGridCols: null,
    itemHeightByMode: {},
    restingCache: {},
    calibration: {
      chromeX: null,
      chromeYKpiOpen: null,
      chromeYKpiClosed: null,
      kpiDelta: 116,
    },
  });

  const prevLayoutSigRef = useRef<string | null>(null);
  const prevIsGridRef = useRef<boolean>(isGridView);
  const prevLayoutKeyRef = useRef<string | number | undefined>(layoutKey);
  const freezeUntilRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const viewport = document.getElementById('tharo-bento-viewport');
    let observedContainer: HTMLElement | null = containerRef?.current ?? null;
    let observedTable: HTMLElement | null = null;
    let rafId: number | null = null;
    let debounceTimer: number | null = null;
    let settleTimer: number | null = null;
    let hasSampledCurrentMode = false;
    let lastSampledTotalItems: number | null = null;
    let adjustedForTotalItems: number | null = null;

    const readPaginationMeta = (root: HTMLElement | null) => {
      const scope =
        root?.closest<HTMLElement>('[id$="-workspace"]') ||
        document.getElementById(workspaceId) ||
        document.getElementById('salon-os-workspace');
      const el = scope?.querySelector<HTMLElement>('[data-salon-current-page]');
      if (!el) return { currentPage: null as number | null, totalItems: null as number | null };
      const pg = Number(el.getAttribute('data-salon-current-page'));
      const tot = Number(el.getAttribute('data-salon-total-items'));
      return {
        currentPage: Number.isFinite(pg) && pg > 0 ? pg : null,
        totalItems: Number.isFinite(tot) && tot >= 0 ? tot : null,
      };
    };

    const commitMeasurement = () => {
      rafId = null;
      const liveContainer = containerRef?.current ?? null;
      if (liveContainer && liveContainer !== observedContainer && observer) {
        observer.observe(liveContainer);
        observedContainer = liveContainer;
      }
      const liveTable = !isGridView
        ? Array.from(liveContainer?.querySelectorAll<HTMLElement>('table') ?? []).find(
            (t) => t.offsetHeight > 0
          ) ?? null
        : null;
      if (liveTable !== observedTable && observer) {
        if (observedTable) observer.unobserve(observedTable);
        if (liveTable) observer.observe(liveTable);
        observedTable = liveTable;
      }
      const { currentPage: activeDomPage, totalItems: activeDomTotal } =
        readPaginationMeta(liveContainer);
      const rightOpenNow = isRightInspectorOpenRef.current;
      const nextRaw = sampleCanvasDomMetrics(
        liveContainer,
        isGridView,
        tableRowHeight,
        gridCardHeight,
        mobileCardHeight,
        layoutSig,
        workspaceId
      );
      const restingKey = `${layoutSig}|w${nextRaw.windowWidth}x${nextRaw.windowHeight}`;

      setMetrics((prev) => {
        const cachedResting = prev.restingCache?.[restingKey];
        const prevCache = prev.itemHeightByMode ?? {};

        // While the Right Inspector drawer is open, preserve the settled resting closed-drawer geometry
        // so column reflow (e.g. 4 -> 3 cols) never shrinks pageSize or shifts card indices.
        if (rightOpenNow && cachedResting && prev.layoutSig === layoutSig) {
          return prev;
        }

        let resolvedContainerW = nextRaw.containerWidth;
        let resolvedContainerH = nextRaw.containerHeight;
        let resolvedCols = nextRaw.actualGridCols;
        let resolvedItemH = nextRaw.itemHeight;

        if (rightOpenNow) {
          if (cachedResting) {
            resolvedContainerW = cachedResting.containerWidth;
            resolvedCols = cachedResting.actualGridCols;
            resolvedContainerH = cachedResting.containerHeight ?? resolvedContainerH;
            resolvedItemH = cachedResting.itemHeight ?? resolvedItemH;
          } else if (nextRaw.containerWidth !== null && nextRaw.windowWidth >= 1024) {
            const wsRoot =
              containerRef?.current?.closest<HTMLElement>('[id$="-workspace"]') ||
              document.getElementById(workspaceId) ||
              document.getElementById('salon-os-workspace');
            const dockedAside = wsRoot?.querySelector<HTMLElement>(
              '[data-paged-form-root="true"]'
            );
            const dockedW = dockedAside ? Math.round(dockedAside.getBoundingClientRect().width) : 0;
            if (dockedW > 0 && dockedAside && window.getComputedStyle(dockedAside).position !== 'fixed' && window.getComputedStyle(dockedAside).position !== 'absolute') {
              resolvedContainerW = nextRaw.containerWidth + dockedW + 12;
              resolvedCols = null;
            }
          }
        }

        const itemCacheKey = `${layoutKey ?? ''}|${isGridView ? 'g' : 't'}|${nextRaw.viewportWidth < 1024 ? 'm' : 'd'}`;
        const colCacheKey =
          deterministicTransition && isGridView && resolvedCols !== null
            ? `${itemCacheKey}|c${resolvedCols}`
            : itemCacheKey;

        const cached = prevCache[colCacheKey] ?? prevCache[itemCacheKey];
        let stabilizedItemH = resolvedItemH;
        let nextCache = prevCache;
        const driftTolerance = nextRaw.viewportWidth >= 1024 ? 8 : 6;

        if (stabilizedItemH !== null) {
          hasSampledCurrentMode = true;
          const quantized = Math.round(stabilizedItemH / 4) * 4;
          const isPageOne = activeDomPage === null || activeDomPage === 1;
          const canAdjustForDataset =
            isPageOne &&
            (activeDomTotal === null || adjustedForTotalItems !== activeDomTotal);
          if (cached === undefined) {
            stabilizedItemH = quantized;
            nextCache = {
              ...prevCache,
              [itemCacheKey]: prevCache[itemCacheKey] ?? quantized,
              [colCacheKey]: quantized,
            };
            if (activeDomTotal !== null) lastSampledTotalItems = activeDomTotal;
          } else if (
            Math.abs(quantized - cached) <= driftTolerance ||
            !canAdjustForDataset
          ) {
            // Lock sampled baseline across page turns so multi-line card content never flips pageSize
            stabilizedItemH = cached;
            if (prevCache[colCacheKey] === undefined) {
              nextCache = { ...prevCache, [colCacheKey]: cached };
            }
          } else {
            stabilizedItemH = quantized;
            nextCache = {
              ...prevCache,
              [itemCacheKey]: quantized,
              [colCacheKey]: quantized,
            };
            if (activeDomTotal !== null) {
              adjustedForTotalItems = activeDomTotal;
              lastSampledTotalItems = activeDomTotal;
            }
          }
        } else if (cached !== undefined) {
          stabilizedItemH = cached;
        }

        let nextRestingCache = prev.restingCache ?? {};
        if (!rightOpenNow && resolvedContainerW !== null && resolvedContainerW > 0) {
          const prevSnap = nextRestingCache[restingKey];
          if (
            !prevSnap ||
            Math.abs(prevSnap.containerWidth - resolvedContainerW) > 2 ||
            Math.abs((prevSnap.containerHeight ?? -1) - (resolvedContainerH ?? -1)) > 4 ||
            prevSnap.actualGridCols !== resolvedCols ||
            prevSnap.itemHeight !== stabilizedItemH
          ) {
            nextRestingCache = {
              ...nextRestingCache,
              [restingKey]: {
                containerWidth: resolvedContainerW,
                containerHeight: resolvedContainerH,
                itemHeight: stabilizedItemH,
                actualGridCols: resolvedCols,
              },
            };
          }
        }

        let nextCal = prev.calibration ?? {
          chromeX: null,
          chromeYKpiOpen: null,
          chromeYKpiClosed: null,
          kpiDelta: 116,
        };
        if (
          deterministicTransition &&
          !rightOpenNow &&
          resolvedContainerW !== null &&
          resolvedContainerW > 0 &&
          nextRaw.windowWidth >= 1024
        ) {
          const { navW, pipoW, filterW } = resolveTargetDrawerWidths(
            nextRaw.windowWidth,
            shellState.navExpanded,
            shellState.pipoOpen,
            isFilterRailDocked,
            false,
            rightInspectorSize
          );
          const rawChromeX =
            nextRaw.windowWidth - navW - pipoW - filterW - resolvedContainerW;
          const validChromeX =
            rawChromeX >= 12 && rawChromeX <= 200 ? Math.round(rawChromeX) : nextCal.chromeX;
          const rawChromeY =
            resolvedContainerH !== null && resolvedContainerH > 120
              ? Math.round(nextRaw.windowHeight - resolvedContainerH)
              : null;
          const nextKpiOpen =
            hasKpiRow && rawChromeY !== null ? rawChromeY : nextCal.chromeYKpiOpen;
          const nextKpiClosed =
            !hasKpiRow && rawChromeY !== null ? rawChromeY : nextCal.chromeYKpiClosed;
          const nextKpiDelta =
            nextKpiOpen !== null &&
            nextKpiClosed !== null &&
            nextKpiOpen - nextKpiClosed >= 64 &&
            nextKpiOpen - nextKpiClosed <= 220
              ? nextKpiOpen - nextKpiClosed
              : nextCal.kpiDelta;
          if (
            validChromeX !== nextCal.chromeX ||
            nextKpiOpen !== nextCal.chromeYKpiOpen ||
            nextKpiClosed !== nextCal.chromeYKpiClosed ||
            nextKpiDelta !== nextCal.kpiDelta
          ) {
            nextCal = {
              chromeX: validChromeX,
              chromeYKpiOpen: nextKpiOpen,
              chromeYKpiClosed: nextKpiClosed,
              kpiDelta: nextKpiDelta,
            };
          }
        }

        const next: MeasuredCanvasMetrics = {
          ...nextRaw,
          containerWidth: resolvedContainerW,
          containerHeight: resolvedContainerH,
          actualGridCols: resolvedCols,
          itemHeight: stabilizedItemH,
          itemHeightByMode: nextCache,
          restingCache: nextRestingCache,
          calibration: nextCal,
        };

        const unchanged =
          prev.layoutSig === next.layoutSig &&
          prev.viewportWidth === next.viewportWidth &&
          prev.viewportHeight === next.viewportHeight &&
          prev.windowWidth === next.windowWidth &&
          prev.windowHeight === next.windowHeight &&
          prev.actualGridCols === next.actualGridCols &&
          Math.abs((prev.containerWidth ?? -1) - (next.containerWidth ?? -1)) <= 2 &&
          Math.abs((prev.containerHeight ?? -1) - (next.containerHeight ?? -1)) <= 4 &&
          Math.abs((prev.itemHeight ?? -1) - (next.itemHeight ?? -1)) <= 4 &&
          Math.abs((prev.tableHeaderHeight ?? -1) - (next.tableHeaderHeight ?? -1)) <= 2 &&
          prev.gapY === next.gapY &&
          prev.padY === next.padY &&
          prev.itemHeightByMode === next.itemHeightByMode &&
          prev.restingCache === next.restingCache &&
          prev.calibration === next.calibration;
        return unchanged ? prev : next;
      });
    };

    const scheduleImmediate = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(commitMeasurement);
    };

    const scheduleDebounced = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      const remainingFreeze = deterministicTransition ? freezeUntilRef.current - Date.now() : 0;
      const delay = remainingFreeze > 0 ? remainingFreeze + 20 : 110;
      debounceTimer = window.setTimeout(scheduleImmediate, delay);
    };

    const isAnimatedFilterOrKpiTransition =
      deterministicTransition &&
      prevLayoutSigRef.current !== null &&
      prevLayoutSigRef.current !== layoutSig &&
      prevLayoutKeyRef.current === layoutKey &&
      prevIsGridRef.current === isGridView;

    prevLayoutSigRef.current = layoutSig;
    prevLayoutKeyRef.current = layoutKey;
    prevIsGridRef.current = isGridView;

    if (isAnimatedFilterOrKpiTransition) {
      freezeUntilRef.current = Date.now() + 260;
      settleTimer = window.setTimeout(scheduleImmediate, 260);
    } else {
      scheduleImmediate();
      settleTimer = window.setTimeout(scheduleImmediate, 220);
    }

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleDebounced);
      if (viewport) observer.observe(viewport);
      if (observedContainer) {
        observer.observe(observedContainer);
        if (!isGridView) {
          const initialTable =
            Array.from(observedContainer.querySelectorAll<HTMLElement>('table')).find(
              (t) => t.offsetHeight > 0
            ) ?? null;
          if (initialTable) {
            observer.observe(initialTable);
            observedTable = initialTable;
          }
        }
      }
      const workspaceShell =
        observedContainer?.closest<HTMLElement>('[id$="-workspace"]') ||
        document.getElementById(workspaceId) ||
        document.getElementById('salon-os-workspace');
      if (workspaceShell && workspaceShell !== viewport) observer.observe(workspaceShell);
    }

    let mutationObs: MutationObserver | null = null;
    const mutationTarget =
      observedContainer ||
      document.getElementById(workspaceId) ||
      document.getElementById('salon-os-workspace');
    if (mutationTarget && typeof MutationObserver !== 'undefined') {
      mutationObs = new MutationObserver(() => {
        if (!hasSampledCurrentMode) {
          scheduleDebounced();
        } else {
          mutationObs?.disconnect();
        }
      });
      mutationObs.observe(mutationTarget, { childList: true, subtree: true });
    }

    window.addEventListener('resize', scheduleDebounced);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      observer?.disconnect();
      mutationObs?.disconnect();
      window.removeEventListener('resize', scheduleDebounced);
    };
  }, [
    containerRef,
    isGridView,
    isFilterRailDocked,
    hasKpiRow,
    extraTopOffset,
    tableRowHeight,
    gridCardHeight,
    mobileCardHeight,
    maxGridCols,
    breakpointKey,
    layoutKey,
    layoutSig,
    deterministicTransition,
    rightInspectorSize,
    workspaceId,
    shellState.navExpanded,
    shellState.pipoOpen,
  ]);

  const isSameLayoutSig = metrics.layoutSig === layoutSig;
  const {
    containerWidth: rawContainerWidth,
    containerHeight: rawContainerHeight,
    viewportWidth,
    viewportHeight,
    windowWidth,
    windowHeight,
    itemHeight: rawItemHeight,
    tableHeaderHeight: rawTableHeaderHeight,
    gapY: rawGapY,
    padY: rawPadY,
    actualGridCols: rawActualGridCols,
    itemHeightByMode,
    calibration,
  } = metrics;
  const itemCacheKey = `${layoutKey ?? ''}|${isGridView ? 'g' : 't'}|${viewportWidth < 1024 ? 'm' : 'd'}`;
  const cachedItemHeight = itemHeightByMode?.[itemCacheKey] ?? null;
  const isSameVerticalContext = deterministicTransition
    ? metrics.layoutSig.startsWith(`${layoutKey ?? ''}|${isGridView ? 'g' : 't'}|`) &&
      metrics.layoutSig.endsWith(`|${hasKpiRow ? 1 : 0}`)
    : metrics.layoutSig.startsWith(`${layoutKey ?? ''}|${isGridView ? 'g' : 't'}|`) &&
      metrics.layoutSig.endsWith(`|${hasKpiRow ? 1 : 0}`);

  const containerWidth = isSameLayoutSig ? rawContainerWidth : null;
  const containerHeight = isSameVerticalContext ? rawContainerHeight : null;
  const actualGridCols = isSameLayoutSig ? rawActualGridCols : null;
  const gapY = isSameLayoutSig ? rawGapY : isGridView ? 12 : 0;
  const padY = isSameLayoutSig ? rawPadY : 0;
  const tableHeaderHeight = isSameLayoutSig ? rawTableHeaderHeight : isGridView ? 0 : 40;

  let fallbackWidth: number;
  if (deterministicTransition && windowWidth >= 1024) {
    const { navW, pipoW, filterW } = resolveTargetDrawerWidths(
      windowWidth,
      shellState.navExpanded,
      shellState.pipoOpen,
      isFilterRailDocked,
      false,
      rightInspectorSize
    );
    fallbackWidth = Math.max(
      300,
      windowWidth - navW - pipoW - filterW - (calibration?.chromeX ?? 76)
    );
  } else {
    const navRailReserve = viewportWidth >= 1024 ? 224 : 0;
    fallbackWidth = Math.max(
      320,
      viewportWidth - navRailReserve - (isFilterRailDocked ? 264 : 0) - 48
    );
  }
  const effectiveWidth =
    containerWidth !== null && containerWidth > 0 ? containerWidth : fallbackWidth;

  const toolbarHeight = effectiveWidth < 580 ? 88 : 48;
  const fallbackChromeHeight =
    56 + (hasKpiRow ? 104 : 0) + toolbarHeight + (extraTopOffset || 0) + footerReservePx;
  let fallbackHeight = Math.max(240, viewportHeight - fallbackChromeHeight);
  if (deterministicTransition && windowWidth >= 1024 && calibration) {
    if (hasKpiRow) {
      if (calibration.chromeYKpiOpen !== null) {
        fallbackHeight = Math.max(220, windowHeight - calibration.chromeYKpiOpen);
      } else if (calibration.chromeYKpiClosed !== null) {
        fallbackHeight = Math.max(
          220,
          windowHeight - (calibration.chromeYKpiClosed + calibration.kpiDelta)
        );
      }
    } else if (calibration.chromeYKpiClosed !== null) {
      fallbackHeight = Math.max(220, windowHeight - calibration.chromeYKpiClosed);
    } else if (calibration.chromeYKpiOpen !== null) {
      fallbackHeight = Math.max(
        220,
        windowHeight - Math.max(120, calibration.chromeYKpiOpen - calibration.kpiDelta)
      );
    }
  }
  const effectiveHeight =
    containerHeight !== null && containerHeight > 0 ? containerHeight : fallbackHeight;
  const innerHeight = Math.max(180, effectiveHeight - padY);

  if (isGridView) {
    const computedCols = resolveColsFromBreakpoints(effectiveWidth, maxGridCols, gridBreakpoints);
    const cols =
      containerWidth !== null && actualGridCols !== null && gridBreakpoints
        ? Math.min(maxGridCols, actualGridCols)
        : computedCols;

    const colSpecificHeight = deterministicTransition
      ? itemHeightByMode?.[`${itemCacheKey}|c${cols}`] ?? null
      : null;
    const itemHeight = isSameLayoutSig
      ? rawItemHeight ?? colSpecificHeight ?? cachedItemHeight
      : colSpecificHeight ?? cachedItemHeight;

    const cardH = itemHeight ?? (gridCardHeight || 190);
    const rowPitch = cardH + (gapY || 12);
    const rawRows = (innerHeight + (gapY || 12)) / Math.max(80, rowPitch);
    const safeMinRows = innerHeight < 300 ? 1 : minRows;
    const minGate = rawRows >= 1.74 && innerHeight >= 300 ? safeMinRows : 1;
    const rows = Math.max(
      minGate,
      Math.min(8, Math.floor(rawRows + Math.max(rowFillTolerance, 0.2)))
    );
    return Math.max(cols, cols * rows);
  }

  const itemHeight = isSameLayoutSig ? (rawItemHeight ?? cachedItemHeight) : cachedItemHeight;

  const isMobileListViewport =
    containerWidth !== null ? viewportWidth < 1024 : effectiveWidth < 540;
  if (isMobileListViewport) {
    const mobileCols =
      actualGridCols !== null && actualGridCols >= 1 && actualGridCols <= 3
        ? actualGridCols
        : viewportWidth >= 500
        ? 2
        : 1;
    const mobH = itemHeight ?? (mobileCardHeight || Math.max(96, (tableRowHeight || 58) * 1.8));
    const mobPitch = mobH + Math.max(8, gapY || 8);
    const mobRows = Math.max(
      2,
      Math.floor((innerHeight + gapY) / Math.max(72, mobPitch) + Math.max(0.16, rowFillTolerance))
    );
    return Math.max(4, Math.min(mobileCols >= 2 ? 14 : 9, mobRows * mobileCols));
  }

  const rowH = itemHeight ?? (tableRowHeight || 60);
  const headerH = containerWidth !== null ? tableHeaderHeight ?? 44 : 0;
  const bodyHeight = Math.max(140, innerHeight - headerH);
  const rows = Math.floor(
    bodyHeight / Math.max(36, rowH) + Math.max(tableFillTolerance, 0.06)
  );
  return Math.max(4, Math.min(28, rows));
}

/**
 * Slices a filtered list cleanly for Gmail-style pagination while keeping the page number bounded.
 */
export function paginateSalonItems<T>(
  items: T[],
  currentPage: number,
  pageSize: number = SALON_LIST_PAGE_SIZE
): { pagedItems: T[]; safePage: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  return {
    pagedItems: items.slice(startIndex, startIndex + pageSize),
    safePage,
    totalPages,
  };
}

interface SalonListPaginationProps {
  totalItems: number;
  currentPage: number;
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
  onOpenAtlas?: () => void;
  isAtlasMode?: boolean;
  atlasClusterCount?: number;
  compact?: boolean;
  className?: string;
}

/**
 * Compact Gmail-style inline pagination (`1–8 of 152  <  >`), shown whenever a list has items.
 * When Semantic Atlas View is active, seamlessly replaces `< >` controls with the active
 * `N items · M clusters` readout (automatically compacting to `N/M` with a Tahoe hover pill
 * whenever constrained toolbar width risks overlap).
 */
export const SalonListPagination: React.FC<SalonListPaginationProps> = ({
  totalItems,
  currentPage,
  pageSize = SALON_LIST_PAGE_SIZE,
  onPageChange,
  onOpenAtlas,
  isAtlasMode,
  atlasClusterCount,
  compact,
  className = '',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const activeAtlasMeta = useSalonActiveAtlasMeta();
  const isAtlasActive = isAtlasMode ?? Boolean(activeAtlasMeta);

  const [jumpOpen, setJumpOpen] = useState(false);
  const [pageInput, setPageInput] = useState('');
  const [coords, setCoords] = useState<{ left: number; top: number; isDark: boolean }>({
    left: 0,
    top: 0,
    isDark: false,
  });
  const paginationRootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const scrollWorkspaceCanvasToTop = useCallback(() => {
    if (typeof window === 'undefined') return;
    const host =
      paginationRootRef.current?.closest<HTMLElement>('[id$="-workspace"]') ||
      document.getElementById('salon-os-workspace');
    const canvas = host?.querySelector<HTMLElement>('[data-salon-scroll-canvas="true"]');
    if (!canvas) return;
    if (canvas.scrollTop > 0) {
      canvas.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const nestedScrollers = canvas.querySelectorAll<HTMLElement>('[class*="overflow-y-auto"]');
    nestedScrollers.forEach((el) => {
      if (el.scrollTop > 0) {
        el.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }, []);

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);

  useEffect(() => {
    if (!jumpOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setJumpOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJumpOpen(false);
    };
    const handleScroll = (e: Event) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      setJumpOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [jumpOpen]);

  if (totalItems <= 0) return null;

  if (isAtlasActive) {
    const resolvedItems = activeAtlasMeta?.itemCount ?? totalItems;
    const resolvedClusters = atlasClusterCount ?? activeAtlasMeta?.clusterCount ?? 1;
    const fullLabel = `${resolvedItems.toLocaleString('en-IN')} ${
      resolvedItems === 1 ? 'item' : 'items'
    } · ${resolvedClusters.toLocaleString('en-IN')} ${
      resolvedClusters === 1 ? 'cluster' : 'clusters'
    }`;
    const shortLabel = `${resolvedItems.toLocaleString('en-IN')}/${resolvedClusters.toLocaleString(
      'en-IN'
    )}`;

    return (
      <span
        data-tahoe-tooltip={fullLabel}
        aria-label={fullLabel}
        className={`inline-flex items-center justify-center h-7 ${
          isCompact ? 'px-2 text-[11.5px]' : 'px-2.5 text-xs'
        } rounded-xl bg-slate-900/[0.045] dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 font-semibold text-slate-700 dark:text-zinc-200 tabular-nums whitespace-nowrap select-none shrink-0 ${className}`}
      >
        {isCompact ? shortLabel : fullLabel}
      </span>
    );
  }

  const toggleJumpPopover = () => {
    if (totalPages <= 1) return;
    if (jumpOpen) {
      setJumpOpen(false);
      return;
    }
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const isDark = Boolean(
      triggerRef.current.closest('.dark') || document.documentElement.classList.contains('dark')
    );
    const estWidth = 256;
    const vpHeight = window.visualViewport?.height ?? window.innerHeight;
    const dockReserve = window.innerWidth < 1024 ? 86 : 12;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - estWidth - 8));
    const top = Math.max(8, Math.min(vpHeight - 280 - dockReserve, rect.bottom + 6));
    setCoords({ left, top, isDark });
    setPageInput(String(safePage));
    setJumpOpen(true);
  };

  const commitJump = (target: number) => {
    const clamped = Math.min(Math.max(1, Math.round(target)), totalPages);
    onPageChange(clamped);
    setJumpOpen(false);
    scrollWorkspaceCanvasToTop();
  };

  const handleStepPage = (target: number) => {
    const clamped = Math.min(Math.max(1, Math.round(target)), totalPages);
    onPageChange(clamped);
    scrollWorkspaceCanvasToTop();
  };

  // Show up to 24 page chips centered cleanly around safePage
  const maxChips = 24;
  let chipStart = 1;
  let chipEnd = totalPages;
  if (totalPages > maxChips) {
    const half = Math.floor(maxChips / 2);
    chipStart = Math.max(1, safePage - half);
    chipEnd = Math.min(totalPages, chipStart + maxChips - 1);
    if (chipEnd - chipStart + 1 < maxChips) {
      chipStart = Math.max(1, chipEnd - maxChips + 1);
    }
  }
  const pageChips: number[] = [];
  for (let p = chipStart; p <= chipEnd; p++) {
    pageChips.push(p);
  }

  return (
    <div
      ref={paginationRootRef}
      data-salon-current-page={safePage}
      data-salon-total-items={totalItems}
      className={`inline-flex items-center gap-0.5 text-xs text-slate-600 dark:text-zinc-300 tabular-nums shrink-0 ${className}`}
    >
      {totalPages > 1 ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={toggleJumpPopover}
          aria-haspopup="dialog"
          aria-expanded={jumpOpen}
          data-tahoe-tooltip="Jump to any page"
          className="px-1.5 py-0.5 rounded-lg font-medium whitespace-nowrap select-none hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          {start.toLocaleString('en-IN')}–{end.toLocaleString('en-IN')} of{' '}
          {totalItems.toLocaleString('en-IN')}
        </button>
      ) : (
        <span className="px-1.5 font-medium whitespace-nowrap select-none">
          {start.toLocaleString('en-IN')}–{end.toLocaleString('en-IN')} of{' '}
          {totalItems.toLocaleString('en-IN')}
        </span>
      )}
      <button
        type="button"
        disabled={safePage <= 1}
        onClick={() => handleStepPage(safePage - 1)}
        aria-label="Previous page"
        title="Previous page"
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-2 lg:after:hidden"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        disabled={safePage >= totalPages}
        onClick={() => handleStepPage(safePage + 1)}
        aria-label="Next page"
        title="Next page"
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-2 lg:after:hidden"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {jumpOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={coords.isDark ? 'dark' : ''}>
            <div
              ref={popoverRef}
              role="dialog"
              data-salon-mobile-modal="true"
              aria-label="Jump to page"
              style={{
                position: 'fixed',
                left: `${coords.left}px`,
                top: `${coords.top}px`,
                zIndex: 260,
              }}
              className={`w-64 rounded-2xl p-3 ${TAHOE_GLASS_MENU_SURFACE} text-xs space-y-2.5 select-none animate-in fade-in zoom-in-95 duration-120`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Jump to Page
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                  {safePage} / {totalPages}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(pageInput);
                  if (Number.isFinite(parsed) && parsed >= 1) {
                    commitJump(parsed);
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  aria-label="Page number"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/15 text-xs font-medium text-slate-900 dark:text-white tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50"
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Go
                </button>
              </form>

              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => commitJump(1)}
                  className="h-7 rounded-lg text-[11px] font-medium bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 disabled:opacity-35 cursor-pointer"
                >
                  First
                </button>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => commitJump(Math.max(1, safePage - 5))}
                  className="h-7 rounded-lg text-[11px] font-medium bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 disabled:opacity-35 cursor-pointer tabular-nums"
                >
                  −5
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => commitJump(Math.min(totalPages, safePage + 5))}
                  className="h-7 rounded-lg text-[11px] font-medium bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 disabled:opacity-35 cursor-pointer tabular-nums"
                >
                  +5
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => commitJump(totalPages)}
                  className="h-7 rounded-lg text-[11px] font-medium bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 disabled:opacity-35 cursor-pointer"
                >
                  Last
                </button>
              </div>

              <div className="grid grid-cols-6 gap-1 max-h-32 overflow-y-auto scrollbar-none pt-0.5">
                {pageChips.map((p) => {
                  const isActive = p === safePage;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => commitJump(p)}
                      className={`h-7 rounded-lg text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-700 text-white dark:bg-teal-600'
                          : 'bg-white/75 dark:bg-white/[0.05] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>

              {onOpenAtlas && (
                <button
                  type="button"
                  onClick={() => {
                    setJumpOpen(false);
                    onOpenAtlas();
                  }}
                  className="w-full h-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.1] text-[11.5px] font-semibold text-[#0f766e] dark:text-teal-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Open Atlas Zoom View</span>
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export type SalonViewMode = 'table' | 'grid' | 'atlas';

interface SalonViewModeToggleProps {
  value: SalonViewMode;
  onChange: (next: SalonViewMode) => void;
  layoutId: string;
  includeAtlas?: boolean;
  className?: string;
}

/**
 * Compact [ Table | Grid ] view mode switcher matching Apple segmented control geometry.
 * Double-clicking the Grid icon toggles Atlas Zoom View without occupying a 3rd slot.
 */
export const SalonViewModeToggle: React.FC<SalonViewModeToggleProps> = ({
  value,
  onChange,
  layoutId,
  includeAtlas = true,
  className = '',
}) => {
  const latestValueRef = useRef(value);
  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  return (
    <SalonSegmentedControl<'table' | 'grid'>
      layoutId={layoutId}
      ariaLabel="View mode"
      compact={false}
      equalWidth={false}
      className={`w-fit self-start shrink-0 ${className}`.trim()}
      buttonClassName="w-7 px-0"
      value={value === 'atlas' ? 'grid' : value}
      onChange={(next) => {
        if (next === 'grid' && latestValueRef.current === 'atlas') return;
        onChange(next);
      }}
      options={[
        {
          value: 'table',
          title: 'Table View',
          ariaLabel: 'Table View',
          label: <List className="w-3.5 h-3.5 shrink-0" />,
        },
        {
          value: 'grid',
          title: includeAtlas
            ? value === 'atlas'
              ? 'Atlas Zoom View (Double-click for Card Grid)'
              : 'Grid View (Double-click for Atlas Zoom)'
            : 'Grid View',
          ariaLabel: value === 'atlas' ? 'Atlas Zoom View' : 'Grid View',
          label:
            includeAtlas && value === 'atlas' ? (
              <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            ),
          onDoubleClick: includeAtlas
            ? () => onChange(latestValueRef.current === 'atlas' ? 'grid' : 'atlas')
            : undefined,
        },
      ]}
    />
  );
};

interface SalonFilterDisclosureSectionProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  summary?: React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Collapsible sidebar filter group with Apple HIG disclosure chevron and active selection summary.
 */
export const SalonFilterDisclosureSection: React.FC<SalonFilterDisclosureSectionProps> = ({
  title,
  isOpen,
  onToggle,
  summary,
  headerAction,
  children,
}) => (
  <div className="space-y-1 first:border-t-0 first:pt-0 border-t border-slate-300/70 dark:border-white/[0.10] pt-2.5">
    <div className="flex items-center justify-between gap-1.5 px-2.5 py-0.5 rounded-lg hover:bg-white/45 dark:hover:bg-white/[0.04] transition">
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="py-1 text-left text-[11.5px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer select-none truncate"
        >
          {title}
        </button>
        {headerAction && <div className="shrink-0 flex items-center">{headerAction}</div>}
      </div>

      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${title}`}
        className="flex-1 min-w-0 py-1 flex items-center justify-end gap-1.5 text-right cursor-pointer select-none"
      >
        {!isOpen && summary && (
          <span className="text-[11px] font-medium text-[#0f766e] dark:text-teal-300 truncate max-w-[116px]">
            {summary}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
    </div>

    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className="pt-0.5 space-y-0.5">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

export type SalonSortDirection = 'asc' | 'desc';

export interface SalonSortState<F extends string = string> {
  field: F;
  direction: SalonSortDirection;
}

/**
 * Toggles direction on the active sort field, or switches to a new field with its initial direction.
 */
export function toggleSalonSortState<F extends string>(
  prev: SalonSortState<F>,
  field: F,
  initialDirection: SalonSortDirection = 'asc'
): SalonSortState<F> {
  if (prev.field === field) {
    return { field, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { field, direction: initialDirection };
}

interface SalonSortIndicatorProps {
  direction?: SalonSortDirection | null;
  active?: boolean;
  className?: string;
}

/**
 * Unified 3-state sort indicator arrow used across Salon OS table headers.
 */
export const SalonSortIndicator: React.FC<SalonSortIndicatorProps> = ({
  direction = null,
  active = false,
  className = '',
}) => {
  if (direction === 'asc') {
    return (
      <ArrowUp
        aria-hidden="true"
        className={`w-3 h-3 shrink-0 opacity-100 ${className}`}
      />
    );
  }
  if (direction === 'desc') {
    return (
      <ArrowDown
        aria-hidden="true"
        className={`w-3 h-3 shrink-0 opacity-100 ${className}`}
      />
    );
  }
  return (
    <ArrowUpDown
      aria-hidden="true"
      className={`w-3 h-3 shrink-0 transition-opacity ${
        active ? 'opacity-100' : 'opacity-75'
      } ${className}`}
    />
  );
};

interface SalonSortableHeaderProps {
  label: React.ReactNode;
  direction?: SalonSortDirection | null;
  active?: boolean;
  onClick: () => void;
  title?: string;
  className?: string;
}

/**
 * Centered accessible sortable table header button with unified hover and active state.
 */
export const SalonSortableHeader: React.FC<SalonSortableHeaderProps> = ({
  label,
  direction = null,
  active = false,
  onClick,
  title,
  className = '',
}) => {
  const isSorted = Boolean(direction || active);
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex items-center justify-center gap-1 mx-auto hover:text-slate-900 dark:hover:text-white transition cursor-pointer whitespace-nowrap select-none ${
        isSorted ? 'font-semibold' : ''
      } ${className}`}
    >
      <span>{label}</span>
      <SalonSortIndicator direction={direction} active={active} />
    </button>
  );
};

export interface SalonFilterSortOption<T extends string = string> {
  value: T;
  label: string;
  direction?: SalonSortDirection | null;
}

interface SalonFilterSortSectionProps<T extends string = string> {
  title?: string;
  options: readonly SalonFilterSortOption<T>[];
  activeValue: T;
  activeDirection?: SalonSortDirection | null;
  defaultValue?: T;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (value: T) => void;
}

/**
 * Canonical Filter Drawer disclosure section for sorting List, Grid, and Mobile views consistently.
 */
export function SalonFilterSortSection<T extends string = string>({
  title = 'Sort',
  options,
  activeValue,
  activeDirection = null,
  defaultValue,
  isOpen,
  onToggle,
  onSelect,
}: SalonFilterSortSectionProps<T>) {
  const activeOption = options.find((opt) => opt.value === activeValue);
  const resolvedActiveDir = activeOption?.direction ?? activeDirection;
  const dirGlyph = resolvedActiveDir === 'asc' ? ' ↑' : resolvedActiveDir === 'desc' ? ' ↓' : '';
  const summary =
    activeOption && (defaultValue === undefined || activeValue !== defaultValue || resolvedActiveDir)
      ? `${activeOption.label}${dirGlyph}`
      : undefined;

  return (
    <SalonFilterDisclosureSection
      title={title}
      isOpen={isOpen}
      onToggle={onToggle}
      summary={summary}
    >
      {options.map((opt) => {
        const isActive = opt.value === activeValue;
        const optDirection = isActive ? (opt.direction ?? activeDirection) : opt.direction ?? null;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onSelect(opt.value)}
            aria-pressed={isActive}
            className={`w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
              isActive
                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-sm border border-slate-200/70 dark:border-white/[0.08]'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05] border border-transparent'
            }`}
          >
            <span className="truncate pr-2">{opt.label}</span>
            <span className="inline-flex items-center gap-1 shrink-0">
              {isActive && optDirection === 'asc' && (
                <ArrowUp aria-hidden="true" className="w-3 h-3 text-[#0f766e] dark:text-teal-300" />
              )}
              {isActive && optDirection === 'desc' && (
                <ArrowDown aria-hidden="true" className="w-3 h-3 text-[#0f766e] dark:text-teal-300" />
              )}
              {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
            </span>
          </button>
        );
      })}
    </SalonFilterDisclosureSection>
  );
}

export interface SalonEmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  hint: string;
  actionLabel?: string;
  actionIcon?: React.ReactNode;
  onAction?: () => void;
  actionDisabled?: boolean;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  variant?: 'panel' | 'inline';
  className?: string;
}

/**
 * Canonical macOS 26 Tahoe empty state across Salon OS lists, tables, and sub-pages.
 * Supports first-run onboarding ("Add First ...", "Schedule First ...") cleanly separated
 * from filtered empty states ("Clear Filters") so toolbars never duplicate primary CTAs.
 */
export const SalonEmptyState: React.FC<SalonEmptyStateProps> = ({
  icon,
  title,
  hint,
  actionLabel,
  actionIcon,
  onAction,
  actionDisabled = false,
  secondaryLabel,
  onSecondaryAction,
  variant = 'panel',
  className = '',
}) => {
  const cleanTitle = title.replace(/\.+$/, '').trim();
  const cleanHint = hint.replace(/\.+$/, '').trim();

  return (
    <div
      className={`${
        variant === 'panel'
          ? 'p-10 rounded-2xl salon-tahoe-table-shell text-center'
          : 'py-12 px-4 text-center'
      } flex flex-col items-center justify-center gap-3 ${className}`}
    >
      {icon && (
        <div className="w-10 h-10 rounded-2xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
      <div className="space-y-1 max-w-md mx-auto">
        <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
          {cleanTitle}
        </div>
        <p className="text-[12px] text-slate-500 dark:text-zinc-400 leading-relaxed whitespace-normal break-words">
          {cleanHint}
        </p>
      </div>
      {(actionLabel || secondaryLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          {secondaryLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={() => onSecondaryAction()}
              className="h-9 px-3.5 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
            >
              {secondaryLabel}
            </button>
          )}
          {actionLabel && onAction && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={() => onAction()}
              className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {actionIcon ?? <Plus className="w-3.5 h-3.5 shrink-0" />}
              <span>{actionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};


