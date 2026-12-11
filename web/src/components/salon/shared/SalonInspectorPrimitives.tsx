'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, MoreVertical } from 'lucide-react';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';

/**
 * Custom half-lid viewing eye icon matching the design reference (arched upper lid +
 * solid pupil with upper-right highlight notch) using a unique SVG mask for clean light/dark rendering.
 */
export const SalonViewEyeIcon: React.FC<{ className?: string }> = ({
  className = 'w-3.5 h-3.5',
}) => {
  const maskId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle cx="15.2" cy="11.2" r="2.65" fill="black" />
        </mask>
      </defs>
      <path
        d="M3.2 12.1C5.4 7.7 8.7 5.7 12 5.7C15.3 5.7 18.6 7.7 20.8 12.1"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
      <circle cx="12" cy="14.2" r="5.3" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
};

interface SalonViewActionButtonProps {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  label?: string;
  tooltip?: string;
  isSelected?: boolean;
  variant?: 'subtle' | 'boxed';
  className?: string;
}

export const SALON_TABLE_ACTION_GROUP_CLASS =
  'inline-flex flex-nowrap items-center justify-center gap-2 lg:gap-1.5 whitespace-nowrap';

export type SalonTableIconTone = 'default' | 'teal' | 'sky' | 'emerald' | 'amber' | 'rose';

const SALON_TABLE_ICON_TONE_CLASSES: Record<SalonTableIconTone, string> = {
  default:
    'border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:border-teal-300/85 hover:bg-teal-50/85 hover:text-teal-700 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-300',
  teal:
    'border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:border-teal-300/85 hover:bg-teal-50/85 hover:text-teal-700 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-300',
  sky:
    'border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:border-sky-300/85 hover:bg-sky-50/85 hover:text-sky-700 dark:hover:border-sky-500/40 dark:hover:bg-sky-500/15 dark:hover:text-sky-300',
  emerald:
    'border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-emerald-600 dark:text-emerald-400 hover:border-emerald-300/85 hover:bg-emerald-50/85 hover:text-emerald-700 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300',
  amber:
    'border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-amber-600 dark:text-amber-400 hover:border-amber-300/85 hover:bg-amber-50/85 hover:text-amber-700 dark:hover:border-amber-500/40 dark:hover:bg-amber-500/15 dark:hover:text-amber-300',
  rose:
    'border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-rose-500 dark:text-rose-400 hover:border-rose-300/85 hover:bg-rose-50/90 hover:text-rose-600 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300',
};

/**
 * Shared class string for curved-cornered rectangular table Actions icon buttons with hover tint.
 */
export function getSalonTableIconBtnClass(
  tone: SalonTableIconTone = 'default',
  extraClass = ''
): string {
  return `tahoe-touch-target relative w-7 h-7 rounded-lg border inline-flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${SALON_TABLE_ICON_TONE_CLASSES[tone]}${extraClass ? ` ${extraClass}` : ''}`.trim();
}

/**
 * Uniform List-View Actions column trigger opening or toggling a record's Viewing Drawer.
 */
export const SalonViewActionButton: React.FC<SalonViewActionButtonProps> = ({
  onClick,
  label = 'View details',
  tooltip = 'View details',
  isSelected = false,
  variant = 'boxed',
  className = '',
}) => {
  const toneCls =
    variant === 'boxed'
      ? isSelected
        ? 'border border-teal-300 dark:border-teal-500/45 bg-teal-50/90 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300'
        : 'border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 hover:border-teal-300/85 hover:bg-teal-50/85 hover:text-teal-700 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-300'
      : isSelected
      ? 'bg-teal-50/90 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/35'
      : 'text-slate-500 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50/75 dark:hover:bg-teal-500/12';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      data-salon-view-action="true"
      data-tahoe-tooltip={tooltip}
      title={tooltip}
      aria-label={label}
      className={`tahoe-touch-target relative w-7 h-7 rounded-lg inline-flex items-center justify-center transition shrink-0 cursor-pointer ${toneCls} ${className}`.trim()}
    >
      <SalonViewEyeIcon className="w-3.5 h-3.5" />
    </button>
  );
};

/**
 * Standardized light translucent action button (e.g. `Chat`) with a soft frosted surface
 * and deeper neutral hover wash across cards and tables.
 */
export const SALON_TRANSLUCENT_ACTION_BTN_CLASS =
  'border border-slate-200/85 hover:border-slate-300/90 dark:border-white/[0.12] dark:hover:border-white/[0.2] bg-white/75 hover:bg-slate-900/[0.06] dark:bg-white/[0.06] dark:hover:bg-white/[0.14] text-slate-800 hover:text-slate-950 dark:text-zinc-100 dark:hover:text-white backdrop-blur-xs transition';

