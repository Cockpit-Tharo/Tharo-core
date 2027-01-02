'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useToolbarCompact } from '@/components/shared/ToolbarCompactContext';
import type { SalonWorkspaceMode } from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  FLOATING_INSPECTOR_OPENED_EVENT,
  useAdaptiveWorkspaceLayout,
  type WorkspaceId,
} from '@/hooks/useAdaptiveWorkspaceLayout';

/** Matches `SALON_STANDARD_GRID_COLS_CLASS` (`1/2/3/4` cols at `460/700/1060px`) for zero orphan grid rows. */
export const WEDDING_STANDARD_GRID_MAX_COLS = 4 as const;
export const WEDDING_STANDARD_GRID_BREAKPOINTS = [
  { minWidth: 460, cols: 2 },
  { minWidth: 700, cols: 3 },
  { minWidth: 1060, cols: 4 },
] as const;

/**
 * Checks whether any right-side companion drawer (Pipo AI, WhatsApp Split View,
 * or Guest Issues) is currently mounted/open so newly mounted filter rails stay shut.
 */
function isAnyWeddingSideCompanionOpen(): boolean {
  if (typeof document === 'undefined') return false;
  const bento = document.getElementById('tharo-bento-viewport');
  if (bento?.getAttribute('data-pipo-open') === 'true') return true;
  const pipo = document.querySelector('[data-testid="pipo-ai-drawer"]');
  if (pipo?.getAttribute('data-open') === 'true') return true;
  if (document.getElementById('wedding-whatsapp-side-drawer')) return true;
  if (document.querySelector('[data-testid="wedding-guest-issues-drawer"]')) return true;
  return false;
}

/**
 * Isolated filter-rail controller for Wedding OS views:
 * - Honors `defaultOpen` on fresh loads / navigation when no big companion drawer
 *   (Pipo AI, WhatsApp Split View, or Guest Issues) is open (`All Weddings`, `Templates`,
 *   and `Connectors` pass `false`).
 * - Whenever Pipo AI, WhatsApp Split View, or Guest Issues opens, closes the filter
 *   drawer permanently and NEVER auto-reopens it when that drawer closes.
 * - Normal Add/Edit/View inspector drawers do NOT close the docked filter drawer.
 */
export function useWeddingFilterController(
  storageKey: string,
  defaultOpen: boolean = true,
  isRightInspectorOpen: boolean = false,
  workspaceId: WorkspaceId = 'wedding-os-workspace'
) {
  const [isDockedOpen, setIsDockedOpen] = useState<boolean>(() =>
    defaultOpen ? !isAnyWeddingSideCompanionOpen() : false
  );
  const [isOverlayOpen, setIsOverlayOpen] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !storageKey) return;
    try {
      window.localStorage.removeItem(`${storageKey}_v2`);
    } catch {
      // Ignore storage restrictions
    }
  }, [storageKey]);

  const layout = useAdaptiveWorkspaceLayout(workspaceId, {
    isRightInspectorOpen,
    isLeftFilterDockedOpen: isDockedOpen,
  });
  const mode: SalonWorkspaceMode = layout.leftFilterMode;
  const canvasWidth = layout.workspaceWidth;
  const prevModeRef = useRef<SalonWorkspaceMode>(mode);
  const prevPipoOpenRef = useRef<boolean>(layout.isPipoOpen);

  useEffect(() => {
    if (prevModeRef.current !== mode && mode === 'docked') {
      const rafId = window.requestAnimationFrame(() => setIsOverlayOpen(false));
      prevModeRef.current = mode;
      return () => window.cancelAnimationFrame(rafId);
    }
    prevModeRef.current = mode;
    return undefined;
  }, [mode]);

  // Shut Filter Drawer permanently whenever Pipo AI / companion opens (NEVER auto-reopen on close)
  useEffect(() => {
    const openedNow = !prevPipoOpenRef.current && layout.isPipoOpen;
    prevPipoOpenRef.current = layout.isPipoOpen;
    if (openedNow) {
      setIsDockedOpen(false);
      setIsOverlayOpen(false);
    }
  }, [layout.isPipoOpen]);

  // Shut Filter Drawer permanently on Pipo AI, WhatsApp Split View, or Guest Issues open events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCompanionChange = (e: Event) => {
      const companion = (e as CustomEvent<{ companion?: string }>).detail?.companion;
      if (companion && companion !== 'none') {
        setIsDockedOpen(false);
        setIsOverlayOpen(false);
      }
    };
    const handleFloatingInspectorOpened = (e: Event) => {
      const detail = (e as CustomEvent<{ workspaceId?: string }>).detail;
      if (detail?.workspaceId === workspaceId && !layout.canOverlaysCoexist) {
        setIsOverlayOpen(false);
      }
    };
    window.addEventListener('tharo:wedding-companion-change', handleCompanionChange);
    window.addEventListener(FLOATING_INSPECTOR_OPENED_EVENT, handleFloatingInspectorOpened);
    return () => {
      window.removeEventListener('tharo:wedding-companion-change', handleCompanionChange);
      window.removeEventListener(FLOATING_INSPECTOR_OPENED_EVENT, handleFloatingInspectorOpened);
    };
  }, [layout.canOverlaysCoexist, workspaceId]);

  const toggleDocked = useCallback(() => {
    setIsDockedOpen((prev) => !prev);
  }, []);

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

