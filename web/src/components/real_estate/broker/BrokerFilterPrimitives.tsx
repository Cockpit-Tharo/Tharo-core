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
  MoreHorizontal,
  Search,
  X,
} from 'lucide-react';
import {
  TAHOE_GLASS_MENU_SURFACE,
  ToolbarCompactProvider,
  useToolbarCompact,
} from '@/components/shared/ToolbarCompactContext';
import {
  FLOATING_INSPECTOR_OPENED_EVENT,
  useAdaptiveWorkspaceLayout,
  type WorkspaceId,
} from '@/hooks/useAdaptiveWorkspaceLayout';
import { BrokerSegmentedControl } from './BrokerTahoePrimitives';

export type BrokerFilterWorkspaceMode = 'docked' | 'overlay' | 'mobile';

const emptySubscribe = () => () => {};
const BROKER_RAIL_STORAGE_EVENT = 'tharo-broker-rail-storage';
const subscribeBrokerRailStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(BROKER_RAIL_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(BROKER_RAIL_STORAGE_EVENT, callback);
  };
};

const BROKER_FILTER_RAIL_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

export interface BrokerFilterController {
  mode: BrokerFilterWorkspaceMode;
  canvasWidth: number;
  isDockedOpen: boolean;
  isInlineDocked: boolean;
  isOverlayOpen: boolean;
  isFilterVisible: boolean;
  isToolbarCompact: boolean;
  isPipoOpen: boolean;
  isDualDrawerSearchInToolbar: boolean;
  isPipoWithOverlayDrawers: boolean;
  isSearchCompact: boolean;
  showToolbarSearch: boolean;
  showDrawerSearch: boolean;
  toggleFilters: () => void;
  closeOverlay: () => void;
}

/**
 * Adaptive Left Filter controller bound to `#broker-os-workspace`:
 * - Spacious desktop (>= 1020px, Pipo closed): Inline docked left rail (`252px`).
 * - Pipo AI open or constrained desktop (`< 1020px`, `>= 680px`): Floating Tahoe Glass popup overlay.
 * - Mobile (`< 680px`): Swipe-to-dismiss bottom sheet.
 */
