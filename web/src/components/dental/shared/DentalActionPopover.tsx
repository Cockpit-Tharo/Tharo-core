'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, MoreHorizontal } from 'lucide-react';
import { POPOVER_SPRING, useEscapeKey } from './DentalMotionAndUI';

export interface DentalActionMenuItem {
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  onClick: () => void;
  variant?: 'default' | 'danger';
  disabled?: boolean;
  hidden?: boolean;
  requireConfirm?: boolean;
  confirmLabel?: string;
}

interface DentalActionMenuProps {
  items: DentalActionMenuItem[];
  ariaLabel?: string;
  buttonClassName?: string;
  triggerLabel?: string;
  triggerIcon?: React.ReactNode;
  disabled?: boolean;
  menuWidth?: number;
}

/**
 * Compact Apple-style contextual overflow popover menu for dense table rows and toolbars.
 */
export const DentalActionMenu: React.FC<DentalActionMenuProps> = ({
  items,
  ariaLabel = 'More actions',
  buttonClassName = '',
  triggerLabel,
  triggerIcon,
  disabled = false,
  menuWidth = 208
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    maxHeight: number;
    openUp: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleItems = items.filter((item) => !item.hidden);

  useEscapeKey(() => {
    setIsOpen(false);
    setConfirmingId(null);
  }, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
        setConfirmingId(null);
      }
    };
    const handleScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setIsOpen(false);
      setConfirmingId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    if (isOpen) {
      setIsOpen(false);
      setConfirmingId(null);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const darkDetected = Boolean(
      triggerRef.current?.closest('.dark') ||
        (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
    );
    setIsDark(darkDetected);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 96 && spaceAbove > spaceBelow;
    const maxHeight = openUp
      ? Math.min(320, Math.max(120, spaceAbove - 8))
      : Math.min(320, Math.max(96, spaceBelow - 4));
    const effectiveWidth = Math.max(180, menuWidth);
    const left = Math.max(12, Math.min(rect.right - effectiveWidth, window.innerWidth - effectiveWidth - 12));
    setMenuPos({
      top: openUp ? undefined : rect.bottom + 4,
      bottom: openUp ? window.innerHeight - rect.top + 4 : undefined,
      left,
      maxHeight,
      openUp
    });
    setConfirmingId(null);
    setIsOpen(true);
  };

  if (visibleItems.length === 0) return null;

  const normalItems = visibleItems.filter((i) => i.variant !== 'danger');
  const dangerItems = visibleItems.filter((i) => i.variant === 'danger');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        className={
          triggerLabel
            ? `h-8 px-3 rounded-xl inline-flex items-center gap-1.5 border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-55 disabled:cursor-not-allowed ${buttonClassName}`
            : `w-7 h-7 rounded-lg flex items-center justify-center border border-slate-200 dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-55 disabled:cursor-not-allowed ${buttonClassName}`
        }
      >
        {triggerLabel ? (
          <>
            {triggerIcon}
            <span className="whitespace-nowrap">{triggerLabel}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </>
        ) : (
          <MoreHorizontal className="w-4 h-4" />
        )}
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && menuPos && (
              <div className={isDark ? 'dark' : ''}>
                <motion.div
                  ref={menuRef}
                  role="menu"
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: menuPos.openUp ? 3 : -3, scale: 0.98 }}
                  transition={POPOVER_SPRING}
                  style={{
                    top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
                    bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
                    left: `${menuPos.left}px`,
                    width: `${Math.max(180, menuWidth)}px`,
                    maxHeight: `${menuPos.maxHeight}px`
                  }}
                  className="dental-os-root fixed z-[140] p-1.5 rounded-2xl salon-liquid-glass select-none overflow-y-auto overscroll-contain"
                >
                <div className="space-y-0.5">
                  {normalItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setIsOpen(false);
                        setConfirmingId(null);
                        item.onClick();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.11] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.icon && (
                          <span className="text-slate-400 dark:text-zinc-400 shrink-0">{item.icon}</span>
                        )}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.sublabel && (
                        <span className="text-[10.5px] font-semibold text-slate-400 dark:text-zinc-400 shrink-0 tabular-nums">
                          {item.sublabel}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {dangerItems.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-0.5">
                    {dangerItems.map((item) => {
                      const isConfirming = confirmingId === item.id;
                      if (item.requireConfirm && isConfirming) {
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl bg-rose-500/10"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                setConfirmingId(null);
                                item.onClick();
                              }}
                              className="flex-1 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {item.confirmLabel || 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingId(null)}
                              className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          disabled={item.disabled}
                          onClick={() => {
                            if (item.requireConfirm) {
                              setConfirmingId(item.id);
                            } else {
                              setIsOpen(false);
                              item.onClick();
                            }
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-left text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          {item.icon && <span className="shrink-0">{item.icon}</span>}
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