/**
 * Collapses `[List | Grid]` view switcher into the `...` overflow button only
 * on narrow portrait phones (`< 430px`), matching Salon OS (`SalonScheduleView`).
 */
export function isWeddingToolbarOverflowCompact(toolbarWidth: number): boolean {
  return toolbarWidth > 0 && toolbarWidth < 430;
}

/**
 * Unified adaptive layout hook for every Wedding OS `<SalonToolbarBar>`:
 * activates compact mode synchronously whenever Pipo AI, WhatsApp Split View,
 * Guest Issues, a docked right inspector, or narrow viewport/container width
 * constrains horizontal space, while preventing single-row overflow on phones.
 */
export function useWeddingToolbarLayout(
  filterController: {
    isToolbarCompact: boolean;
    isRightDocked: boolean;
    isPipoOpen?: boolean;
  },
  compactThreshold = 920
) {
  const [toolbarWidth, setToolbarWidth] = useState<number>(0);
  const isCompact = Boolean(
    filterController.isToolbarCompact ||
      filterController.isRightDocked ||
      filterController.isPipoOpen ||
      (toolbarWidth > 0 && toolbarWidth < compactThreshold)
  );
  const isOverflowCompact = isWeddingToolbarOverflowCompact(toolbarWidth);
  const useSingleRow = toolbarWidth >= 480;
  return {
    toolbarWidth,
    setToolbarWidth,
    isCompact,
    isOverflowCompact,
    useSingleRow,
  };
}

export interface WeddingToolbarActionButtonProps {
  icon: React.ReactNode;
  label: string;
  compactLabel?: string;
  badgeCount?: number;
  hasDropdown?: boolean;
  compact?: boolean;
  isActive?: boolean;
  disabled?: boolean;
  tone?: 'default' | 'primary' | 'amber' | 'tealSoft';
  mutating?: boolean;
  tooltip?: string;
  ariaLabel?: string;
  ariaHasPopup?: 'menu' | 'dialog';
  ariaExpanded?: boolean;
  ariaControls?: string;
  testId?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
  onClick: () => void;
  className?: string;
}

/**
 * Responsive secondary pill inside `<SalonToolbarBar>`:
 * renders full text (+ optional chevron) on spacious desktop, and collapses to a
 * compact `32x32` icon button (or icon + numeric badge) whenever Pipo AI, a
 * right split drawer, or narrow viewport width activates toolbar compact mode.
 */