export function useBrokerFilterController(
  storageKey: string,
  defaultOpen: boolean,
  isRightInspectorOpen: boolean = false,
  workspaceId: WorkspaceId = 'broker-os-workspace'
): BrokerFilterController {
  const isDockedOpen = useSyncExternalStore(
    subscribeBrokerRailStorage,
    () => {
      try {
        const saved = window.localStorage.getItem(storageKey);
        if (saved === 'true') return true;
        if (saved === 'false') return false;
      } catch {
        // Ignore storage restrictions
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
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const prevModeRef = useRef<BrokerFilterWorkspaceMode>(mode);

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
      window.dispatchEvent(new Event(BROKER_RAIL_STORAGE_EVENT));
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

interface BrokerFiltersToggleButtonProps {
  isOpen: boolean;
  onClick: () => void;
  activeCount?: number;
  compact?: boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
}

/**
 * Standardized rounded-xl specular Liquid Glass Filters toggle button
 * matching Salon Schedule (`<Funnel /> Filters`, `<X />` when open in overlay/mobile).
 */
export const BrokerFiltersToggleButton: React.FC<BrokerFiltersToggleButtonProps> = ({
  isOpen,
  onClick,
  activeCount = 0,
  compact,
  disabled = false,
  label,
  className = '',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const effectiveOpen = !disabled && isOpen;
  const showIconOnly = isCompact || effectiveOpen;
  const resolvedLabel =
    label || (disabled ? 'No filters available' : effectiveOpen ? 'Hide Filters Panel' : 'Filters');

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
      className={`relative h-8 min-h-[36px] sm:min-h-0 ${
        effectiveOpen ? 'w-8 px-0' : isCompact ? 'px-2.5' : 'px-3'
      } rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 shrink-0 select-none ${
        disabled
          ? 'bg-slate-100/80 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/[0.07] text-slate-400 dark:text-zinc-500 opacity-65 cursor-not-allowed'
          : effectiveOpen || activeCount > 0
            ? 'bg-[#eef1f6] dark:bg-white/[0.14] border-slate-300/90 dark:border-white/20 text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] cursor-pointer'
            : 'bg-[#f1f4f9]/85 hover:bg-[#e8ecf4] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 cursor-pointer'
      } ${className}`}
    >
      {effectiveOpen ? (
        <X className="w-3.5 h-3.5 shrink-0 text-slate-700 dark:text-zinc-200" />
      ) : (
        <Funnel
          className={`w-3.5 h-3.5 shrink-0 ${
            disabled ? 'text-slate-400 dark:text-zinc-500' : 'text-slate-600 dark:text-zinc-300'
          }`}
        />
      )}
      {!showIconOnly && <span className="whitespace-nowrap">Filters</span>}
      {!disabled && !effectiveOpen && activeCount > 0 && (
        <span className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
          {activeCount}
        </span>
      )}
    </button>
  );
};

interface BrokerAdaptiveFilterDrawerProps {
  mode: BrokerFilterWorkspaceMode;
  isDockedOpen: boolean;
  isOverlayOpen: boolean;
  onCloseOverlay: () => void;
  ariaLabel?: string;
  width?: number;
  children: React.ReactNode;
}

/**
 * Adaptive Left Filter container supporting inline docked rail on spacious desktop,
 * unobscured Tahoe Liquid Glass floating overlay when Pipo AI / Split Inspector constrains width,
 * and swipeable bottom sheet on compact viewports (`< 680px`).
 */
export const BrokerAdaptiveFilterDrawer: React.FC<BrokerAdaptiveFilterDrawerProps> = ({
  mode,
  isDockedOpen,
  isOverlayOpen,
  onCloseOverlay,
  ariaLabel = 'Property Filters',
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
            key="broker-docked-filter-rail"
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
            key="broker-tahoe-overlay-filters"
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
          key="broker-mobile-filter-sheet"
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
            transition={BROKER_FILTER_RAIL_SPRING}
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

interface BrokerToolbarBarProps {
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
  nowrap?: boolean;
  workspaceId?: WorkspaceId;
  onWidthChange?: (width: number) => void;
}

/**
 * Single-row floating Tahoe Liquid Glass upper toolbar container with
 * automatic ResizeObserver width tracking and compaction broadcast.
 */
export const BrokerToolbarBar: React.FC<BrokerToolbarBarProps> = ({
  children,
  className = '',
  compact,
  nowrap = false,
  workspaceId = 'broker-os-workspace',
  onWidthChange,
}) => {
  const sanitized = className.replace(/\bflex-wrap\b/g, '').trim();
  const barRef = useRef<HTMLDivElement>(null);
  const onWidthChangeRef = useRef(onWidthChange);
  const [measuredWidth, setMeasuredWidth] = useState(1280);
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
    compact ?? (layout.isToolbarCompact || (measuredWidth > 0 && measuredWidth < 680))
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
            isBarCompact || nowrap ? 'flex-nowrap' : 'flex-nowrap'
          } items-center justify-between gap-2 min-w-0 max-w-full ${sanitized}`}
        >
          {children}
        </div>
      </div>
    </ToolbarCompactProvider>
  );
};

interface BrokerToolbarSearchProps {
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
 * Compact search box supporting `/` focus shortcut when inside open Filter drawer
 * and single-icon compact expansion inside constrained toolbars.
 */
export const BrokerToolbarSearch: React.FC<BrokerToolbarSearchProps> = ({
  value,
  onChange,
  placeholder,
  compact,
  surface = 'default',
  className = '',
  enableSlashShortcut = true,
  ariaLabel,
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  void surface;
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
          : className || 'flex-1 min-w-[135px] sm:min-w-[175px] @[640px]:min-w-[210px] max-w-[320px]'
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
            <X className="w-2.5 h-2.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export interface BrokerToolbarOverflowActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  tooltip?: string;
}

export interface BrokerToolbarOverflowViewToggle {
  value: string;
  layoutId: string;
  ariaLabel?: string;
  onChange: (next: string) => void;
  options: Array<{
    value: string;
    label: string;
    icon: React.ReactNode;
  }>;
}

interface BrokerToolbarIconButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  tooltip?: string;
  className?: string;
}

const BrokerToolbarUtilityButton: React.FC<BrokerToolbarIconButtonProps> = ({
  icon,
  label,
  onClick,
  isActive = false,
  disabled = false,
  tooltip,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={tooltip || label}
    data-tahoe-tooltip={tooltip || label}
    aria-pressed={isActive || undefined}
    className={`relative h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors duration-150 select-none cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed after:content-[''] after:absolute after:-inset-1.5 md:after:hidden ${
      isActive
        ? 'bg-slate-900/10 dark:bg-white/14 text-slate-950 dark:text-white font-semibold'
        : 'text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10'
    } ${className}`}
  >
    {icon}
  </button>
);

interface BrokerToolbarOverflowMenuProps {
  items: BrokerToolbarOverflowActionItem[];
  viewToggle?: BrokerToolbarOverflowViewToggle;
  compact?: boolean;
  alwaysMenu?: boolean;
  label?: string;
}

/**
 * Renders secondary toolbar icons and view switcher inline when spacious,
 * collapsing them into a crisp `...` Tahoe dropdown menu when compact or `alwaysMenu` is set.
 */
export const BrokerToolbarOverflowMenu: React.FC<BrokerToolbarOverflowMenuProps> = ({
  items,
  viewToggle,
  compact,
  alwaysMenu = false,
  label = 'More actions & views',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const useMenu = Boolean(alwaysMenu || isCompact);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; isDark: boolean }>({
    left: 0,
    top: 0,
    isDark: false,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

  if (!useMenu) {
    return (
      <>
        {visibleItems.map((item) => (
          <BrokerToolbarUtilityButton
            key={item.id}
            icon={item.icon}
            label={item.label}
            tooltip={item.tooltip || item.label}
            onClick={item.onClick}
            isActive={item.isActive}
            disabled={item.disabled}
          />
        ))}
        {viewToggle && (
          <div className="inline-flex items-center h-8 p-[3px] rounded-xl salon-tahoe-track shrink-0">
            {viewToggle.options.map((opt) => {
              const active = opt.value === viewToggle.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => viewToggle.onChange(opt.value)}
                  aria-label={opt.label}
                  data-tahoe-tooltip={opt.label}
                  aria-pressed={active}
                  className={`relative h-[26px] w-7 rounded-[9px] inline-flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'salon-tahoe-thumb text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {opt.icon}
                </button>
              );
            })}
          </div>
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
    const estWidth = 224;
    const left = Math.max(8, Math.min(rect.right - estWidth, window.innerWidth - estWidth - 8));
    const top = Math.min(window.innerHeight - 280, rect.bottom + 6);
    setCoords({ left, top, isDark });
    setIsOpen(true);
  };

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
              className={`min-w-[216px] max-w-[268px] rounded-2xl p-1.5 ${TAHOE_GLASS_MENU_SURFACE} text-xs space-y-0.5 select-none animate-in fade-in zoom-in-95 duration-120`}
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
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0 truncate">
                          <span className="shrink-0 text-slate-500 dark:text-zinc-400">
                            {opt.icon}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {active && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                        )}
                      </button>
                    );
                  })}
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
                    if (item.disabled) return;
                    item.onClick();
                    setIsOpen(false);
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    item.isActive
                      ? 'bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold text-emerald-700 dark:text-emerald-300'
                      : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <span className="shrink-0 text-slate-500 dark:text-zinc-400">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.tooltip || item.label}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface BrokerToolbarPrimaryButtonProps {
  icon?: React.ReactNode;
  label: string;
  mobileLabel?: string;
  compact?: boolean;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  tooltip?: string;
  className?: string;
}

