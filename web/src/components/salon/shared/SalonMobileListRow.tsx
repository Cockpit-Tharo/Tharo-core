'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';

export interface SalonMobileListAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  tone?: 'default' | 'danger' | 'primary';
  disabled?: boolean;
  hidden?: boolean;
}

export interface SalonMobileListContainerProps {
  children: React.ReactNode;
  className?: string;
}

export const SalonMobileListContainer: React.FC<SalonMobileListContainerProps> = ({
  children,
  className = '',
}) => (
  <div
    className={`md:hidden mx-2 mt-1 mb-[calc(96px+env(safe-area-inset-bottom))] rounded-2xl divide-y divide-slate-100 dark:divide-white/[0.06] bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${className}`}
  >
    {children}
  </div>
);

export interface SalonMobileListRowProps {
  title: React.ReactNode;
  titleBadge?: React.ReactNode;
  subtitle?: React.ReactNode;
  trailingMetric?: React.ReactNode;
  statusPill?: React.ReactNode;
  leading?: React.ReactNode;
  actions?: SalonMobileListAction[];
  isSelected?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * High-density Salon mobile list row (< 768px) — keeps 8-10 items visible per screen
 * with zero horizontal scrolling and a portaled three-dot action menu.
 */
export const SalonMobileListRow: React.FC<SalonMobileListRowProps> = ({
  title,
  titleBadge,
  subtitle,
  trailingMetric,
  statusPill,
  leading,
  actions = [],
  isSelected = false,
  onClick,
  className = '',
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; isDark: boolean }>({
    left: 12,
    top: 100,
    isDark: false,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleActions = actions.filter((a) => !a.hidden);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onScroll = () => setMenuOpen(false);

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [menuOpen]);

  const handleToggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const isDark = Boolean(
      triggerRef.current.closest('.dark') || document.documentElement.classList.contains('dark')
    );
    const vpHeight = window.visualViewport?.height ?? window.innerHeight;
    const estWidth = 200;
    const estHeight = Math.min(260, Math.max(52, visibleActions.length * 42 + 12));
    const dockReserve = 88;
    const left = Math.max(8, Math.min(rect.right - estWidth, window.innerWidth - estWidth - 8));
    const spaceBelow = vpHeight - dockReserve - rect.bottom;
    const top =
      spaceBelow >= estHeight
        ? rect.bottom + 6
        : Math.max(12, rect.top - estHeight - 6);
    setCoords({ left, top, isDark });
    setMenuOpen(true);
  };

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      data-salon-selected={isSelected ? 'true' : undefined}
      className={`min-h-[56px] px-3 py-2 flex items-center justify-between gap-2.5 transition-colors select-none ${
        onClick ? 'cursor-pointer active:bg-slate-50 dark:active:bg-white/[0.04]' : ''
      } ${
        isSelected
          ? 'bg-emerald-50/75 dark:bg-teal-500/[0.12]'
          : ''
      } ${className}`}
    >
      {leading && (
        <div
          className="shrink-0 flex items-center"
          onClick={(e) => e.stopPropagation()}
        >
          {leading}
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate leading-snug salon-mobile-no-char-wrap">
            {title}
          </div>
          {titleBadge && <div className="shrink-0">{titleBadge}</div>}
        </div>
        {subtitle !== undefined && subtitle !== null && (
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate tabular-nums leading-snug mt-0.5">
            {subtitle}
          </div>
        )}
      </div>

      <div className="shrink-0 flex items-center gap-1.5">
        {trailingMetric !== undefined && trailingMetric !== null && (
          <div className="text-[12px] font-semibold text-slate-800 dark:text-zinc-100 tabular-nums whitespace-nowrap">
            {trailingMetric}
          </div>
        )}
        {statusPill && <div className="shrink-0">{statusPill}</div>}

        {visibleActions.length > 0 && (
          <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              ref={triggerRef}
              type="button"
              onClick={handleToggleMenu}
              aria-label="Row actions"
              aria-expanded={menuOpen}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
            >
              <MoreVertical className="w-4 h-4 shrink-0" />
            </button>

            {menuOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div className={coords.isDark ? 'dark' : ''}>
                  <div
                    ref={menuRef}
                    role="menu"
                    style={{
                      position: 'fixed',
                      left: `${coords.left}px`,
                      top: `${coords.top}px`,
                      zIndex: 260,
                    }}
                    className={`min-w-[184px] max-w-[min(240px,calc(100vw-1rem))] max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-2xl p-1.5 ${TAHOE_GLASS_MENU_SURFACE} text-xs space-y-0.5 select-none animate-in fade-in zoom-in-95 duration-120`}
                  >
                    {visibleActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        role="menuitem"
                        disabled={act.disabled}
                        onClick={() => {
                          setMenuOpen(false);
                          act.onClick();
                        }}
                        className={`w-full min-h-[40px] px-2.5 py-2 rounded-xl flex items-center gap-2 text-left text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                          act.tone === 'danger'
                            ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15'
                            : act.tone === 'primary'
                              ? 'text-[#008069] dark:text-[#00a884] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                              : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {act.icon && <span className="shrink-0">{act.icon}</span>}
                        <span className="truncate">{act.label}</span>
                      </button>
                    ))}
                  </div>
                </div>,
                document.body
              )}
          </div>
        )}
      </div>
    </div>
  );
};