export const WeddingToolbarActionButton: React.FC<WeddingToolbarActionButtonProps> = ({
  icon,
  label,
  compactLabel,
  badgeCount,
  hasDropdown = false,
  compact,
  isActive = false,
  disabled = false,
  tone = 'default',
  mutating = false,
  tooltip,
  ariaLabel,
  ariaHasPopup,
  ariaExpanded,
  ariaControls,
  testId,
  buttonRef,
  onClick,
  className = '',
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;
  const hasCompactCount = typeof badgeCount === 'number' && badgeCount > 0;

  const toneClasses =
    tone === 'primary'
      ? 'bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 dark:hover:bg-teal-500'
      : tone === 'amber'
      ? 'bg-amber-500/15 border border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-500/22'
      : tone === 'tealSoft'
      ? 'bg-teal-500/12 border border-teal-500/25 text-teal-800 dark:text-teal-200 hover:bg-teal-500/18'
      : isActive
      ? 'bg-slate-900/[0.08] dark:bg-white/[0.14] text-slate-950 dark:text-white salon-tahoe-control-pill'
      : 'salon-tahoe-control-pill text-slate-800 dark:text-zinc-100';

  const resolvedTooltip = tooltip || (hasCompactCount ? `${label} (${badgeCount})` : label);
  const resolvedAriaLabel = ariaLabel || resolvedTooltip;

  const sizeClass =
    isCompact && !hasCompactCount && !compactLabel && !hasDropdown
      ? 'w-8 px-0 justify-center'
      : isCompact && hasDropdown && !hasCompactCount && !compactLabel
      ? 'px-2 gap-1 justify-center'
      : 'px-2.5 gap-1.5';

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={disabled}
      data-wedding-mutating={mutating ? 'true' : undefined}
      aria-haspopup={ariaHasPopup}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-label={resolvedAriaLabel}
      data-tahoe-tooltip={resolvedTooltip}
      data-testid={testId}
      onClick={onClick}
      className={`tahoe-touch-target relative h-8 ${sizeClass} rounded-xl text-xs font-semibold inline-flex items-center cursor-pointer shrink-0 transition-colors tabular-nums disabled:opacity-55 ${toneClasses} ${className}`}
    >
      {icon}
      {isCompact ? (
        hasCompactCount ? (
          <span className="text-[11px] font-bold leading-none whitespace-nowrap">{badgeCount}</span>
        ) : compactLabel ? (
          <span className="text-[11px] font-semibold leading-none whitespace-nowrap">{compactLabel}</span>
        ) : null
      ) : (
        <span className="whitespace-nowrap">
          {label}
          {typeof badgeCount === 'number' ? ` (${badgeCount})` : ''}
        </span>
      )}
      {hasDropdown && (
        <ChevronDown
          className={`${isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} opacity-70 transition-transform duration-150 shrink-0 ${
            ariaExpanded ? 'rotate-180' : ''
          }`}
        />
      )}
    </button>
  );
};

export interface WeddingToolbarSplitPrimaryButtonProps {
  icon: React.ReactNode;
  label: string;
  mobileLabel?: string;
  compact?: boolean;
  disabled?: boolean;
  chevronRef?: React.Ref<HTMLButtonElement>;
  isMenuOpen: boolean;
  menuId?: string;
  menuAriaLabel: string;
  primaryTestId?: string;
  chevronTestId?: string;
  rootTestId?: string;
  onPrimaryClick: () => void;
  onChevronClick: () => void;
}

/**
 * Primary split CTA pinned on toolbar trailing edge: shows label + chevron on wide
 * desktop, collapsing cleanly to `+ | ▾` when Pipo / Split View / narrow widths compact the bar.
 */
export const WeddingToolbarSplitPrimaryButton: React.FC<WeddingToolbarSplitPrimaryButtonProps> = ({
  icon,
  label,
  mobileLabel,
  compact,
  disabled = false,
  chevronRef,
  isMenuOpen,
  menuId,
  menuAriaLabel,
  primaryTestId,
  chevronTestId,
  rootTestId,
  onPrimaryClick,
  onChevronClick,
}) => {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;

  return (
    <div
      data-testid={rootTestId}
      className="inline-flex items-stretch h-8 rounded-xl bg-teal-700 dark:bg-teal-600 text-white shadow-2xs shrink-0"
    >
      <button
        type="button"
        disabled={disabled}
        data-wedding-mutating="true"
        data-tahoe-tooltip={label}
        aria-label={label}
        data-testid={primaryTestId}
        onClick={onPrimaryClick}
        className={`tahoe-touch-target relative focus:z-10 h-8 ${
          isCompact ? 'px-2.5' : 'px-3'
        } rounded-l-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-teal-800 dark:hover:bg-teal-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60`}
      >
        {icon}
        {!isCompact && (
          mobileLabel ? (
            <>
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{mobileLabel}</span>
            </>
          ) : (
            <span>{label}</span>
          )
        )}
      </button>
      <div aria-hidden="true" className="w-px self-stretch bg-white/25 shrink-0" />
      <button
        ref={chevronRef}
        type="button"
        disabled={disabled}
        data-wedding-mutating="true"
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-controls={isMenuOpen ? menuId : undefined}
        aria-label={menuAriaLabel}
        data-tahoe-tooltip={menuAriaLabel}
        data-testid={chevronTestId}
        onClick={onChevronClick}
        className={`tahoe-touch-target relative focus:z-10 h-8 w-7 rounded-r-xl inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
          isMenuOpen
            ? 'bg-teal-800 dark:bg-teal-700'
            : 'hover:bg-teal-800 dark:hover:bg-teal-700'
        }`}
      >
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${
            isMenuOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
    </div>
  );
};
