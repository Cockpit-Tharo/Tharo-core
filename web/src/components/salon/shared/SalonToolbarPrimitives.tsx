'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Funnel,
  Grid3x3,
  LayoutGrid,
  MoreHorizontal,
  Search,
  Table as TableIcon,
  X,
} from 'lucide-react';
import { SalonSegmentedControl } from './SalonSegmentedControl';
import { useSalonActiveAtlasMeta } from './SalonSemanticAtlas';
import {
  TAHOE_GLASS_MENU_SURFACE,
  ToolbarCompactProvider,
  useToolbarCompact,
} from '@/components/shared/ToolbarCompactContext';
import {
  FLOATING_INSPECTOR_OPENED_EVENT,
  useAdaptiveWorkspaceLayout,
  WorkspaceId,
} from '@/hooks/useAdaptiveWorkspaceLayout';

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
  const isDockedOpen = useSyncExternalStore(
    subscribeSalonRailStorage,
    () => {
      try {
        const saved = window.localStorage.getItem(storageKey);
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
      window.localStorage.setItem(storageKey, String(next));
      window.dispatchEvent(new Event(SALON_RAIL_STORAGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, isDockedOpen]);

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
      className={`relative h-8 ${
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
      {!disabled && !effectiveOpen && activeCount > 0 && (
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

  useEffect(() => {
    if (mode === 'docked' || !isOverlayOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-salon-filters-toggle="true"]')) return;
      if (target.closest('[data-adaptive-right-inspector="true"]')) return;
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
              className="h-fit max-h-full min-h-0 flex flex-col rounded-2xl bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 shadow-2xs overflow-hidden"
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
            className="absolute left-0 top-[58px] origin-top-left z-40 w-[264px] max-w-[calc(100%-0.5rem)] h-fit max-h-[calc(100%-66px)] min-h-0 flex flex-col rounded-2xl bg-[#f8fafc]/98 dark:bg-[#181920]/98 backdrop-blur-2xl border border-slate-200/95 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.6)] overflow-hidden"
          >
            {children}
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  if (!isMounted || typeof document === 'undefined') return null;
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return createPortal(
    <AnimatePresence>
      {isOverlayOpen && (
        <motion.div
          key="salon-mobile-filter-sheet"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onCloseOverlay}
          className="fixed inset-0 z-[100] bg-black/[0.08] flex items-end justify-center p-0"
        >
          <motion.div
            ref={overlayRef}
            role="dialog"
            aria-label={ariaLabel}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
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
            className="w-full max-h-[84dvh] flex flex-col rounded-t-[24px] bg-[#f4f6fa]/97 dark:bg-[#14151a]/97 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
              aria-hidden="true"
            >
              <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
            </div>
            <div className="flex flex-col flex-1 min-h-0 max-h-[calc(84dvh-1.75rem)] overflow-hidden">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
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
    <ToolbarCompactProvider value={{ isCompact: isBarCompact }}>
      <div
        ref={barRef}
        data-toolbar-compact={isBarCompact ? 'true' : 'false'}
        className="@container relative z-30 w-full min-w-0 shrink-0"
      >
        <div
          className={`p-2 rounded-2xl bg-white/88 dark:bg-[#14151a]/88 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex ${
            isBarCompact || nowrap ? 'flex-nowrap' : 'flex-wrap @[680px]:flex-nowrap'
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
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const cleanPlaceholder = placeholder.replace(/\.{2,}$/, '').trim();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isCompactExpanded, setIsCompactExpanded] = useState(false);

  const showCollapsedTrigger = isCompact && !isCompactExpanded && value.trim() === '';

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
        onClick={() => {
          setIsCompactExpanded(true);
          window.requestAnimationFrame(() => inputRef.current?.focus());
        }}
        data-tahoe-tooltip={ariaLabel || cleanPlaceholder}
        aria-label={ariaLabel || cleanPlaceholder}
        className="h-8 w-8 rounded-xl salon-tahoe-search-trigger inline-flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white"
      >
        <Search className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div
      className={`group/search relative flex items-center h-8 rounded-xl salon-tahoe-search-well transition-all duration-150 min-w-0 ${
        isCompact
          ? 'w-44 @[520px]:w-56 max-w-full shrink'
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
          value || isCompact ? 'pr-7' : 'pr-3'
        } rounded-xl bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none font-sans`}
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
            className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors cursor-pointer"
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
      className={`relative h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors duration-150 select-none cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed after:content-[''] after:absolute after:-inset-1.5 md:after:hidden ${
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
}) => {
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
    const estWidth = 216;
    const left = Math.max(8, Math.min(rect.right - estWidth, window.innerWidth - estWidth - 8));
    const top = Math.min(window.innerHeight - 220, rect.bottom + 6);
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
        className={`relative h-8 w-8 rounded-xl border inline-flex items-center justify-center transition-colors duration-150 select-none cursor-pointer shrink-0 ${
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
              className={`min-w-[208px] max-w-[260px] rounded-2xl p-1.5 ${TAHOE_GLASS_MENU_SURFACE} text-xs space-y-0.5 select-none animate-in fade-in zoom-in-95 duration-120`}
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
                        className={`group w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-[#0f766e] dark:text-teal-300 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                            : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0 truncate">
                          <span className="shrink-0 text-slate-500 dark:text-zinc-400 group-hover:text-slate-950 dark:group-hover:text-slate-950">
                            {opt.icon}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {active && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-teal-300 group-hover:text-slate-950 dark:group-hover:text-slate-950" />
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
                        className={`group w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          viewToggle.value === 'atlas'
                            ? 'bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-[#0f766e] dark:text-teal-300 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                            : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0 truncate">
                          <span className="shrink-0 text-slate-500 dark:text-zinc-400 group-hover:text-slate-950 dark:group-hover:text-slate-950">
                            <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                          </span>
                          <span className="truncate">Atlas Zoom View</span>
                        </span>
                        {viewToggle.value === 'atlas' && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-teal-300 group-hover:text-slate-950 dark:group-hover:text-slate-950" />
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
                  className={`group w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    item.isActive
                      ? 'bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-[#0f766e] dark:text-teal-300 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                      : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <span className="shrink-0 text-slate-500 dark:text-zinc-400 group-hover:text-slate-950 dark:group-hover:text-slate-950">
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
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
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
      className={`h-8 ${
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

export interface SalonDynamicPageSizeOptions {
  viewMode?: 'table' | 'grid' | 'list' | 'atlas';
  isFilterRailDocked?: boolean;
  isRightInspectorOpen?: boolean;
  hasKpiRow?: boolean;
  extraTopOffset?: number;
  tableRowHeight?: number;
  gridCardHeight?: number;
  maxGridCols?: 2 | 3 | 4;
}

/**
 * Dynamically calculates how many rows or cards comfortably fit in the active
 * viewport space based on Pipo AI drawer width, filter rail docking, split
 * inspector state, and table vs grid view mode.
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
}: SalonDynamicPageSizeOptions = {}): number {
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 800,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const viewport = document.getElementById('tharo-bento-viewport');
    const measure = () => {
      const rect = viewport?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? Math.round(rect.width) : window.innerWidth;
      const height = rect && rect.height > 0 ? Math.round(rect.height) : window.innerHeight;
      setViewportSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );
    };
    const rafId = window.requestAnimationFrame(measure);
    let observer: ResizeObserver | null = null;
    if (viewport && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(viewport);
    }
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const { width: viewportWidth, height: viewportHeight } = viewportSize;
  const availableWidth = Math.max(
    320,
    viewportWidth -
      (isFilterRailDocked ? 266 : 0) -
      (isRightInspectorOpen ? Math.min(420, Math.round(viewportWidth * 0.42)) : 0) -
      32
  );
  const toolbarHeight = availableWidth < 580 ? 88 : 48;
  const chromeHeight = 56 + (hasKpiRow ? 104 : 0) + toolbarHeight + (extraTopOffset || 0) + 56;
  const availableHeight = Math.max(240, viewportHeight - chromeHeight);

  if (viewMode === 'grid' || viewMode === 'atlas') {
    let cols = 1;
    if (maxGridCols === 2) {
      cols = availableWidth >= 560 ? 2 : 1;
    } else if (maxGridCols === 4) {
      cols =
        availableWidth >= 1140
          ? 4
          : availableWidth >= 860
          ? 3
          : availableWidth >= 520
          ? 2
          : 1;
    } else {
      cols = availableWidth >= 860 ? 3 : availableWidth >= 520 ? 2 : 1;
    }
    const rows = Math.max(2, Math.min(6, Math.floor(availableHeight / (gridCardHeight || 190))));
    return cols * rows;
  }

  return Math.max(4, Math.min(18, Math.floor(availableHeight / (tableRowHeight || 60))));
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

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
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - estWidth - 8));
    const top = Math.min(window.innerHeight - 280, rect.bottom + 6);
    setCoords({ left, top, isDark });
    setPageInput(String(safePage));
    setJumpOpen(true);
  };

  const commitJump = (target: number) => {
    const clamped = Math.min(Math.max(1, Math.round(target)), totalPages);
    onPageChange(clamped);
    setJumpOpen(false);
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
        onClick={() => onPageChange(safePage - 1)}
        aria-label="Previous page"
        title="Previous page"
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        disabled={safePage >= totalPages}
        onClick={() => onPageChange(safePage + 1)}
        aria-label="Next page"
        title="Next page"
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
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
          label: <TableIcon className="w-3.5 h-3.5 shrink-0" />,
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

