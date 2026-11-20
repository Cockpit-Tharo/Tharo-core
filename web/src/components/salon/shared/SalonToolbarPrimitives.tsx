'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  Table as TableIcon,
  X,
} from 'lucide-react';
import { SalonSegmentedControl } from './SalonSegmentedControl';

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
 * Tracks actual live workspace width (#tharo-bento-viewport) via ResizeObserver so
 * Pipo AI, FloatingNavRail, and Right Split Inspectors dynamically switch the filter rail
 * between inline docked mode, Tahoe floating overlay mode, and mobile bottom-sheet mode.
 */
export function useSalonWorkspaceMode(isRightInspectorOpen: boolean = false): {
  mode: SalonWorkspaceMode;
  canvasWidth: number;
} {
  const [canvasWidth, setCanvasWidth] = useState<number>(1280);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const viewport = document.getElementById('tharo-bento-viewport');
    const measure = () => {
      const nextWidth = viewport ? viewport.getBoundingClientRect().width : window.innerWidth;
      if (nextWidth > 0) setCanvasWidth(Math.round(nextWidth));
    };
    const rafId = window.requestAnimationFrame(() => {
      setIsMounted(true);
      measure();
    });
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

  if (!isMounted) {
    return {
      mode: isRightInspectorOpen ? 'overlay' : 'docked',
      canvasWidth,
    };
  }

  const mode: SalonWorkspaceMode =
    canvasWidth < 680
      ? 'mobile'
      : canvasWidth < 1080 || isRightInspectorOpen
      ? 'overlay'
      : 'docked';

  return { mode, canvasWidth };
}

export function useSalonFilterController(
  storageKey: string,
  defaultOpen: boolean,
  isRightInspectorOpen: boolean = false
) {
  const { mode, canvasWidth } = useSalonWorkspaceMode(isRightInspectorOpen);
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
  const isToolbarCompact =
    mode !== 'docked' || isRightInspectorOpen || canvasWidth < 1040;

  return {
    mode,
    canvasWidth,
    isDockedOpen,
    isInlineDocked,
    isOverlayOpen,
    isFilterVisible,
    isToolbarCompact,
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
  compact = false,
  disabled = false,
  title,
  className = '',
}) => {
  const effectiveOpen = !disabled && isOpen;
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
      title={title || (disabled ? 'No filters available' : effectiveOpen ? 'Hide Filters Panel' : 'Show Filters Panel')}
      className={`group/filters relative h-8 min-h-[36px] sm:min-h-0 ${
        compact ? 'px-2.5' : 'px-3'
      } rounded-full border text-xs font-semibold inline-flex items-center transition-all duration-200 shrink-0 select-none ${
        disabled
          ? 'bg-slate-100/80 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/[0.07] text-slate-400 dark:text-zinc-500 opacity-65 cursor-not-allowed'
          : effectiveOpen || activeCount > 0
          ? 'bg-[#eef1f6] dark:bg-white/[0.14] border-slate-300/90 dark:border-white/20 text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] cursor-pointer'
          : 'bg-[#f1f4f9]/85 hover:bg-[#e8ecf4] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 cursor-pointer'
      } ${className}`}
    >
      {effectiveOpen ? (
        <PanelLeftClose className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300" />
      ) : (
        <PanelLeftOpen
          className={`w-3.5 h-3.5 shrink-0 ${
            disabled ? 'text-slate-400 dark:text-zinc-500' : 'text-slate-600 dark:text-slate-300'
          }`}
        />
      )}
      <span
        className={
          compact
            ? 'whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 group-hover/filters:max-w-[56px] group-hover/filters:opacity-100 group-hover/filters:ml-1.5 group-focus-visible/filters:max-w-[56px] group-focus-visible/filters:opacity-100 group-focus-visible/filters:ml-1.5'
            : 'ml-1.5'
        }
      >
        Filters
      </span>
      {!disabled && activeCount > 0 && (
        <span className="ml-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 tabular-nums">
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
            initial={{ width: 0, opacity: 0, marginRight: 0 }}
            animate={{ width, opacity: 1, marginRight: 14 }}
            exit={{ width: 0, opacity: 0, marginRight: 0 }}
            transition={SALON_FILTER_RAIL_SPRING}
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
            initial={{ opacity: 0, x: -12, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -12, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 top-[52px] z-40 w-[256px] max-w-[calc(100%-0.5rem)] h-fit max-h-[calc(100%-52px)] min-h-0 flex flex-col rounded-2xl bg-[#f4f6fa]/94 dark:bg-[#16181f]/94 backdrop-blur-2xl border border-slate-300/85 dark:border-white/15 shadow-[0_14px_38px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden"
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
          className="fixed inset-0 z-[100] bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0"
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
}

/**
 * Slim single-surface toolbar container matching Salon Inventory's quiet bar rhythm.
 */
export const SalonToolbarBar: React.FC<SalonToolbarBarProps> = ({
  children,
  className = '',
}) => {
  return (
    <div
      className={`px-3 sm:px-3.5 py-2 rounded-2xl bg-white/88 dark:bg-[#14151a]/88 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 min-w-0 max-w-full @container ${className}`}
    >
      {children}
    </div>
  );
};

interface SalonToolbarSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  compact?: boolean;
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
  compact = false,
  className = '',
  enableSlashShortcut = true,
  ariaLabel,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isCompactExpanded, setIsCompactExpanded] = useState(false);

  const showCollapsedTrigger = compact && !isCompactExpanded && value.trim() === '';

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
      if (compact) {
        setIsCompactExpanded(true);
        window.requestAnimationFrame(() => inputRef.current?.focus());
      } else {
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableSlashShortcut, compact]);

  if (showCollapsedTrigger) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsCompactExpanded(true);
          window.requestAnimationFrame(() => inputRef.current?.focus());
        }}
        title={ariaLabel || placeholder}
        aria-label={ariaLabel || placeholder}
        className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/75 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center transition cursor-pointer shrink-0"
      >
        <Search className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div
      className={`relative min-w-0 ${
        compact ? 'w-36 @[540px]:w-44 shrink-0' : className
      }`}
    >
      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (compact && value.trim() === '') {
            setIsCompactExpanded(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (value) onChange('');
            if (compact) setIsCompactExpanded(false);
            inputRef.current?.blur();
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={`w-full h-8 pl-8 ${
          value || compact ? 'pr-7' : 'pr-3'
        } rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 font-sans`}
      />
      {(value || compact) && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              if (compact) setIsCompactExpanded(false);
            }}
            aria-label={value ? 'Clear search' : 'Close search'}
            title={value ? 'Clear search' : 'Close search'}
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3 h-3" />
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
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={title || label}
      title={title || label}
      aria-pressed={isActive || undefined}
      className={`relative h-8 px-2 rounded-lg inline-flex items-center justify-center transition-all duration-150 select-none cursor-pointer group shrink-0 disabled:opacity-40 disabled:cursor-not-allowed after:content-[''] after:absolute after:-inset-1.5 md:after:hidden ${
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
      <span className="text-[12px] font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 group-hover:max-w-[120px] group-hover:opacity-100 group-hover:ml-1.5">
        {label}
      </span>
    </button>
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
            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-2xs'
            : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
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
          } bg-white/95 dark:bg-[#14151a]/95 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 shadow-[0_14px_38px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.5)] rounded-2xl p-3.5 w-72 max-w-[calc(100vw-2rem)] z-50 space-y-3`}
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
  compact = false,
  onClick,
  isActive = false,
  disabled = false,
  title,
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-label={title || label}
      className={`group/primary h-8 ${
        compact ? 'min-w-[32px] px-2 hover:px-3 focus-visible:px-3' : 'px-3'
      } rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center shadow-2xs transition-all duration-200 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
        isActive ? 'ring-2 ring-teal-500/35 ring-offset-1 dark:ring-offset-[#0f172a]' : ''
      } ${className}`}
    >
      {icon}
      {compact ? (
        <span className="whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 group-hover/primary:max-w-[160px] group-hover/primary:opacity-100 group-hover/primary:ml-1.5 group-focus-visible/primary:max-w-[160px] group-focus-visible/primary:opacity-100 group-focus-visible/primary:ml-1.5">
          {label}
        </span>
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
  viewMode?: 'table' | 'grid' | 'list';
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
  const chromeHeight = 56 + (hasKpiRow ? 98 : 0) + toolbarHeight + (extraTopOffset || 0) + 56;
  const availableHeight = Math.max(240, viewportHeight - chromeHeight);

  if (viewMode === 'grid') {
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
  className?: string;
}

/**
 * Compact Gmail-style inline pagination (`1–8 of 152  <  >`), shown whenever a list has items.
 */
export const SalonListPagination: React.FC<SalonListPaginationProps> = ({
  totalItems,
  currentPage,
  pageSize = SALON_LIST_PAGE_SIZE,
  onPageChange,
  className = '',
}) => {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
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
    </div>
  );
};

export type SalonViewMode = 'table' | 'grid';

interface SalonViewModeToggleProps {
  value: SalonViewMode;
  onChange: (next: SalonViewMode) => void;
  layoutId: string;
  className?: string;
}

/**
 * Compact [ Table | Grid ] view mode switcher matching Apple segmented control geometry.
 */
export const SalonViewModeToggle: React.FC<SalonViewModeToggleProps> = ({
  value,
  onChange,
  layoutId,
  className = '',
}) => (
  <SalonSegmentedControl<SalonViewMode>
    layoutId={layoutId}
    ariaLabel="View mode"
    equalWidth={false}
    className={`w-fit self-start shrink-0 ${className}`.trim()}
    buttonClassName="w-8 px-0"
    value={value}
    onChange={onChange}
    options={[
      {
        value: 'table',
        title: 'Table View',
        ariaLabel: 'Table View',
        label: <TableIcon className="w-3.5 h-3.5 shrink-0" />,
      },
      {
        value: 'grid',
        title: 'Grid View',
        ariaLabel: 'Grid View',
        label: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
      },
    ]}
  />
);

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
  <div className="space-y-1">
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

