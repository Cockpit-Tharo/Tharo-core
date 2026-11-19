'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';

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
      className={`px-3.5 py-2 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-2 ${className}`}
    >
      {children}
    </div>
  );
};

interface SalonToolbarSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
  enableSlashShortcut?: boolean;
  ariaLabel?: string;
}

/**
 * Compact toolbar search field with clear button and optional `/` keyboard shortcut.
 */
export const SalonToolbarSearch: React.FC<SalonToolbarSearchProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  enableSlashShortcut = true,
  ariaLabel,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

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
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableSlashShortcut]);

  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="w-full h-8 pl-8 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 font-sans"
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear search"
            title="Clear search"
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        ) : enableSlashShortcut ? (
          <kbd className="inline-flex items-center px-1 py-0.2 rounded text-[10px] font-sans text-slate-400 bg-slate-200/60 dark:bg-slate-800 border border-slate-300/80 dark:border-slate-700 pointer-events-none">
            /
          </kbd>
        ) : null}
      </div>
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
      className={`h-8 px-2 rounded-lg inline-flex items-center justify-center transition-all duration-150 select-none cursor-pointer group shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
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
      <span className="text-[12px] font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 group-hover:max-w-[96px] group-hover:opacity-100 group-hover:ml-1.5">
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
      className={`h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
        isActive ? 'ring-2 ring-teal-500/35 ring-offset-1 dark:ring-offset-[#0f172a]' : ''
      } ${className}`}
    >
      {icon}
      {mobileLabel ? (
        <>
          <span className="sm:hidden">{mobileLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </>
      ) : (
        <span>{label}</span>
      )}
    </button>
  );
};