/**
 * Prominent trailing primary action button for Channel Partner OS toolbars,
 * highlighting on active drawer open and collapsing cleanly when compact.
 */
export const BrokerToolbarPrimaryButton: React.FC<BrokerToolbarPrimaryButtonProps> = ({
  icon,
  label,
  mobileLabel,
  compact,
  onClick,
  isActive = false,
  disabled = false,
  tooltip,
  className = '',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-tahoe-tooltip={tooltip || label}
      aria-label={tooltip || label}
      className={`h-8 ${
        isCompact && icon ? 'w-8 px-0' : isCompact ? 'min-w-[32px] px-2.5' : 'px-3'
      } rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center shadow-2xs transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
        isActive ? 'ring-2 ring-emerald-500/35 ring-offset-1 dark:ring-offset-[#14151a]' : ''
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

interface BrokerFilterDisclosureSectionProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  summary?: React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Collapsible sidebar filter group with Apple HIG disclosure chevron and active summary.
 */
export const BrokerFilterDisclosureSection: React.FC<BrokerFilterDisclosureSectionProps> = ({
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
          className="py-1 text-left text-[11.5px] font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer select-none truncate"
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
          <span className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300 truncate max-w-[116px]">
            {summary}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0 transition-transform duration-200 ${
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

export interface BrokerListPaginationProps {
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

/**
 * Compact Gmail-style inline pagination (`1–N of M < >`) inside upper toolbars.
 */
export const BrokerListPagination: React.FC<BrokerListPaginationProps> = ({
  page,
  totalItems,
  pageSize,
  onPageChange,
  className = '',
}) => {
  if (totalItems <= 0) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);

  return (
    <div
      className={`inline-flex items-center gap-0.5 text-xs text-slate-600 dark:text-zinc-300 tabular-nums shrink-0 ${className}`}
    >
      <span className="px-1.5 font-medium whitespace-nowrap select-none">
        {start.toLocaleString('en-IN')}–{end.toLocaleString('en-IN')} of{' '}
        {totalItems.toLocaleString('en-IN')}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(Math.max(1, safePage - 1))}
        disabled={safePage <= 1}
        aria-label="Previous page"
        data-tahoe-tooltip="Previous page"
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        disabled={safePage >= totalPages}
        aria-label="Next page"
        data-tahoe-tooltip="Next page"
        className="relative w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};

export { BrokerSegmentedControl };