/**
 * Translucent mint-green CTA pill matching the Tahoe `#80ef80` mint highlight,
 * deepening smoothly on hover for `Book` actions across cards and tables.
 */
export const SALON_MINT_BOOK_BTN_CLASS =
  'border border-[#80ef80]/70 hover:border-[#5cd65c] dark:border-[#80ef80]/30 dark:hover:border-[#80ef80]/55 bg-[#80ef80]/35 hover:bg-[#80ef80]/70 dark:bg-[#80ef80]/15 dark:hover:bg-[#80ef80]/28 text-slate-950 dark:text-[#b4f8b4] dark:hover:text-white backdrop-blur-xs transition';

export interface SalonDrawerMenuAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onSelect: (anchorRect: DOMRect | null) => void;
}

interface SalonDrawerActionsMenuProps {
  ariaLabel?: string;
  actions: SalonDrawerMenuAction[];
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
}

/**
 * Portaled macOS 26 Tahoe Liquid Glass `⋮` header overflow menu shared by View Drawers
 * to house Edit / Print / Delete / secondary actions without crowding the borderless footer.
 */
export const SalonDrawerActionsMenu: React.FC<SalonDrawerActionsMenuProps> = ({
  ariaLabel = 'More actions',
  actions,
  buttonRef: externalBtnRef,
}) => {
  const internalBtnRef = useRef<HTMLButtonElement | null>(null);
  const btnRef = externalBtnRef ?? internalBtnRef;
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; isDark: boolean } | null>(null);

  const visibleActions = actions.filter(Boolean);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const handleScroll = (e: Event) => {
      const t = e.target as Node | null;
      if (t && popoverRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen, btnRef]);

  if (visibleActions.length === 0) return null;

  const toggleMenu = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vpHeight = window.visualViewport?.height ?? window.innerHeight;
    const dockReserve = window.innerWidth < 1024 ? 86 : 12;
    const menuW = 184;
    const estHeight = Math.max(88, visibleActions.length * 44 + 16);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - menuW - 12));
    const top = Math.max(12, Math.min(rect.bottom + 6, vpHeight - estHeight - dockReserve));
    const isDark =
      Boolean(btn.closest('.dark')) || document.documentElement.classList.contains('dark');
    setCoords({ top, left, isDark });
    setIsOpen(true);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggleMenu}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="tahoe-touch-target relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={coords.isDark ? 'dark' : ''}>
            <div
              ref={popoverRef}
              role="menu"
              aria-label={ariaLabel}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                width: 184,
                zIndex: 9999,
              }}
              className={`${TAHOE_GLASS_MENU_SURFACE} rounded-2xl p-1.5`}
            >
              {visibleActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  role="menuitem"
                  disabled={act.disabled}
                  onClick={() => {
                    const anchorRect = btnRef.current?.getBoundingClientRect() ?? null;
                    setIsOpen(false);
                    act.onSelect(anchorRect);
                  }}
                  className={`w-full px-2.5 py-2 [@media(pointer:coarse)]:min-h-[44px] rounded-xl text-left text-xs font-medium flex items-center gap-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    act.tone === 'danger'
                      ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                      : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09]'
                  }`}
                >
                  {act.icon && <span className="shrink-0 flex items-center">{act.icon}</span>}
                  <span className="truncate">{act.label}</span>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface SalonInspectorOverviewCardProps {
  title?: string;
  children: React.ReactNode;
  footerRows?: React.ReactNode;
  className?: string;
}

/**
 * Recessed single-card `<dl>` Account/Record Overview container matching SalonClientsView Page 1.
 */
export const SalonInspectorOverviewCard: React.FC<SalonInspectorOverviewCardProps> = ({
  title = 'Overview',
  children,
  footerRows,
  className = '',
}) => (
  <div
    className={`rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 ${className}`.trim()}
  >
    <div className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400 pb-1.5 border-b border-slate-200/70 dark:border-white/10">
      {title}
    </div>
    <dl className="divide-y divide-slate-200/50 dark:divide-white/[0.06] text-xs">{children}</dl>
    {footerRows && (
      <div className="mt-1 pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-0.5 text-xs">
        {footerRows}
      </div>
    )}
  </div>
);

interface SalonInspectorKvRowProps {
  label: string;
  value: React.ReactNode;
  emphasis?: boolean;
  tabular?: boolean;
}

/**
 * Compact 2-column key-value row matching SalonClientsView Account Overview density.
 */
export const SalonInspectorKvRow: React.FC<SalonInspectorKvRowProps> = ({
  label,
  value,
  emphasis = false,
  tabular = false,
}) => (
  <div className="py-[5px] flex items-baseline justify-between gap-3">
    <dt className="text-slate-500 dark:text-zinc-400 shrink-0">{label}</dt>
    <dd
      className={`${
        emphasis
          ? 'font-semibold text-slate-900 dark:text-white'
          : 'font-medium text-slate-800 dark:text-zinc-200'
      } text-right min-w-0 whitespace-normal break-words ${tabular ? 'tabular-nums' : ''}`.trim()}
    >
      {value === null || value === undefined || value === '' ? (
        <span className="text-slate-400 dark:text-zinc-500 font-normal">—</span>
      ) : (
        value
      )}
    </dd>
  </div>
);

interface SalonInspectorDisclosureRowProps {
  label: string;
  count?: number | string;
  onClick: () => void;
  testId?: string;
}

/**
 * Interactive disclosure row inside Page 1 Overview opening a paginated Page 2 sub-view.
 */
export const SalonInspectorDisclosureRow: React.FC<SalonInspectorDisclosureRowProps> = ({
  label,
  count,
  onClick,
  testId,
}) => (
  <button
    type="button"
    data-testid={testId}
    onClick={onClick}
    className="w-full -mx-1.5 px-1.5 py-1.5 [@media(pointer:coarse)]:min-h-[44px] rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.07] transition cursor-pointer"
  >
    <span className="truncate">{label}</span>
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
      {count !== undefined && count !== null && count !== 0 && count !== '' ? count : ''}
      <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
    </span>
  </button>
);

interface SalonInspectorPage2FooterProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onBack: () => void;
  onPageChange: (nextPage: number) => void;
  backLabel?: string;
}

