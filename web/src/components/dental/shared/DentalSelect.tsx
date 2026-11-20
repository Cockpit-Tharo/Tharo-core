'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Search } from 'lucide-react';
import { POPOVER_SPRING } from './DentalMotionAndUI';

export interface DentalSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badgeText?: string;
  disabled?: boolean;
}

export interface DentalSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: DentalSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
  triggerClassName?: string;
  minMenuWidth?: number;
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
  emptyText?: string;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

/**
 * Unified macOS 26 Tahoe / Golden Gate Liquid Glass portal pop-up select.
 * Anchors flush below the trigger margin, prevents horizontal overflow/clipping,
 * and respects dark mode + reduced-motion semantics inside portals.
 */
export const DentalSelect: React.FC<DentalSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select option',
  searchable,
  searchPlaceholder = 'Filter options',
  icon,
  disabled = false,
  ariaLabel,
  title,
  className = '',
  triggerClassName = '',
  minMenuWidth,
  align = 'left',
  size = 'md',
  emptyText = 'No options found'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const shouldSearch = searchable ?? options.length > 8;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
        (opt.badgeText && opt.badgeText.toLowerCase().includes(q))
    );
  }, [options, searchQuery]);

  const computePosition = useCallback((): MenuCoords | null => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 96 && spaceAbove > spaceBelow;
    const maxHeight = openUp
      ? Math.min(280, Math.max(120, spaceAbove - 8))
      : Math.min(280, Math.max(96, spaceBelow - 4));

    const targetMinWidth = minMenuWidth ?? (shouldSearch ? 240 : 180);
    const width = Math.min(Math.max(rect.width, targetMinWidth), window.innerWidth - 24);
    const rawLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - width - 12));

    return {
      top: openUp ? undefined : rect.bottom + 4,
      bottom: openUp ? window.innerHeight - rect.top + 4 : undefined,
      left,
      width,
      maxHeight,
      openUp
    };
  }, [align, minMenuWidth, shouldSearch]);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setSearchQuery('');
    setHighlightedIndex(-1);
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    const darkDetected = Boolean(
      triggerRef.current?.closest('.dark') ||
        (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
    );
    setIsDark(darkDetected);
    const nextCoords = computePosition();
    if (!nextCoords) return;
    setCoords(nextCoords);
    setSearchQuery('');
    const currentIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    setHighlightedIndex(currentIdx);
    setIsOpen(true);
  }, [computePosition, disabled, options, value]);

  useEffect(() => {
    if (!isOpen) return;
    if (shouldSearch) {
      const id = window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [isOpen, shouldSearch]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        closeMenu();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top > window.innerHeight || rect.width === 0) {
        closeMenu();
        return;
      }
      const next = computePosition();
      if (next) setCoords(next);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeMenu();
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => {
          for (let offset = 1; offset <= filteredOptions.length; offset++) {
            const candidate = (Math.max(-1, prev) + offset) % filteredOptions.length;
            if (!filteredOptions[candidate]?.disabled) return candidate;
          }
          return prev;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => {
          for (let offset = 1; offset <= filteredOptions.length; offset++) {
            const start = prev <= 0 ? filteredOptions.length : prev;
            const candidate = (start - offset + filteredOptions.length) % filteredOptions.length;
            if (!filteredOptions[candidate]?.disabled) return candidate;
          }
          return prev;
        });
      } else if (e.key === 'Enter') {
        if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
          const picked = filteredOptions[highlightedIndex];
          if (picked && !picked.disabled) {
            e.preventDefault();
            onChange(picked.value);
            closeMenu();
            triggerRef.current?.focus();
          }
        }
      }
    };

    document.addEventListener('pointerdown', handleOutside, true);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [closeMenu, computePosition, filteredOptions, highlightedIndex, isOpen, onChange]);

  const sizeClasses =
    size === 'sm' ? 'px-2.5 py-1.5 rounded-xl text-xs' : 'px-3 py-2 rounded-xl text-xs';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel || title || placeholder}
        title={title || selectedOption?.label || placeholder}
        onClick={(e) => {
          e.stopPropagation();
          if (isOpen) closeMenu();
          else openMenu();
        }}
        className={`flex items-center justify-between gap-2 min-w-0 whitespace-nowrap border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-slate-900 dark:text-zinc-100 hover:border-slate-300 dark:hover:border-white/25 transition-[border-color,box-shadow,background-color] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${className} ${triggerClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
          {icon && <span className="shrink-0 text-slate-500 dark:text-zinc-400">{icon}</span>}
          <span
            className={`truncate ${
              selectedOption ? 'font-medium' : 'text-slate-400 dark:text-zinc-500'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-slate-700 dark:text-zinc-200' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && coords && (
              <div className={isDark ? 'dark' : ''}>
                <motion.div
                  ref={menuRef}
                  id={listboxId}
                  role="listbox"
                  aria-label={ariaLabel || title || placeholder}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: coords.openUp ? 3 : -3, scale: 0.98 }}
                  transition={POPOVER_SPRING}
                  style={{
                    top: coords.top !== undefined ? `${coords.top}px` : undefined,
                    bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
                    left: `${coords.left}px`,
                    width: `${coords.width}px`
                  }}
                  className="dental-os-root fixed z-[140] p-1.5 rounded-2xl bg-white/95 dark:bg-[#1E1E24]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),0_14px_34px_rgba(15,23,42,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_16px_38px_rgba(0,0,0,0.52)] select-none flex flex-col overflow-hidden"
                >
                  {shouldSearch && (
                    <div className="p-1 pb-1.5 shrink-0">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setHighlightedIndex(0);
                          }}
                          placeholder={searchPlaceholder}
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div
                    style={{ maxHeight: `${coords.maxHeight}px` }}
                    className="overflow-y-auto overscroll-contain space-y-0.5 pr-0.5"
                  >
                    {filteredOptions.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                        {emptyText}
                      </div>
                    ) : (
                      filteredOptions.map((opt, idx) => {
                        const isSelected = opt.value === value;
                        const isHighlighted = idx === highlightedIndex;
                        return (
                          <button
                            key={`${opt.value}-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            disabled={opt.disabled}
                            onMouseEnter={() => setHighlightedIndex(idx)}
                            onClick={() => {
                              if (opt.disabled) return;
                              onChange(opt.value);
                              closeMenu();
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSelected
                                ? 'bg-slate-900/[0.07] dark:bg-white/[0.11] text-slate-950 dark:text-white font-semibold'
                                : isHighlighted
                                ? 'bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-zinc-100'
                                : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{opt.label}</div>
                              {opt.sublabel && (
                                <div className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 truncate tabular-nums">
                                  {opt.sublabel}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {opt.badgeText && (
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                  {opt.badgeText}
                                </span>
                              )}
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white shrink-0" />
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
