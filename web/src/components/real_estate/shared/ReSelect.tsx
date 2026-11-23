'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface ReSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  disabled?: boolean;
}

export interface ReSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ReSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  minMenuWidth?: number;
  align?: 'left' | 'right';
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

export const ReSelect: React.FC<ReSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select option',
  searchable,
  searchPlaceholder = 'Filter options',
  disabled = false,
  ariaLabel,
  className = '',
  triggerClassName = '',
  minMenuWidth,
  align = 'left'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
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
      maxHeight: shouldSearch ? Math.max(88, maxHeight - 48) : maxHeight,
      openUp
    };
  }, [align, minMenuWidth, shouldSearch]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    const darkDetected = Boolean(
      triggerRef.current?.closest('.dark') ||
        (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
    );
    setIsDark(darkDetected);
    setSearchQuery('');
    const nextCoords = computePosition();
    if (!nextCoords) return;
    setCoords(nextCoords);
    setIsOpen(true);
  }, [computePosition, disabled]);

  useEffect(() => {
    if (!isOpen) return;
    if (shouldSearch) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
  }, [isOpen, shouldSearch]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleScrollOrResize = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      const updated = computePosition();
      if (!updated) setIsOpen(false);
      else setCoords(updated);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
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
  }, [computePosition, isOpen]);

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
        aria-label={ariaLabel || placeholder}
        onClick={(e) => {
          e.stopPropagation();
          if (isOpen) setIsOpen(false);
          else openMenu();
        }}
        className={`w-full flex items-center justify-between gap-2 min-w-0 px-3 py-2 rounded-xl text-xs border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#1C1C22] text-slate-900 dark:text-zinc-100 hover:border-slate-300 dark:hover:border-white/25 focus:outline-none transition-colors cursor-pointer disabled:opacity-50 ${className} ${triggerClassName}`}
      >
        <span className="truncate text-left font-medium">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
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
                  aria-label={ariaLabel || placeholder}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: coords.openUp ? 3 : -3, scale: 0.98 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  style={{
                    top: coords.top !== undefined ? `${coords.top}px` : undefined,
                    bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
                    left: `${coords.left}px`,
                    width: `${coords.width}px`
                  }}
                  className="fixed z-[160] p-1.5 rounded-2xl bg-white/95 dark:bg-[#1E1E24]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),0_14px_34px_rgba(15,23,42,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_38px_rgba(0,0,0,0.52)] select-none flex flex-col overflow-hidden"
                >
                  {shouldSearch && (
                    <div className="p-1 pb-1.5 shrink-0">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={searchPlaceholder}
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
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
                        No options found
                      </div>
                    ) : (
                      filteredOptions.map((opt, idx) => {
                        const isSelected = opt.value === value;
                        return (
                          <button
                            key={`${opt.value}-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            disabled={opt.disabled}
                            onClick={() => {
                              if (opt.disabled) return;
                              onChange(opt.value);
                              setIsOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs text-left transition-colors cursor-pointer disabled:opacity-40 ${
                              isSelected
                                ? 'bg-slate-900/[0.07] dark:bg-white/[0.11] text-slate-950 dark:text-white font-semibold'
                                : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{opt.label}</div>
                              {opt.sublabel && (
                                <div className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 truncate">
                                  {opt.sublabel}
                                </div>
                              )}
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white shrink-0" />}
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