/**
 * Borderless Page 2 footer providing `< Back` + dynamic item range & `< >` pagination.
 */
export const SalonInspectorPage2Footer: React.FC<SalonInspectorPage2FooterProps> = ({
  totalItems,
  currentPage,
  pageSize,
  onBack,
  onPageChange,
  backLabel = 'Back',
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalItems);

  return (
    <div className="shrink-0 px-4 pt-2 pb-3 flex items-center justify-between gap-2 bg-transparent">
      <button
        type="button"
        onClick={onBack}
        className="h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white/85 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        <span>{backLabel}</span>
      </button>

      {totalItems > 0 && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
          <span>
            {startIdx + 1}–{endIdx} of {totalItems}
          </span>
          {totalPages > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
                aria-label="Previous sub-page"
                className="tahoe-touch-target relative w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
                aria-label="Next sub-page"
                className="tahoe-touch-target relative w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Observes a Page 2 drawer body container via ResizeObserver to compute an exact
 * zero-scroll per-page card capacity (matching SalonClientsView Treatment History sizing).
 */
export function useInspectorSubpageSize(
  active: boolean,
  bodyRef: React.RefObject<HTMLDivElement | null>,
  cardPitch = 82,
  minItems = 2,
  maxItems = 8,
  defaultItems = 4
): number {
  const [pageSize, setPageSize] = useState(defaultItems);

  useEffect(() => {
    if (!active) return;
    const recompute = () => {
      if (document.documentElement.dataset.keyboardOpen === 'true') return;
      const el = bodyRef.current;
      const isSheet = Boolean(el?.closest('[data-inspector-mode="sheet"]'));
      const rawBodyH = el?.clientHeight || 380;
      const vpH = window.visualViewport?.height ?? window.innerHeight;
      // Avoid h-fit sheet shrink feedback loops on mobile/tablet sheets by deriving ceiling from visualViewport
      const ceilingH = isSheet ? Math.max(220, Math.round(vpH * 0.62) - 120) : rawBodyH;
      const bodyH = isSheet ? Math.max(rawBodyH, ceilingH) : rawBodyH;
      const next = Math.max(
        minItems,
        Math.min(maxItems, Math.floor((bodyH + 8) / Math.max(44, cardPitch)))
      );
      setPageSize(next);
    };
    const rafId = window.requestAnimationFrame(recompute);
    const ro =
      typeof ResizeObserver !== 'undefined' && bodyRef.current
        ? new ResizeObserver(recompute)
        : null;
    if (ro && bodyRef.current) ro.observe(bodyRef.current);
    window.addEventListener('resize', recompute);
    window.visualViewport?.addEventListener('resize', recompute);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', recompute);
      window.visualViewport?.removeEventListener('resize', recompute);
    };
  }, [active, bodyRef, cardPitch, minItems, maxItems]);

  return pageSize;
}
