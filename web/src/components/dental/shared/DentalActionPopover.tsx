'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MoreHorizontal } from 'lucide-react';
import { POPOVER_SPRING, useEscapeKey } from './DentalMotionAndUI';

export interface DentalActionMenuItem {
  id: string;
  label: string;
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
}

/**
 * Compact Apple-style contextual overflow popover menu for dense table rows and toolbars.
 */
export const DentalActionMenu: React.FC<DentalActionMenuProps> = ({
  items,
  ariaLabel = 'More actions',
  buttonClassName = ''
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
    const menuWidth = 208;
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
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
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        className={`w-7 h-7 rounded-lg flex items-center justify-center border border-slate-200 dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0 ${buttonClassName}`}
      >
        <MoreHorizontal className="w-4 h-4" />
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
                    maxHeight: `${menuPos.maxHeight}px`
                  }}
                  className="dental-os-root fixed z-[140] w-52 p-1.5 rounded-2xl bg-white/95 dark:bg-[#1E1E24]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),0_14px_34px_rgba(15,23,42,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_16px_38px_rgba(0,0,0,0.52)] select-none overflow-y-auto overscroll-contain"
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
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-left text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {item.icon && (
                        <span className="text-slate-400 dark:text-zinc-400 shrink-0">{item.icon}</span>
                      )}
                      <span className="truncate">{item.label}</span>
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
